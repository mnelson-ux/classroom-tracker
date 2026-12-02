'use client'

import { useEffect, useState, type CSSProperties } from 'react'

// Pins a full-screen overlay to the part of the screen the student can see.
//
// On iPad Safari, typing a name opens the on-screen keyboard and Safari
// scrolls the page to make room. When the keyboard closes it often leaves the
// page scrolled, and a plain `position: fixed; inset: 0` layer then sits shifted
// up: its top is cut off and a strip of the page shows underneath. So when the
// overlay mounts we drop focus and scroll back to the top, then size and place
// the layer from `visualViewport` and keep following it.
// Overlays can nest (the PIN sheet opens over the pass) and close together, so
// the scroll lock is shared: the first overlay saves the page's overflow and
// only the last one to close puts it back.
let lockCount = 0
let savedOverflow = { body: '', html: '' }

export function useVisibleViewport(background?: string, { resetScroll = true }: { resetScroll?: boolean } = {}): CSSProperties {
  const [box, setBox] = useState<CSSProperties>({})

  useEffect(() => {
    if (resetScroll) {
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      window.scrollTo(0, 0)
    }

    const html = document.documentElement
    const prev = { bodyBg: document.body.style.background, htmlBg: html.style.background }
    if (lockCount++ === 0) savedOverflow = { body: document.body.style.overflow, html: html.style.overflow }
    document.body.style.overflow = 'hidden'
    html.style.overflow = 'hidden'
    // If Safari still mis-sizes the layer, any sliver it exposes shows the
    // pass color instead of the kiosk page.
    if (background) { html.style.background = background; document.body.style.background = background }

    const vv = window.visualViewport
    const update = () => {
      if (resetScroll && window.scrollY !== 0) window.scrollTo(0, 0)
      if (!vv) return
      setBox({ top: vv.offsetTop, left: vv.offsetLeft, width: vv.width, height: vv.height, bottom: 'auto', right: 'auto' })
    }
    update()
    // Safari can settle the keyboard-close scroll a beat after mount.
    const t = window.setTimeout(update, 350)
    vv?.addEventListener('resize', update)
    vv?.addEventListener('scroll', update)
    window.addEventListener('orientationchange', update)
    return () => {
      window.clearTimeout(t)
      vv?.removeEventListener('resize', update)
      vv?.removeEventListener('scroll', update)
      window.removeEventListener('orientationchange', update)
      if (--lockCount === 0) {
        document.body.style.overflow = savedOverflow.body
        html.style.overflow = savedOverflow.html
      }
      if (background) { document.body.style.background = prev.bodyBg; html.style.background = prev.htmlBg }
    }
  }, [background, resetScroll])

  return box
}
