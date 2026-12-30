import core from './core-ui/tailwind-preset.mjs';

/** @type {import('tailwindcss').Config} */
export default {
  presets: [core],
  content: ['./index.html', './src/**/*.{ts,tsx}', './core-ui/**/*.{ts,tsx}'],
};
