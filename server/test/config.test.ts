/**
 * Configuration : le `.env` de la racine doit être trouvé même quand le serveur
 * est lancé depuis `server/` (c'est ce que fait le script npm du workspace).
 * Un fichier ignoré en silence faisait tourner la production en mode par défaut.
 */
import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { dotEnvCandidates, resolvePublicUrl } from '../src/config.js';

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

describe('adresse publique par plateforme', () => {
  it('privilégie PUBLIC_URL', () => {
    expect(resolvePublicUrl({ PUBLIC_URL: 'https://arev.example' })).toBe('https://arev.example');
  });

  it('utilise RENDER_EXTERNAL_URL fournie par Render', () => {
    expect(resolvePublicUrl({ RENDER_EXTERNAL_URL: 'https://arev-test.onrender.com/' })).toBe(
      'https://arev-test.onrender.com',
    );
  });

  it('déduit l’adresse Fly.io du nom d’application', () => {
    expect(resolvePublicUrl({ FLY_APP_NAME: 'arev' })).toBe('https://arev.fly.dev');
  });

  it('garde localhost en développement', () => {
    expect(resolvePublicUrl({})).toBe('http://localhost:4000');
  });
});
