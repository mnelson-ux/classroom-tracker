import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

// Per-school web manifest so adding /hs or /ms to the Home Screen opens THAT page,
// not the root. iOS/Safari uses the manifest's start_url for the installed app.
export function GET(request: Request) {
  const school = new URL(request.url).searchParams.get('school')
  const valid = school === 'hs' || school === 'ms'
  const start = valid ? `/${school}` : '/'
  const name = school === 'hs' ? 'High School Hall Pass' : school === 'ms' ? 'Middle School Hall Pass' : 'Smart Hall Pass'
  const short = school === 'hs' ? 'HS Pass' : school === 'ms' ? 'MS Pass' : 'Hall Pass'

  const body = {
    name,
    short_name: short,
    description: 'Classroom check-in / hall pass tracker',
    start_url: start,
    scope: start,
    display: 'standalone',
    background_color: '#4c1d95',
    theme_color: '#5b21b6',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
  return NextResponse.json(body, {
    headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' },
  })
}
