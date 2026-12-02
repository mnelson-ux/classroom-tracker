import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { verifySession, getTokenFromRequest } from '@/lib/auth'
import { logAudit } from '@/lib/audit'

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

  // Period boundaries (server time).
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(weekStart.getDate() - weekStart.getDay()) // back to Sunday
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const todayStart = new Date(now)
  todayStart.setHours(0, 0, 0, 0)

  let school = new URL(request.url).searchParams.get('school')
  // Teachers are locked to their own school — unless they teach at both.
  if (session.user_type === 'teacher') {
    const { data: t } = await supabaseAdmin.from('teachers').select('school').eq('id', session.user_id).single()
    if (t?.school && t.school !== 'both') school = t.school
  }
  let cq = supabaseAdmin
    .from('checkouts')
    .select('teacher_id, location, check_out_time, duration_minutes, pass_type, school, teacher:teachers!checkouts_teacher_id_fkey(id, name), student:students(id, name, gender, bathroom_limit_minutes)')
    .order('check_out_time', { ascending: false })
  if (school) cq = cq.eq('school', school)

  const { data: checkouts, error } = await cq
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Full roster so every student is searchable, even with zero checkouts.
  let rq = supabaseAdmin.from('students').select('id, name').eq('active', true).order('name')
  if (school) rq = rq.eq('school', school)
  const { data: roster } = await rq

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
  const trendStart = new Date(weekStart)
  trendStart.setDate(trendStart.getDate() - 7 * (WEEKS - 1))
  const weekly = Array.from({ length: WEEKS }, (_, i) => {
    const d = new Date(trendStart); d.setDate(d.getDate() + 7 * i)
    return { week: d.toISOString(), trips: 0, minutes: 0 }
  })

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

    const hr = when ? when.getHours() : null
    const dow = when ? when.getDay() : null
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
      const i = Math.floor((when.getTime() - trendStart.getTime()) / (7 * 864e5))
      if (i >= 0 && i < WEEKS) { weekly[i].trips++; weekly[i].minutes += mins }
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
