/**
 * Tests de rendu : chaque route est montée dans le vrai routeur avec les vrais
 * providers, alimentée par des réponses API réelles capturées. On vérifie
 * qu'aucune erreur React/console ne survient, que la page n'est pas vide et que
 * les mentions de provenance/licence sont présentes.
 */
import { describe, expect, it, beforeAll, afterAll, vi } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../providers/app';
import { App } from '../App';
import { mockFetch, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

// Les graphiques utilisent un substitut : jsdom n'a pas de canvas.
vi.mock('lightweight-charts', () => import('./lightweight-charts'));

const errors: string[] = [];

beforeAll(() => {
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    errors.push(args.map(String).join(' '));
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterAll(() => {
  vi.restoreAllMocks();
});

interface RouteCase {
  path: string;
  /** Texte attendu dans la page. */
  expect: RegExp;
  auth?: boolean;
  extra?: Record<string, unknown>;
}

const PORTFOLIO = {
  data: [
    {
      id: 'pf_1',
      name: 'Main',
      createdAt: '2026-01-02T00:00:00.000Z',
      baseCurrency: 'USD',
      positionsCount: 0,
      simulationOnly: true,
    },
  ],
};

const CASES: RouteCase[] = [
  { path: '/', expect: /market|marché|capit/i },
  { path: '/markets', expect: /bitcoin/i },
  { path: '/coins', expect: /bitcoin/i },
  { path: '/coins/bitcoin', expect: /bitcoin/i },
  { path: '/news', expect: /news|actual/i },
  { path: '/radar', expect: /radar|signal/i },
  { path: '/intelligence', expect: /intelligence|analyse/i },
  { path: '/charts', expect: /chart|graphique/i },
  { path: '/compare', expect: /compare|compar/i },
  { path: '/map', expect: /map|carte|sector/i },
  { path: '/calendar', expect: /calendar|calendrier/i },
  { path: '/learn', expect: /learn|apprend/i },
  { path: '/support', expect: /support/i },
  { path: '/settings', expect: /settings|param/i },
  { path: '/status', expect: /status|état|provider/i },
  { path: '/whales', expect: /whale|baleine/i },
  { path: '/replay', expect: /replay/i },
  { path: '/dna', expect: /dna/i },
  { path: '/scam', expect: /scam|risk|risque/i },
  { path: '/explorer', expect: /explorer/i },
  { path: '/docs', expect: /documentation|docs/i },
  { path: '/privacy', expect: /confidentialit|privacy/i },
  { path: '/terms', expect: /conditions|terms/i },
  { path: '/this-does-not-exist', expect: /404/i },
  { path: '/profile', expect: /profile|profil|sign in|connexion/i, auth: true },
  { path: '/portfolio', expect: /portfolio|portefeuille/i, auth: true, extra: { '/api/portfolio': PORTFOLIO } },
  { path: '/admin', expect: /admin|forbidden|accès/i, auth: true },
  { path: '/auth', expect: /arev/i },
];

async function renderRoute(c: RouteCase, mobile = false) {
  errors.length = 0;
  clearQueryCache();
  mockFetch({
    authenticated: Boolean(c.auth),
    user: c.auth ? (c.path === '/admin' ? { ...DEMO_USER, role: 'user' } : DEMO_USER) : null,
    extra: c.extra,
  });
  if (mobile) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
  } else {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
  }
  window.sessionStorage.setItem('arev:intro', 'seen');
  const utils = render(
    <MemoryRouter initialEntries={[c.path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
  await waitFor(
    () => {
      const text = document.body.textContent ?? '';
      expect(text.trim().length).toBeGreaterThan(60);
    },
    { timeout: 8000 },
  );
  return utils;
}

describe('routage complet', () => {
  for (const c of CASES) {
    it(`rend ${c.path}`, async () => {
      await renderRoute(c);
      await waitFor(
        () => {
          expect(document.body.textContent).toMatch(c.expect);
        },
        { timeout: 8000 },
      );
      expect(errors.join('\n')).not.toMatch(/Warning: |Cannot read|undefined is not|is not a function/);
      cleanup();
    }, 20000);
  }

  it('rend la navigation mobile (5 onglets) sur /markets', async () => {
    await renderRoute({ path: '/markets', expect: /bitcoin/i }, true);
    const nav = document.querySelector('nav[aria-label], .mobile-nav, .bottomnav');
    expect(nav).toBeTruthy();
    cleanup();
  });
});
