/**
 * Accueil « app » : héros de marché, tuiles d'action, actif vedette, palmarès.
 * Ces tests verrouillent la structure visible, pas l'implémentation : si un
 * bloc disparaît de l'accueil, ils échouent.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../App';
import { mockFetch, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';
import { AppProviders } from '../providers/app';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

const mount = (path = '/') => {
  clearQueryCache();
  // Le choix de présentation est conservé entre deux montages (test dédié).
  const savedView = localStorage.getItem('arev:home:view');
  localStorage.clear();
  if (savedView) localStorage.setItem('arev:home:view', savedView);
  window.sessionStorage.setItem('arev:intro', '1');
  localStorage.setItem('arev:prefs:v1', JSON.stringify({ locale: 'fr', theme: 'dark', accent: '#20D69A', currency: 'EUR', reduceMotion: true }));
  mockFetch({ authenticated: true, user: DEMO_USER });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
};

const text = () => document.body.textContent ?? '';

beforeEach(() => {
  cleanup();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('accueil de type application', () => {
  it('présente la synthèse du marché puis les sections de contrôle', async () => {
    mount('/');
    await waitFor(() => expect(text()).toMatch(/Capitalisation totale/i), { timeout: 10_000 });

    // 1. Synthèse : gros chiffre, variation, volume et dominance.
    const synthese = document.querySelector('.pv-home__synthese');
    expect(synthese).toBeTruthy();
    expect(synthese!.textContent).toMatch(/Capitalisation totale/i);
    expect(synthese!.textContent).toMatch(/Volume|Dominance/i);

    // 2. Accès rapides : quatre raccourcis.
    expect(document.querySelectorAll('.pv-home__action')).toHaveLength(4);

    // 3. Graphique du marché + mouvements.
    expect(document.querySelector('.pv-home__chart')).toBeTruthy();
    expect(text()).toMatch(/Mouvements du jour|Today’s movers/i);

    // 4. Sections suivantes : portefeuille ou connexion, radar, actualités, calendrier.
    const titles = [...document.querySelectorAll('.pv-section__title')].map((el) => el.textContent ?? '');
    expect(titles.length).toBeGreaterThanOrEqual(4);
  }, 30_000);

  it('bascule vers le tableau de bord personnalisable et mémorise le choix', async () => {
    mount('/');
    await waitFor(() => expect(text()).toMatch(/Capitalisation totale/i), { timeout: 10_000 });

    const widgetsBtn = [...document.querySelectorAll('button')].find((b) => /widgets/i.test(b.textContent ?? ''));
    expect(widgetsBtn).toBeTruthy();
    fireEvent.click(widgetsBtn!);

    await waitFor(() => expect(localStorage.getItem('arev:home:view')).toBe('widgets'));
    await waitFor(() => expect(document.querySelector('.home-hero')).toBeNull());
    // Le mode widgets expose sa commande de personnalisation.
    expect([...document.querySelectorAll('button')].some((b) => /personnaliser/i.test(b.textContent ?? ''))).toBe(true);

    // Le choix survit au remontage.
    cleanup();
    mount('/');
    await waitFor(() => expect(document.querySelector('.home-hero')).toBeNull(), { timeout: 10_000 });
  }, 30_000);
});
