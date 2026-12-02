'use client'

import { useState, useEffect, useRef } from 'react'
import { useVisibleViewport } from './useVisibleViewport'

interface Props {
  title: string
  onSubmit: (pin: string) => Promise<string | null>
  onClose: () => void
  /** Label for the confirm button (default "Submit"). */
  submitLabel?: string
}

const LEN = 5
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

// Frosted PIN sheet with an on-screen keypad for touch kiosks. A real (but
// visually hidden) input keeps focus so a hardware keyboard still works;
// inputMode="none" stops a tablet's own keyboard from covering the keypad.
export default function PinModal({ title, onSubmit, onClose, submitLabel = 'Submit' }: Props) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Center on the part of the screen the student can see (iPad Safari).
  // No scroll reset: a teacher cancelling on the dashboard keeps their place.
  const viewportBox = useVisibleViewport(undefined, { resetScroll: false })
  // Focus without letting Safari scroll the page to the field, which on an
  // iPad pushed the whole sheet down the screen.
  const focusInput = () => inputRef.current?.focus({ preventScroll: true })
  useEffect(() => { focusInput() }, [])

  const handleSubmit = async () => {
    if (pin.length !== LEN) { setError('Enter your 5-digit student ID'); return }
    setLoading(true); setError('')
    const err = await onSubmit(pin)
    if (err) { setError(err); setPin('') }
    setLoading(false)
    focusInput()
  }

  const press = (d: string) => { setError(''); setPin((p) => (p.length < LEN ? p + d : p)); focusInput() }
  const back = () => { setPin((p) => p.slice(0, -1)); focusInput() }
  const clear = () => { setPin(''); focusInput() }

  const key = 'frost-key h-16 rounded-[20px] text-[26px] font-semibold text-ink transition active:scale-95 disabled:opacity-50'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-[rgba(30,27,75,.3)] p-4 backdrop-blur-md sm:items-center"
      style={viewportBox}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="pin-title"
        className="frost-sheet flex w-full max-w-[440px] flex-col items-center gap-5 rounded-[32px] px-7 pb-7 pt-8 sm:px-9">
        <span className="grid h-16 w-16 place-items-center rounded-[20px] bg-gradient-to-br from-[#c7d2fe] to-[#818cf8] shadow-[0_10px_22px_-10px_rgba(79,70,229,.7),inset_0_1px_0_rgba(255,255,255,.6)]">
          <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
        </span>
        <div className="text-center">
          <h2 id="pin-title" className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">{title}</h2>
          <p className="mt-1 text-[15px] text-muted">Enter your 5-digit student ID</p>
        </div>

        {/* Hidden input: captures hardware-keyboard typing, Enter and Escape. */}
        <input ref={inputRef} type="password" inputMode="none" autoComplete="off" maxLength={LEN}
          aria-label="Student ID" value={pin}
          onChange={(e) => { setError(''); setPin(e.target.value.replace(/\D/g, '').slice(0, LEN)) }}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); if (e.key === 'Escape') onClose() }}
          className="fixed left-0 top-0 h-px w-px opacity-0" />

        <div aria-hidden="true" className="flex gap-3.5">
          {Array.from({ length: LEN }, (_, i) => (
            <span key={i} className={`h-[18px] w-[18px] rounded-full transition ${i < pin.length ? 'bg-brand shadow-[0_0_0_5px_rgba(91,75,230,.18)]' : 'border-2 border-[#a5b4fc] bg-white/80'}`} />
          ))}
        </div>
        <p role="alert" className="-my-2 min-h-[20px] text-center text-sm font-semibold text-red-600">{error}</p>

        <div className="grid w-full grid-cols-3 gap-3">
          {KEYS.map((d) => <button key={d} type="button" onClick={() => press(d)} disabled={loading} className={key}>{d}</button>)}
          <button type="button" onClick={clear} disabled={loading} className={`${key} text-[15px] text-muted`}>Clear</button>
          <button type="button" onClick={() => press('0')} disabled={loading} className={key}>0</button>
          <button type="button" onClick={back} disabled={loading} aria-label="Delete digit" className={`${key} grid place-items-center`}>
            <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#4c4f78" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 5H9l-7 7 7 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1Z" /><path d="m17 9-6 6M11 9l6 6" /></svg>
          </button>
        </div>

        <div className="grid w-full grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="h-14 rounded-[18px] border border-white/95 bg-white/55 text-[17px] font-semibold text-brand-ink transition hover:bg-white/75">Cancel</button>
          <button type="button" onClick={handleSubmit} disabled={loading || pin.length !== LEN}
            className="h-14 rounded-[18px] bg-brand text-[17px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_16px_32px_-14px_rgba(91,75,230,.75)] transition hover:brightness-105 disabled:opacity-40">
            {loading ? 'Checking…' : submitLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
