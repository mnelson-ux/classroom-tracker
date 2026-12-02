'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Rail from '@/components/Rail'
import StudentManager from '@/components/admin/StudentManager'
import TeacherManager from '@/components/admin/TeacherManager'
import RoomManager from '@/components/admin/RoomManager'
import SettingsManager from '@/components/admin/SettingsManager'
import HistoryView from '@/components/admin/HistoryView'
import ProtectedTimeManager from '@/components/admin/ProtectedTimeManager'
import KeepApartManager from '@/components/admin/KeepApartManager'
import AuditLog from '@/components/admin/AuditLog'
import { SCHOOLS } from '@/lib/schools'
import type { AuthState, Student, Teacher, Room } from '@/lib/types'
import { registerNames } from '@/lib/names'

type Tab = 'students' | 'teachers' | 'rooms' | 'settings' | 'protected' | 'keepapart' | 'history' | 'audit'

export default function AdminPage() {
  const [auth, setAuth] = useState<AuthState | null>(null)
  const [checking, setChecking] = useState(true)
  const [tab, setTab] = useState<Tab>('students')
  const [school, setSchool] = useState('hs')
  const [students, setStudents] = useState<Student[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [rooms, setRooms] = useState<Room[]>([])
  const [settings, setSettings] = useState<any[]>([])
  const [loadError, setLoadError] = useState('')
  const [autoResetNotice, setAutoResetNotice] = useState('')

  useEffect(() => {
    try {
      const stored = localStorage.getItem('auth')
      if (stored) {
        const parsed: AuthState = JSON.parse(stored)
        if (parsed.userType === 'admin' && parsed.token) {
          setAuth(parsed)
          setChecking(false)
          return
        }
      }
    } catch {}
    window.location.href = '/'
  }, [])

  // On load, run the automatic year-end reset for any school where it's due.
  useEffect(() => {
    if (!auth?.token) return
    ;(async () => {
      const notices: string[] = []
      for (const sc of ['hs', 'ms']) {
        try {
          const res = await fetch('/api/admin/reset', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
            body: JSON.stringify({ action: 'auto_check', school: sc }),
          })
          const d = await res.json()
          if (d.triggered) notices.push(`${sc === 'hs' ? 'High School' : 'Middle School'}: ${d.message}`)
        } catch {}
      }
      if (notices.length) { setAutoResetNotice(notices.join(' ')); loadAll() }
    })()
  }, [auth]) // eslint-disable-line

  const loadAll = async () => {
    if (!auth?.token) return
    const h = { Authorization: `Bearer ${auth.token}` }
    const q = `school=${school}&ts=${Date.now()}`
    const [sRes, tRes, rRes, stRes] = await Promise.all([
      fetch(`/api/admin/students?${q}`, { headers: h, cache: 'no-store' }),
      fetch(`/api/admin/teachers?${q}`, { headers: h, cache: 'no-store' }),
      fetch(`/api/admin/rooms?${q}`, { headers: h, cache: 'no-store' }),
      fetch(`/api/admin/settings?${q}`, { headers: h, cache: 'no-store' }),
    ])

    if (sRes.status === 401) {
      localStorage.removeItem('auth')
      window.location.href = '/'
      return
    }

    const [s, t, r, st] = await Promise.all([sRes.json(), tRes.json(), rRes.json(), stRes.json()])
    if (Array.isArray(s)) registerNames(s.map((x: { name: string }) => x.name))
    setStudents(s)
    setTeachers(t)
    setRooms(r)
    setSettings(st)
  }

  useEffect(() => {
    if (auth) loadAll()
  }, [auth, school]) // eslint-disable-line

  const handleLogout = async () => {
    if (auth?.token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.token}` },
      })
    }
    localStorage.removeItem('auth')
    window.location.href = '/'
  }

  if (checking || !auth) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-[#5b4be6]" />
      </div>
    )
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'students', label: 'Students' },
    { id: 'teachers', label: 'Teachers' },
    { id: 'rooms', label: 'Rooms' },
    { id: 'settings', label: 'Settings' },
    { id: 'protected', label: 'Protected Time' },
    { id: 'keepapart', label: 'Keep Apart' },
    { id: 'history', label: 'History' },
    { id: 'audit', label: 'Audit Log' },
  ]

  const I = (children: ReactNode) => (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
  )
  const tabIcons: Record<Tab, ReactNode> = {
    students: I(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /></>),
    teachers: I(<><path d="M20 21v-2a4 4 0 0 0-3-3.87M4 21v-2a4 4 0 0 1 3-3.87" /><circle cx="12" cy="7" r="4" /></>),
    rooms: I(<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />),
    settings: I(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82 2 2 0 1 1-2.83 2.83 1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51 2 2 0 0 1-4 0 1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33 2 2 0 1 1-2.83-2.83 1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1 2 2 0 0 1 0-4 1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82 2 2 0 1 1 2.83-2.83 1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51 2 2 0 0 1 4 0 1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33 2 2 0 1 1 2.83 2.83 1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1 2 2 0 0 1 0 4 1.65 1.65 0 0 0-1.51 1Z" /></>),
    protected: I(<><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>),
    keepapart: I(<path d="m5 5 14 14M19 5 5 19" />),
    history: I(<><path d="M3 3v5h5" /><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" /><path d="M12 7v5l4 2" /></>),
    audit: I(<><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>),
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Rail
        activeKey={tab}
        logoHref={`/${school}`}
        title="Smart Hall Pass"
        subtitle="Admin Panel"
        items={[
          // Same "Board" entry the Reports rail leads with, back to the main dashboard.
          { key: 'board', label: 'Board', href: `/${school}`, icon: I(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>) },
          ...tabs.map((t) => ({ key: t.id, label: t.label, icon: tabIcons[t.id], onClick: () => setTab(t.id) })),
        ]}
        bottom={[
          { key: 'logout', label: 'Log Out', onClick: handleLogout, icon: I(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>) },
        ]}
      />

      <main className="flex-1">
        {autoResetNotice && (
          <div className="bg-amber-100 px-6 py-3 text-center text-sm font-semibold text-amber-800">
            ⏰ Automatic year-end reset ran — {autoResetNotice}
            <button onClick={() => setAutoResetNotice('')} className="ml-3 underline">dismiss</button>
          </div>
        )}
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink">Admin Panel</h1>
              <p className="text-sm text-muted">Logged in as {auth.userName}</p>
            </div>
            <div className="inline-flex gap-1 rounded-xl border border-hairline bg-white p-1 shadow-card">
              {SCHOOLS.map((s) => (
                <button key={s.id} onClick={() => setSchool(s.id)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${school === s.id ? 'bg-brand text-white shadow-[0_8px_18px_-6px_rgba(91,75,230,.7)]' : 'text-muted hover:text-ink'}`}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div key={tab} className="view-anim">
            {tab === 'students' && (
              <StudentManager students={students} token={auth.token!} school={school} onRefresh={loadAll} />
            )}
            {tab === 'teachers' && (
              <TeacherManager teachers={teachers} rooms={rooms} token={auth.token!} school={school} onRefresh={loadAll} />
            )}
            {tab === 'rooms' && (
              <RoomManager rooms={rooms} token={auth.token!} school={school} onRefresh={loadAll} />
            )}
            {tab === 'settings' && (
              <SettingsManager settings={settings} token={auth.token!} school={school} onRefresh={loadAll} />
            )}
            {tab === 'protected' && (
              <ProtectedTimeManager token={auth.token!} school={school} />
            )}
            {tab === 'keepapart' && (
              <KeepApartManager students={students} token={auth.token!} school={school} />
            )}
            {tab === 'history' && (
              <HistoryView token={auth.token!} students={students} school={school} />
            )}
            {tab === 'audit' && (
              <AuditLog token={auth.token!} />
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
