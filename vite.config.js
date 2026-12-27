import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // (Os textos das páginas passam por src/i18n: português ou inglês.)
  plugins: [react({ jsxImportSource: '@words' })],
  resolve: { alias: { '@words': fileURLToPath(new URL('./src/i18n', import.meta.url)) } },
  // O link do CV só aparece quando public/cv.pdf existe.
  define: { __HAS_CV__: JSON.stringify(existsSync(new URL('./public/cv.pdf', import.meta.url))) },
  server: { allowedHosts: ['.trycloudflare.com', '.loca.lt'] }
});
