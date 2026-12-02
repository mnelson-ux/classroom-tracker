'use client'

import { useCallback, useEffect, useState } from 'react'

// Dark mode for staff surfaces (dashboard, admin, reports). The student kiosk
// always stays light, so the `dark` class is only applied while a staff screen
// (anything rendering <Rail />) is mounted. The choice is remembered per device.

export type Theme = 'light' | 'dark'
const KEY = 'shp-theme'
const EVENT = 'shp-theme-change'

export function getTheme(): Theme {
  try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t) } catch {}
  window.dispatchEvent(new Event(EVENT))
}

// Call from staff screens: applies the stored theme while mounted and
// removes it again on unmount (e.g. logging out back to the kiosk).
export function useStaffTheme() {
  const [theme, setState] = useState<Theme>('light')

  useEffect(() => {
    const apply = () => {
      const t = getTheme()
      setState(t)
      document.documentElement.classList.toggle('dark', t === 'dark')
    }
    apply()
    window.addEventListener(EVENT, apply)
    window.addEventListener('storage', apply)
    return () => {
      window.removeEventListener(EVENT, apply)
      window.removeEventListener('storage', apply)
      document.documentElement.classList.remove('dark')
    }
  }, [])

  const toggle = useCallback(() => setTheme(getTheme() === 'dark' ? 'light' : 'dark'), [])
  return { theme, toggle }
}
