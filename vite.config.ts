import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Writes dist/sw.js: the service worker template plus the exact list of files
// to precache, and a version that changes whenever any shipped file changes.
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'keepsake-service-worker',
    apply: 'build',
    configResolved(config) { outDir = config.build.outDir; },
    writeBundle() {
      const files = (readdirSync(outDir, { recursive: true }) as string[])
        .map(f => f.split('\\').join('/'))
        .filter(f => !f.startsWith('.') && !f.includes('/.') && f !== 'sw.js' && /\.[a-z0-9]+$/i.test(f))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 12);
      const precache = ['./', ...files.filter(f => f !== 'index.html')];
      const template = readFileSync(resolve('service-worker.js'), 'utf8');
      writeFileSync(join(outDir, 'sw.js'), `const VERSION = ${JSON.stringify(version)};\nconst PRECACHE = ${JSON.stringify(precache)};\n${template}`);
    },
  };
}

export default defineConfig({
  // Relative URLs so the same build works at user.github.io/keepsake/ or on a custom domain.
  base: './',
  resolve: { alias: { '@': resolve('.') } },
  plugins: [react(), serviceWorker()],
  build: { outDir: 'dist', emptyOutDir: true },
});
