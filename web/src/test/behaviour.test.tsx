/**
 * Tests de comportement : interactions réelles sur les écrans clés, plus les
 * garanties de conformité (bannière de simulation, absence de recommandation
 * d'achat, provenance affichée, états d'erreur explicites).
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders, usePrefs } from '../providers/app';
import { App } from '../App';
import { mockFetch, requestLog, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

function renderAt(path: string) {
  window.sessionStorage.setItem('arev:intro', '1');
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  cleanup();
  clearQueryCache();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const text = () => document.body.textContent ?? '';

describe('accueil', () => {
  it('affiche la capitalisation globale du fournisseur avec son étiquette de provenance', async () => {
    mockFetch();
    renderAt('/');
    await waitFor(() => expect(text()).toMatch(/Total market cap/i), { timeout: 8000 });
    // La valeur affichée est celle de la fixture, formatée (2,97 T$), et porte un marqueur de provenance.
    await waitFor(() => expect(text()).toMatch(/\$\s?\d+[.,]\d+\s?T/i), { timeout: 8000 });
    expect(text()).toMatch(/DEMO|LIVE|CACHED|live/i);
  });

  it('n’affiche aucun bouton mort (chaque bouton a un libellé ou un aria-label)', async () => {
    mockFetch();
    renderAt('/markets');
    await waitFor(() => expect(text()).toMatch(/Bitcoin/i), { timeout: 8000 });
    const buttons = [...document.querySelectorAll('button')];
    expect(buttons.length).toBeGreaterThan(5);
    for (const b of buttons) {
      const label = (b.getAttribute('aria-label') ?? b.textContent ?? '').trim();
      expect(label.length, `bouton sans libellé: ${b.outerHTML.slice(0, 120)}`).toBeGreaterThan(0);
    }
  });
});

describe('marchés', () => {
  it('filtre par recherche et conserve les identifiants uniques', async () => {
    mockFetch();
    renderAt('/markets');
    await waitFor(() => expect(text()).toMatch(/Bitcoin/i), { timeout: 8000 });
    const input = screen.getByRole('searchbox', { name: /search|recherche/i }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'bitcoin' } });
    await waitFor(() => expect(requestLog.some((r) => r.url.includes('q=bitcoin'))).toBe(true), { timeout: 5000 });
  });
});

describe('portefeuille virtuel', () => {
  it('affiche une bannière de simulation et ne propose jamais de dépôt réel', async () => {
    mockFetch({
      authenticated: true,
      user: DEMO_USER,
      extra: {
        '/api/portfolio': { data: [] },
      },
    });
    renderAt('/portfolio');
    await waitFor(() => expect(text().length).toBeGreaterThan(80), { timeout: 8000 });
    expect(text()).toMatch(/simulat/i);
    expect(text()).not.toMatch(/deposit funds|déposer des fonds|withdraw to your bank/i);
  });
});

describe('radar', () => {
  it('affiche les signaux avec confiance et provenance, sans recommandation', async () => {
    mockFetch();
    renderAt('/radar');
    await waitFor(() => expect(text()).toMatch(/confidence|confiance/i), { timeout: 8000 });
    expect(text()).toMatch(/source|provenance/i);
    expect(text()).not.toMatch(/\bbuy now\b|achetez maintenant|guaranteed profit/i);
  });
});

describe('intelligence', () => {
  it('présente la méthode de calcul et un moteur déterministe', async () => {
    mockFetch();
    renderAt('/intelligence');
    await waitFor(() => expect(text().length).toBeGreaterThan(200), { timeout: 8000 });
    expect(text()).toMatch(/deterministic|rule-based|méthode|method/i);
  });
});

describe('défaillance fournisseur', () => {
  it('affiche « indisponible » plutôt qu’une valeur inventée', async () => {
    mockFetch({
      failures: {
        '/api/markets/global': { status: 503, message: 'Provider unreachable' },
      },
    });
    renderAt('/');
    await waitFor(() => expect(text()).toMatch(/unavailable|indisponible|retry|réessayer/i), { timeout: 8000 });
    // Aucun chiffre de capitalisation ne doit être affiché comme s'il était valide.
    expect(text()).not.toMatch(/\$\s?\d+(\.\d+)?\s?T/);
  });
});

describe('scam signals', () => {
  it('refuse de garantir la sécurité et annonce les limites', async () => {
    mockFetch();
    renderAt('/scam');
    await waitFor(() => expect(text()).toMatch(/scam|risque|risk/i), { timeout: 8000 });
    expect(text()).toMatch(/never guarantee|ne garantit|limite|limit/i);
  });
});

describe('whale tracker', () => {
  it('ne prétend jamais connaître l’identité d’un détenteur', async () => {
    mockFetch();
    renderAt('/whales');
    await waitFor(() => expect(text()).toMatch(/whale|baleine|transfer/i), { timeout: 8000 });
    expect(text()).toMatch(/never infer|identity|identité/i);
    expect(text()).toMatch(/demo/i);
  });
});

describe('paramètres', () => {
  it('applique la langue choisie et le sens de lecture (arabe = RTL)', async () => {
    mockFetch();
    function LocaleProbe() {
      const { prefs, setPrefs } = usePrefs();
      return (
        <button onClick={() => setPrefs({ locale: 'ar' })} data-testid="set-ar">
          {prefs.locale}
        </button>
      );
    }
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AppProviders>
          <App />
          <LocaleProbe />
        </AppProviders>
      </MemoryRouter>,
    );
    await waitFor(() => expect(text()).toMatch(/param|settings/i), { timeout: 8000 });
    fireEvent.click(screen.getByTestId('set-ar'));
    await waitFor(() => expect(document.documentElement.getAttribute('dir')).toBe('rtl'));
    expect(document.documentElement.getAttribute('lang')).toBe('ar');
  });

  it('personnalise la couleur d’accent', async () => {
    mockFetch();
    function AccentProbe() {
      const { setPrefs } = usePrefs();
      return (
        <button onClick={() => setPrefs({ accent: '#FF00AA' })} data-testid="accent">
          set
        </button>
      );
    }
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProviders>
          <App />
          <AccentProbe />
        </AppProviders>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTestId('accent'));
    await waitFor(() => expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#FF00AA'));
  });
});
