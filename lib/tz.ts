import { supabaseAdmin } from '@/lib/supabaseAdmin'

// Date math in the school's own time zone. Vercel's servers run on UTC, so
// `setHours(0,0,0,0)` / `getHours()` there are 6–7 hours off from a Mountain-
// time school: hour charts shift, and "today" starts the previous evening.

const FALLBACK_TZ = 'America/New_York' // same fallback the checkout route uses

/** The school's configured IANA time zone (Admin → Protected Time). With no
 *  school (the "All" view) the High School setting is used. */
export async function schoolTimezone(school: string | null | undefined): Promise<string> {
  const { data } = await supabaseAdmin.from('settings').select('value')
    .eq('key', 'timezone').eq('school', school && school !== 'all' ? school : 'hs').maybeSingle()
  const tz = (data as { value?: string } | null)?.value || FALLBACK_TZ
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz } catch { return FALLBACK_TZ }
}

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function fmt(tz: string) {
  let f = fmtCache.get(tz)
  if (!f) {
    const opts: Intl.DateTimeFormatOptions = {
      hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }
    // A bad time zone setting must never break checkout: fall back instead.
    try { f = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: tz }) } catch { f = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: FALLBACK_TZ }) }
    fmtCache.set(tz, f)
  }
  return f
}
const DOW: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

/** Wall-clock fields of an instant in `tz` (month 1–12, dow 0 = Sunday). */
export function zonedParts(d: Date, tz: string) {
  const p: Record<string, string> = {}
  for (const x of fmt(tz).formatToParts(d)) p[x.type] = x.value
  return {
    year: +p.year, month: +p.month, day: +p.day,
    hour: +p.hour % 24, minute: +p.minute, second: +p.second,
    dow: DOW[p.weekday] ?? 0,
  }
}

// Milliseconds the zone is ahead of UTC at instant `d`.
function offsetMs(d: Date, tz: string) {
  const p = zonedParts(d, tz)
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000
}

/** The instant of local midnight on calendar date y-m-d in `tz` (DST-safe).
 *  Day overflow is fine (e.g. day 0 = last day of the previous month). */
export function zonedMidnight(y: number, m: number, d: number, tz: string): Date {
  const n = new Date(Date.UTC(y, m - 1, d)) // normalise overflowed dates
  const guess = n.getTime()
  let t = guess - offsetMs(n, tz)
  const off2 = offsetMs(new Date(t), tz)
  if (guess - off2 !== t) t = guess - off2
  return new Date(t)
}

/** Local midnight of the day containing `now`, shifted by `addDays`. */
export function startOfDayInTz(now: Date, tz: string, addDays = 0): Date {
  const p = zonedParts(now, tz)
  return zonedMidnight(p.year, p.month, p.day + addDays, tz)
}
