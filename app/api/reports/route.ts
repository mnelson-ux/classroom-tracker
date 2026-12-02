import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { verifySession, getTokenFromRequest } from '@/lib/auth'
import { logAudit } from '@/lib/audit'
import { fetchAll } from '@/lib/fetchAll'
import { schoolTimezone, startOfDayInTz, zonedMidnight, zonedParts } from '@/lib/tz'

// Any logged-in staff member (teacher or admin) may view reports.
export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

interface Bucket { trips: number; minutes: number }
// PeriodStats is keyed by location name, plus a 'Total' key that sums all locations.
type PeriodStats = Record<string, Bucket>

function addTo(stats: PeriodStats, location: string, minutes: number) {
  for (const key of ['Total', location]) {
    if (!stats[key]) stats[key] = { trips: 0, minutes: 0 }
    stats[key].trips += 1
    stats[key].minutes += minutes
  }
}

export async function GET(request: Request) {
  const session = await verifySession(getTokenFromRequest(request))
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let school = new URL(request.url).searchParams.get('school')
  if (school === 'all') school = null // "All" = both schools
  // Teachers are locked to their own school — unless they teach at both.
  if (session.user_type === 'teacher') {
    const { data: t } = await supabaseAdmin.from('teachers').select('school').eq('id', session.user_id).single()
    if (t?.school && t.school !== 'both') school = t.school
  }

  // Period boundaries in the school's time zone (the server runs on UTC).
  const tz = await schoolTimezone(school)
  const now = new Date()
  const today = zonedParts(now, tz)
  const todayStart = startOfDayInTz(now, tz)
  const weekStart = zonedMidnight(today.year, today.month, today.day - today.dow, tz) // back to Sunday
  const monthStart = zonedMidnight(today.year, today.month, 1, tz)

  // Every checkout, page by page: a single select stops at 1,000 rows.
  const { data: checkouts, error } = await fetchAll((from, to) => {
    let q = supabaseAdmin
      .from('checkouts')
      .select('id, teacher_id, location, check_out_time, duration_minutes, pass_type, school, teacher:teachers!checkouts_teacher_id_fkey(id, name), student:students(id, name, gender, bathroom_limit_minutes)')
      .order('check_out_time', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
    if (school) q = q.eq('school', school)
    return q
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Full roster so every student is searchable, even with zero checkouts.
  const { data: roster } = await fetchAll((from, to) => {
    let q = supabaseAdmin.from('students').select('id, name').eq('active', true).order('name').order('id').range(from, to)
    if (school) q = q.eq('school', school)
    return q
  })

  // Per-school time limit (Admin → Settings → time_limit_minutes), used for overtime.
  const { data: limitRows } = await supabaseAdmin.from('settings').select('school, value').eq('key', 'time_limit_minutes')
  const schoolLimit: Record<string, number> = {}
  for (const r of (limitRows ?? []) as any[]) { const n = parseInt(r.value); if (Number.isFinite(n)) schoolLimit[r.school] = n }

  type StudentAgg = { student_name: string; today: PeriodStats; week: PeriodStats; month: PeriodStats; all: PeriodStats }
  type TeacherAgg = {
    teacher_id: string
    teacher_name: string
    today: PeriodStats; week: PeriodStats; month: PeriodStats; all: PeriodStats
    students: Record<string, StudentAgg>
  }

  const teachers: Record<string, TeacherAgg> = {}
  const locationSet = new Set<string>()

  // Hour-of-day histogram and per-location totals, per period.
  const emptyHours = () => Array<number>(24).fill(0)
  const byHour: Record<string, number[]> = { today: emptyHours(), week: emptyHours(), month: emptyHours(), all: emptyHours() }
  const byLocation: Record<string, PeriodStats> = { today: {}, week: {}, month: {}, all: {} }
  // Day-of-week histogram (0 = Sunday), per period.
  const emptyDays = () => Array<number>(7).fill(0)
  const byDow: Record<string, number[]> = { today: emptyDays(), week: emptyDays(), month: emptyDays(), all: emptyDays() }
  // Overtime trips per teacher, per period.
  type Over = { name: string; trips: number; over: number }
  const overtime: Record<string, Record<string, Over>> = { today: {}, week: {}, month: {}, all: {} }
  // Weekly trend for the last 8 weeks (oldest first): trips + average minutes.
  const WEEKS = 8
  // Each week starts at local Sunday midnight (DST-safe), plus an end bound.
  const weekBounds = Array.from({ length: WEEKS + 1 }, (_, i) =>
    zonedMidnight(today.year, today.month, today.day - today.dow - 7 * (WEEKS - 1 - i), tz))
  const trendStart = weekBounds[0]
  const weekly = weekBounds.slice(0, WEEKS).map((d) => ({ week: d.toISOString(), trips: 0, minutes: 0 }))

  // Cross-teacher per-student totals, seeded with the whole roster (zeros).
  const studentTotals: Record<string, StudentAgg> = {}
  for (const r of (roster ?? []) as any[]) {
    studentTotals[r.name] = { student_name: r.name, today: {}, week: {}, month: {}, all: {} }
  }

  for (const c of (checkouts ?? []) as any[]) {
    const tId = c.teacher_id ?? 'unknown'
    const tName = c.teacher?.name ?? 'Unknown teacher'
    const sName = c.student?.name ?? 'Unknown student'
    const location = c.location ?? 'Other'
    const mins = c.duration_minutes ?? 0
    const when = c.check_out_time ? new Date(c.check_out_time) : null
    const local = when ? zonedParts(when, tz) : null
    // No school on weekends: anything logged then is testing, so leave it out.
    if (local && (local.dow === 0 || local.dow === 6)) continue
    locationSet.add(location)

    if (!teachers[tId]) {
      teachers[tId] = { teacher_id: tId, teacher_name: tName, today: {}, week: {}, month: {}, all: {}, students: {} }
    }
    const t = teachers[tId]
    if (!t.students[sName]) {
      t.students[sName] = { student_name: sName, today: {}, week: {}, month: {}, all: {} }
    }
    const s = t.students[sName]
    if (!studentTotals[sName]) studentTotals[sName] = { student_name: sName, today: {}, week: {}, month: {}, all: {} }
    const st = studentTotals[sName]

    const hr = local ? local.hour : null
    const dow = local ? local.dow : null
    // A trip is overtime when it runs past the student's bathroom limit (bathroom trips)
    // or the school's time limit. Excuse passes never count.
    const isBath = location.toLowerCase().includes('bath')
    const limit = (isBath ? c.student?.bathroom_limit_minutes : null) ?? schoolLimit[c.school] ?? 10
    const isOver = c.pass_type !== 'excuse' && mins > limit
    const periods = ['all', ...(when && when >= monthStart ? ['month'] : []), ...(when && when >= weekStart ? ['week'] : []), ...(when && when >= todayStart ? ['today'] : [])]
    for (const p of periods) {
      if (dow != null) byDow[p][dow]++
      const o = (overtime[p][tId] ??= { name: tName, trips: 0, over: 0 })
      o.trips++; if (isOver) o.over++
    }
    if (when && when >= trendStart) {
      let i = WEEKS - 1
      while (i > 0 && when < weekBounds[i]) i--
      if (when < weekBounds[WEEKS]) { weekly[i].trips++; weekly[i].minutes += mins }
    }
    addTo(t.all, location, mins); addTo(s.all, location, mins); addTo(st.all, location, mins); addTo(byLocation.all, location, mins); if (hr != null) byHour.all[hr]++
    if (when && when >= monthStart) { addTo(t.month, location, mins); addTo(s.month, location, mins); addTo(st.month, location, mins); addTo(byLocation.month, location, mins); if (hr != null) byHour.month[hr]++ }
    if (when && when >= weekStart) { addTo(t.week, location, mins); addTo(s.week, location, mins); addTo(st.week, location, mins); addTo(byLocation.week, location, mins); if (hr != null) byHour.week[hr]++ }
    if (when && when >= todayStart) { addTo(t.today, location, mins); addTo(s.today, location, mins); addTo(st.today, location, mins); addTo(byLocation.today, location, mins); if (hr != null) byHour.today[hr]++ }
  }

  const result = Object.values(teachers)
    .map((t) => ({
      ...t,
      students: Object.values(t.students).sort((a, b) => (b.all.Total?.trips ?? 0) - (a.all.Total?.trips ?? 0)),
    }))
    .sort((a, b) => a.teacher_name.localeCompare(b.teacher_name))

  const students = Object.values(studentTotals).sort((a, b) => a.student_name.localeCompare(b.student_name))

  await logAudit(request, { action: 'reports.access', entity: 'checkouts', detail: 'Viewed student reports', school })
  const overtimeOut: Record<string, Over[]> = {}
  for (const p of Object.keys(overtime)) {
    overtimeOut[p] = Object.values(overtime[p]).filter((o) => o.over > 0).sort((a, b) => b.over - a.over || b.trips - a.trips)
  }
  const trend = weekly.map((w) => ({ week: w.week, trips: w.trips, avgMin: w.trips ? Math.round((w.minutes / w.trips) * 10) / 10 : null }))

  return NextResponse.json({ teachers: result, students, locations: Array.from(locationSet).sort(), byHour, byLocation, byDow, overtime: overtimeOut, trend }, {
    headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
  })
}
