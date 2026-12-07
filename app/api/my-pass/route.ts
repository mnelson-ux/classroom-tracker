import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { checkThrottle, registerFailure, clearThrottle, lockMessage, PIN_THROTTLE } from '@/lib/throttle'

export const dynamic = 'force-dynamic'

// A student proves identity with their PIN and gets their current active pass (if any).
export async function POST(request: Request) {
  const { studentId, pin } = await request.json()
  if (!studentId || !pin) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })

  const { data: student } = await supabaseAdmin
    .from('students').select('id, name, pin_hash, bathroom_limit_minutes').eq('id', studentId).eq('active', true).single()
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 })

  const throttleKey = `pin:${studentId}`
  const lock = await checkThrottle(throttleKey)
  if (lock.locked) return NextResponse.json({ error: lockMessage(lock.retryAfterSec) }, { status: 429 })

  const ok = await bcrypt.compare(pin, student.pin_hash)
  if (!ok) { await registerFailure(throttleKey, PIN_THROTTLE); return NextResponse.json({ error: 'Incorrect PIN' }, { status: 401 }) }
  await clearThrottle(throttleKey)

  const { data: pass } = await supabaseAdmin
    .from('checkouts')
    .select('*, teacher:teachers!checkouts_teacher_id_fkey(id, name)')
    .eq('student_id', studentId)
    .eq('is_checked_out', true)
    .order('check_out_time', { ascending: false })
    .limit(1)
    .maybeSingle()

  return NextResponse.json({ pass: pass ?? null, bathroomLimit: student.bathroom_limit_minutes ?? null }, { headers: { 'Cache-Control': 'no-store' } })
}
