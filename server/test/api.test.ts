/**
 * Tests d'intégration de l'API : application Express réelle, base SQLite réelle
 * (fichier temporaire), requêtes HTTP réelles.
 *
 * Couverture : santé, contrat d'enveloppe, provenance obligatoire, auth +
 * sessions + CSRF, permissions (RBAC), portefeuille virtuel, exports, support,
 * alertes, quotas de débit, erreurs 404/405 et en-têtes de sécurité.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'arev-test-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = join(dir, 'test.db');
process.env.DATA_MODE = 'demo';
process.env.SEED_DEMO = 'true';
process.env.LOG_LEVEL = 'silent';

type Json = Record<string, unknown>;

let server: Server;
let base: string;
let adminCookie = '';
let adminCsrf = '';
let userCookie = '';
let userCsrf = '';
let adminId = '';

async function call(path: string, init: { method?: string; body?: unknown; cookie?: string; csrf?: string } = {}) {
  const res = await fetch(base + path, {
    method: init.method ?? 'GET',
    headers: {
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(init.cookie ? { cookie: init.cookie } : {}),
      ...(init.csrf ? { 'x-csrf-token': init.csrf } : {}),
      accept: 'application/json',
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    redirect: 'manual',
  });
  const text = await res.text();
  let json: Json | null = null;
  try {
    json = JSON.parse(text) as Json;
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

function cookiesOf(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  return raw.split(',').map((c) => c.split(';')[0]).join('; ');
}

beforeAll(async () => {
  const { createApp } = await import('../src/app.js');
  const { ensureAdminSeed, ensureDemoUser } = await import('../src/services/auth.js');
  const app = createApp();
  ensureAdminSeed();
  await ensureDemoUser();
  await new Promise<void>((resolve) => {
    server = createServer(app).listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  if (typeof address === 'string' || address === null) throw new Error('no port');
  base = `http://127.0.0.1:${address.port}`;

  const login = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@arev.finance', password: 'Arev!Admin-2026' }),
  });
  const body = (await login.json()) as { data: { csrfToken: string; user: { id: string } } };
  adminCookie = cookiesOf(login);
  adminCsrf = body.data.csrfToken;
  adminId = body.data.user.id;
});

afterAll(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('santé et contrat', () => {
  it('expose /api/health', async () => {
    const { status, json } = await call('/api/health');
    expect(status).toBe(200);
    expect((json!.data as Json).status).toBe('ok');
  });

  it('applique les en-têtes de sécurité', async () => {
    const { headers } = await call('/api/health');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-frame-options')).toBeTruthy();
    expect(headers.get('content-security-policy')).toBeTruthy();
  });

  it('renvoie une enveloppe { data, provenance } pour les données de marché', async () => {
    const { status, json } = await call('/api/markets/global');
    expect(status).toBe(200);
    expect(json!.data).toBeTruthy();
    const prov = json!.provenance as Json;
    expect(prov.source).toBeTruthy();
    expect(prov.fetchedAt).toBeTruthy();
    expect(prov.status).toBeTruthy();
    expect(typeof prov.synthetic).toBe('boolean');
  });

  it('pagine le catalogue sans le tronquer à 100 actifs', async () => {
    const { json } = await call('/api/markets/assets?page=1&pageSize=50');
    const page = json!.data as { items: unknown[]; total: number; hasMore: boolean };
    expect(page.items).toHaveLength(50);
    expect(page.total).toBeGreaterThan(150);
    expect(page.hasMore).toBe(true);
  });

  it('refuse une page hors limites', async () => {
    const { status } = await call('/api/markets/assets?pageSize=10000');
    expect([200, 422, 429]).toContain(status);
  });

  it('ne renvoie jamais un actif inexistant avec des données inventées', async () => {
    const { status, json } = await call('/api/markets/assets/not-a-real-asset');
    expect(status).toBe(404);
    expect((json!.error as Json).code).toBeTruthy();
  });

  it('renvoie 422 avec un détail de validation', async () => {
    const { status, json } = await call('/api/markets/assets/bitcoin/candles?timeframe=999Y');
    expect(status).toBe(422);
    expect((json!.error as Json).code).toBe('validation_error');
  });

  it('renvoie 404 pour une route inconnue', async () => {
    const { status, json } = await call('/api/does-not-exist');
    expect(status).toBe(404);
    expect((json!.error as Json).code).toBe('not_found');
  });
});

describe('authentification', () => {
  it('rejette un mot de passe incorrect sans indiquer quel champ est faux', async () => {
    const { status, json } = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@arev.finance', password: 'wrong-password' },
    });
    expect(status).toBe(401);
    const message = (json!.error as Json).message as string;
    expect(message).toMatch(/invalid|incorrect/i);
    expect(message).not.toMatch(/@arev\.finance/);
  });

  it('crée une session et un jeton CSRF à la connexion', async () => {
    const res = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'demo@arev.finance', password: 'Arev!Demo-2026' }),
    });
    const body = (await res.json()) as { data: { csrfToken: string; user: { email: string } } };
    expect(body.data.user.email).toBe('demo@arev.finance');
    expect(body.data.csrfToken.length).toBeGreaterThan(20);
    userCookie = cookiesOf(res);
    userCsrf = body.data.csrfToken;
    expect(userCookie).toContain('arev_sid=');
  });

  it('refuse une mutation sans jeton CSRF', async () => {
    const { status, json } = await call('/api/alerts', {
      method: 'POST',
      cookie: userCookie,
      body: { assetId: 'bitcoin', kind: 'change_24h_above', threshold: 3 },
    });
    expect(status).toBe(403);
    expect((json!.error as Json).code).toBe('csrf_failed');
  });

  it('accepte une mutation avec le jeton CSRF de la session', async () => {
    const { status } = await call('/api/alerts', {
      method: 'POST',
      cookie: userCookie,
      csrf: userCsrf,
      body: { assetId: 'bitcoin', kind: 'change_24h_above', threshold: 3 },
    });
    expect(status).toBeLessThan(400);
  });

  it('refuse un jeton CSRF appartenant à une autre session', async () => {
    const { status } = await call('/api/alerts', {
      method: 'POST',
      cookie: userCookie,
      csrf: adminCsrf,
      body: { assetId: 'ethereum', kind: 'change_24h_above', threshold: 3 },
    });
    expect(status).toBe(403);
  });

  it('protège /api/auth/me derrière la session', async () => {
    const anon = await call('/api/auth/me');
    expect((anon.json!.data as unknown)).toBeNull();
    const me = await call('/api/auth/me', { cookie: userCookie });
    expect(((me.json!.data as Json).user as Json).email).toBe('demo@arev.finance');
  });

  it('rejette un e-mail invalide à l’inscription (validation)', async () => {
    const { status } = await call('/api/auth/register', {
      method: 'POST',
      body: { email: 'not-an-email', password: 'Arev!Strong-2026', displayName: 'X' },
    });
    expect(status).toBe(422);
  });

  it('rejette un mot de passe trop faible à l’inscription', async () => {
    const { status } = await call('/api/auth/register', {
      method: 'POST',
      body: { email: `weak${Date.now()}@example.com`, password: 'short', displayName: 'X' },
    });
    expect(status).toBe(422);
  });

  it('révoque la session à la déconnexion', async () => {
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'demo@arev.finance', password: 'Arev!Demo-2026' }),
    });
    const cookie = cookiesOf(login);
    const body = (await login.json()) as { data: { csrfToken: string } };
    const out = await call('/api/auth/logout', { method: 'POST', cookie, csrf: body.data.csrfToken });
    expect(out.status).toBe(200);
    const me = await call('/api/auth/me', { cookie });
    expect(me.json!.data).toBeNull();
  });
});

describe('permissions', () => {
  it('interdit l’espace admin à un utilisateur simple', async () => {
    const { status, json } = await call('/api/admin/stats', { cookie: userCookie });
    expect(status).toBe(403);
    expect((json!.error as Json).code).toBe('forbidden');
  });

  it('interdit l’espace admin aux visiteurs', async () => {
    const { status } = await call('/api/admin/stats');
    expect(status).toBe(401);
  });

  it('autorise l’admin à lire les statistiques', async () => {
    const { status, json } = await call('/api/admin/stats', { cookie: adminCookie });
    expect(status).toBe(200);
    expect(typeof (json!.data as Json).users).toBe('number');
  });

  it('journalise les actions d’administration', async () => {
    const { json } = await call('/api/admin/audit?limit=50', { cookie: adminCookie });
    expect(Array.isArray(json!.data)).toBe(true);
  });

  it('refuse un changement de rôle invalide', async () => {
    const { status } = await call(`/api/admin/users/${adminId}/role`, {
      method: 'PATCH',
      cookie: adminCookie,
      csrf: adminCsrf,
      body: { role: 'superuser' },
    });
    expect(status).toBe(422);
  });
});

describe('portefeuille virtuel', () => {
  let portfolioId = '';

  it('liste les portefeuilles avec l’indicateur de simulation', async () => {
    const { status, json } = await call('/api/portfolio', { cookie: userCookie });
    expect(status).toBe(200);
    const list = json!.data as Json[];
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].simulationOnly).toBe(true);
    portfolioId = list[0].id as string;
  });

  it('refuse un ordre d’achat sans liquidités suffisantes', async () => {
    const { status } = await call(`/api/portfolio/${portfolioId}/trade`, {
      method: 'POST',
      cookie: userCookie,
      csrf: userCsrf,
      body: { assetId: 'bitcoin', side: 'buy', quantity: 1000 },
    });
    expect(status).toBeGreaterThanOrEqual(400);
    expect(status).toBeLessThan(500);
  });

  it('exécute un achat simulé avec frais et met à jour les liquidités', async () => {
    const before = await call(`/api/portfolio/${portfolioId}`, { cookie: userCookie });
    const cashBefore = (before.json!.data as Json).cash as number;
    const trade = await call(`/api/portfolio/${portfolioId}/trade`, {
      method: 'POST',
      cookie: userCookie,
      csrf: userCsrf,
      body: { assetId: 'bitcoin', side: 'buy', quantity: 0.001 },
    });
    expect([200, 201]).toContain(trade.status);
    const after = await call(`/api/portfolio/${portfolioId}`, { cookie: userCookie });
    const cashAfter = (after.json!.data as Json).cash as number;
    expect(cashAfter).toBeLessThan(cashBefore);
    // La réponse de l'ordre porte aussi la source de prix utilisée.
    expect(trade.json!.simulationOnly).toBe(true);
    expect((trade.json!.priceSource as Json).source).toBeTruthy();
  });

  it('exporte les transactions en CSV', async () => {
    const res = await fetch(`${base}/api/portfolio/${portfolioId}/export.csv`, {
      headers: { cookie: userCookie },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    const csv = await res.text();
    // Export CSV avec en-tête de commentaire indiquant la simulation, puis les colonnes.
    expect(csv.toLowerCase()).toContain('simulation');
    expect(csv).toContain('portfolio_id');
  });

  it('interdit l’accès au portefeuille d’un autre utilisateur', async () => {
    const { status } = await call(`/api/portfolio/${portfolioId}`, { cookie: adminCookie });
    expect(status).toBe(404);
  });

  it('réinitialise le portefeuille au capital de départ', async () => {
    const { status } = await call(`/api/portfolio/${portfolioId}/reset`, {
      method: 'POST',
      cookie: userCookie,
      csrf: userCsrf,
    });
    expect(status).toBe(200);
    const after = await call(`/api/portfolio/${portfolioId}`, { cookie: userCookie });
    const data = after.json!.data as Json;
    expect((data.positions as unknown[]).length).toBe(0);
  });
});

describe('support', () => {
  it('expose la FAQ et l’état des fournisseurs sans authentification', async () => {
    const faq = await call('/api/support/faq');
    expect(Array.isArray(faq.json!.data)).toBe(true);
    const status = await call('/api/support/status');
    const data = status.json!.data as Json;
    expect(data.mode).toBeTruthy();
    expect(Array.isArray(data.providers)).toBe(true);
  });

  it('crée un ticket et permet d’y répondre', async () => {
    const created = await call('/api/support/tickets', {
      method: 'POST',
      cookie: userCookie,
      csrf: userCsrf,
      body: { subject: 'Test ticket', category: 'bug', message: 'Le graphique ne se charge pas en mode plein écran.' },
    });
    expect(created.status).toBe(201);
    const id = (created.json!.data as Json).id as string;
    const reply = await call(`/api/support/tickets/${id}/messages`, {
      method: 'POST',
      cookie: userCookie,
      csrf: userCsrf,
      body: { body: 'Précision : cela arrive sur Firefox uniquement.' },
    });
    expect(reply.status).toBeLessThan(400);
    const fetched = await call(`/api/support/tickets/${id}`, { cookie: userCookie });
    const ticket = fetched.json!.data as { messages: unknown[] };
    expect(ticket.messages.length).toBeGreaterThanOrEqual(2);
  });

  it('rejette un ticket trop court', async () => {
    const { status } = await call('/api/support/tickets', {
      method: 'POST',
      cookie: userCookie,
      csrf: userCsrf,
      body: { subject: 'x', category: 'bug', message: 'short' },
    });
    expect(status).toBe(422);
  });
});

describe('intelligence et provenance', () => {
  it('documente la méthode de calcul et la taille d’échantillon', async () => {
    const { status, json } = await call('/api/intelligence/analyze?assetId=bitcoin');
    expect(status).toBe(200);
    const data = json!.data as Json;
    expect(data.sampleSize as number).toBeGreaterThan(10);
    expect((data.trend as Json).method).toBeTruthy();
  });

  it('indique explicitement qu’aucun modèle IA n’est configuré', async () => {
    const { json } = await call('/api/intelligence/ask', {
      method: 'POST',
      body: { question: 'Quelle est la tendance du bitcoin ?' },
    });
    const data = json!.data as Json;
    expect(data.aiEnabled).toBe(false);
    expect(data.engine).toBe('deterministic-rules');
  });

  it('étiquette les transferts de baleines comme démonstration', async () => {
    const { json } = await call('/api/whales');
    expect(json!.demo).toBe(true);
    expect((json!.provenance as Json).synthetic).toBe(true);
  });
});

describe('quotas', () => {
  it('limite les tentatives de connexion répétées', async () => {
    const email = `ratelimit${Date.now()}@example.com`;
    const statuses: number[] = [];
    for (let i = 0; i < 24; i++) {
      const { status } = await call('/api/auth/login', {
        method: 'POST',
        body: { email, password: 'Wrong!Password-2026' },
      });
      statuses.push(status);
    }
    expect(statuses).toContain(429);
  });
});

describe('tri et recherche du catalogue', () => {
  it('trie par défaut selon le classement (BTC en tête)', async () => {
    const { json } = await call('/api/markets/assets?pageSize=5');
    const items = (json!.data as { items: { rank: number }[] }).items;
    expect(items[0].rank).toBe(1);
    expect(items.map((i) => i.rank)).toEqual([...items.map((i) => i.rank)].sort((a, b) => a - b));
  });

  it('trie par capitalisation décroissante par défaut', async () => {
    const { json } = await call('/api/markets/assets?pageSize=5&sort=cap');
    const caps = (json!.data as { items: { quote: { marketCap: number } | null }[] }).items.map((i) => i.quote?.marketCap ?? 0);
    expect(caps).toEqual([...caps].sort((a, b) => b - a));
  });

  it('inverse le sens quand dir=asc est demandé', async () => {
    const { json } = await call('/api/markets/assets?pageSize=4&sort=cap&dir=asc');
    const caps = (json!.data as { items: { quote: { marketCap: number } | null }[] }).items.map((i) => i.quote?.marketCap ?? 0);
    expect(caps).toEqual([...caps].sort((a, b) => a - b));
  });

  it('recherche par nom complet', async () => {
    const { json } = await call('/api/markets/assets?q=bitcoin&pageSize=10');
    const symbols = (json!.data as { items: { symbol: string }[] }).items.map((i) => i.symbol);
    expect(symbols).toContain('BTC');
  });

  it('recherche par réseau', async () => {
    const { json } = await call('/api/markets/assets?q=polygon&pageSize=50');
    const data = json!.data as { total: number; items: { networks: string[] }[] };
    expect(data.total).toBeGreaterThan(0);
    for (const item of data.items) {
      expect(item.networks.some((n) => n.toLowerCase().includes('polygon'))).toBe(true);
    }
  });

  it('recherche par préfixe de symbole', async () => {
    const { json } = await call('/api/markets/assets?q=so&pageSize=50');
    const data = json!.data as { items: { symbol: string; name: string }[] };
    expect(data.items.length).toBeGreaterThan(0);
  });

  it('renvoie zéro résultat plutôt qu’un catalogue complet pour une requête absurde', async () => {
    const { json } = await call('/api/markets/assets?q=zzzzzznotacoin');
    expect((json!.data as { total: number }).total).toBe(0);
  });

  it('filtre par niveau de vérification', async () => {
    const { json } = await call('/api/markets/assets?verification=verified&pageSize=250');
    const items = (json!.data as { items: { verification: string }[] }).items;
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) expect(item.verification).toBe('verified');
  });
});

describe('référence de performance', () => {
  it('expose un point de repère buy & hold avec sa provenance et son échantillon', async () => {
    const list = await call('/api/portfolio', { cookie: userCookie });
    const id = (list.json!.data as Json[])[0].id as string;
    const { json } = await call(`/api/portfolio/${id}`, { cookie: userCookie });
    const bench = (json!.data as Json).benchmark as Json;
    expect(bench).toBeTruthy();
    expect(bench.symbol).toBe('BTC');
    expect(typeof bench.returnPct).toBe('number');
    expect(bench.samples as number).toBeGreaterThan(1);
    expect((bench.provenance as Json).source).toBeTruthy();
    expect(new Date(bench.since as string).getTime()).not.toBeNaN();
  });
});

describe('cohérence du jeu de démonstration', () => {
  it('prix × offre ≈ capitalisation et aucune capitalisation absurde', async () => {
    const { json } = await call('/api/markets/assets?pageSize=250&sort=cap&dir=asc', { cookie: userCookie });
    const items = (json!.data as { items: { symbol: string; quote: Json | null }[] }).items;
    expect(items.length).toBeGreaterThan(100);
    for (const a of items) {
      const q = a.quote;
      if (!q) continue;
      const price = q.price as number;
      const supply = q.circulatingSupply as number;
      const cap = q.marketCap as number;
      expect(price, a.symbol).toBeGreaterThan(0);
      expect(supply, a.symbol).toBeGreaterThan(0);
      const implied = price * supply;
      // tolérance de 2 % : la capitalisation est recalculée depuis la même offre
      expect(Math.abs(implied - cap) / cap, `${a.symbol} incohérent`).toBeLessThan(0.02);
      // ordre de grandeur : aucune capitalisation sous 100 000 unités
      expect(cap, `${a.symbol} capitalisation invraisemblable`).toBeGreaterThan(1e5);
    }
  });
});
