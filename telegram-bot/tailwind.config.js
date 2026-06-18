/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: '#0A0A0B',
        surface: '#161618',
        fg: '#EAEAEA',
        'fg-mid': '#8A8A8E',
        'fg-dim': '#4A4A4E',
        divider: '#1A1A1D',
        accent: '#FF6B35',
        'glyph-off': '#2A2A2E',
      },
      fontFamily: {
        mono: ['"VT323"', '"Major Mono Display"', 'monospace'],
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
