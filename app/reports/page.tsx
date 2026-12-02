'use client'

import { Fragment, useEffect, useState, type ReactNode } from 'react'
import Rail from '@/components/Rail'
import { ReportsSkeleton } from '@/components/Skeleton'
import { SCHOOLS, isSchool, schoolLabel } from '@/lib/schools'
import { nameMatches } from '@/lib/search'
import type { AuthState } from '@/lib/types'
import { registerNames, displayName } from '@/lib/names'

interface Bucket { trips: number; minutes: number }
type PeriodStats = Record<string, Bucket>
interface StudentAgg { student_name: string; today: PeriodStats; week: PeriodStats; month: PeriodStats; all: PeriodStats }
interface TeacherAgg {
  teacher_id: string
  teacher_name: string
  today: PeriodStats; week: PeriodStats; month: PeriodStats; all: PeriodStats
  students: StudentAgg[]
}

const EMPTY: Bucket = { trips: 0, minutes: 0 }

function Cell({ stats, loc }: { stats: PeriodStats; loc: string }) {
  const b = stats[loc] ?? EMPTY
  return (
    <td className="px-4 py-3 text-center">
      <span className="font-semibold text-gray-900">{b.trips}</span>
      <span className="text-gray-400"> trip{b.trips !== 1 ? 's' : ''}</span>
      <span className="block text-xs text-gray-500">{b.minutes} min</span>
    </td>
  )
}

