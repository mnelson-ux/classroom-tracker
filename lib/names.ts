// Student names are stored as "Last, First Middle" (from PowerSchool). The app
// shows them without the middle name. Display only: the database keeps the full
// name, and search still matches it (lib/search.ts).

function parts(name: string) {
  const i = name.indexOf(',')
  if (i === -1) return null
  const [first = '', ...middle] = name.slice(i + 1).trim().split(/\s+/).filter(Boolean)
  return { last: name.slice(0, i).trim(), first, middle }
}
const short = (name: string) => {
  const p = parts(name)
  return p ? (p.first ? `${p.last}, ${p.first}` : p.last) : name.trim()
}

// Short names shared by more than one student (e.g. two "Lopez, Dominic"s).
// Those get a middle initial so they can still be told apart.
let ambiguous = new Set<string>()

/** Call with a full student list when it loads, before rendering it. */
export function registerNames(names: (string | null | undefined)[]) {
  const counts = new Map<string, number>()
  for (const n of names) if (n) { const k = short(n); counts.set(k, (counts.get(k) ?? 0) + 1) }
  ambiguous = new Set(Array.from(counts).filter(([, c]) => c > 1).map(([k]) => k))
}

/**
 * "Aguiniga, Melanie Uriarte" → "Aguiniga, Melanie". If another loaded student
 * shares that short name, adds the middle initial ("Lopez, Dominic A.").
 * Names without a comma are left as-is.
 */
export function displayName(name: string | null | undefined): string {
  if (!name) return ''
  const s = short(name)
  const p = parts(name)
  if (p && p.middle.length && ambiguous.has(s)) return `${s} ${p.middle[0][0].toUpperCase()}.`
  return s
}

/** "Aguiniga, Melanie Uriarte" → "Melanie". Names without a comma are returned whole. */
export function firstNameOf(name: string | null | undefined): string {
  if (!name) return ''
  const i = name.indexOf(',')
  if (i === -1) return name.trim()
  return name.slice(i + 1).trim().split(/\s+/)[0] || name.slice(0, i).trim()
}
