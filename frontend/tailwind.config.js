/** @type {import('tailwindcss').Config} */
const path = require('path');

module.exports = {
  content: [
    path.join(__dirname, 'public/**/*.html'),
    path.join(__dirname, 'src/js/**/*.js'),
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#edf4ef',
          100: '#d9e7dd',
          500: '#387454',
          600: '#1b4332',
          700: '#153728',
          900: '#102d20',
        },
      },
    },
  },
  plugins: [],
};
