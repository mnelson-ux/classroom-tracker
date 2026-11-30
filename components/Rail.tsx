'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface RailItem {
  key: string
  label: string
  icon: ReactNode
  href?: string
  onClick?: () => void
}

// Shared dark indigo sidebar: a drifting purple aurora and a glowing active pill
// that glides between items. Labelled on desktop, compact icons on mobile.
export default function Rail({
  items,
  activeKey,
  bottom,
  logoHref,
  title,
  subtitle,
}: {
  items: RailItem[]
  activeKey?: string
  bottom?: RailItem[]
  logoHref?: string
  title?: string
  subtitle?: string
}) {
  const railRef = useRef<HTMLElement | null>(null)
  const refs = useRef<Record<string, HTMLElement | null>>({})
  const [pill, setPill] = useState<{ top: number; left: number; w: number; h: number } | null>(null)

  useEffect(() => {
    const compute = () => {
      const el = activeKey ? refs.current[activeKey] : null
      const rail = railRef.current
      if (!el || !rail) { setPill(null); return }
      const r = rail.getBoundingClientRect()
      const b = el.getBoundingClientRect()
      setPill({ top: b.top - r.top + rail.scrollTop, left: b.left - r.left + rail.scrollLeft, w: b.width, h: b.height })
    }
    const id = requestAnimationFrame(compute)
    // Fonts/labels can shift widths after first paint; recompute shortly after.
    const t = setTimeout(compute, 120)
    window.addEventListener('resize', compute)
    return () => { cancelAnimationFrame(id); clearTimeout(t); window.removeEventListener('resize', compute) }
  }, [activeKey, items.length])

  const base = 'relative z-10 flex shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition'
  const render = (it: RailItem) => {
    const active = it.key === activeKey
    const cls = `${base} ${active ? 'text-white' : 'text-white/65 hover:bg-white/10 hover:text-white'}`
    const setRef = (el: HTMLAnchorElement | HTMLButtonElement | null) => { refs.current[it.key] = el }
    const inner = (
      <>
        <span className="grid h-5 w-5 shrink-0 place-items-center">{it.icon}</span>
        <span className="hidden md:inline">{it.label}</span>
      </>
    )
    return it.href ? (
      <a key={it.key} ref={setRef} href={it.href} title={it.label} aria-label={it.label} className={cls}>{inner}</a>
    ) : (
      <button key={it.key} ref={setRef} onClick={it.onClick} title={it.label} aria-label={it.label} className={cls}>{inner}</button>
    )
  }

  const logo = (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M22 10 12 5 2 10l10 5 10-5Z" /><path d="M6 12v5c3 2.5 9 2.5 12 0v-5" />
    </svg>
  )
  const logoTile = 'grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-gradient-to-br from-[#7c6cff] to-[#4a3cc9] text-white shadow-[0_6px_16px_-4px_rgba(74,60,201,.85)]'

  return (
    <aside ref={railRef} className="relative flex shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-white/10 bg-[linear-gradient(180deg,#221e52,#14112f)] p-2.5 text-white shadow-[0_18px_40px_-16px_rgba(91,75,230,.5)] md:sticky md:top-0 md:h-screen md:w-60 md:flex-col md:items-stretch md:gap-1 md:self-start md:overflow-hidden md:border-b-0 md:p-3">
      {/* Drifting purple aurora */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 animate-[shp-aurora_9s_ease-in-out_infinite] blur-[8px]"
        style={{ background: 'radial-gradient(220px 180px at 50% 8%, rgba(140,124,255,.6), transparent 70%), radial-gradient(240px 200px at 40% 92%, rgba(91,75,230,.45), transparent 72%)' }} />

      {/* Brand */}
      <div className="relative z-10 mb-1 flex shrink-0 items-center gap-3 px-1 md:mb-3 md:px-2 md:pt-1">
        {logoHref ? <a href={logoHref} aria-label="Home" className={logoTile}>{logo}</a> : <span className={logoTile}>{logo}</span>}
        {(title || subtitle) && (
          <div className="hidden min-w-0 md:block">
            {title && <div className="truncate text-sm font-semibold leading-tight text-white">{title}</div>}
            {subtitle && <div className="truncate text-xs text-white/55">{subtitle}</div>}
          </div>
        )}
      </div>

      {/* Glowing active pill */}
      {pill && (
        <span aria-hidden className="shp-rail-ind pointer-events-none absolute z-[1]"
          style={{ top: pill.top, left: pill.left, width: pill.w, height: pill.h, transition: 'top .5s cubic-bezier(.3,1.3,.4,1), left .5s cubic-bezier(.3,1.3,.4,1), width .3s, height .3s' }} />
      )}

      {items.map(render)}

      {bottom && bottom.length > 0 && (
        <>
          <div className="hidden md:block md:flex-1" />
          {bottom.map(render)}
        </>
      )}
    </aside>
  )
}
