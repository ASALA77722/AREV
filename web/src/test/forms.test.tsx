/**
 * Vérifie que tous les champs de formulaire sont étiquetés dans les pages qui
 * contiennent les formulaires les plus riches (modales du portefeuille,
 * graphiques, intelligence, support, administration). Les champs sont montés
 * avec les données réelles capturées, puis inspectés comme le ferait un lecteur
 * d'écran : `aria-label`, `aria-labelledby` ou `<label for>`.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, waitFor, cleanup, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../providers/app';
import { App } from '../App';
import { mockFetch, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

function unlabelled(): string[] {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea')) {
    const ok =
      el.getAttribute('aria-label') ||
      el.getAttribute('aria-labelledby') ||
      (el.id && document.querySelector(`label[for="${el.id}"]`)) ||
      el.closest('label');
    if (!ok) out.push(el.outerHTML.slice(0, 120));
  }
  return out;
}

function mount(path: string, role: 'user' | 'admin' = 'user') {
  clearQueryCache();
  window.sessionStorage.setItem('arev:intro', '1');
  mockFetch({
    authenticated: true,
    user: { ...DEMO_USER, role },
    extra: {
      '/api/portfolio': {
        data: [
          { id: 'pf_1', userId: 'usr_demo', name: 'Main', currency: 'USD', cash: 100000, initialCash: 100000, feeBps: 10, createdAt: '2026-01-02T00:00:00.000Z', simulationOnly: true },
        ],
      },
      '/api/portfolio/pf_1': {
        data: {
          portfolio: { id: 'pf_1', userId: 'usr_demo', name: 'Main', currency: 'USD', cash: 100000, initialCash: 100000, feeBps: 10, createdAt: '2026-01-02T00:00:00.000Z', simulationOnly: true },
          positions: [],
          transactions: [],
          totals: { cash: 100000, positionsValue: 0, equity: 100000, pnl: 0, pnlPct: 0, initialCash: 100000 },
          simulationOnly: true,
        },
      },
      '/api/chart-configs': { data: [] },
      '/api/admin/tickets': { data: [] },
    },
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  cleanup();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('formulaires', () => {
  it('portefeuille : formulaire de création étiqueté', async () => {
    mount('/portfolio');
    await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(120), { timeout: 10_000 });
    const createButton = [...document.querySelectorAll('button')].find((b) =>
      /create|créer|new portfolio|nouveau/i.test(b.textContent ?? ''),
    );
    expect(createButton, 'bouton de création introuvable').toBeTruthy();
    fireEvent.click(createButton!);
    await waitFor(() => expect(document.querySelectorAll('[role="dialog"], .modal').length).toBeGreaterThan(0));
    expect(unlabelled()).toEqual([]);
  }, 25_000);

  it('graphiques : modale de sauvegarde étiquetée', async () => {
    mount('/charts');
    await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(120), { timeout: 10_000 });
    const save = [...document.querySelectorAll('button')].find((b) => /save configuration|enregistrer/i.test(b.textContent ?? ''));
    expect(save, 'bouton de sauvegarde introuvable').toBeTruthy();
    fireEvent.click(save!);
    await waitFor(() => expect(document.querySelectorAll('[role="dialog"], .modal').length).toBeGreaterThan(0));
    expect(unlabelled()).toEqual([]);
  }, 25_000);

  it('support : formulaire de ticket étiqueté', async () => {
    mount('/support');
    await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(120), { timeout: 10_000 });
    const tab = screen.getByRole('tab', { name: /requests|tickets|demandes/i });
    fireEvent.click(tab);
    await waitFor(() => expect(document.body.textContent).toMatch(/new request|nouvelle demande|new ticket/i));
    const newTicket = [...document.querySelectorAll('button')].find((b) => /new request|nouvelle demande|new ticket/i.test(b.textContent ?? ''));
    expect(newTicket, 'bouton nouveau ticket introuvable').toBeTruthy();
    fireEvent.click(newTicket!);
    await waitFor(() => expect(document.querySelectorAll('textarea').length).toBeGreaterThan(0));
    expect(unlabelled()).toEqual([]);
  }, 25_000);

  it('paramètres : tous les contrôles étiquetés', async () => {
    mount('/settings');
    await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(200), { timeout: 10_000 });
    expect(unlabelled()).toEqual([]);
  }, 25_000);

  it('administration : filtres étiquetés', async () => {
    mount('/admin', 'admin');
    await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(200), { timeout: 10_000 });
    expect(unlabelled()).toEqual([]);
  }, 25_000);

  it('intelligence : zone de question étiquetée', async () => {
    mount('/intelligence');
    await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(200), { timeout: 10_000 });
    expect(unlabelled()).toEqual([]);
  }, 25_000);
});
