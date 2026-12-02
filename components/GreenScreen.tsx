'use client'

import { useState, useEffect } from 'react'
import PinModal from './PinModal'
import { useOvertimeAlert } from './useOvertimeAlert'
import { useWakeLock } from './useWakeLock'
import type { Checkout, Student, Teacher } from '@/lib/types'
import { firstNameOf } from '@/lib/names'

interface Props {
  checkout: Checkout
  student: Student
  teacher: Teacher | undefined
  onCheckedIn: () => void
  // Minutes out before the device starts nudging the student to check back in (0 = off).
  alertMinutes?: number
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}


function formatDate(d: Date) {
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
}

// Rotating globe — cycles every 400ms so a screenshot can't reproduce the live motion.
function useRotatingGlobe() {
  const globes = ['🌍', '🌎', '🌏']
  const [i, setI] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % 3), 400)
    return () => clearInterval(id)
  }, [])
  return globes[i]
}

function useElapsedSeconds(startIso: string) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const tick = () => setElapsed(Math.floor((Date.now() - new Date(startIso).getTime()) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [startIso])
  return elapsed
}

export default function GreenScreen({ checkout, student, teacher, onCheckedIn, alertMinutes = 15 }: Props) {
  const [showPin, setShowPin] = useState(false)
  const elapsedSec = useElapsedSeconds(checkout.check_out_time)
  const mm = Math.floor(elapsedSec / 60)
  const elapsed = `${mm}:${(elapsedSec % 60).toString().padStart(2, '0')}`
  const overtime = alertMinutes > 0 && elapsedSec >= alertMinutes * 60
  const globe = useRotatingGlobe()
  const today = formatDate(new Date())

  useOvertimeAlert(overtime)
  useWakeLock()

  // The kiosk page behind the pass shouldn't scroll while the pass is up.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  // Teacher-issued passes are always blue; otherwise color by destination.
  // Bathroom is a true yellow with dark text (white on yellow can't be read
  // across a room); the others keep white text on slightly deepened tints.
  const LIGHT = { fg: '#ffffff', fgSoft: 'rgba(255,255,255,.9)', glass: 'rgba(255,255,255,.18)', edge: 'rgba(255,255,255,.5)', track: 'rgba(255,255,255,.3)' }
  const DARK = { fg: '#3b2a05', fgSoft: 'rgba(59,42,5,.82)', glass: 'rgba(255,255,255,.38)', edge: 'rgba(255,255,255,.75)', track: 'rgba(59,42,5,.16)' }
  const THEMES: Record<string, { from: string; to: string; icon: string } & typeof LIGHT> = {
    Bathroom: { from: '#fde047', to: '#facc15', icon: '🧻', ...DARK },
    Office: { from: '#10b981', to: '#047857', icon: '🔔', ...LIGHT },
    Counselor: { from: '#14b8a6', to: '#0f766e', icon: '💬', ...LIGHT },
    staff: { from: '#3b82f6', to: '#1d4ed8', icon: '🎟️', ...LIGHT },
  }
  const staffIssued = checkout.pass_type === 'teacher_issued' || checkout.pass_type === 'excuse'
  const theme = staffIssued ? THEMES.staff : THEMES[checkout.location] ?? { ...THEMES.Office, icon: '📍' }
  const glassVars = { '--pass-glass': theme.glass, '--pass-edge': theme.edge } as React.CSSProperties
  const limitPct = alertMinutes > 0 ? Math.min(100, (elapsedSec / (alertMinutes * 60)) * 100) : null

  const handleCheckin = async (pin: string): Promise<string | null> => {
    const res = await fetch('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkoutId: checkout.id, studentId: student.id, pin }),
    })
    const data = await res.json()
    if (!res.ok) return data.error ?? 'Check-in failed'
    onCheckedIn()
    return null
  }

  const firstName = firstNameOf(student.name)

  return (
    <div className="fixed inset-0 z-40 flex h-[100dvh] flex-col overflow-hidden"
      style={{ ...glassVars, color: theme.fg, background: `linear-gradient(160deg, ${theme.from} 0%, ${theme.to} 100%)` }}>
      <div aria-hidden className="pointer-events-none absolute -left-56 -top-56 h-[700px] w-[700px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.28),transparent_66%)]" />
      <div aria-hidden className="pointer-events-none absolute -right-60 bottom-24 h-[640px] w-[640px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.18),transparent_66%)]" />
      {/* Overtime attention ring */}
      {overtime && <div className="pointer-events-none absolute inset-0 z-10 animate-pulse ring-[10px] ring-inset ring-red-600" />}

      {/* Top info strip */}
      <div className="relative flex shrink-0 items-center justify-between gap-3 px-6 pt-[clamp(14px,3.5vh,44px)] sm:px-14">
        <span className="pass-glass inline-flex items-center gap-2.5 rounded-full py-2.5 pl-3 pr-[18px] text-base font-bold">
          <span className="grid h-[30px] w-[30px] place-items-center rounded-full bg-white/90 text-[17px] leading-none">{theme.icon}</span>
          {checkout.location}
        </span>
        {teacher?.name && <span className="pass-glass truncate rounded-full px-5 py-3 text-base font-semibold">{teacher.name}</span>}
      </div>

      {/* Center content */}
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-[clamp(8px,2.2vh,24px)] px-6 py-2 text-center">
        {/* Rotating globe inside a spinning ring — motion proves this is live, not a screenshot */}
        <div className="pass-glass relative grid aspect-square h-[clamp(56px,11vh,112px)] shrink-0 place-items-center rounded-full">
          <div className="absolute inset-1.5 animate-spin rounded-full border-4" style={{ animationDuration: '2s', borderColor: theme.track, borderTopColor: theme.fg }} />
          <span className="text-[clamp(26px,5vh,48px)] leading-none" role="img" aria-label="rotating globe">{globe}</span>
        </div>

        <div>
          <p className="text-[clamp(12px,1.9vh,15px)] font-bold uppercase tracking-[0.22em]" style={{ color: theme.fgSoft }}>Checked Out</p>
          <h1 className="mt-1 text-[clamp(40px,min(10vh,15vw),104px)] font-extrabold leading-none tracking-tight">{firstName}</h1>
          <p className="mt-1.5 text-[clamp(16px,3vh,24px)] font-semibold" style={{ color: theme.fgSoft }}>{student.name.split(',')[0]}</p>
        </div>

        {/* Big date — readable from across the room */}
        <p className="text-[clamp(18px,min(3.6vh,6vw),36px)] font-bold">{today}</p>

        <div className="pass-glass min-w-[280px] rounded-[clamp(24px,4vh,36px)] px-10 pb-[clamp(12px,2.4vh,24px)] pt-[clamp(14px,2.8vh,28px)] shadow-[0_30px_70px_-28px_rgba(0,0,0,.35)] sm:min-w-[380px] sm:px-16">
          <p className="text-[clamp(40px,min(9vh,14vw),92px)] font-extrabold leading-none tabular-nums tracking-tight">{elapsed}</p>
          <p className="mt-2 text-[clamp(13px,2vh,17px)] font-semibold" style={{ color: theme.fgSoft }}>
            Left at {formatTime(checkout.check_out_time)}{alertMinutes > 0 ? ` · limit ${alertMinutes} min` : ''}
          </p>
          {limitPct != null && (
            <div aria-hidden className="mt-[clamp(8px,1.6vh,16px)] h-2 overflow-hidden rounded-full" style={{ background: theme.track }}>
              <div className="h-full rounded-full transition-[width] duration-1000" style={{ width: `${limitPct}%`, background: overtime ? '#dc2626' : theme.fg }} />
            </div>
          )}
        </div>
      </div>

      {/* Check back in button */}
      <div className="relative z-20 shrink-0 px-6 pb-[max(clamp(14px,4vh,48px),env(safe-area-inset-bottom))] sm:px-14">
        {overtime && (
          <div className="mb-3 animate-pulse rounded-2xl bg-red-600 px-4 py-[clamp(6px,1.4vh,12px)] text-center shadow-lg">
            <p className="text-[clamp(15px,2.4vh,20px)] font-extrabold text-white">⏰ You&apos;re over {alertMinutes} minutes — check back in now!</p>
          </div>
        )}
        <button
          onClick={() => setShowPin(true)}
          className={`flex h-[clamp(56px,9vh,76px)] w-full items-center justify-center gap-2.5 rounded-[26px] text-[21px] font-extrabold transition active:scale-[0.98] ${overtime ? 'bg-red-600 text-white ring-4 ring-white/70 hover:bg-red-700' : 'border border-white/95 bg-white/95 text-ink shadow-[0_20px_44px_-18px_rgba(0,0,0,.35),inset_0_1px_0_#fff] hover:bg-white'}`}
        >
          <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={overtime ? '#fff' : '#5b4be6'} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          Check Back In
        </button>
      </div>

      {showPin && (
        <PinModal
          title={`Welcome back, ${firstName}!`}
          submitLabel="Check In"
          onSubmit={handleCheckin}
          onClose={() => setShowPin(false)}
        />
      )}
    </div>
  )
}
