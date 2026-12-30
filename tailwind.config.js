/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        night: {
          950: '#050507',
          900: '#09090b',
          800: '#111114',
          700: '#18181c',
          600: '#232329',
        },
        neon: {
          orange: '#f97316',
          cyan: '#06b6d4',
          red: '#ef4444',
          green: '#22c55e',
          yellow: '#eab308',
          violet: '#8b5cf6',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'ui-monospace', 'monospace'],
        display: ['Bahnschrift', 'Impact', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        'glow-orange': '0 0 18px rgba(249,115,22,0.45)',
        'glow-cyan': '0 0 18px rgba(6,182,212,0.45)',
        'glow-green': '0 0 18px rgba(34,197,94,0.45)',
        'glow-red': '0 0 18px rgba(239,68,68,0.5)',
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
        popIn: {
          '0%': { transform: 'scale(1.25)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(12px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        flashBanner: {
          '0%': { transform: 'translateY(-8px) scale(1.12)', opacity: '0' },
          '12%': { transform: 'translateY(0) scale(1)', opacity: '1' },
          '80%': { opacity: '1' },
          '100%': { opacity: '0', transform: 'translateY(-6px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        pulseGlow: 'pulseGlow 0.8s ease-in-out infinite',
        popIn: 'popIn 0.22s ease-out',
        slideUp: 'slideUp 0.25s ease-out',
        flashBanner: 'flashBanner 1.6s ease-out forwards',
        shimmer: 'shimmer 2.4s linear infinite',
      },
    },
  },
  plugins: [],
};
