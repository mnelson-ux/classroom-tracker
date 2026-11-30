'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface RailItem {
  key: string
  label: string
  icon: ReactNode
  href?: string
  onClick?: () => void
}

// Shared dark indigo icon rail with a drifting purple aurora and a glowing
// active pill that glides between icons. Used across the staff + admin pages.
export default function Rail({
  items,
  activeKey,
  bottom,
  logoHref,
}: {
  items: RailItem[]
  activeKey?: string
  bottom?: RailItem[]
  logoHref?: string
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
    window.addEventListener('resize', compute)
    return () => { cancelAnimationFrame(id); window.removeEventListener('resize', compute) }
  }, [activeKey, items.length])

  const base = 'relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-[14px] transition'
  const render = (it: RailItem) => {
    const active = it.key === activeKey
    const cls = `${base} ${active ? 'text-white' : 'text-white/60 hover:bg-white/10 hover:text-white'}`
    const setRef = (el: HTMLAnchorElement | HTMLButtonElement | null) => { refs.current[it.key] = el }
    return it.href ? (
      <a key={it.key} ref={setRef} href={it.href} title={it.label} aria-label={it.label} className={cls}>{it.icon}</a>
    ) : (
      <button key={it.key} ref={setRef} onClick={it.onClick} title={it.label} aria-label={it.label} className={cls}>{it.icon}</button>
    )
  }

  const logo = (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M22 10 12 5 2 10l10 5 10-5Z" /><path d="M6 12v5c3 2.5 9 2.5 12 0v-5" />
    </svg>
  )
  const logoCls = 'relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br from-[#7c6cff] to-[#4a3cc9] text-white shadow-[0_6px_16px_-4px_rgba(74,60,201,.85)] md:mb-2'

  return (
    <aside ref={railRef} className="relative flex shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-white/10 bg-[linear-gradient(180deg,#221e52,#14112f)] p-2 text-white shadow-[0_18px_40px_-16px_rgba(91,75,230,.5)] md:sticky md:top-0 md:h-screen md:w-[84px] md:flex-col md:gap-1.5 md:self-start md:overflow-hidden md:border-b-0 md:p-3">
      {/* Drifting purple aurora */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 animate-[shp-aurora_9s_ease-in-out_infinite] blur-[6px]"
        style={{ background: 'radial-gradient(130px 130px at 50% 14%, rgba(140,124,255,.7), transparent 70%), radial-gradient(150px 150px at 40% 86%, rgba(91,75,230,.5), transparent 72%)' }} />

      {logoHref ? (
        <a href={logoHref} aria-label="Home" className={logoCls}>{logo}</a>
      ) : (
        <span className={logoCls}>{logo}</span>
      )}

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
