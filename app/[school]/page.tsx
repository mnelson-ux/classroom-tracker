'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { isSchool, schoolLabel } from '@/lib/schools'
import CheckoutPanel from '@/components/CheckoutPanel'
import CheckedOutList from '@/components/CheckedOutList'
import GreenScreen from '@/components/GreenScreen'
import LoginModal from '@/components/LoginModal'
import TeacherTools from '@/components/TeacherTools'
import MyPassModal from '@/components/MyPassModal'
import { primeAudio } from '@/lib/passAudio'
import type { Student, Teacher, Checkout, Settings, AuthState } from '@/lib/types'

function useClock() {
  const [time, setTime] = useState('')
  useEffect(() => {
    const tick = () => setTime(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return time
}

export default function SchoolHomePage() {
  const params = useParams()
  const school = String(params.school ?? '')

  const [students, setStudents] = useState<Student[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [activeCheckouts, setActiveCheckouts] = useState<Checkout[]>([])
  const [settings, setSettings] = useState<Settings>({})
  const [loading, setLoading] = useState(true)
  const [showLogin, setShowLogin] = useState(false)
  const [showMyPass, setShowMyPass] = useState(false)
  const [auth, setAuth] = useState<AuthState | null>(null)
  const [greenScreen, setGreenScreen] = useState<{ checkout: Checkout; student: Student } | null>(null)

  const clock = useClock()

  const loadData = useCallback(async () => {
    if (!isSchool(school)) { setLoading(false); return }
    try {
      const q = `school=${school}&ts=${Date.now()}`
      const [sRes, tRes, cRes, stRes] = await Promise.all([
        fetch(`/api/students?${q}`, { cache: 'no-store' }),
        fetch(`/api/teachers?${q}`, { cache: 'no-store' }),
        fetch(`/api/checkouts?${q}`, { cache: 'no-store' }),
        fetch(`/api/settings?${q}`, { cache: 'no-store' }),
      ])
      const [s, t, c, st] = await Promise.all([
        sRes.json().catch(() => []), tRes.json().catch(() => []),
        cRes.json().catch(() => []), stRes.json().catch(() => ({})),
      ])
      if (Array.isArray(s)) setStudents(s)
      if (Array.isArray(t)) setTeachers(t)
      if (Array.isArray(c)) setActiveCheckouts(c)
      if (st && typeof st === 'object' && !st.error) setSettings(st)
    } catch {}
    finally { setLoading(false) }
  }, [school])

  // Unlock audio on the first tap of the session so the overtime tone can play later.
  useEffect(() => {
    const h = () => primeAudio()
    window.addEventListener('pointerdown', h)
    window.addEventListener('keydown', h)
    return () => { window.removeEventListener('pointerdown', h); window.removeEventListener('keydown', h) }
  }, [])

  useEffect(() => {
    if (!isSchool(school)) return
    loadData()
    try { const stored = localStorage.getItem('auth'); if (stored) setAuth(JSON.parse(stored)) } catch {}
    const handleVisibility = () => { if (document.visibilityState === 'visible') loadData() }
    document.addEventListener('visibilitychange', handleVisibility)
    const pollInterval = setInterval(loadData, 30000)
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
    if (url.includes('placeholder')) return
    const channel = supabase.channel(`checkouts-realtime-${school}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'checkouts' }, () => {
        fetch(`/api/checkouts?school=${school}&t=${Date.now()}`, { cache: 'no-store' }).then(r => r.json()).then(d => { if (Array.isArray(d)) setActiveCheckouts(d) }).catch(() => {})
      })
      .subscribe()
    return () => { supabase.removeChannel(channel); document.removeEventListener('visibilitychange', handleVisibility); clearInterval(pollInterval) }
  }, [loadData, school])

  const handleLogout = async () => {
    if (auth?.token) await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${auth.token}` } })
    localStorage.removeItem('auth')
    setAuth(null)
  }

  if (!isSchool(school)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 p-6 text-center">
        <p className="text-xl font-bold text-gray-900">School not found</p>
        <p className="text-gray-500">Use <span className="font-mono">/hs</span> for High School or <span className="font-mono">/ms</span> for Middle School.</p>
        <a href="/" className="rounded-xl bg-brand px-6 py-3 font-semibold text-white transition hover:brightness-105">Go to Home</a>
      </div>
    )
  }

  // Logged-in staff (teacher or admin) get the Staff/Teacher Tools instead of the student kiosk.
  if (auth?.isAuthenticated && auth.token && (auth.userType === 'teacher' || auth.userType === 'admin')) {
    return <TeacherTools token={auth.token} onLogout={handleLogout} initialSchool={school} />
  }

  const pageTitle = settings.page_title ?? 'Smart Hall Pass'
  const teacherForGreenScreen = greenScreen ? teachers.find(t => t.id === greenScreen.checkout.teacher_id) : undefined

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-[#5b4be6]" />
      </div>
    )
  }

  return (
    <>
      {greenScreen && (
        <GreenScreen checkout={greenScreen.checkout} student={greenScreen.student}
          teacher={teacherForGreenScreen} onCheckedIn={() => setGreenScreen(null)}
          alertMinutes={parseInt(settings.overtime_alert_minutes ?? '15')} />
      )}

      {/* Header — modern branded bar with the Wildcats mark */}
      <header className="sticky top-0 z-20 border-b border-black/5 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-black/5">
              <img src="/logo.png" alt="Wildcats" className="h-14 w-14 object-contain" />
            </span>
            <div>
              <h1 className="text-[26px] font-extrabold leading-none tracking-tight text-ink">{pageTitle}</h1>
              <p className="mt-2 flex items-center gap-2 text-sm font-medium text-muted">
                <span className="font-semibold text-brand-ink">{schoolLabel(school)}</span>
                <span className="h-1 w-1 rounded-full bg-faint" />
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[var(--good)]" /><span className="tabular-nums">{clock}</span></span>
              </p>
            </div>
          </div>
          {auth?.isAuthenticated ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-sm text-muted sm:block">{auth.userName}</span>
              <a href={`/reports?school=${school}`} className="rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-ink transition hover:brightness-95">Reports</a>
              {auth.userType === 'admin' && (
                <a href="/admin" className="rounded-full bg-brand-soft px-4 py-2 text-sm font-semibold text-brand-ink transition hover:brightness-95">Admin Panel</a>
              )}
              <button onClick={handleLogout} className="rounded-full border border-hairline px-4 py-2 text-sm font-semibold text-muted transition hover:bg-gray-50">Log Out</button>
            </div>
          ) : (
            <button onClick={() => setShowLogin(true)} className="rounded-full border border-hairline px-4 py-2 text-sm font-semibold text-muted transition hover:bg-gray-50">Staff Login</button>
          )}
        </div>
        <div className="h-1 w-full bg-gradient-to-r from-[#5b4be6] via-[#7c6cff] to-[#f5b800]" />
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mx-auto mb-6 max-w-2xl">
          <CheckoutPanel students={students} teachers={teachers}
            activeCheckouts={activeCheckouts} onCheckoutSuccess={(co, st) => setGreenScreen({ checkout: co, student: st })} />
        </div>

        {!auth?.isAuthenticated && (
          <button onClick={() => setShowMyPass(true)}
            className="glass-panel mb-8 flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-bold text-brand-ink transition hover:-translate-y-0.5">
            🎫 Already have a pass? Tap to show it
          </button>
        )}

        {auth?.isAuthenticated && (auth.userType === 'teacher' || auth.userType === 'admin') && (
          <div className="shp-card p-6">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">Currently Out</h2>
              <span className="rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-ink">
                {activeCheckouts.length} student{activeCheckouts.length !== 1 ? 's' : ''}
              </span>
            </div>
            <CheckedOutList checkouts={activeCheckouts} />
          </div>
        )}
      </main>

      {showMyPass && (
        <MyPassModal
          students={students}
          onFound={(co, st) => { setGreenScreen({ checkout: co, student: st }); setShowMyPass(false) }}
          onClose={() => setShowMyPass(false)}
        />
      )}

      {showLogin && (
        <LoginModal onSuccess={(a) => { setAuth(a); setShowLogin(false) }} onClose={() => setShowLogin(false)} />
      )}
    </>
  )
}
