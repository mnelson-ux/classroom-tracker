'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// Renders children into <body>. Full-screen overlays need this when they sit
// inside a frosted (backdrop-filter) card: that card would otherwise become
// their containing block and trap `position: fixed` inside it.
export default function Portal({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return mounted ? createPortal(children, document.body) : null
}
