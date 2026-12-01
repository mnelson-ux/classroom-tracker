'use client'

import { useEffect, useMemo, useState } from 'react'
import PinModal from './PinModal'
import NursePass from './NursePass'
import { nameMatches } from '@/lib/search'
import type { Student, Teacher, Checkout } from '@/lib/types'

interface Props {
  students: Student[]
  teachers: Teacher[]
  activeCheckouts: Checkout[]
  onCheckoutSuccess: (checkout: Checkout, student: Student) => void
  // Kiosk-only branding: show the logo + live clock inside the box.
  showBrand?: boolean
  clock?: string
}

const LOCATIONS = [
  {
    name: 'Bathroom', color: '#f59e0b', sub: 'Restroom',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="3.5" x2="12" y2="20.5" /><circle cx="7" cy="5.3" r="1.7" /><path d="M7 8v5M4.7 9.4h4.6M5.3 19.5 7 13.2l1.7 6.3" /><circle cx="17" cy="5.3" r="1.7" /><path d="M17 8 14.5 15h5zM15.9 15v4.5M18.1 15v4.5" />
      </svg>
    ),
  },
  {
    name: 'Office', color: '#22c55e', sub: 'Front desk',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17" /><path d="M4 21h16M10 7.5h4M10 11.5h4M10 21v-4h4v4" />
      </svg>
    ),
  },
  {
    name: 'Nurse', color: '#ef4444', sub: 'Anonymous',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  {
    name: 'Counselor', color: '#14b8a6', sub: 'By appt.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
      </svg>
    ),
  },
]

const inputCls =
  'w-full rounded-xl glass-panel px-4 py-3 text-sm text-ink placeholder-faint focus:outline-none focus:ring-2 focus:ring-[#5b4be6]/35'

