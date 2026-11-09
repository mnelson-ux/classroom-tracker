import type { Metadata } from 'next'

// Point each school page at its own manifest so "Add to Home Screen" installs an
// app that opens to /hs or /ms (not the root), with a school-specific name.
export function generateMetadata({ params }: { params: { school: string } }): Metadata {
  const school = params.school
  if (school !== 'hs' && school !== 'ms') return {}
  const title = school === 'hs' ? 'High School Hall Pass' : 'Middle School Hall Pass'
  return {
    manifest: `/api/manifest?school=${school}`,
    appleWebApp: { capable: true, title, statusBarStyle: 'default' },
  }
}

export default function SchoolLayout({ children }: { children: React.ReactNode }) {
  return children
}
