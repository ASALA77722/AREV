/**
 * Substitut de chargement pour `node:sqlite` dans les tests.
 *
 * Node 22 expose `node:sqlite` (expérimental) mais Vite ne le reconnaît pas
 * encore comme module intégré et tenterait de le bundler. Ce module le charge
 * à l'exécution via `createRequire`, ce qui laisse Node résoudre le vrai
 * module intégré. Le comportement testé est donc bien celui de production.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: typeof import('node:sqlite').DatabaseSync;
};
