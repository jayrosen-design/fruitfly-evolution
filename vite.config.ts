import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Writes a service worker that stores every built file, so an installed copy opens without a network. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const built = Object.entries(bundle).map(
        ([name, f]) => [name, f.type === 'chunk' ? f.code : f.source] as const,
      );
      const fixed = readdirSync('public').map((name) => [name, readFileSync(`public/${name}`)] as const);
      const hash = createHash('sha256');
      [...built, ...fixed].forEach(([name, data]) => hash.update(name).update(data));
      const files = [
        './',
        ...[...built, ...fixed].map(([name]) => `./${name}`).filter((n) => n !== './index.html'),
      ];
      const source = readFileSync('src/app/service-worker.js', 'utf8')
        .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace('[/* __FILES__ */]', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // Relative addresses, so the build works from any folder on any host.
  base: './',
  plugins: [react(), offline()],
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 },
});
