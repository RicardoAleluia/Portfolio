import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, runnerImport } from 'vite';
import react from '@vitejs/plugin-react';

const shared = {
  // (Os textos das páginas passam por src/i18n: português ou inglês.)
  plugins: [react({ jsxImportSource: '@words' })],
  resolve: { alias: { '@words': fileURLToPath(new URL('./src/i18n', import.meta.url)) } },
  // O link do CV só aparece quando public/cv.pdf existe.
  define: { __HAS_CV__: JSON.stringify(existsSync(new URL('./public/cv.pdf', import.meta.url))) }
};

// Para o Google: o conteúdo em texto dentro do index.html, quem é a pessoa (schema.org) e o sitemap.xml.
// (Só o texto: sem folhas de estilo.)
const unstyled = { name: 'unstyled', enforce: 'pre', resolveId: id => (id.endsWith('.css') ? '\0unstyled' : null), load: id => (id === '\0unstyled' ? '' : null) };
const findable = {
  name: 'findable',
  apply: 'build',
  async buildStart() {
    const { module } = await runnerImport(fileURLToPath(new URL('./src/prerender.jsx', import.meta.url)), { configFile: false, ...shared, plugins: [unstyled, ...shared.plugins] });
    const page = { text: module.text(), about: JSON.stringify(module.about()).replace(/</g, '\\u003c') };
    if (/\[(preencher|projeto|tecnologia)/i.test(page.text)) this.error('Há texto por preencher no que vai para o Google.');
    this.emitFile({
      type: 'asset',
      fileName: 'sitemap.xml',
      source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${module.SITE}</loc>
    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>
    <image:image><image:loc>${module.PHOTO}</image:loc></image:image>
    <image:image><image:loc>${module.SITE}og.jpg</image:loc></image:image>
  </url>
</urlset>
`
    });
    findable.page = page;
  },
  transformIndexHtml: html =>
    html
      .replace('<div id="root"></div>', () => `<div id="root">${findable.page.text}</div>`)
      .replace('</head>', () => `  <script type="application/ld+json">${findable.page.about}</script>\n</head>`)
};

export default defineConfig({
  ...shared,
  plugins: [...shared.plugins, findable],
  server: { allowedHosts: ['.trycloudflare.com', '.loca.lt'] }
});
