import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f3f7f8',
          100: '#e8eef0',
          200: '#cbdce0',
          300: '#adc9cf',
          400: '#739ba7',
          500: '#497685',
          600: '#3c5f6e',
          700: '#314d5a',
          800: '#283f48',
          900: '#1e3138'
        }
      }
    }
  },
  plugins: [],
};

export default config;
