/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        aw: {
          bg: '#080710',
          bg2: '#100D1D',
          surface: '#181329',
          elevated: '#211936',
          purple: '#A855F7',
          electric: '#8B5CF6',
          pink: '#EC4899',
          blue: '#818CF8',
          cyan: '#22D3EE',
          text: '#FAF7FF',
          muted: '#AAA2BA',
        },
      },
      fontFamily: {
        sans: ['Vazirmatn', 'Inter', 'system-ui', 'Tahoma', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(168,85,247,.35)',
        card: '0 10px 40px rgba(0,0,0,.45)',
      },
    },
  },
  plugins: [],
};
