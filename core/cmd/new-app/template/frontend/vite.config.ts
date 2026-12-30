import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@core/ui': '/core-ui/index.ts' },
    preserveSymlinks: true, // core-ui is a link; its imports resolve from here
  },
});
