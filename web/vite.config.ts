import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Le frontend appelle toujours des URL relatives `/api/...`.
 * En développement, Vite proxifie vers le serveur AREV : le navigateur de
 * l'utilisateur n'a jamais besoin de connaître l'hôte du backend, ce qui
 * garantit le fonctionnement derrière le proxy de prévisualisation.
 */
/**
 * Le code partagé est écrit en TypeScript mais importe ses modules voisins avec
 * l'extension `.js` (obligatoire pour Node en ESM). Le navigateur, lui, ne sait
 * résoudre que le fichier `.ts` réel : sans ce petit plugin, Vite renvoie
 * l'index HTML à la place du module et l'application resterait blanche.
 */
function resolveTsFromJs() {
  return {
    name: 'arev-resolve-ts-from-js',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !source.startsWith('.') || !source.endsWith('.js')) return null;
      const base = importer.split('?')[0];
      if (!base.includes('/packages/shared/src/')) return null;
      const candidate = new URL(source.replace(/\.js$/, '.ts'), `file://${base}`).pathname;
      try {
        if (existsSync(candidate)) return candidate;
      } catch {
        return null;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [resolveTsFromJs(), react()],
  resolve: {
    alias: {
      // Le paquet partagé est consommé en source par le bundler (pas besoin de
      // build préalable) tandis que Node, en production, résout `dist/`.
      '@arev/shared': fileURLToPath(new URL('../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.API_ORIGIN ?? 'http://127.0.0.1:4000',
        changeOrigin: false,
        ws: false,
      },
    },
  },
  preview: { host: '0.0.0.0', port: 4173, allowedHosts: true },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 900 },
});
