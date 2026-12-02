import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        serif: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      colors: {
        // ink/muted/faint/hairline/brand-ink/brand-soft read CSS variables so they flip in dark mode.
        brand: {
          DEFAULT: '#5b4be6',
          ink: 'var(--brand-ink)',
          soft: 'var(--brand-soft)',
        },
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        faint: 'var(--faint)',
        hairline: 'var(--line)',
        rail: '#141231',
      },
      boxShadow: {
        card: 'var(--shadow)',
        'card-hi': 'var(--shadow-hi)',
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(16px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        rise: 'rise .6s cubic-bezier(.2,.7,.2,1) both',
      },
    },
  },
  plugins: [],
}

export default config
