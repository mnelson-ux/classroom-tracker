'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import CommandPalette, { type Command } from '@/components/CommandPalette'
import { useStaffTheme } from '@/lib/theme'

export interface RailItem {
  key: string
  label: string
  icon: ReactNode
  href?: string
  onClick?: () => void
}

// Shared dark indigo sidebar. Compact icon rail that expands on hover to reveal
// labels (desktop); a scrollable icon bar on mobile. A drifting purple aurora
// and a glowing active pill that glides between items / grows with the rail.
export default function Rail({
  items,
  activeKey,
  bottom,
  logoHref,
  title,
  subtitle,
  commands,
}: {
  items: RailItem[]
  activeKey?: string
  bottom?: RailItem[]
  logoHref?: string
  title?: string
  subtitle?: string
  /** Extra ⌘K palette entries (e.g. students); the rail's own items are included automatically. */
  commands?: Command[]
}) {
  const { theme, toggle: toggleTheme } = useStaffTheme()
  const [palOpen, setPalOpen] = useState(false)

  // ⌘K / Ctrl+K opens the palette from anywhere on a staff screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalOpen((o) => !o) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const sun = <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  const moon = <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
  const searchIcon = <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
  const [isMac, setIsMac] = useState(true)
  useEffect(() => { setIsMac(/Mac|iPhone|iPad/.test(navigator.platform)) }, [])

  const searchItem: RailItem = { key: '__search', label: `Search  ${isMac ? '⌘' : 'Ctrl+'}K`, icon: searchIcon, onClick: () => setPalOpen(true) }
  const themeItem: RailItem = { key: '__theme', label: theme === 'dark' ? 'Light mode' : 'Dark mode', icon: theme === 'dark' ? sun : moon, onClick: toggleTheme }
  const allItems = [searchItem, ...items]
  const allBottom = [themeItem, ...(bottom ?? [])]

  const paletteCommands = useMemo<Command[]>(() => {
    const nav = (it: RailItem): Command => ({
      id: `nav-${it.key}`, label: it.label, group: it.key === 'logout' ? 'Account' : 'Go to', icon: it.icon,
      run: () => { if (it.href) window.location.href = it.href; else it.onClick?.() },
    })
    return [
      ...items.map(nav),
      ...(commands ?? []),
      ...(bottom ?? []).filter((b) => b.key !== 'logout').map(nav),
      { id: 'theme', label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode', group: 'Preferences', icon: theme === 'dark' ? sun : moon, keywords: 'theme dark light appearance', run: toggleTheme },
      ...(bottom ?? []).filter((b) => b.key === 'logout').map(nav),
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, bottom, commands, theme, toggleTheme])
  const railRef = useRef<HTMLElement | null>(null)
  const refs = useRef<Record<string, HTMLElement | null>>({})
  const rafRef = useRef<number | undefined>(undefined)
  const [pill, setPill] = useState<{ top: number; left: number; w: number; h: number } | null>(null)
  const [glide, setGlide] = useState(true)

  const compute = useCallback(() => {
    const el = activeKey ? refs.current[activeKey] : null
    const rail = railRef.current
    if (!el || !rail) { setPill(null); return }
    const r = rail.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    setPill({ top: b.top - r.top + rail.scrollTop, left: b.left - r.left + rail.scrollLeft, w: b.width, h: b.height })
  }, [activeKey])

  // While the rail is expanding/collapsing, follow the active row frame-by-frame
  // (transition off) so the pill grows with it. Clicks keep the glide transition.
  const track = useCallback(() => {
    setGlide(false)
    const start = performance.now()
    const loop = () => {
      compute()
      if (performance.now() - start < 360) rafRef.current = requestAnimationFrame(loop)
      else setGlide(true)
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(loop)
  }, [compute])

  useEffect(() => {
    setGlide(true)
    const id = requestAnimationFrame(compute)
    const t = setTimeout(compute, 140)
    window.addEventListener('resize', compute)
    return () => { cancelAnimationFrame(id); clearTimeout(t); window.removeEventListener('resize', compute); if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [compute, allItems.length])

  const base = 'relative z-10 flex shrink-0 items-center gap-3 whitespace-nowrap rounded-xl py-2.5 pl-[28px] pr-4 text-sm font-medium transition-colors'
  const label = 'hidden md:inline md:opacity-0 md:transition-opacity md:duration-200 md:group-hover/rail:opacity-100'
  const render = (it: RailItem) => {
    const active = it.key === activeKey
    const cls = `${base} ${active ? 'text-white' : 'text-white/65 hover:bg-white/10 hover:text-white'}`
    const setRef = (el: HTMLAnchorElement | HTMLButtonElement | null) => { refs.current[it.key] = el }
    const inner = (
      <>
        <span className="grid h-5 w-5 shrink-0 place-items-center">{it.icon}</span>
        <span className={label}>{it.label}</span>
      </>
    )
    return it.href ? (
      <a key={it.key} ref={setRef} href={it.href} title={it.label} aria-label={it.label} className={cls}>{inner}</a>
    ) : (
      <button key={it.key} ref={setRef} onClick={it.onClick} title={it.label} aria-label={it.label} className={cls}>{inner}</button>
    )
  }

  const logoTile = 'grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-white shadow-[0_6px_16px_-4px_rgba(0,0,0,.45)]'
  const logoImg = <img src="/logo.png" alt="Wildcats" className="h-8 w-8 object-contain" />

  return (
    <>
      {/* Desktop spacer reserves the collapsed width; the aside overlays on hover. */}
      <div className="hidden md:block md:w-[76px] md:shrink-0" aria-hidden />
      <aside
        ref={railRef}
        onMouseEnter={track}
        onMouseLeave={track}
        className="group/rail relative flex shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-white/10 bg-[linear-gradient(180deg,#221e52,#14112f)] p-2.5 text-white shadow-[0_18px_40px_-16px_rgba(91,75,230,.5)] md:fixed md:inset-y-0 md:left-0 md:z-40 md:w-[76px] md:flex-col md:items-stretch md:gap-1 md:overflow-hidden md:border-b-0 md:p-3 md:transition-[width] md:duration-300 md:ease-out md:hover:w-[248px] md:hover:shadow-[0_24px_60px_-18px_rgba(20,17,47,.85)]"
      >
        {/* Drifting purple aurora */}
        <div aria-hidden className="pointer-events-none absolute inset-0 z-0 animate-[shp-aurora_9s_ease-in-out_infinite] blur-[8px]"
          style={{ background: 'radial-gradient(220px 180px at 50% 8%, rgba(140,124,255,.6), transparent 70%), radial-gradient(240px 200px at 40% 92%, rgba(91,75,230,.45), transparent 72%)' }} />

        {/* Brand */}
        <div className="relative z-10 mb-1 flex shrink-0 items-center gap-3 py-1 pl-[18px] pr-4 md:mb-3">
          {logoHref ? <a href={logoHref} aria-label="Home" className={logoTile}>{logoImg}</a> : <span className={logoTile}>{logoImg}</span>}
          {(title || subtitle) && (
            <div className="hidden min-w-0 md:block md:opacity-0 md:transition-opacity md:duration-200 md:group-hover/rail:opacity-100">
              {title && <div className="truncate text-sm font-semibold leading-tight text-white">{title}</div>}
              {subtitle && <div className="truncate text-xs text-white/55">{subtitle}</div>}
            </div>
          )}
        </div>

        {/* Glowing active pill */}
        {pill && (
          <span aria-hidden className="shp-rail-ind pointer-events-none absolute z-[1]"
            style={{ top: pill.top, left: pill.left, width: pill.w, height: pill.h, transition: glide ? 'top .5s cubic-bezier(.3,1.3,.4,1), left .5s cubic-bezier(.3,1.3,.4,1), width .35s ease, height .3s' : 'none' }} />
        )}

        {allItems.map(render)}

        <div className="mx-1 my-1.5 hidden h-px shrink-0 bg-white/10 md:block" />
        {allBottom.map(render)}
      </aside>
      <CommandPalette open={palOpen} onClose={() => setPalOpen(false)} commands={paletteCommands} />
    </>
  )
}
