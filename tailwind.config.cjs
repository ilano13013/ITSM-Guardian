/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx,html}', './simulator/**/*.{ts,tsx,html}', './*.html'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        night: { 950: '#060B1A', 900: '#0B1530', 800: '#111E42', 700: '#1A2A57', 600: '#24376C' },
        electric: { 50: '#EEF4FF', 100: '#DCE7FF', 200: '#B9CFFF', 300: '#8AB0FF', 400: '#5A8BFF', 500: '#2F6BFF', 600: '#1F55E6', 700: '#1843B8', 800: '#163A94' },
        ok: { 50: '#ECFDF3', 500: '#16A34A', 600: '#15803D', 700: '#166534' },
        warn: { 50: '#FFF7ED', 500: '#F59E0B', 600: '#D97706', 700: '#B45309' },
        block: { 50: '#FEF2F2', 500: '#EF4444', 600: '#DC2626', 700: '#B91C1C' },
      },
      fontFamily: {
        sans: ['"Segoe UI Variable"', '"Segoe UI"', 'Inter', 'system-ui', '-apple-system', 'Roboto', 'sans-serif'],
      },
      boxShadow: { panel: '0 10px 40px -10px rgba(6,11,26,0.35)' },
    },
  },
  plugins: [],
};