export default function CheckoutPanel({ students, teachers, activeCheckouts, onCheckoutSuccess, showBrand, clock }: Props) {
  const [search, setSearch] = useState('')
  const [studentId, setStudentId] = useState('')
  const [location, setLocation] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [message, setMessage] = useState<{ text: string; type: 'error' | 'warn' | 'ok' } | null>(null)
  const [showPin, setShowPin] = useState(false)
  const [limitVideo, setLimitVideo] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)

  // Queue
  const [queuePrompt, setQueuePrompt] = useState<{ location: string; position: number } | null>(null)
  const [pendingPin, setPendingPin] = useState('')
  const [queued, setQueued] = useState<{ location: string } | null>(null)
  const [queueReady, setQueueReady] = useState(false)

  // Anonymous nurse flow (kept entirely separate — no student is ever recorded)
  const [nursePass, setNursePass] = useState<{ token: string; name: string; school: string } | null>(null)
  const [nurseFull, setNurseFull] = useState<{ position: number; pin: string; name: string; school: string } | null>(null)
  const [nurseInline, setNurseInline] = useState<{ token: string; name: string; school: string } | null>(null)
  const [nurseReady, setNurseReady] = useState(false)

  const filtered = useMemo(() => {
    const q = search.trim()
    return students.filter((s) => !q || nameMatches(s.name, q))
  }, [students, search])
  const sorted = useMemo(() => [...students].sort((a, b) => a.name.localeCompare(b.name)), [students])
  const selectedStudent = students.find((s) => s.id === studentId)
  const firstName = selectedStudent ? selectedStudent.name.split(',')[1]?.trim() ?? selectedStudent.name : ''

  const flash = (text: string, type: 'error' | 'warn' | 'ok' = 'warn') => {
    setMessage({ text, type })
    setTimeout(() => setMessage(null), 6000)
  }

  const resetForm = () => { setStudentId(''); setTeacherId(''); setLocation(''); setSearch('') }

  // While in line, quietly poll THIS student's own status (their turn or not).
  // Nothing about the rest of the line is shown — no names, no position number.
  useEffect(() => {
    if (!queued || !studentId || !selectedStudent) return
    let stop = false
    const check = async () => {
      try {
        const r = await fetch(`/api/queue/status?studentId=${studentId}&school=${selectedStudent.school}&ts=${Date.now()}`, { cache: 'no-store' })
        const d = await r.json()
        if (stop) return
        if (!d.inLine) { setQueued(null); setQueueReady(false); resetForm() }
        else setQueueReady(!!d.ready)
      } catch {}
    }
    check()
    const id = setInterval(check, 7000)
    return () => { stop = true; clearInterval(id) }
  }, [queued, studentId, selectedStudent])

  const handleCheckout = () => {
    if (!studentId || !location || !teacherId) { flash('Please choose your name, a location, and your teacher', 'error'); return }
    const existing = activeCheckouts.find((c) => c.student_id === studentId)
    if (existing && selectedStudent) { onCheckoutSuccess(existing, selectedStudent); return }
    setShowPin(true)
  }

  // Poll this device's own anonymous nurse-line status (token only, no identity).
  useEffect(() => {
    if (!nurseInline) return
    let stop = false
    const check = async () => {
      try {
        const r = await fetch(`/api/nurse?school=${nurseInline.school}&token=${nurseInline.token}&ts=${Date.now()}`, { cache: 'no-store' })
        const d = await r.json()
        if (stop) return
        if (d.state === 'out') { setNursePass({ token: nurseInline.token, name: nurseInline.name, school: nurseInline.school }); setNurseInline(null) }
        else if (!d.inLine) { setNurseInline(null); setNurseReady(false) }
        else setNurseReady(!!d.ready)
      } catch {}
    }
    check()
    const id = setInterval(check, 7000)
    return () => { stop = true; clearInterval(id) }
  }, [nurseInline])

  // Nurse: verify PIN, then either go (anonymous) or offer the anonymous line.
  const submitNurse = async (pin: string): Promise<string | null> => {
    const nm = selectedStudent?.name ?? ''
    const sc = selectedStudent?.school ?? ''
    const res = await fetch('/api/nurse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'go', studentId, pin, school: sc }),
    })
    const data = await res.json()
    if (!res.ok) {
      if (data.protectedTime) { flash(data.error, 'warn'); setShowPin(false); return null }
      return data.error ?? 'Checkout failed'
    }
    if (data.state === 'out') { setNursePass({ token: data.token, name: nm, school: sc }); setShowPin(false); resetForm(); return null }
    // Full — offer the anonymous line.
    if (data.canQueue) { setNurseFull({ position: (data.waiting ?? 0) + 1, pin, name: nm, school: sc }); setShowPin(false); return null }
    flash('The nurse line is full right now. Please try again soon.', 'warn'); setShowPin(false); return null
  }

  const joinNurse = async () => {
    if (!nurseFull) return
    const res = await fetch('/api/nurse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'join', studentId, pin: nurseFull.pin, school: nurseFull.school }),
    })
    const data = await res.json()
    if (!res.ok) { setNurseFull(null); flash(data.error ?? 'Could not join the line', 'error'); return }
    setNurseInline({ token: data.token, name: nurseFull.name, school: nurseFull.school }); setNurseReady(false); setNurseFull(null); resetForm()
  }

  const claimNurse = async () => {
    if (!nurseInline) return
    const res = await fetch('/api/nurse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'claim', token: nurseInline.token, school: nurseInline.school }),
    })
    const data = await res.json()
    if (data.state === 'out') { setNursePass({ token: nurseInline.token, name: nurseInline.name, school: nurseInline.school }); setNurseInline(null) }
    else flash("It's not your turn just yet — hang tight.", 'warn')
  }

  const leaveNurseLine = async () => {
    if (nurseInline) await fetch('/api/nurse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'leave', token: nurseInline.token, school: nurseInline.school }) })
    setNurseInline(null); setNurseReady(false); resetForm()
  }

  const submitCheckout = async (pin: string): Promise<string | null> => {
    if (location === 'Nurse') return submitNurse(pin)
    const t = teachers.find((t) => t.id === teacherId)
    const res = await fetch('/api/checkout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, teacherId, roomId: t?.room_id ?? null, location, pin }),
    })
    const data = await res.json()
    if (!res.ok) {
      if (data.limitReached) { flash(data.error, 'warn'); setShowPin(false); setLimitVideo(data.error); return null }
      // Location is full — offer the waiting line instead of a dead end.
      if (data.canQueue) { setPendingPin(pin); setQueuePrompt({ location: data.location, position: data.position }); setShowPin(false); return null }
      if (data.inQueue || data.queueFull || data.protectedTime) { flash(data.error, 'warn'); setShowPin(false); return null }
      return data.error ?? 'Checkout failed'
    }
    if (selectedStudent) onCheckoutSuccess(data.checkout, selectedStudent)
    setQueued(null); setQueueReady(false)
    resetForm()
    return null
  }

  const joinQueue = async () => {
    if (!queuePrompt) return
    const t = teachers.find((t) => t.id === teacherId)
    const res = await fetch('/api/queue', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, teacherId: t?.id ?? null, location: queuePrompt.location, pin: pendingPin }),
    })
    const data = await res.json()
    const loc = queuePrompt.location
    setQueuePrompt(null); setPendingPin('')
    if (!res.ok) { flash(data.error ?? 'Could not join the line', 'error'); return }
    // Enter private "in line" mode on this student's own device. No list, no number.
    setQueued({ location: loc }); setQueueReady(false)
  }

  const leaveLine = async () => {
    if (studentId) await fetch(`/api/queue?studentId=${studentId}`, { method: 'DELETE' })
    setQueued(null); setQueueReady(false); resetForm()
  }

  const ready = !!(studentId && location && teacherId)

  return (
    <div className="overflow-hidden rounded-3xl co-wash shadow-card ring-1 ring-white/60">
      <div className="px-7 pt-6">
        {showBrand && (
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="w-20 shrink-0 sm:w-24" aria-hidden />
            <div className="flex-1 text-center text-3xl font-extrabold leading-none tracking-tight tabular-nums text-ink sm:text-[40px]">{clock}</div>
            <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-black/5 sm:h-24 sm:w-24">
              <img src="/logo.png" alt="Wildcats" className="h-16 w-16 object-contain sm:h-20 sm:w-20" />
            </span>
          </div>
        )}
        <h2 className="text-[32px] font-bold tracking-tight text-ink">Check Out</h2>
        <p className="mt-1 text-sm text-muted">Find your name, choose where you&apos;re going, then pick your teacher.</p>
      </div>

      <div className="px-7 pb-7 pt-5">
        {/* Name */}
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-gray-600">Your Name</label>
        <div className="relative mb-3">
          <input type="text" value={search}
            onChange={(e) => { setSearch(e.target.value); setStudentId(''); setFocused(true) }}
            onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 150)}
            placeholder="Type your name…" className={inputCls} />
          {focused && !studentId && (
            <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
              {filtered.length === 0 ? (
                <p className="px-4 py-3 text-sm text-gray-400">No students match “{search}”.</p>
              ) : (
                filtered.map((s) => (
                  <button key={s.id} type="button" onClick={() => { setStudentId(s.id); setSearch(s.name); setFocused(false) }}
                    className="block w-full px-4 py-3 text-left text-sm text-gray-900 hover:bg-brand-soft">{s.name}</button>
                ))
              )}
            </div>
          )}
        </div>
        <select value={studentId}
          onChange={(e) => { const id = e.target.value; setStudentId(id); setSearch(students.find((s) => s.id === id)?.name ?? '') }}
          className={`mb-6 ${inputCls}`}>
          <option value="">…or pick from the list</option>
          {sorted.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>

        {/* Location tiles */}
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-gray-600">Where are you going?</label>
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {LOCATIONS.map((l) => {
            const on = location === l.name
            return (
              <button key={l.name} onClick={() => setLocation(l.name)}
                className={`glass-tile relative flex flex-col items-start gap-2.5 rounded-2xl p-4 text-left transition active:scale-[0.97] ${on ? 'ring-2 ring-[#5b4be6] shadow-[0_16px_34px_-14px_rgba(91,75,230,.55)]' : 'hover:-translate-y-0.5'}`}>
                <span className="grid h-11 w-11 place-items-center rounded-[14px] text-white shadow-md [&>svg]:h-5 [&>svg]:w-5" style={{ background: l.color }}>
                  {l.icon}
                </span>
                <span className="text-[15px] font-bold text-ink">{l.name}</span>
                <span className="-mt-1.5 text-xs text-muted">{l.sub}</span>
                {on && (
                  <span className="absolute right-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-[#5b4be6] text-white">
                    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3}><path d="M20 6 9 17l-5-5" /></svg>
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Teacher */}
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-gray-600">Your Current Teacher</label>
        <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={`mb-6 ${inputCls}`}>
          <option value="">Choose your teacher</option>
          {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>

        <button onClick={handleCheckout} disabled={!ready}
          className={`w-full rounded-2xl py-4 text-lg font-bold text-white transition active:scale-[0.98] ${ready ? 'bg-brand shadow-[0_14px_28px_-10px_rgba(91,75,230,.7)] hover:brightness-105' : 'cursor-not-allowed bg-gray-300'}`}>
          {ready ? `Check Out — ${firstName}` : 'Check Out'}
        </button>

        {message && (
          <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ${message.type === 'error' ? 'bg-red-50 text-red-700' : message.type === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
            {message.text}
          </div>
        )}
      </div>

      {showPin && selectedStudent && (
        <PinModal title={`PIN for ${firstName}`} onSubmit={submitCheckout} onClose={() => setShowPin(false)} />
      )}

      {/* Location full → join the line */}
      {queuePrompt && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mb-2 text-4xl">⏳</div>
            <h2 className="mb-1 text-lg font-bold text-gray-900">The {queuePrompt.location} is full</h2>
            <p className="mb-5 text-sm text-gray-500">Do you want to wait in line? You&apos;d be <span className="font-bold text-gray-900">#{queuePrompt.position}</span>. We&apos;ll show your name on the screen when it&apos;s your turn.</p>
            <div className="flex gap-3">
              <button onClick={() => { setQueuePrompt(null); setPendingPin(''); resetForm() }} className="flex-1 rounded-xl border border-gray-300 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50">No thanks</button>
              <button onClick={joinQueue} className="flex-1 rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:brightness-105">Join the line</button>
            </div>
          </div>
        </div>
      )}

      {/* Private "in line" status — only this student's own turn, nothing else */}
      {queued && !showPin && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-2xl">
            {queueReady ? (
              <>
                <div className="mb-3 text-5xl">✅</div>
                <h2 className="mb-1 text-2xl font-bold text-emerald-700">It&apos;s your turn!</h2>
                <p className="mb-6 text-sm text-gray-600">A spot for the {queued.location} just opened up{firstName ? `, ${firstName}` : ''}. Tap below to check out now.</p>
                <button onClick={() => setShowPin(true)}
                  className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-green-600 py-4 text-lg font-bold text-white shadow-sm hover:from-emerald-700 hover:to-green-700">
                  Check Out Now
                </button>
              </>
            ) : (
              <>
                <div className="mb-3 text-5xl">⏳</div>
                <h2 className="mb-1 text-2xl font-bold text-gray-900">You&apos;re in line</h2>
                <p className="mb-6 text-sm text-gray-600">The {queued.location} is full right now. Hang tight — this screen will let you know the moment it&apos;s your turn. You don&apos;t need to do anything.</p>
              </>
            )}
            <button onClick={leaveLine} className="mt-3 w-full rounded-2xl border border-gray-300 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50">Leave the line</button>
          </div>
        </div>
      )}

      {/* Nurse is full → join the anonymous line */}
      {nurseFull && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mb-2 text-4xl">⏳</div>
            <h2 className="mb-1 text-lg font-bold text-gray-900">The nurse is busy</h2>
            <p className="mb-5 text-sm text-gray-500">Want to wait in line? You&apos;d be <span className="font-bold text-gray-900">#{nurseFull.position}</span>. This screen will tell you when it&apos;s your turn — your visit stays anonymous.</p>
            <div className="flex gap-3">
              <button onClick={() => { setNurseFull(null); resetForm() }} className="flex-1 rounded-xl border border-gray-300 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50">No thanks</button>
              <button onClick={joinNurse} className="flex-1 rounded-xl bg-red-500 py-3 text-sm font-semibold text-white hover:bg-red-600">Join the line</button>
            </div>
          </div>
        </div>
      )}

      {/* Private "in line for the nurse" status — token only, no identity */}
      {nurseInline && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-sm rounded-3xl bg-white p-7 text-center shadow-2xl">
            {nurseReady ? (
              <>
                <div className="mb-3 text-5xl">✅</div>
                <h2 className="mb-1 text-2xl font-bold text-emerald-700">It&apos;s your turn!</h2>
                <p className="mb-6 text-sm text-gray-600">The nurse is ready for you. Tap below to go.</p>
                <button onClick={claimNurse} className="w-full rounded-2xl bg-gradient-to-r from-red-500 to-rose-500 py-4 text-lg font-bold text-white shadow-sm hover:from-red-600 hover:to-rose-600">Go to the Nurse</button>
              </>
            ) : (
              <>
                <div className="mb-3 text-5xl">⏳</div>
                <h2 className="mb-1 text-2xl font-bold text-gray-900">You&apos;re in line</h2>
                <p className="mb-6 text-sm text-gray-600">The nurse is busy. Hang tight — this screen will let you know the moment it&apos;s your turn.</p>
              </>
            )}
            <button onClick={leaveNurseLine} className="mt-3 w-full rounded-2xl border border-gray-300 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50">Leave the line</button>
          </div>
        </div>
      )}

      {nursePass && (
        <NursePass token={nursePass.token} name={nursePass.name} school={nursePass.school} onClose={() => setNursePass(null)} />
      )}

      {limitVideo && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4">
          <video src="/limit-reached.mp4" autoPlay playsInline onEnded={() => setLimitVideo(null)}
            className="max-h-[70vh] w-auto max-w-full rounded-xl shadow-2xl" />
          <p className="mt-6 max-w-lg text-center text-2xl font-bold text-white">{limitVideo}</p>
          <button onClick={() => setLimitVideo(null)} className="mt-6 rounded-xl bg-white px-8 py-3 text-lg font-bold text-gray-900 hover:bg-gray-100">Close</button>
        </div>
      )}
    </div>
  )
}
