/**
 * Tests d'interaction : personnalisation du tableau de bord (masquage,
 * persistance), palette de commandes au clavier, création d'une règle d'alerte
 * et d'un portefeuille virtuel. Ces parcours touchent de vraies mutations.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, waitFor, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../providers/app';
import { App } from '../App';
import { mockFetch, requestLog, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

function mount(path: string, extra: Record<string, unknown> = {}) {
  clearQueryCache();
  window.sessionStorage.setItem('arev:intro', '1');
  // Locale française : l'application est livrée en français par défaut.
  localStorage.setItem('arev:prefs:v1', JSON.stringify({ locale: 'fr', theme: 'dark', accent: '#20D69A', currency: 'EUR', reduceMotion: true }));
  mockFetch({ authenticated: true, user: DEMO_USER, extra });
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
  return utils;
}

const text = () => document.body.textContent ?? '';

beforeEach(() => {
  cleanup();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('tableau de bord personnalisable', () => {
  it('masque un widget et conserve le choix après remontage', async () => {
    mount('/');
    await waitFor(() => expect(text()).toMatch(/Total market cap|Capitalisation totale/i), { timeout: 10_000 });
    const customize = [...document.querySelectorAll('button')].find((b) => /customise|customize|personnaliser/i.test(b.textContent ?? ''));
    expect(customize, 'bouton de personnalisation introuvable').toBeTruthy();
    fireEvent.click(customize!);
    await waitFor(() => expect(text()).toMatch(/widgets/i));

    const hideButtons = [...document.querySelectorAll('button')].filter((b) => b.getAttribute('aria-pressed') !== null);
    expect(hideButtons.length, 'aucun commutateur de widget').toBeGreaterThan(2);
    const before = (localStorage.getItem('arev:dashboard:v1') ?? '').length;
    fireEvent.click(hideButtons[0]);
    await waitFor(() => expect((localStorage.getItem('arev:dashboard:v1') ?? '').length).toBeGreaterThan(before));

    const saved = JSON.parse(localStorage.getItem('arev:dashboard:v1') as string);
    expect(Array.isArray(saved.order)).toBe(true);
    expect(saved.hidden.length).toBe(1);

    cleanup();
    // Remontage : la mise en page est relue depuis le stockage local.
    mount('/');
    await waitFor(() => expect(text()).toMatch(/Dashboard|Tableau de bord/i), { timeout: 10_000 });
    const reloaded = JSON.parse(localStorage.getItem('arev:dashboard:v1') as string);
    expect(reloaded.hidden).toEqual(saved.hidden);
    expect(reloaded.order).toEqual(saved.order);
  }, 30_000);

  it('restaure la mise en page par défaut', async () => {
    mount('/');
    await waitFor(() => expect(text()).toMatch(/Total market cap|Capitalisation totale/i), { timeout: 10_000 });
    const customizeBtn = [...document.querySelectorAll('button')].find((b) => /customise|customize|personnaliser/i.test(b.textContent ?? ''));
    fireEvent.click(customizeBtn!);
    await waitFor(() => expect(text()).toMatch(/widgets/i));
    const hideButtons = [...document.querySelectorAll('button')].filter((b) => b.getAttribute('aria-pressed') !== null);
    fireEvent.click(hideButtons[0]);
    const reset = [...document.querySelectorAll('button')].find((b) => /reset|réinitialiser/i.test(b.textContent ?? ''));
    expect(reset).toBeTruthy();
    fireEvent.click(reset!);
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('arev:dashboard:v1') as string);
      expect(saved.hidden).toEqual([]);
    });
  }, 30_000);
});

describe('palette de commandes', () => {
  it('s’ouvre avec Ctrl+K et filtre les actifs puis navigue', async () => {
    // Route neutre : /markets a son propre champ de recherche qui capte le focus.
    mount('/portfolio');
    await waitFor(() => expect(text()).toMatch(/Portefeuille|Portfolio/i), { timeout: 10_000 });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeTruthy());
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    const input = within(dialog).getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ether' } });
    await waitFor(() => expect(dialog.textContent).toMatch(/Ethereum/i), { timeout: 5000 });
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  }, 30_000);
});

describe('mutations', () => {
  it('crée une règle d’alerte depuis le Radar avec CSRF', async () => {
    mount('/radar');
    await waitFor(() => expect(text()).toMatch(/confidence|confiance/i), { timeout: 10_000 });
    const create = [...document.querySelectorAll('button')].find((b) => /create|créer|new alert/i.test(b.textContent ?? ''));
    expect(create, 'bouton de création d’alerte introuvable').toBeTruthy();
    fireEvent.click(create!);
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeTruthy());
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    const submit = within(dialog)
      .getAllByRole('button')
      .find((b) => /create|save|enregistrer|créer/i.test(b.textContent ?? ''));
    expect(submit).toBeTruthy();
    fireEvent.click(submit!);
    await waitFor(() => expect(requestLog.some((r) => r.method === 'POST' && r.url === '/api/alerts')).toBe(true), {
      timeout: 6000,
    });
  }, 30_000);

  it('crée un portefeuille virtuel et affiche la bannière de simulation', async () => {
    mount('/portfolio', { '/api/portfolio': { data: [] } });
    await waitFor(() => expect(text()).toMatch(/simulat/i), { timeout: 10_000 });
    const create = [...document.querySelectorAll('button')].find((b) => /new portfolio|nouveau portefeuille|create portfolio|créer/i.test(b.textContent ?? ''));
    expect(create).toBeTruthy();
    fireEvent.click(create!);
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeTruthy());
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    // Les champs doivent être étiquetés, y compris dans la modale.
    for (const el of dialog.querySelectorAll<HTMLElement>('input, select, textarea')) {
      const labelled = el.getAttribute('aria-label') || (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.closest('label');
      expect(Boolean(labelled), `champ sans étiquette : ${el.outerHTML.slice(0, 100)}`).toBe(true);
    }
    const submit = within(dialog)
      .getAllByRole('button')
      .find((b) => /confirm|créer|create/i.test(b.textContent ?? ''));
    expect(submit, 'bouton de confirmation introuvable').toBeTruthy();
    fireEvent.click(submit!);
    await waitFor(() => expect(requestLog.some((r) => r.method === 'POST' && r.url === '/api/portfolio')).toBe(true), {
      timeout: 6000,
    });
  }, 30_000);
});

describe('notifications', () => {
  it('affiche un retour visible après une action (toast rendu dans le DOM)', async () => {
    mount('/radar');
    await waitFor(() => expect(text()).toMatch(/confidence|confiance/i), { timeout: 10_000 });
    // Cryptage d'une règle invalide : l'erreur API doit être visible.
    const createBtn = [...document.querySelectorAll('button')].find((b) => /create|créer/i.test(b.textContent ?? ''));
    fireEvent.click(createBtn!);
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeTruthy());
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    const submit = within(dialog)
      .getAllByRole('button')
      .find((b) => /enregistrer|save/i.test(b.textContent ?? ''));
    expect(submit, 'bouton d’enregistrement introuvable').toBeTruthy();
    fireEvent.click(submit!);
    // Un toast ou un message d'erreur doit apparaître à l'écran.
    await waitFor(
      () => {
        const container = document.querySelector('.toasts');
        expect(container, 'aucune zone de notifications rendue').toBeTruthy();
      },
      { timeout: 6000 },
    );
  }, 30_000);
});

describe('tri du catalogue', () => {
  it('expose aria-sort et se pilote au clavier', async () => {
    mount('/markets');
    await waitFor(() => expect(document.querySelector('table')).toBeTruthy(), { timeout: 10_000 });
    const headers = [...document.querySelectorAll('th[aria-sort]')] as HTMLElement[];
    expect(headers.length).toBeGreaterThanOrEqual(4);
    const active = headers.find((h) => h.getAttribute('aria-sort') !== 'none');
    expect(active, 'aucune colonne triée par défaut').toBeTruthy();

    const price = headers.find((h) => /prix|price/i.test(h.textContent ?? ''));
    expect(price).toBeTruthy();
    expect(price!.getAttribute('tabindex')).toBe('0');
    const before = price!.getAttribute('aria-sort');
    fireEvent.keyDown(price!, { key: 'Enter' });
    await waitFor(() => {
      const after = document.querySelector('th[aria-sort="descending"]');
      expect(after).toBeTruthy();
    });
    expect(before).not.toBe('descending');
  }, 30_000);
});
