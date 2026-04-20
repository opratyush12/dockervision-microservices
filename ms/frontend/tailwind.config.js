/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Fira Code"', 'monospace'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        dock: {
          bg:      '#0a0c10',
          surface: '#0f1117',
          card:    '#141820',
          border:  '#1e2530',
          hover:   '#1a2035',
          accent:  '#3b82f6',
          green:   '#22c55e',
          red:     '#ef4444',
          amber:   '#f59e0b',
          purple:  '#a855f7',
          cyan:    '#06b6d4',
          muted:   '#6b7280',
          dim:     '#374151',
        },
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.2s ease-out',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
    },
  },
  plugins: [],
}
