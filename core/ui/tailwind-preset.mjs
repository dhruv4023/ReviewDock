// Design tokens of core/ui as Tailwind colors. The values live in theme.css, so
// an app can restyle everything by overriding the CSS variables.
const token = name => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: [],
  theme: {
    extend: {
      colors: {
        void: token('void'), // terminals, code
        canvas: token('canvas'), // page background, wells inside panels
        surface: token('surface'), // panels, bars
        raised: token('raised'), // buttons, chips
        hover: token('hover'),
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        fg: token('fg'),
        soft: token('soft'),
        muted: token('muted'),
        subtle: token('subtle'),
        faint: token('faint'),
        accent: { DEFAULT: token('accent'), fg: token('accent-fg') },
        ok: token('ok'),
        warn: token('warn'),
        danger: token('danger'),
        info: token('info'),
        violet: token('violet'),
      },
      fontFamily: {
        sans: ['"Geist Variable"', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono Variable"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgb(var(--c-accent) / .35), 0 0 18px -4px rgb(var(--c-accent) / .45)',
        pop: '0 24px 60px -12px rgb(0 0 0 / .7)',
      },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { rise: 'rise .18s ease-out' },
    },
  },
};
