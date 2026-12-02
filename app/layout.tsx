import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import VersionChecker from '@/components/VersionChecker'
import Toaster from '@/components/Toast'
import { themeBootScript } from '@/lib/themeScript'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Smart Hall Pass',
  description: 'Classroom check-in / hall pass tracker',
  manifest: '/api/manifest',
  appleWebApp: { capable: true, title: 'Smart Hall Pass', statusBarStyle: 'default' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#5b4be6',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies a saved dark theme on staff routes before first paint (no flash). */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className={`${inter.variable} min-h-screen font-sans text-gray-900 antialiased`}>
        <VersionChecker />
        {children}
        <Toaster />
      </body>
    </html>
  )
}
