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
  it('affiche le héros de marché, les tuiles et l’actif vedette', async () => {
    mount('/');
    await waitFor(() => expect(text()).toMatch(/Capitalisation totale/i), { timeout: 10_000 });

    // Héros : capitalisation totale, avec une valeur ou une indisponibilité
    // explicite — jamais un zéro inventé.
    expect(document.querySelector('.home-hero')).toBeTruthy();
    expect(document.querySelector('.home-hero__label')?.textContent ?? '').toMatch(/Capitalisation totale/i);

    // Trois raccourcis + la tuile « Plus », toutes actionnables.
    const tiles = [...document.querySelectorAll('.home-tile')];
    expect(tiles).toHaveLength(4);
    expect(tiles.filter((el) => el.tagName === 'A')).toHaveLength(3);
    const more = tiles.find((el) => el.tagName === 'BUTTON')!;
    fireEvent.click(more);
    expect(document.querySelectorAll('.home-more__item').length).toBeGreaterThan(4);

    // Actif vedette : le plus capitalisé, avec prix et favori.
    await waitFor(() => expect(document.querySelector('.home-feature')).toBeTruthy(), { timeout: 10_000 });
    expect(text()).toMatch(/Bitcoin/);

    // Palmarès hausses / baisses.
    expect(document.querySelectorAll('.home-panel').length).toBeGreaterThanOrEqual(2);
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
