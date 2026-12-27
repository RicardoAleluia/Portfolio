import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // O link do CV só aparece quando public/cv.pdf existe.
  define: { __HAS_CV__: JSON.stringify(existsSync(new URL('./public/cv.pdf', import.meta.url))) },
  server: { allowedHosts: ['.trycloudflare.com', '.loca.lt'] }
});
