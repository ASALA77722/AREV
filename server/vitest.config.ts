import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // Voir test/support/sqlite-shim.ts : Node 22 fournit `node:sqlite` mais
      // Vite ne le liste pas encore comme module intégré.
      'node:sqlite': fileURLToPath(new URL('./test/support/sqlite-shim.ts', import.meta.url)),
      '@arev/shared': fileURLToPath(new URL('../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Les tests d'API partagent une base SQLite : exécution séquentielle.
    fileParallelism: false,
    env: {
      DATA_MODE: 'demo',
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
    },
  },
});
