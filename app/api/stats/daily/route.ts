import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { verifySession, getTokenFromRequest } from '@/lib/auth'
import { fetchAll } from '@/lib/fetchAll'
import { schoolTimezone, startOfDayInTz, zonedParts } from '@/lib/tz'

// Any signed-in staff member: trips per day for the last 14 days (oldest first),
// for the dashboard sparkline. Counts only — no student names. Teachers are
// locked to their own school (unless they teach at both).
export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

const DAYS = 14

export async function GET(request: Request) {
  const session = await verifySession(getTokenFromRequest(request))
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let school = new URL(request.url).searchParams.get('school')
  if (school === 'all') school = null // "All" = both schools
  if (session.user_type === 'teacher') {
    const { data: t } = await supabaseAdmin.from('teachers').select('school').eq('id', session.user_id).single()
    if (t?.school && t.school !== 'both') school = t.school
  }

  // Day boundaries are local midnights in the school's time zone (server is UTC).
  const tz = await schoolTimezone(school)
  const now = new Date()
  const bounds = Array.from({ length: DAYS + 1 }, (_, i) => startOfDayInTz(now, tz, i - (DAYS - 1)))
  const start = bounds[0]

  const { data, error } = await fetchAll((from, to) => {
    let q = supabaseAdmin
      .from('checkouts')
      .select('id, check_out_time')
      .gte('check_out_time', start.toISOString())
      .order('check_out_time', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
    if (school) q = q.eq('school', school)
    return q
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const days = bounds.slice(0, DAYS).map((d) => ({ date: d.toISOString(), trips: 0 }))
  // No school on weekends: drop those days (and any test trips on them).
  const weekend = bounds.slice(0, DAYS).map((d) => { const w = zonedParts(new Date(d.getTime() + 12 * 36e5), tz).dow; return w === 0 || w === 6 })
  for (const c of data as { check_out_time: string | null }[]) {
    if (!c.check_out_time) continue
    const when = new Date(c.check_out_time)
    let i = DAYS - 1
    while (i > 0 && when < bounds[i]) i--
    if (when >= start && when < bounds[DAYS]) days[i].trips++
  }

  return NextResponse.json({ days: days.filter((_, i) => !weekend[i]) }, { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } })
}
