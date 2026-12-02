'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { nameMatches } from '@/lib/search'
import { SCHOOLS, schoolLabel } from '@/lib/schools'
import Rail from '@/components/Rail'
import CheckoutPanel from '@/components/CheckoutPanel'
import QueuePanel from '@/components/QueuePanel'
import NursePass from '@/components/NursePass'
import { toast } from '@/components/Toast'
import { DashboardSkeleton } from '@/components/Skeleton'
import type { Command } from '@/components/CommandPalette'
import type { Student, Teacher, Checkout, QueueEntry } from '@/lib/types'

type View = 'home' | 'today' | 'issue' | 'excuse' | 'feedback'

function mins(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
}

const svg = (children: React.ReactNode) => (
  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
)
const icons = {
  grad: svg(<><path d="M22 10 12 5 2 10l10 5 10-5Z" /><path d="M6 12v5c3 2.5 9 2.5 12 0v-5" /></>),
  board: svg(<><rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" /></>),
  ticket: svg(<><path d="M2 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 0 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M13 5v14" /></>),
  edit: svg(<><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z" /></>),
  message: svg(<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />),
  chart: svg(<><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></>),
  settings: svg(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></>),
  logout: svg(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>),
  key: svg(<><circle cx="7.5" cy="15.5" r="4.5" /><path d="m10.5 12.5 8-8" /><path d="m17 4 3 3" /><path d="m14 7 3 3" /></>),
  today: svg(<><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>),
}

export default function TeacherTools({ token, onLogout, initialSchool }: { token: string; onLogout: () => void; initialSchool?: string }) {
  const [ready, setReady] = useState(false)
  const [me, setMe] = useState<{ isAdmin: boolean; teacherId: string | null; name: string; school: string | null } | null>(null)
  const [view, setView] = useState<View>('home')
  const [adminSchool, setAdminSchool] = useState(initialSchool ?? 'hs')

  const [students, setStudents] = useState<Student[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [active, setActive] = useState<Checkout[]>([])
  const [queueBySchool, setQueueBySchool] = useState<Record<string, QueueEntry[]>>({})
  const [nurseBySchool, setNurseBySchool] = useState<Record<string, { out: number; waiting: number; oldest?: string | null }>>({})
  const [nursePass, setNursePass] = useState<{ token: string; school: string; name: string } | null>(null)
  const [todayList, setTodayList] = useState<Checkout[]>([])
  const [daily, setDaily] = useState<{ date: string; trips: number }[]>([])
  const [boardLoaded, setBoardLoaded] = useState(false)
  const [, setTick] = useState(0)

  const [search, setSearch] = useState('')
  const [studentId, setStudentId] = useState('')
  const [dest, setDest] = useState<{ mode: 'location' | 'teacher' | 'custom' | 'nurse'; location?: string; teacherId?: string; reason?: string }>({ mode: 'location', location: 'Bathroom' })
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)

  const [exStudentId, setExStudentId] = useState('')
  const [exKind, setExKind] = useState<'late' | 'kept'>('late')
  const [exReason, setExReason] = useState('')
  const [exMsg, setExMsg] = useState<{ text: string; ok: boolean } | null>(null)

  const [fbType, setFbType] = useState<'issue' | 'request'>('issue')
  const [fbMessage, setFbMessage] = useState('')
  const [fbMsg, setFbMsg] = useState<{ text: string; ok: boolean } | null>(null)

  // Admins and "both-school" teachers can pick a school; others are pinned to their own.
  const canSwitch = !!me && (me.isAdmin || me.school === 'both')
  const school = me ? (canSwitch ? adminSchool : (me.school ?? '')) : ''
  const authHeaders = useMemo(() => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }), [token])

  const loadBoard = useCallback(async (sc: string) => {
    const admin = !!me?.isAdmin
    const [sRes, tRes, cRes] = await Promise.all([
      fetch(`/api/students?school=${sc}&ts=${Date.now()}`, { cache: 'no-store' }),
      fetch(`/api/teachers?school=${sc}&ts=${Date.now()}`, { cache: 'no-store' }),
      // Admins see the whole district on the board; teachers see their own school.
      fetch(admin ? `/api/checkouts?ts=${Date.now()}` : `/api/checkouts?school=${sc}&ts=${Date.now()}`, { cache: 'no-store' }),
    ])
    const [s, t, c] = await Promise.all([sRes.json(), tRes.json(), cRes.json()])
    if (Array.isArray(s)) setStudents(s)
    if (Array.isArray(t)) setTeachers(t)
    if (Array.isArray(c)) setActive(c)
    setBoardLoaded(true)

    // Trips per day, last 14 days — feeds the dashboard sparkline.
    fetch(admin ? `/api/stats/daily?ts=${Date.now()}` : `/api/stats/daily?school=${sc}&ts=${Date.now()}`, { headers: authHeaders, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && Array.isArray(d.days)) setDaily(d.days) }).catch(() => {})

    // Today's checkouts (most recent first) — whole district for admins.
    fetch(admin ? `/api/today?ts=${Date.now()}` : `/api/today?school=${sc}&ts=${Date.now()}`, { headers: authHeaders, cache: 'no-store' })
      .then((r) => r.json()).then((d) => { if (Array.isArray(d)) setTodayList(d) }).catch(() => {})

    // Waiting line + anonymous nurse counts — both schools for an admin, just this one otherwise.
    const schools = admin ? SCHOOLS.map((x) => x.id) : [sc]
    const [qResults, nResults] = await Promise.all([
      Promise.all(schools.map((x) => fetch(`/api/queue?school=${x}&ts=${Date.now()}`, { headers: authHeaders, cache: 'no-store' }).then((r) => r.json()).catch(() => []))),
      Promise.all(schools.map((x) => fetch(`/api/nurse?school=${x}&ts=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null))),
    ])
    const qmap: Record<string, QueueEntry[]> = {}
    const nmap: Record<string, { out: number; waiting: number; oldest?: string | null }> = {}
    schools.forEach((x, i) => {
      qmap[x] = Array.isArray(qResults[i]) ? qResults[i] : []
      const d = nResults[i]; if (d && typeof d.out === 'number') nmap[x] = { out: d.out, waiting: d.waiting ?? 0, oldest: d.oldest ?? null }
    })
    setQueueBySchool(qmap); setNurseBySchool(nmap)
  }, [authHeaders, me])

  const sendToNurse = async () => {
    setMsg(null)
    const name = students.find((s) => s.id === studentId)?.name
    const res = await fetch('/api/nurse', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'go', school }) })
    const data = await res.json()
    if (!res.ok) { setMsg({ text: data.error ?? 'Could not create the pass', ok: false }); return }
    if (data.state === 'out') { setNursePass({ token: data.token, school, name: name?.trim() || 'Student' }); setStudentId(''); setSearch(''); loadBoard(school); toast('Nurse pass created') }
    else setMsg({ text: `The nurse is at capacity right now (${data.waiting ?? 0} waiting). Please try again shortly.`, ok: false })
  }


  const leaveQueue = async (id: string) => {
    const r = await fetch(`/api/queue?id=${id}`, { method: 'DELETE' })
    if (r.ok) toast('Removed from the waiting line'); else toast.error('Could not remove from the line')
    loadBoard(school)
  }

  // Staff-clear one anonymous nurse visit (e.g. a student who left without checking in).
  const adjustTime = async (id: string, currentMin: number) => {
    const input = window.prompt('How many minutes was this student actually out?', String(currentMin))
    if (input === null) return
    const m = parseInt(input, 10)
    if (!Number.isFinite(m) || m < 0 || m > 600) { window.alert('Enter a number of minutes (0–600).'); return }
    const res = await fetch('/api/teacher/adjust-time', { method: 'POST', headers: authHeaders, body: JSON.stringify({ checkoutId: id, minutes: m }) })
    if (!res.ok) { const d = await res.json().catch(() => ({})); toast.error(d.error ?? 'Could not update the time'); return }
    toast(`Time updated to ${m} min`)
    loadBoard(school)
  }

  const clearNurse = async (sc: string) => {
    const r = await fetch('/api/nurse', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'clear_all', school: sc }) })
    if (r.ok) toast('Nurse visits cleared'); else toast.error('Could not clear nurse visits')
    loadBoard(school)
  }
  const checkInNurse = async (sc: string) => {
    const r = await fetch('/api/nurse', { method: 'POST', headers: authHeaders, body: JSON.stringify({ action: 'checkin_one', school: sc }) })
    if (r.ok) toast('Cleared one nurse visit'); else toast.error('Could not clear the visit')
    loadBoard(school)
  }

  useEffect(() => {
    ;(async () => {
      const r = await fetch('/api/teacher/me', { headers: authHeaders, cache: 'no-store' })
      if (r.status === 401) { onLogout(); return } // session expired — sign out cleanly
      if (!r.ok) { setReady(true); return }
      setMe(await r.json())
      setReady(true)
    })()
  }, [authHeaders])

  // Load the board whenever the effective school changes (teacher's own, or admin's pick).
  useEffect(() => { if (school) loadBoard(school) }, [school, loadBoard])

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 1000)
    const poll = setInterval(() => { if (school) loadBoard(school) }, 20000)
    return () => { clearInterval(id); clearInterval(poll) }
  }, [school, loadBoard])

  const filteredStudents = useMemo(() => {
    const q = search.trim()
    return students.filter((s) => !q || nameMatches(s.name, q))
  }, [students, search])

  const selNameFor = (id: string) => students.find((s) => s.id === id)?.name

  // ⌘K palette: quick actions + every student (→ Issue Pass, pre-selected).
  const paletteCommands = useMemo<Command[]>(() => [
    { id: 'act-issue', label: 'Issue a pass', group: 'Actions', keywords: 'new pass hall', run: () => setView('issue') },
    { id: 'act-excuse', label: 'Excuse a student', group: 'Actions', keywords: 'late kept', run: () => setView('excuse') },
    ...students.map((st) => ({
      id: `stu-${st.id}`, label: st.name, group: 'Students', hint: 'Issue pass →',
      run: () => { setStudentId(st.id); setSearch(''); setMsg(null); setView('issue') },
    })),
  ], [students])

  const issuePass = async () => {
    if (!studentId) { setMsg({ text: 'Choose a student first', ok: false }); return }
    let location = ''
    let destinationTeacherId: string | undefined
    let reason: string | undefined
    if (dest.mode === 'location') location = dest.location ?? 'Bathroom'
    else if (dest.mode === 'teacher') {
      if (!dest.teacherId) { setMsg({ text: 'Pick a teacher', ok: false }); return }
      destinationTeacherId = dest.teacherId
      location = teachers.find((t) => t.id === dest.teacherId)?.name ?? 'Another class'
    } else {
      if (!dest.reason?.trim()) { setMsg({ text: 'Enter a reason', ok: false }); return }
      reason = dest.reason.trim(); location = dest.reason.trim()
    }
    const res = await fetch('/api/teacher/pass', { method: 'POST', headers: authHeaders, body: JSON.stringify({ studentId, location, destinationTeacherId, reason }) })
    const data = await res.json()
    if (!res.ok) { setMsg({ text: data.error ?? 'Failed', ok: false }); return }
    toast(`Pass issued${selNameFor(studentId) ? ` to ${selNameFor(studentId)}` : ''} · ${location}`)
    setMsg(null); setStudentId(''); setSearch(''); loadBoard(school)
  }

  const logExcuse = async () => {
    if (!exStudentId) { setExMsg({ text: 'Choose a student first', ok: false }); return }
    const res = await fetch('/api/teacher/excuse', { method: 'POST', headers: authHeaders, body: JSON.stringify({ studentId: exStudentId, kind: exKind, reason: exReason.trim() }) })
    const data = await res.json()
    if (!res.ok) { setExMsg({ text: data.error ?? 'Failed', ok: false }); return }
    toast('Excuse pass issued — the student can show it from “Show My Pass”')
    setExMsg(null); setExStudentId(''); setExReason(''); loadBoard(school)
  }

  const closePass = async (checkoutId: string, confirmArrival: boolean) => {
    const r = await fetch('/api/teacher/pass', { method: 'PATCH', headers: authHeaders, body: JSON.stringify({ checkoutId, confirmArrival }) })
    if (r.ok) toast(confirmArrival ? 'Arrival confirmed' : 'Checked in'); else toast.error('Could not update the pass')
    loadBoard(school)
  }

  const submitFeedback = async () => {
    if (!fbMessage.trim()) { setFbMsg({ text: 'Please enter a message', ok: false }); return }
    const res = await fetch('/api/teacher/feedback', { method: 'POST', headers: authHeaders, body: JSON.stringify({ type: fbType, message: fbMessage }) })
    const data = await res.json()
    if (!res.ok) { setFbMsg({ text: data.error ?? 'Failed to send', ok: false }); return }
    toast('Sent to admin — thank you!'); setFbMsg(null); setFbMessage('')
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col md:flex-row">
        <div className="hidden md:block md:w-[76px] md:shrink-0" aria-hidden />
        <div aria-hidden className="fixed inset-y-0 left-0 hidden w-[76px] bg-[linear-gradient(180deg,#221e52,#14112f)] md:block" />
        <main className="flex-1 px-4 py-6 md:px-8"><DashboardSkeleton /></main>
      </div>
    )
  }

  const isAdmin = !!me?.isAdmin
  const selName = students.find((s) => s.id === studentId)?.name
  const inputCls = 'w-full rounded-xl border border-hairline bg-white px-4 py-2.5 text-sm text-ink focus:border-[#5b4be6] focus:outline-none focus:ring-2 focus:ring-[#5b4be6]/20'

  // Live metrics for the dashboard hero + stat cards (all from real data).
  const overCount = active.filter((c) => mins(c.check_out_time) >= 10).length
  const doneToday = todayList.filter((c) => !c.is_checked_out && typeof c.duration_minutes === 'number')
  const avgMin = doneToday.length ? Math.round(doneToday.reduce((a, c) => a + (c.duration_minutes || 0), 0) / doneToday.length) : null
  const onTime = doneToday.length ? Math.round((doneToday.filter((c) => (c.duration_minutes || 0) <= 10).length / doneToday.length) * 100) : 100
  const RING = Math.PI * 2 * 50

  const destMeta = (loc: string): string => {
    const k = (loc ?? '').toLowerCase()
    if (k.includes('bath')) return '#f59e0b'
    if (k.includes('office')) return '#22c55e'
    if (k.includes('nurse')) return '#ef4444'
    if (k.includes('couns')) return '#14b8a6'
    return '#5b4be6'
  }
  const initialsOf = (name: string) => {
    const [last, first] = name.split(',').map((x) => x.trim())
    const a = ((first || last || '?')[0]) ?? '?'
    const b = first ? (last?.[0] ?? '') : ''
    return (a + b).toUpperCase()
  }

  const OutRow = (c: Checkout) => {
    const out = mins(c.check_out_time)
    const tone = out >= 10 ? { bg: 'var(--bad-soft)', fg: 'var(--bad)' } : out >= 6 ? { bg: 'var(--warn-soft)', fg: 'var(--warn)' } : { bg: 'var(--good-soft)', fg: 'var(--good)' }
    const nm = (c.student as { name?: string } | undefined)?.name ?? 'Student'
    const te = (c.teacher as { name?: string } | undefined)?.name
    const color = destMeta(c.location)
    const special = c.pass_type === 'teacher_issued' ? 'Teacher pass' : c.pass_type === 'excuse' ? 'Excuse pass' : null
    return (
      <div key={c.id} className="flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition hover:bg-[var(--card-sub)]">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold text-white shadow-[0_3px_8px_-2px_rgba(0,0,0,.25)]" style={{ background: color }}>{initialsOf(nm)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{nm}</p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted">
            <span className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white" style={{ background: color }}>{c.location}</span>
            {te ? <span className="truncate">{te}</span> : null}
            {special ? <span className="font-semibold text-blue-500">· {special}</span> : null}
          </p>
        </div>
        <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums" style={{ background: tone.bg, color: tone.fg }}>{out}m</span>
        {c.destination_teacher_id ? (
          <button onClick={() => closePass(c.id, true)} className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700">Confirm</button>
        ) : (
          <button onClick={() => closePass(c.id, false)} className="shrink-0 rounded-lg border border-hairline bg-white px-3 py-1.5 text-xs font-semibold text-brand-ink transition hover:bg-brand-soft">Check in</button>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Rail
        activeKey={view}
        title={isAdmin ? 'Staff Tools' : 'Teacher Tools'}
        subtitle={me?.name ?? undefined}
        commands={paletteCommands}
        items={[
          { key: 'home', label: 'Check Out & Board', icon: icons.board, onClick: () => setView('home') },
          { key: 'today', label: "Today's List", icon: icons.today, onClick: () => setView('today') },
          { key: 'issue', label: 'Issue Pass', icon: icons.ticket, onClick: () => setView('issue') },
          { key: 'excuse', label: 'Excuse Student', icon: icons.edit, onClick: () => setView('excuse') },
          { key: 'feedback', label: 'Report / Request', icon: icons.message, onClick: () => setView('feedback') },
        ]}
        bottom={[
          { key: 'reports', label: 'Reports', href: `/reports?school=${school}`, icon: icons.chart },
          ...(isAdmin ? [{ key: 'admin', label: 'Admin Panel', href: '/admin', icon: icons.settings }] : []),
          { key: 'logout', label: 'Log Out', onClick: onLogout, icon: icons.logout },
        ]}
      />

      <main className="flex-1 px-4 py-6 md:px-8">
        <div className="mx-auto max-w-4xl">
          {canSwitch && (
            <div className="mb-6 inline-flex gap-1 rounded-xl border border-hairline bg-white p-1 shadow-card">
              {SCHOOLS.map((s) => (
                <button key={s.id} onClick={() => setAdminSchool(s.id)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${adminSchool === s.id ? 'bg-brand text-white shadow-[0_8px_18px_-6px_rgba(91,75,230,.7)]' : 'text-muted hover:text-ink'}`}>
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <div key={view} className="view-anim">
          {view === 'home' && !boardLoaded && <DashboardSkeleton />}
          {view === 'home' && boardLoaded && (
            <>
              {/* Hero banner */}
              <section className="shp-card co-wash mb-5 overflow-hidden p-6">
                <div className="flex flex-wrap items-center gap-6">
                  <div className="min-w-[240px] flex-1">
                    <span className="inline-flex items-center gap-2 rounded-full bg-[var(--good-soft)] px-3 py-1 text-xs font-semibold text-[var(--good)]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--good)]" />{overCount > 0 ? `${overCount} over limit` : 'All under limit'}
                    </span>
                    <h2 className="mt-3 text-[26px] font-bold leading-tight tracking-tight text-ink">
                      {active.length === 0 ? (<>The halls are <span className="text-brand">quiet</span> right now.</>) : (<><span className="text-brand">{active.length}</span> {active.length === 1 ? 'student is' : 'students are'} out right now.</>)}
                    </h2>
                    <p className="mt-2 max-w-[46ch] text-sm text-muted">{todayList.length} trip{todayList.length === 1 ? '' : 's'} logged today{avgMin != null ? ` · avg ${avgMin}m` : ''}. Issue a pass, or review today&apos;s list.</p>
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <button onClick={() => setView('issue')} className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-[0_10px_22px_-8px_rgba(91,75,230,.7)] transition hover:brightness-105"><svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>Issue a pass</button>
                      <button onClick={() => setView('today')} className="inline-flex items-center gap-2 rounded-xl border border-hairline bg-white px-4 py-2.5 text-sm font-semibold text-ink transition hover:-translate-y-0.5">Today&apos;s list</button>
                    </div>
                  </div>
                  <div className="grid shrink-0 place-items-center">
                    <div className="relative h-[120px] w-[120px]">
                      <svg width="120" height="120" viewBox="0 0 120 120" className="-rotate-90">
                        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--line)" strokeWidth="12" />
                        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--brand)" strokeWidth="12" strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={RING * (1 - onTime / 100)} style={{ transition: 'stroke-dashoffset .8s ease' }} />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <b className="text-2xl font-bold tabular-nums text-ink">{onTime}%</b>
                        <span className="text-[11px] font-medium text-muted">on-time</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Stat cards */}
              <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div className="shp-card hover-lift flex items-center gap-3 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><path d="M10 17l5-5-5-5M15 12H3" /></svg></span>
                  <div><div className="text-xs font-medium text-muted">Out now</div><div className="text-2xl font-bold tabular-nums text-ink">{active.length}</div></div>
                </div>
                <div className="shp-card hover-lift flex items-center gap-3 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--good-soft)] text-[var(--good)]"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 12h4l3 8 4-16 3 8h4" /></svg></span>
                  <div className="min-w-0 flex-1"><div className="text-xs font-medium text-muted">Trips today</div><div className="text-2xl font-bold tabular-nums text-ink">{todayList.length}</div></div>
                  <Sparkline days={daily} />
                </div>
                <div className="shp-card hover-lift col-span-2 flex items-center gap-3 p-4 sm:col-span-1">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--warn-soft)] text-[var(--warn)]"><svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>
                  <div><div className="text-xs font-medium text-muted">Avg trip</div><div className="text-2xl font-bold tabular-nums text-ink">{avgMin != null ? `${avgMin}m` : '—'}</div></div>
                </div>
              </div>

              {/* On a pass — board */}
              <section className="shp-card p-5">
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-base font-bold text-ink">On a pass <span className="ml-1 font-semibold text-faint">{active.length}</span></h3>
                  <span className="text-xs font-medium text-faint">Updates live</span>
                </div>
                {active.length === 0 ? (
                  <div className="py-10 text-center"><div className="text-3xl text-gray-300">✓</div><p className="mt-2 text-sm text-muted">No students are out right now.</p></div>
                ) : isAdmin ? (
                  <div className="grid gap-5 md:grid-cols-2 md:divide-x md:divide-[color:var(--line)]">
                    {(['ms', 'hs'] as const).map((id) => {
                      const sc = SCHOOLS.find((s) => s.id === id)
                      const list = active.filter((c) => c.school === id)
                      const chip = id === 'ms' ? 'bg-teal-100 text-teal-700' : 'bg-indigo-100 text-indigo-700'
                      return (
                        <div key={id} className="md:px-2 md:first:pl-0 md:last:pr-0">
                          <div className="mb-2 flex items-center gap-2 px-2.5">
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${chip}`}>{sc?.label}</span>
                            <span className="text-xs text-faint">{list.length} out</span>
                          </div>
                          {list.length === 0 ? (
                            <p className="px-2.5 py-6 text-center text-sm italic text-faint">None out</p>
                          ) : (
                            <div className="flex flex-col">{list.map(OutRow)}</div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col">{active.map(OutRow)}</div>
                )}
              </section>

              {(() => {
                const schools = isAdmin ? SCHOOLS.map((x) => x.id) : [school]
                const anyNurse = schools.some((sc) => (nurseBySchool[sc]?.out || 0) > 0 || (nurseBySchool[sc]?.waiting || 0) > 0)
                if (!anyNurse) return null
                return (
                  <div className="mt-8 rounded-2xl border border-red-200 bg-red-50/60 p-5 shadow-sm">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">🩺</span>
                      <p className="font-bold text-gray-900">Nurse <span className="text-xs font-normal text-gray-500">· anonymous</span></p>
                    </div>
                    <div className="mt-3 flex flex-col gap-2">
                      {schools.map((sc) => {
                        const n = nurseBySchool[sc] ?? { out: 0, waiting: 0 }
                        if (n.out === 0 && n.waiting === 0) return null
                        const ageMin = n.oldest ? mins(n.oldest) : 0
                        const stale = ageMin >= 30
                        return (
                          <div key={sc} className="flex items-center justify-between gap-2 rounded-xl border border-red-100 bg-white px-3 py-2 text-sm">
                            <span className="font-semibold text-gray-800">
                              {isAdmin ? `${schoolLabel(sc)}: ` : 'At the nurse: '}{n.out}{n.waiting > 0 ? ` · ${n.waiting} waiting` : ''}
                              {n.oldest ? <span className={`ml-2 text-xs font-normal ${stale ? 'font-semibold text-amber-600' : 'text-gray-400'}`}>· oldest {ageMin}m ago{stale ? ' ⚠' : ''}</span> : null}
                            </span>
                            <div className="flex shrink-0 gap-2">
                              <button onClick={() => checkInNurse(sc)} className="rounded-lg border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50">Clear one</button>
                              <button onClick={() => clearNurse(sc)} className="rounded-lg border border-red-200 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50">Clear all</button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}

              {isAdmin ? (
                (['ms', 'hs'] as const).some((id) => (queueBySchool[id]?.length ?? 0) > 0) && (
                  <div className="mt-8 grid gap-4 md:grid-cols-2">
                    {(['ms', 'hs'] as const).map((id) => {
                      const q = queueBySchool[id] ?? []
                      const label = SCHOOLS.find((s) => s.id === id)?.label
                      return q.length === 0 ? (
                        <div key={id} className="rounded-2xl border border-dashed border-gray-200 bg-white/50 p-5">
                          <p className="text-sm font-bold text-gray-500">⏳ {label} · Waiting Line</p>
                          <p className="mt-2 text-sm italic text-gray-400">No one waiting.</p>
                        </div>
                      ) : (
                        <QueuePanel key={id} queue={q} onLeave={leaveQueue} title={`${label} · Waiting Line`} />
                      )
                    })}
                  </div>
                )
              ) : (
                (queueBySchool[school]?.length ?? 0) > 0 && (
                  <div className="mt-8">
                    <QueuePanel queue={queueBySchool[school] ?? []} onLeave={leaveQueue} />
                  </div>
                )
              )}

              <h2 className="mb-4 mt-8 text-2xl font-bold text-gray-900">Check Out a Student</h2>
              <div className="max-w-2xl">
                <CheckoutPanel students={students} teachers={teachers}
                  activeCheckouts={active} onCheckoutSuccess={() => loadBoard(school)} />
              </div>
            </>
          )}

          {view === 'today' && (
            <>
              <h2 className="mb-4 text-2xl font-bold text-gray-900">Today&apos;s Checkouts <span className="text-base font-normal text-gray-400">({todayList.length})</span></h2>
              {todayList.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center shadow-sm">
                  <div className="text-3xl text-gray-300">✓</div>
                  <p className="mt-2 text-sm text-gray-500">No checkouts yet today.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
                  <table className="w-full text-sm">
                    <thead className="border-b border-gray-200 bg-gray-50">
                      <tr>
                        {['Student', 'Location', 'Teacher', 'Out', 'Back', 'Min', ''].map((h, i) => (
                          <th key={i} className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {todayList.map((r) => {
                        const st = r.student as { name?: string } | undefined
                        const te = r.teacher as { name?: string } | undefined
                        const fmt = (iso?: string | null) => iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : ''
                        return (
                          <tr key={r.id} className={r.is_checked_out ? 'bg-amber-50/60' : ''}>
                            <td className="px-3 py-2.5 font-medium text-gray-900">{st?.name ?? '—'}{isAdmin && r.school ? <span className="ml-1 text-[10px] font-bold text-gray-400">{String(r.school).toUpperCase()}</span> : null}</td>
                            <td className="px-3 py-2.5 text-brand-ink">{r.location}</td>
                            <td className="px-3 py-2.5 text-gray-500">{te?.name ?? '—'}</td>
                            <td className="px-3 py-2.5 text-gray-600">{fmt(r.check_out_time)}</td>
                            <td className="px-3 py-2.5 text-gray-600">{r.is_checked_out ? <span className="font-semibold text-amber-600">Still out</span> : fmt(r.check_in_time)}</td>
                            <td className="px-3 py-2.5 font-semibold text-gray-800">
                              {r.is_checked_out ? mins(r.check_out_time) : (r.duration_minutes ?? 0)}
                              {r.capped ? <span className="ml-1 text-xs font-normal text-amber-600" title="Capped — likely a forgotten check-in">~</span> : null}
                            </td>
                            <td className="px-3 py-2.5">
                              <button onClick={() => adjustTime(r.id, r.is_checked_out ? mins(r.check_out_time) : (r.duration_minutes ?? 0))}
                                className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50">Edit time</button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-2 text-xs text-gray-500">Everyone who checked out today, most recent first. Amber = still out. <b>Edit time</b> corrects a forgotten check-in; <span className="text-amber-600">~</span> means the time was auto-capped. (Anonymous nurse passes are not listed.)</p>
            </>
          )}

          {view === 'issue' && (
            <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-2xl font-bold text-gray-900">Issue a Hall Pass</h2>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-600">Student</label>
              {studentId ? (
                <div className="mb-4 flex items-center justify-between rounded-xl bg-brand-soft px-4 py-2.5">
                  <span className="text-sm font-medium text-brand-ink">{selName}</span>
                  <button onClick={() => { setStudentId(''); setSearch('') }} className="text-xs font-semibold text-brand-ink underline">change</button>
                </div>
              ) : (
                <div className="mb-4">
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search student…" className={inputCls} />
                  {search.trim() && (
                    <div className="mt-1 max-h-44 overflow-y-auto rounded-xl border border-gray-200 bg-white">
                      {filteredStudents.slice(0, 40).map((s) => (
                        <button key={s.id} onClick={() => { setStudentId(s.id); setSearch('') }} className="block w-full px-4 py-2 text-left text-sm text-gray-900 hover:bg-brand-soft">{s.name}</button>
                      ))}
                      {filteredStudents.length === 0 && <p className="px-4 py-2 text-sm text-gray-400">No match</p>}
                    </div>
                  )}
                </div>
              )}

              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-600">Destination</label>
              <div className="mb-2 flex flex-wrap gap-2">
                {['Bathroom', 'Office', 'Counselor'].map((l) => (
                  <button key={l} onClick={() => setDest({ mode: 'location', location: l })}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${dest.mode === 'location' && dest.location === l ? 'bg-brand text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}`}>{l}</button>
                ))}
                <button onClick={() => setDest({ mode: 'teacher' })} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${dest.mode === 'teacher' ? 'bg-brand text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}`}>Another teacher</button>
                <button onClick={() => setDest({ mode: 'custom' })} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${dest.mode === 'custom' ? 'bg-brand text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}`}>Custom</button>
                <button onClick={() => setDest({ mode: 'nurse' })} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${dest.mode === 'nurse' ? 'bg-red-500 text-white' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}`}>🩺 Nurse</button>
              </div>
              {dest.mode === 'teacher' && (
                <select value={dest.teacherId ?? ''} onChange={(e) => setDest({ mode: 'teacher', teacherId: e.target.value })} className={`mb-4 ${inputCls}`}>
                  <option value="">Choose a teacher</option>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              )}
              {dest.mode === 'custom' && (
                <input value={dest.reason ?? ''} onChange={(e) => setDest({ mode: 'custom', reason: e.target.value })} placeholder="Reason (e.g. Counselor, Locker)" className={`mb-4 ${inputCls}`} />
              )}
              {dest.mode === 'nurse' && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  A nurse pass is <b>anonymous</b> — the student is <b>not recorded</b> anywhere. The name only shows on the pass so it can be carried.
                </div>
              )}

              {dest.mode === 'nurse' ? (
                <button onClick={sendToNurse} className="mt-2 w-full rounded-2xl bg-red-500 py-3.5 text-base font-bold text-white hover:bg-red-600">Give Nurse Pass{canSwitch ? ` (${schoolLabel(school)})` : ''}</button>
              ) : (
                <button onClick={issuePass} className="mt-2 w-full rounded-2xl bg-brand py-3.5 text-base font-bold text-white hover:brightness-105">Issue Pass</button>
              )}
              {msg && <p className={`mt-2 text-sm font-medium ${msg.ok ? 'text-emerald-600' : 'text-red-500'}`}>{msg.text}</p>}
            </div>
          )}

          {view === 'excuse' && (
            <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="mb-5 text-2xl font-bold text-gray-900">Excuse a Student</h2>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-600">Student</label>
              <select value={exStudentId} onChange={(e) => setExStudentId(e.target.value)} className={`mb-4 ${inputCls}`}>
                <option value="">Choose a student</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>

              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-600">Reason</label>
              <div className="mb-4 flex gap-2">
                <button onClick={() => setExKind('late')} className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${exKind === 'late' ? 'bg-brand text-white' : 'border border-gray-300 text-gray-700'}`}>Late arrival</button>
                <button onClick={() => setExKind('kept')} className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${exKind === 'kept' ? 'bg-brand text-white' : 'border border-gray-300 text-gray-700'}`}>Kept after class</button>
              </div>
              <input value={exReason} onChange={(e) => setExReason(e.target.value)} placeholder="Optional note" className={`mb-4 ${inputCls}`} />
              <button onClick={logExcuse} className="w-full rounded-2xl bg-brand py-3.5 text-base font-bold text-white hover:brightness-105">Log Excuse</button>
              {exMsg && <p className={`mt-2 text-sm font-medium ${exMsg.ok ? 'text-emerald-600' : 'text-red-500'}`}>{exMsg.text}</p>}
              <p className="mt-3 text-xs text-gray-500">Issues a pass the student can show their next teacher (via “Show My Pass”). It appears on the board and in reports, and doesn&apos;t count against bathroom limits.</p>
            </div>
          )}

          {view === 'feedback' && (
            <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="mb-1 text-2xl font-bold text-gray-900">Report an Issue / Request a Change</h2>
              <p className="mb-5 text-sm text-gray-500">Your message goes straight to the admin&apos;s Requests panel.</p>
              <div className="mb-4 flex gap-2">
                <button onClick={() => setFbType('issue')} className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${fbType === 'issue' ? 'bg-brand text-white' : 'border border-gray-300 text-gray-700'}`}>⚠ Report an issue</button>
                <button onClick={() => setFbType('request')} className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${fbType === 'request' ? 'bg-brand text-white' : 'border border-gray-300 text-gray-700'}`}>💡 Request a change</button>
              </div>
              <textarea value={fbMessage} onChange={(e) => setFbMessage(e.target.value)} rows={5}
                placeholder="Describe the issue or the change you'd like…"
                className="w-full rounded-xl border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none" />
              <button onClick={submitFeedback} className="mt-4 w-full rounded-2xl bg-brand py-3.5 text-base font-bold text-white hover:brightness-105">Send to Admin</button>
              {fbMsg && <p className={`mt-2 text-sm font-medium ${fbMsg.ok ? 'text-emerald-600' : 'text-red-500'}`}>{fbMsg.text}</p>}
            </div>
          )}
          </div>
        </div>
      </main>

      {nursePass && (
        <NursePass token={nursePass.token} name={nursePass.name} school={nursePass.school}
          onClose={() => { setNursePass(null); loadBoard(school) }} />
      )}
    </div>
  )
}

// 14-day trips sparkline for the "Trips today" card. Today's point is highlighted.
function Sparkline({ days }: { days: { date: string; trips: number }[] }) {
  if (days.length < 2) return null
  const W = 84, H = 34, P = 3
  const max = Math.max(1, ...days.map((d) => d.trips))
  const x = (i: number) => P + (i * (W - P * 2)) / (days.length - 1)
  const y = (v: number) => H - P - (v / max) * (H - P * 2)
  const line = days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.trips).toFixed(1)}`).join(' ')
  const area = `${line} L${x(days.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`
  const last = days[days.length - 1]
  const total = days.reduce((a, d) => a + d.trips, 0)
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0 overflow-visible" role="img" aria-label={`${total} trips over the last 14 days`}>
      <title>{`Last 14 days: ${total} trips`}</title>
      <defs>
        <linearGradient id="sparkFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--good)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--good)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#sparkFill)" />
      <path d={line} fill="none" stroke="var(--good)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(days.length - 1)} cy={y(last.trips)} r="2.8" fill="var(--good)" stroke="var(--card)" strokeWidth="1.5" />
    </svg>
  )
}
