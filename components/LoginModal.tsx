'use client'

import { useState } from 'react'
import type { AuthState } from '@/lib/types'

interface Props {
  onSuccess: (auth: AuthState) => void
  onClose: () => void
}

const inputCls = 'frost-field w-full rounded-2xl px-[18px] py-3.5 text-base font-medium text-ink placeholder:text-muted focus:outline-none focus:ring-[2.5px] focus:ring-[#5b4be6]'
const labelCls = 'mb-2 block text-[13px] font-bold uppercase tracking-wide text-gray-600'

// Frosted staff sign-in sheet, styled to match the student PIN keypad.
export default function LoginModal({ onSuccess, onClose }: Props) {
  const [tab, setTab] = useState<'teacher' | 'admin'>('teacher')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async () => {
    if (!username || !password) { setError('Enter username and password'); return }
    setLoading(true); setError('')
    const res = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, userType: tab }),
    })
    const data = await res.json()
    if (!res.ok) { setError(data.error ?? 'Login failed'); setLoading(false); return }
    const auth: AuthState = { isAuthenticated: true, userType: data.userType, userId: data.userId ?? null, userName: data.userName, token: data.token }
    localStorage.setItem('auth', JSON.stringify(auth))
    onSuccess(auth)
    // Teachers and admins both land on the dashboard board; admins reach the
    // management console from the "Admin Panel" icon in the sidebar.
    onClose()
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(30,27,75,.3)] p-4 backdrop-blur-md sm:items-center"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
      <form role="dialog" aria-modal="true" aria-labelledby="login-title"
        onSubmit={(e) => { e.preventDefault(); handleLogin() }}
        className="frost-sheet flex w-full max-w-[440px] flex-col gap-5 rounded-[32px] px-7 pb-7 pt-8 sm:px-9">
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-[20px] bg-gradient-to-br from-[#c7d2fe] to-[#818cf8] shadow-[0_10px_22px_-10px_rgba(79,70,229,.7),inset_0_1px_0_rgba(255,255,255,.6)]">
            <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#1e1b4b" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </span>
          <div>
            <h2 id="login-title" className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">Staff Login</h2>
            <p className="mt-1 text-[15px] text-muted">Sign in to manage passes</p>
          </div>
        </div>

        <div role="tablist" aria-label="Account type" className="frost-field flex rounded-2xl p-1">
          {(['teacher', 'admin'] as const).map(t => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`flex-1 rounded-xl py-2.5 text-[15px] font-semibold capitalize transition ${tab === t ? 'bg-white text-brand-ink shadow-[0_4px_12px_-6px_rgba(50,36,110,.45)]' : 'text-muted hover:text-ink'}`}>
              {t}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="login-user" className={labelCls}>Username</label>
          <input id="login-user" type="text" value={username} autoFocus
            onChange={e => { setError(''); setUsername(e.target.value) }} autoComplete="username" className={inputCls} />
        </div>

        <div>
          <label htmlFor="login-pass" className={labelCls}>Password</label>
          <input id="login-pass" type="password" value={password}
            onChange={e => { setError(''); setPassword(e.target.value) }} autoComplete="current-password" className={inputCls} />
        </div>

        <p role="alert" className="-my-2 min-h-[20px] text-center text-sm font-semibold text-red-600">{error}</p>

        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onClose} className="h-14 rounded-[18px] border border-white/95 bg-white/55 text-[17px] font-semibold text-brand-ink transition hover:bg-white/75">Cancel</button>
          <button type="submit" disabled={loading}
            className="h-14 rounded-[18px] bg-brand text-[17px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_16px_32px_-14px_rgba(91,75,230,.75)] transition hover:brightness-105 disabled:opacity-40">
            {loading ? 'Logging in…' : 'Log In'}
          </button>
        </div>
      </form>
    </div>
  )
}
