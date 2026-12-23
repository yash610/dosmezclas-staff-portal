/** @type {import('tailwindcss').Config} */
// Palette taken from dosmezclas.com: near black, white and burnt orange.
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        charcoal: {
          DEFAULT: '#0d0d0d',
          700: '#1a1a1a', // cards
          600: '#2a2a2a', // rows and controls inside cards
        },
        cream: '#ffffff',
        accent: {
          red:    '#c0392b',
          orange: '#be5a0f', // brand color, for fills with white text
          light:  '#f0a05c', // brand color for text on dark
          yellow: '#f1c40f',
          green:  '#3ecf7e', // text on dark
        },
      },
      fontFamily: {
        display: ['"Source Serif 4"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        warm: '0 10px 30px -10px rgba(0,0,0,0.45)',
      },
    },
  },
  plugins: [],
};
