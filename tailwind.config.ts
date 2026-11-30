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
        brand: {
          DEFAULT: '#5b4be6',
          ink: '#4a3cc9',
          soft: '#ecebfd',
        },
        ink: '#15161d',
        muted: '#6a7080',
        faint: '#9aa0ad',
        hairline: '#e9ebf1',
        rail: '#141231',
      },
      boxShadow: {
        card: '0 1px 2px rgba(20,22,40,.04), 0 10px 30px -12px rgba(20,22,40,.14)',
        'card-hi': '0 6px 14px rgba(20,22,40,.08), 0 26px 50px -18px rgba(20,22,40,.26)',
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
