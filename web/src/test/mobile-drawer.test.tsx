/**
 * Panneau de menu mobile : ouverture, focus piégé, fermeture par Échap,
 * verrouillage du défilement. C'est le seul accès aux routes secondaires
 * depuis le téléphone (les cinq onglets restent la navigation principale).
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, waitFor, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../providers/app';
import { App } from '../App';
import { mockFetch, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

/** Force le mode mobile : `useMediaQuery` s'appuie sur matchMedia. */
function setMobile(mobile: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: mobile ? /max-width/.test(query) : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  cleanup();
  clearQueryCache();
  localStorage.clear();
  window.sessionStorage.setItem('arev:intro', '1');
  localStorage.setItem(
    'arev:prefs:v1',
    JSON.stringify({ locale: 'fr', theme: 'dark', accent: '#20D69A', currency: 'EUR', reduceMotion: true }),
  );
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('navigation mobile', () => {
  it('ouvre le tiroir, piège le focus et se ferme avec Échap', async () => {
    setMobile(true);
    mockFetch({ authenticated: true, user: DEMO_USER });
    render(
      <MemoryRouter initialEntries={['/markets']}>
        <AppProviders>
          <App />
        </AppProviders>
      </MemoryRouter>,
    );
    const tabbar = await waitFor(() => {
      const el = document.querySelector('.tabbar');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    const menuButton = [...tabbar.querySelectorAll('button')].find((b) => /menu/i.test(b.textContent ?? ''));
    expect(menuButton, 'bouton « menu » absent de la barre mobile').toBeTruthy();
    fireEvent.click(menuButton!);

    const drawer = await waitFor(() => {
      const el = document.querySelector('.menu-sheet');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(document.body.style.overflow).toBe('hidden');
    // Le focus est déplacé dans le panneau.
    expect(drawer.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(document.querySelector('.menu-sheet')).toBeNull());
    expect(document.body.style.overflow).not.toBe('hidden');
  }, 30_000);

  it('donne accès aux routes secondaires (pas seulement les cinq onglets)', async () => {
    setMobile(true);
    mockFetch({ authenticated: true, user: DEMO_USER });
    render(
      <MemoryRouter initialEntries={['/markets']}>
        <AppProviders>
          <App />
        </AppProviders>
      </MemoryRouter>,
    );
    const tabbar = await waitFor(() => {
      const el = document.querySelector('.tabbar');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    fireEvent.click([...tabbar.querySelectorAll('button')].find((b) => /menu/i.test(b.textContent ?? ''))!);
    const drawer = await waitFor(() => document.querySelector('.menu-sheet') as HTMLElement);
    const links = [...drawer.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    for (const route of ['/charts', '/intelligence', '/portfolio', '/settings']) {
      expect(links, `${route} inaccessible sur mobile`).toContain(route);
    }
  }, 30_000);
});
