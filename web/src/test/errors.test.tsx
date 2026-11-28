/**
 * États d'erreur : une panne d'API doit être visible et actionnable, jamais
 * silencieuse ni remplacée par une valeur inventée.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../providers/app';
import { App } from '../App';
import { mockFetch, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

function mount(path: string, failures: Record<string, { status: number; message?: string }>, extra?: Record<string, unknown>) {
  clearQueryCache();
  window.sessionStorage.setItem('arev:intro', '1');
  localStorage.setItem(
    'arev:prefs:v1',
    JSON.stringify({ locale: 'fr', theme: 'dark', accent: '#20D69A', currency: 'EUR', reduceMotion: true }),
  );
  mockFetch({ authenticated: true, user: DEMO_USER, failures, extra });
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

describe('états d’erreur', () => {
  it('affiche un message et un bouton de nouvelle tentative si le portefeuille échoue', async () => {
    mount('/portfolio', { '/api/portfolio': { status: 503, message: 'Service indisponible (test)' } });
    await waitFor(() => expect(document.body.textContent).toMatch(/Service indisponible \(test\)/), { timeout: 10_000 });
    const retry = [...document.querySelectorAll('button')].find((b) => /réessayer|retry/i.test(b.textContent ?? ''));
    expect(retry, 'aucune action de reprise').toBeTruthy();
    fireEvent.click(retry!);
  }, 30_000);

  it('signale une indisponibilité du catalogue sans inventer de valeurs', async () => {
    mount('/markets', { '/api/markets/assets': { status: 502, message: 'Fournisseur injoignable (test)' } });
    await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(400), { timeout: 10_000 });
    const body = document.body.textContent ?? '';
    expect(body).toMatch(/indisponible|erreur|réessayer|impossible/i);
    // Aucun actif inventé : pas de prix affiché pour Bitcoin.
    expect(body).not.toMatch(/87\s?6\d\d/);
  }, 30_000);
});
