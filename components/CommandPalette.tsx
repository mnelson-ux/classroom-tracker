'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { nameMatches } from '@/lib/search'

export interface Command {
  id: string
  label: string
  group: string
  run: () => void
  icon?: ReactNode
  hint?: string
  keywords?: string
}

const MAX_RESULTS = 40

// ⌘K / Ctrl+K palette for staff screens: jump between views, find a student,
// toggle the theme. Commands come from the Rail's own items plus any extras
// the page passes in.
export default function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const restoreRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    restoreRef.current = document.activeElement as HTMLElement | null
    setQ(''); setSel(0)
    requestAnimationFrame(() => inputRef.current?.focus())
    return () => { restoreRef.current?.focus?.() }
  }, [open])

  // Empty query: everything except the (long) student list. Typing searches all.
  const results = useMemo(() => {
    const term = q.trim()
    const list = term
      ? commands.filter((c) => nameMatches(c.label, term) || (c.keywords ? nameMatches(c.keywords, term) : false) || c.group.toLowerCase().startsWith(term.toLowerCase()))
      : commands.filter((c) => c.group !== 'Students')
    return list.slice(0, MAX_RESULTS)
  }, [q, commands])

  useEffect(() => { setSel(0) }, [q])
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  if (!open) return null

  const run = (c: Command) => { onClose(); setTimeout(c.run, 0) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); const c = results[sel]; if (c) run(c) }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
    else if (e.key === 'Tab') e.preventDefault() // keep focus in the palette
  }

  // Group while preserving order.
  const groups: { name: string; items: { c: Command; i: number }[] }[] = []
  results.forEach((c, i) => {
    let g = groups.find((x) => x.name === c.group)
    if (!g) { g = { name: c.group, items: [] }; groups.push(g) }
    g.items.push({ c, i })
  })

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKey}>
      <div className="shp-fade absolute inset-0 bg-[rgba(13,12,26,.45)] backdrop-blur-[2px]" onClick={onClose} />
      <div className="shp-pal relative w-full max-w-xl overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[var(--card)] shadow-card-hi">
        <div className="flex items-center gap-3 border-b border-[color:var(--line)] px-4">
          <svg className="h-5 w-5 shrink-0 text-faint" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search students, pages, actions…"
            role="combobox" aria-expanded="true" aria-controls="shp-pal-list" aria-activedescendant={results[sel] ? `shp-pal-${results[sel].id}` : undefined}
            className="h-14 flex-1 bg-transparent text-[15px] text-ink placeholder:text-faint focus:outline-none" />
          <kbd className="rounded-md border border-[color:var(--line)] px-1.5 py-0.5 text-[10px] font-semibold text-faint">ESC</kbd>
        </div>
        <div ref={listRef} id="shp-pal-list" role="listbox" className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-faint">No results for “{q}”.</p>
          ) : groups.map((g) => (
            <div key={g.name} className="mb-1">
              <div className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-faint">{g.name}</div>
              {g.items.map(({ c, i }) => (
                <button key={c.id} id={`shp-pal-${c.id}`} data-idx={i} role="option" aria-selected={i === sel}
                  onMouseMove={() => setSel(i)} onClick={() => run(c)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${i === sel ? 'bg-brand-soft text-brand-ink' : 'text-ink'}`}>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center ${i === sel ? 'text-brand-ink' : 'text-faint'}`}>{c.icon ?? <span className="h-1.5 w-1.5 rounded-full bg-current" />}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{c.label}</span>
                  {c.hint && <span className="shrink-0 text-xs text-faint">{c.hint}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-4 border-t border-[color:var(--line)] px-4 py-2 text-[11px] text-faint">
          <span><kbd className="font-semibold">↑↓</kbd> navigate</span>
          <span><kbd className="font-semibold">↵</kbd> select</span>
          <span className="ml-auto"><kbd className="font-semibold">⌘K</kbd> toggle</span>
        </div>
      </div>
    </div>
  )
}