export default function ReportsPage() {
  const [auth, setAuth] = useState<AuthState | null>(null)
  const [checking, setChecking] = useState(true)
  const [teachers, setTeachers] = useState<TeacherAgg[]>([])
  const [roster, setRoster] = useState<StudentAgg[]>([])
  const [locations, setLocations] = useState<string[]>([])
  const [loc, setLoc] = useState('Total')
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [school, setSchool] = useState('hs')
  const [canSwitch, setCanSwitch] = useState(false) // only admins can switch schools
  const [isAdmin, setIsAdmin] = useState(false)
  const [studentSearch, setStudentSearch] = useState('')
  const [byHour, setByHour] = useState<Record<string, number[]>>({})
  const [byLoc, setByLoc] = useState<Record<string, PeriodStats>>({})
  const [chartPeriod, setChartPeriod] = useState<'today' | 'week' | 'month' | 'all'>('month')
  const [byDow, setByDow] = useState<Record<string, number[]>>({})
  const [overtime, setOvertime] = useState<Record<string, { name: string; trips: number; over: number }[]>>({})
  const [trend, setTrend] = useState<{ week: string; trips: number; avgMin: number | null }[]>([])

  useEffect(() => {
    // Default the school from the ?school= param the site link passes in.
    try {
      const p = new URLSearchParams(window.location.search).get('school')
      if (isSchool(p) || p === 'all') setSchool(p)
    } catch {}
    try {
      const stored = localStorage.getItem('auth')
      if (stored) {
        const parsed: AuthState = JSON.parse(stored)
        if (parsed.isAuthenticated && parsed.token) { setAuth(parsed); setChecking(false); return }
      }
    } catch {}
    window.location.href = '/'
  }, [])

  // Admins can switch schools; teachers are locked to their own.
  useEffect(() => {
    if (!auth?.token) return
    fetch('/api/teacher/me', { headers: { Authorization: `Bearer ${auth.token}` }, cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setIsAdmin(!!d.isAdmin)
        if (d.isAdmin || d.school === 'both') setCanSwitch(true)
        else if (d.school) { setCanSwitch(false); setSchool(d.school) }
      })
      .catch(() => {})
  }, [auth])

  useEffect(() => {
    if (!auth?.token) return
    setLoading(true)
    fetch(`/api/reports?school=${school}&ts=${Date.now()}`, { headers: { Authorization: `Bearer ${auth.token}` }, cache: 'no-store' })
      .then((r) => {
        if (r.status === 401) { localStorage.removeItem('auth'); window.location.href = '/'; return null }
        return r.json()
      })
      .then((d) => {
        if (!d) return
        if (Array.isArray(d.teachers)) setTeachers(d.teachers)
        if (Array.isArray(d.students)) { registerNames(d.students.map((x: StudentAgg) => x.student_name)); setRoster(d.students) }
        if (Array.isArray(d.locations)) setLocations(d.locations)
        if (d.byHour) setByHour(d.byHour)
        if (d.byLocation) setByLoc(d.byLocation)
        if (d.byDow) setByDow(d.byDow)
        if (d.overtime) setOvertime(d.overtime)
        if (Array.isArray(d.trend)) setTrend(d.trend)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [auth, school])

  if (checking || !auth) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-[#5b4be6]" />
      </div>
    )
  }

  // Always show the standard locations, plus any others that appear in the data.
  const STANDARD = ['Bathroom', 'Office']
  const tabs = ['Total', ...STANDARD, ...locations.filter((l) => !STANDARD.includes(l))]

  // When searching for a student, filter each teacher's students and hide teachers with no match.
  const searching = studentSearch.trim().length > 0
  const visibleTeachers = teachers
    .map((t) => ({ ...t, students: searching ? t.students.filter((s) => nameMatches(s.student_name, studentSearch)) : t.students }))
    .filter((t) => !searching || t.students.length > 0)

  // When searching, show each matched student's cross-teacher totals from the full roster
  // (so any student is findable, showing zeros if they have no prior checkouts).
  const studentSummaries = searching
    ? roster.filter((s) => nameMatches(s.student_name, studentSearch))
    : []

  const locationRows = ['Bathroom', 'Office', ...locations.filter((l) => !STANDARD.includes(l))]

  // Chart data (driven by the period toggle)
  const HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
  const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`
  const hourCounts = byHour[chartPeriod] ?? []
  const maxHour = Math.max(1, ...HOURS.map((h) => hourCounts[h] ?? 0))
  const teacherBars = teachers
    .map((t) => ({ name: t.teacher_name, trips: t[chartPeriod]?.Total?.trips ?? 0 }))
    .filter((t) => t.trips > 0)
    .sort((a, b) => b.trips - a.trips)
    .slice(0, 8)
  const maxTeacher = Math.max(1, ...teacherBars.map((t) => t.trips))
  const destColor = (loc: string) => {
    const k = loc.toLowerCase()
    if (k.includes('bath')) return '#f59e0b'
    if (k.includes('office')) return '#22c55e'
    if (k.includes('nurse')) return '#ef4444'
    if (k.includes('couns')) return '#14b8a6'
    return '#5b4be6'
  }
  const locBars = Object.entries(byLoc[chartPeriod] ?? {})
    .filter(([k]) => k !== 'Total')
    .map(([name, b]) => ({ name, trips: (b as Bucket).trips }))
    .sort((a, b) => b.trips - a.trips)
  const maxLoc = Math.max(1, ...locBars.map((l) => l.trips))

  // Day of week — school days only (Mon–Fri). A weekday pattern needs several
  // weeks, so for Today/Week (which only cover part of one week) fall back to a
  // broader window instead of showing a half-empty week.
  const dowPeriod = chartPeriod === 'today' || chartPeriod === 'week' ? 'month' : chartPeriod
  const dowCounts = byDow[dowPeriod] ?? []
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const dowIdx = [1, 2, 3, 4, 5] // school days only; weekend trips are tests and excluded server-side
  const maxDow = Math.max(1, ...dowIdx.map((d) => dowCounts[d] ?? 0))
  const busiestDow = dowIdx.reduce((best, d) => ((dowCounts[d] ?? 0) > (dowCounts[best] ?? 0) ? d : best), dowIdx[0] ?? 1)

  // Overtime per teacher
  const overBars = (overtime[chartPeriod] ?? []).slice(0, 8)
  const maxOver = Math.max(1, ...overBars.map((o) => o.over))

  // 8-week average-trip trend (SVG line)
  const TW = 560, TH = 150, PAD = 22
  const trendVals = trend.map((t) => t.avgMin)
  const known = trendVals.filter((v): v is number => v != null)
  const tMax = Math.max(5, ...known) * 1.15
  const tx = (i: number) => PAD + (i * (TW - PAD * 2)) / Math.max(1, trend.length - 1)
  const ty = (v: number) => TH - PAD - (v / tMax) * (TH - PAD * 2)
  const trendPts = trend.map((t, i) => (t.avgMin != null ? { x: tx(i), y: ty(t.avgMin), t } : null)).filter((p): p is { x: number; y: number; t: (typeof trend)[number] } => !!p)
  const trendPath = trendPts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const trendArea = trendPts.length > 1 ? `${trendPath} L${trendPts[trendPts.length - 1].x.toFixed(1)},${TH - PAD} L${trendPts[0].x.toFixed(1)},${TH - PAD} Z` : ''
  const weekLabel = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const lastAvg = known.length ? known[known.length - 1] : null
  const prevAvg = known.length > 1 ? known[known.length - 2] : null

  const RI = (children: ReactNode) => (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
  )
  const handleLogout = async () => {
    try { if (auth?.token) await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: `Bearer ${auth.token}` } }) } catch {}
    localStorage.removeItem('auth')
    window.location.href = '/'
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Rail
        activeKey="reports"
        logoHref={`/${school === 'all' ? 'hs' : school}`}
        title="Smart Hall Pass"
        subtitle="Reports"
        commands={roster.map((st) => ({
          id: `stu-${st.student_name}`, label: displayName(st.student_name), group: 'Students', hint: 'View report →',
          run: () => { setStudentSearch(displayName(st.student_name).replace(/,/g, '')); window.scrollTo({ top: 0, behavior: 'smooth' }) },
        }))}
        items={[
          { key: 'board', label: 'Board', href: `/${school === 'all' ? 'hs' : school}`, icon: RI(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>) },
          { key: 'reports', label: 'Reports', href: `/reports?school=${school}`, icon: RI(<><path d="M3 3v18h18" /><path d="M18 17V9M13 17V5M8 17v-3" /></>) },
        ]}
        bottom={[
          ...(isAdmin ? [{ key: 'admin', label: 'Admin Panel', href: '/admin', icon: RI(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82 2 2 0 1 1-2.83 2.83 1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51 2 2 0 0 1-4 0 1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33 2 2 0 1 1-2.83-2.83 1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1 2 2 0 0 1 0-4 1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82 2 2 0 1 1 2.83-2.83 1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51 2 2 0 0 1 4 0 1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33 2 2 0 1 1 2.83 2.83 1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1 2 2 0 0 1 0 4 1.65 1.65 0 0 0-1.51 1Z" /></>) }] : []),
          { key: 'logout', label: 'Log Out', onClick: handleLogout, icon: RI(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>) },
        ]}
      />

      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink">Reports</h1>
              <p className="text-sm text-muted">Checkout activity by teacher</p>
            </div>
            {canSwitch ? (
              <div className="inline-flex gap-1 rounded-xl border border-hairline bg-white p-1 shadow-card">
                {[{ id: 'all', label: 'All' }, ...SCHOOLS].map((s) => (
                  <button key={s.id} onClick={() => setSchool(s.id)}
                    className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${school === s.id ? 'bg-brand text-white shadow-[0_8px_18px_-6px_rgba(91,75,230,.7)]' : 'text-muted hover:text-ink'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-semibold text-gray-700">{schoolLabel(school)}</span>
            )}
          </div>
        {loading && teachers.length === 0 && <ReportsSkeleton />}
        {/* Trends — charts */}
        <div className={`mb-6 ${loading && teachers.length === 0 ? 'hidden' : ''}`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-ink">Trends</h2>
            <div className="inline-flex gap-1 rounded-xl border border-hairline bg-white p-1 shadow-card">
              {(['today', 'week', 'month', 'all'] as const).map((p) => (
                <button key={p} onClick={() => setChartPeriod(p)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${chartPeriod === p ? 'bg-brand text-white shadow-[0_8px_18px_-6px_rgba(91,75,230,.7)]' : 'text-muted hover:text-ink'}`}>
                  {p === 'all' ? 'All time' : p}
                </button>
              ))}
            </div>
          </div>

          {/* Time of day */}
          <div className="shp-card mb-4 p-5">
            <h3 className="text-sm font-bold text-ink">Checkouts by time of day</h3>
            <p className="text-xs text-muted">When students leave class</p>
            <div className="mt-5 flex h-44 items-stretch gap-2">
              {HOURS.map((h) => {
                const v = hourCounts[h] ?? 0
                const pct = Math.round((v / maxHour) * 100)
                return (
                  <div key={h} className="flex flex-1 flex-col items-center gap-1.5" title={`${hourLabel(h)} — ${v} checkout${v === 1 ? '' : 's'}`}>
                    <span className="text-[10px] font-semibold tabular-nums text-muted">{v || ''}</span>
                    <div className="flex w-full flex-1 items-end">
                      <div className="w-full rounded-t-lg bg-brand/85 transition-[height] duration-500" style={{ height: `${v ? Math.max(pct, 3) : 0}%` }} />
                    </div>
                    <span className="text-[10px] text-faint">{hourLabel(h)}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            {/* Day of week */}
            <div className="shp-card p-5">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-ink">Checkouts by day of week</h3>
                  <p className="text-xs text-muted">{dowPeriod === 'all' ? 'All time' : 'This month'}{dowPeriod !== chartPeriod ? ' · a weekday pattern needs several weeks' : ''}</p>
                </div>
                {dowCounts.some((v) => v > 0) && <span className="shrink-0 text-xs text-muted">Busiest: <b className="text-ink">{DOW[busiestDow]}</b></span>}
              </div>
              <div className="mt-5 flex h-36 items-stretch gap-3">
                {dowIdx.map((d) => {
                  const v = dowCounts[d] ?? 0
                  const pct = Math.round((v / maxDow) * 100)
                  return (
                    <div key={d} className="flex flex-1 flex-col items-center gap-1.5" title={`${DOW[d]} — ${v} checkout${v === 1 ? '' : 's'}`}>
                      <span className="text-[10px] font-semibold tabular-nums text-muted">{v || ''}</span>
                      <div className="flex w-full flex-1 items-end">
                        <div className={`w-full rounded-t-lg transition-[height] duration-500 ${d === busiestDow && v > 0 ? 'bg-brand' : 'bg-brand/45'}`} style={{ height: `${v ? Math.max(pct, 3) : 0}%` }} />
                      </div>
                      <span className="text-[10px] text-faint">{DOW[d]}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Average trip trend */}
            <div className="shp-card p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Average trip length</h3>
                {lastAvg != null && (
                  <span className="text-xs text-muted">
                    This week <b className="text-ink">{lastAvg}m</b>
                    {prevAvg != null && lastAvg !== prevAvg && (
                      <span className={`ml-1 font-semibold ${lastAvg > prevAvg ? 'text-[var(--bad)]' : 'text-[var(--good)]'}`}>{lastAvg > prevAvg ? '▲' : '▼'} {Math.abs(Math.round((lastAvg - prevAvg) * 10) / 10)}m</span>
                    )}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted">Last 8 weeks · all periods</p>
              {trendPts.length === 0 ? (
                <p className="py-10 text-center text-sm italic text-faint">Not enough data yet.</p>
              ) : (
                <svg viewBox={`0 0 ${TW} ${TH + 16}`} className="mt-2 w-full" role="img" aria-label="Average trip length by week">
                  <defs>
                    <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <line x1={PAD} x2={TW - PAD} y1={TH - PAD} y2={TH - PAD} stroke="var(--line)" />
                  {trendArea && <path d={trendArea} fill="url(#trendFill)" />}
                  <path d={trendPath} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                  {trendPts.map((p) => (
                    <g key={p.t.week}>
                      <circle cx={p.x} cy={p.y} r="4" fill="var(--card)" stroke="var(--brand)" strokeWidth="2"><title>{`Week of ${weekLabel(p.t.week)} — avg ${p.t.avgMin}m over ${p.t.trips} trip${p.t.trips === 1 ? '' : 's'}`}</title></circle>
                      <text x={p.x} y={p.y - 9} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--muted)">{p.t.avgMin}</text>
                    </g>
                  ))}
                  {trend.map((t, i) => (i % 2 === trend.length % 2 ? null : (
                    <text key={t.week} x={tx(i)} y={TH + 8} textAnchor="middle" fontSize="10" fill="var(--faint)">{weekLabel(t.week)}</text>
                  )))}
                </svg>
              )}
            </div>
          </div>

          {/* Overtime per teacher */}
          <div className="shp-card mb-4 p-5">
            <h3 className="text-sm font-bold text-ink">Overtime trips by teacher</h3>
            <p className="mb-4 text-xs text-muted">Trips longer than the time limit (or the student&apos;s own bathroom limit). Excuse passes don&apos;t count.</p>
            {overBars.length === 0 ? (
              <p className="py-4 text-center text-sm italic text-faint">No overtime trips this period. 🎉</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {overBars.map((o) => {
                  const rate = Math.round((o.over / Math.max(1, o.trips)) * 100)
                  return (
                    <div key={o.name} className="flex items-center gap-3" title={`${o.name}: ${o.over} of ${o.trips} trips over the limit (${rate}%)`}>
                      <span className="w-28 shrink-0 truncate text-xs font-medium text-ink">{o.name}</span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--card-sub)]"><div className="h-full rounded-full bg-[var(--bad)] transition-[width] duration-500" style={{ width: `${Math.max((o.over / maxOver) * 100, 4)}%` }} /></div>
                      <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted"><b className="text-ink">{o.over}</b> · {rate}%</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* By teacher */}
            <div className="shp-card p-5">
              <h3 className="mb-4 text-sm font-bold text-ink">Checkouts by teacher</h3>
              {teacherBars.length === 0 ? (
                <p className="py-6 text-center text-sm italic text-faint">No data for this period.</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {teacherBars.map((tb) => (
                    <div key={tb.name} className="flex items-center gap-3">
                      <span className="w-28 shrink-0 truncate text-xs font-medium text-ink">{tb.name}</span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--card-sub)]"><div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max((tb.trips / maxTeacher) * 100, 4)}%` }} /></div>
                      <span className="w-7 shrink-0 text-right text-xs font-semibold tabular-nums text-muted">{tb.trips}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* By destination */}
            <div className="shp-card p-5">
              <h3 className="mb-4 text-sm font-bold text-ink">Checkouts by destination</h3>
              {locBars.length === 0 ? (
                <p className="py-6 text-center text-sm italic text-faint">No data for this period.</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {locBars.map((lb) => (
                    <div key={lb.name} className="flex items-center gap-3">
                      <span className="w-24 shrink-0 truncate text-xs font-medium text-ink">{lb.name}</span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--card-sub)]"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max((lb.trips / maxLoc) * 100, 4)}%`, background: destColor(lb.name) }} /></div>
                      <span className="w-7 shrink-0 text-right text-xs font-semibold tabular-nums text-muted">{lb.trips}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Location filter + student search */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap gap-1 rounded-xl bg-white p-1 shadow-sm">
            {tabs.map((l) => (
              <button
                key={l}
                onClick={() => setLoc(l)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  loc === l ? 'bg-brand text-white shadow-sm' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder="Search a student…"
            className="w-full max-w-xs rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-[#5b4be6] focus:outline-none focus:ring-2 focus:ring-[#5b4be6]/25"
          />
        </div>

        {/* Per-student totals across ALL teachers (shown when searching) */}
        {!loading && searching && studentSummaries.map((su) => (
          <div key={su.student_name} className="mb-6 overflow-x-auto rounded-2xl border border-[#c9c2f7] bg-white shadow-sm">
            <div className="border-b border-[#c9c2f7] bg-brand-soft px-4 py-3">
              <h3 className="font-bold text-brand-ink">{displayName(su.student_name)}</h3>
              <p className="text-xs text-brand-ink">Total across all teachers</p>
            </div>
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Location</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Today</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">This Week</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">This Month</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">All Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {locationRows.map((locName) => (
                  <tr key={locName}>
                    <td className="px-4 py-3 font-medium text-gray-700">{locName}</td>
                    <Cell stats={su.today} loc={locName} />
                    <Cell stats={su.week} loc={locName} />
                    <Cell stats={su.month} loc={locName} />
                    <Cell stats={su.all} loc={locName} />
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-300 bg-brand-soft">
                  <td className="px-4 py-3 font-bold text-brand-ink">Total (all locations)</td>
                  <Cell stats={su.today} loc="Total" />
                  <Cell stats={su.week} loc="Total" />
                  <Cell stats={su.month} loc="Total" />
                  <Cell stats={su.all} loc="Total" />
                </tr>
              </tbody>
            </table>
          </div>
        ))}

        {loading ? (
          teachers.length > 0 ? <p className="text-sm text-muted">Refreshing…</p> : null
        ) : searching && studentSummaries.length === 0 ? (
          <p className="text-sm italic text-gray-500">No students match “{studentSearch}”.</p>
        ) : searching && visibleTeachers.length === 0 ? (
          <p className="text-sm italic text-gray-500">No check-outs recorded for this student yet.</p>
        ) : !searching && teachers.length === 0 ? (
          <p className="text-sm italic text-gray-500">No checkout data yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                    Teacher <span className="font-normal normal-case text-gray-400">· {loc}</span>
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">Today</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">This Week</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">This Month</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-500">All Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {visibleTeachers.map((t) => (
                  <Fragment key={t.teacher_id}>
                    <tr className="cursor-pointer hover:bg-gray-50"
                      onClick={() => setExpanded((e) => ({ ...e, [t.teacher_id]: !e[t.teacher_id] }))}>
                      <td className="px-4 py-3 font-semibold text-gray-900">
                        <span className="mr-2 inline-block text-gray-400">{(searching || expanded[t.teacher_id]) ? '▾' : '▸'}</span>
                        {t.teacher_name}
                      </td>
                      <Cell stats={t.today} loc={loc} />
                      <Cell stats={t.week} loc={loc} />
                      <Cell stats={t.month} loc={loc} />
                      <Cell stats={t.all} loc={loc} />
                    </tr>
                    {(searching || expanded[t.teacher_id]) && t.students.map((s) => (
                      <tr key={`${t.teacher_id}-${s.student_name}`} className="bg-gray-50/50">
                        <td className="py-2 pl-12 pr-4 text-gray-700">{displayName(s.student_name)}</td>
                        <Cell stats={s.today} loc={loc} />
                        <Cell stats={s.week} loc={loc} />
                        <Cell stats={s.month} loc={loc} />
                        <Cell stats={s.all} loc={loc} />
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-gray-500">
          Use the buttons above to filter by location. Tap a teacher row to see the per-student breakdown.
          &quot;Today&quot; resets at midnight; &quot;This Week&quot; starts Sunday; &quot;This Month&quot; starts the 1st.
        </p>
        </div>
      </main>
    </div>
  )
}
