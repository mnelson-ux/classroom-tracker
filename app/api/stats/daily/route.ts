import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { verifySession, getTokenFromRequest } from '@/lib/auth'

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
  if (session.user_type === 'teacher') {
    const { data: t } = await supabaseAdmin.from('teachers').select('school').eq('id', session.user_id).single()
    if (t?.school && t.school !== 'both') school = t.school
  }

  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (DAYS - 1))

  let q = supabaseAdmin
    .from('checkouts')
    .select('check_out_time, duration_minutes')
    .gte('check_out_time', start.toISOString())
  if (school) q = q.eq('school', school)

  const { data, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i)
    return { date: d.toISOString(), trips: 0 }
  })
  for (const c of (data ?? []) as { check_out_time: string | null }[]) {
    if (!c.check_out_time) continue
    const when = new Date(c.check_out_time)
    const day = new Date(when); day.setHours(0, 0, 0, 0)
    const i = Math.round((day.getTime() - start.getTime()) / 864e5)
    if (i >= 0 && i < DAYS) days[i].trips++
  }

  return NextResponse.json({ days }, { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } })
}
