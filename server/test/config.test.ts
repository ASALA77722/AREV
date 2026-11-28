/**
 * Configuration : le `.env` de la racine doit être trouvé même quand le serveur
 * est lancé depuis `server/` (c'est ce que fait le script npm du workspace).
 * Un fichier ignoré en silence faisait tourner la production en mode par défaut.
 */
import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { dotEnvCandidates } from '../src/config.js';

describe('résolution du fichier .env', () => {
  it('cherche d’abord dans le répertoire courant, puis à la racine du dépôt', () => {
    const [first, second] = dotEnvCandidates('/repo/server', '/repo');
    expect(first).toBe('/repo/server/.env');
    expect(second).toBe('/repo/.env');
  });

  it('retourne des chemins absolus distincts', () => {
    const [a, b] = dotEnvCandidates('server', '.');
    expect(a).toBe(resolve('server', '.env'));
    expect(b).toBe(resolve('.env'));
    expect(a).not.toBe(b);
  });
});
