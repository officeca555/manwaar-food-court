import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The menu's own files (config.js, supa-shim.js, ads.js, img/) are served from /public as-is.
export default defineConfig({
  plugins: [react()],
  appType: 'spa', // so /t-5 opens the app in dev and preview
  build: { chunkSizeWarningLimit: 1500 }, // the original menu is one large page on purpose
});
