/**
 * Parcours utilisateur de bout en bout (sans navigateur) contre une instance
 * AREV démarrée : connexion, favoris, alerte, portefeuille, ordre, export CSV,
 * configuration de graphique, ticket de support, réinitialisation, déconnexion.
 *
 * Usage : BASE_URL=http://127.0.0.1:4000 node scripts/e2e-flow.mjs
 * (BASE_URL peut pointer vers le proxy Vite : http://127.0.0.1:5173)
 */
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4000';
const EMAIL = process.env.E2E_EMAIL ?? 'demo@arev.finance';
const PASSWORD = process.env.E2E_PASSWORD ?? 'Arev!Demo-2026';

let cookie = '';
let csrf = '';
const results = [];

function check(ok, label, extra = '') {
  results.push(`${ok ? '✓' : '✗'} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) process.exitCode = 1;
}

async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

const login = await call('/api/auth/login', { method: 'POST', body: { email: EMAIL, password: PASSWORD } });
check(login.status === 200 && Boolean(login.json?.data?.csrfToken), 'connexion');
csrf = login.json?.data?.csrfToken ?? '';

for (const [path, validate] of [
  ['/api/markets/global', (j) => j.data.totalMarketCap > 0],
  ['/api/markets/assets?page=1&pageSize=5', (j) => j.data.items.length === 5],
  ['/api/markets/assets/bitcoin', (j) => j.data.id === 'bitcoin'],
  ['/api/markets/assets/bitcoin/candles?timeframe=30D', (j) => j.data.candles.length > 10],
  ['/api/news', (j) => Array.isArray(j.data) && j.data.length > 0],
  ['/api/markets/radar', (j) => Array.isArray(j.data) && j.data.length > 0],
  ['/api/intelligence/dominance', (j) => j.data.sectors.length > 3],
  ['/api/compare?ids=bitcoin,ethereum&timeframe=30D', (j) => j.data.items.length === 2],
]) {
  const r = await call(path);
  check(r.status === 200 && validate(r.json), `GET ${path}`);
}

check([200, 201, 204].includes((await call('/api/watchlist', { method: 'POST', body: { assetId: 'solana' } })).status), 'ajout favori');
const watchlist = await call('/api/watchlist');
check(watchlist.json.data.some((w) => (w.assetId ?? w.asset_id) === 'solana'), 'favori persisté');

check([200, 201].includes((await call('/api/alerts', { method: 'POST', body: { assetId: 'ethereum', kind: 'change_24h_above', threshold: 4 } })).status), 'création alerte');
check((await call('/api/alerts/evaluate')).status === 200, 'évaluation des alertes');

const portfolios = await call('/api/portfolio');
check(portfolios.json.data.length > 0, 'portefeuille virtuel disponible');
const pfId = portfolios.json.data[0].id;
const trade = await call(`/api/portfolio/${pfId}/trade`, { method: 'POST', body: { assetId: 'ethereum', side: 'buy', quantity: 0.5 } });
check([200, 201].includes(trade.status), 'ordre simulé', trade.json?.error?.message ?? '');
check((await call(`/api/portfolio/${pfId}`)).json.simulationOnly === true, 'marqueur SIMULATION');

const csv = await fetch(`${BASE}/api/portfolio/${pfId}/export.csv`, { headers: { cookie } });
const csvText = await csv.text();
check(csv.status === 200 && csvText.includes('portfolio_id'), 'export CSV');

check(
  [200, 201].includes(
    (await call('/api/chart-configs', {
      method: 'POST',
      body: { name: 'BTC 30D', payload: { assetId: 'bitcoin', timeframe: '30D', kind: 'candles', indicators: { volume: true, rsi: true } } },
    })).status,
  ),
  'sauvegarde de configuration graphique',
);
const configs = await call('/api/chart-configs');
check(Array.isArray(configs.json.data) && configs.json.data.length > 0, 'configuration relue');

check(
  (await call('/api/support/tickets', {
    method: 'POST',
    body: { subject: 'Test e2e', category: 'data', message: 'Vérification du parcours complet de support.' },
  })).status === 201,
  'ticket créé',
);
const tickets = await call('/api/support/tickets');
check(tickets.json.data.length > 0 && tickets.json.data[0].messages.length > 0, 'ticket avec messages');

check((await call(`/api/portfolio/${pfId}/reset`, { method: 'POST' })).status === 200, 'réinitialisation du portefeuille');
check((await call('/api/auth/logout', { method: 'POST' })).status === 200, 'déconnexion');
check((await call('/api/auth/me')).json.data === null, 'session révoquée');

console.log(results.join('\n'));
console.log(process.exitCode ? 'ÉCHEC' : 'PARCOURS COMPLET OK');
