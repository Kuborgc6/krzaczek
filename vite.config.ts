import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const sciezka = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: sciezka('src/strona'),
  plugins: [preact()],
  build: { outDir: sciezka('dist/strona'), emptyOutDir: true, assetsInlineLimit: 0 },
  server: { proxy: { '/api': 'http://localhost:8080' } },
});
