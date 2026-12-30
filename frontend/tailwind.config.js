/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px rgba(15, 23, 42, 0.06)',
        'soft-dark': '0 8px 30px rgba(0, 0, 0, 0.35)',
        glow: '0 10px 28px -6px rgba(249, 115, 22, 0.45)',
        'glow-emerald': '0 10px 28px -6px rgba(16, 185, 129, 0.4)',
      },
    },
  },
  plugins: [],
};
