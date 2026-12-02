'use client'

import { useEffect, useState } from 'react'

// Tiny dependency-free toast system. Call `toast('Saved')` or
// `toast.error('Could not save')` from anywhere on the client; <Toaster />
// (mounted once in the root layout) renders the stack bottom-right.

type Kind = 'success' | 'error' | 'info'
interface Item { id: number; text: string; kind: Kind; leaving?: boolean }

let nextId = 1
let items: Item[] = []
const listeners = new Set<(list: Item[]) => void>()
const emit = () => listeners.forEach((l) => l(items))

function dismiss(id: number) {
  items = items.map((t) => (t.id === id ? { ...t, leaving: true } : t))
  emit()
  setTimeout(() => { items = items.filter((t) => t.id !== id); emit() }, 220)
}

function push(text: string, kind: Kind = 'success', ms = 3200) {
  const id = nextId++
  items = [...items.slice(-3), { id, text, kind }] // keep at most 4 on screen
  emit()
  setTimeout(() => dismiss(id), kind === 'error' ? ms + 1800 : ms)
  return id
}

export const toast = Object.assign((text: string) => push(text, 'success'), {
  success: (text: string) => push(text, 'success'),
  error: (text: string) => push(text, 'error'),
  info: (text: string) => push(text, 'info'),
  dismiss,
})

const ICON: Record<Kind, JSX.Element> = {
  success: <path d="M20 6 9 17l-5-5" />,
  error: <><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
}
const TONE: Record<Kind, string> = {
  success: 'bg-[var(--good-soft)] text-[var(--good)]',
  error: 'bg-[var(--bad-soft)] text-[var(--bad)]',
  info: 'bg-brand-soft text-brand',
}

export default function Toaster() {
  const [list, setList] = useState<Item[]>([])
  useEffect(() => {
    listeners.add(setList)
    return () => { listeners.delete(setList) }
  }, [])

  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {list.map((t) => (
        <div key={t.id}
          className={`shp-toast pointer-events-auto flex items-center gap-3 rounded-2xl border border-[color:var(--line)] bg-[var(--card)] px-3.5 py-3 text-sm font-medium text-ink shadow-card-hi ${t.leaving ? 'shp-toast-out' : ''}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${TONE[t.kind]}`}>
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">{ICON[t.kind]}</svg>
          </span>
          <span className="min-w-0 flex-1">{t.text}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="shrink-0 rounded-md p-1 text-faint transition hover:text-ink">
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
      ))}
    </div>
  )
}
