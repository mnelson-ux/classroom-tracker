'use client'

// A template re-mounts on every navigation, so its children replay this enter
// animation each time the route changes — a smooth transition between pages.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-anim">{children}</div>
}
