/**
 * Capture des réponses réelles de l'API AREV pour servir de fixtures aux tests
 * de rendu frontend (aucune donnée n'est inventée : elle vient du serveur).
 */
import { writeFileSync, mkdirSync } from 'node:fs';

const BASE = process.env.API_BASE ?? 'http://127.0.0.1:4000';
const PATHS = [
  '/api/markets/global',
  '/api/markets/assets?page=1&pageSize=250&sort=cap',
  '/api/markets/assets?page=1&pageSize=10&sort=cap',
  '/api/markets/assets/bitcoin',
  '/api/markets/assets/bitcoin/candles?timeframe=90D',
  '/api/markets/assets/ethereum/candles?timeframe=90D',
  '/api/markets/radar',
  '/api/news',
  '/api/events',
  '/api/whales',
  '/api/providers',
  '/api/compare?ids=bitcoin,ethereum,solana&timeframe=30D',
  '/api/intelligence/analyze?assetId=bitcoin',
  '/api/intelligence/dominance',
  '/api/support/status',
  '/api/support/faq',
  '/api/auth/me',
];

const out = {};
for (const p of PATHS) {
  const res = await fetch(BASE + p);
  const text = await res.text();
  out[p] = { status: res.status, body: JSON.parse(text || '{}') };
  console.log(res.status, p);
}
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/api-fixtures.json', JSON.stringify(out, null, 1));

// Génère aussi le module TypeScript utilisé par les tests frontend.
const entries = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v.body)}`);
const module = `/**
 * Fixtures de test : réponses RÉELLES capturées depuis le serveur AREV
 * (script : scripts/capture-fixtures.mjs). Aucune valeur n'est inventée.
 * Capturées le : ${new Date().toISOString()}
 */
export const FIXTURES: Record<string, unknown> = {
${entries.join(',\n')}
};
`;
writeFileSync('web/src/test/fixtures.ts', module);
console.log('fixtures written:', Object.keys(out).length);
