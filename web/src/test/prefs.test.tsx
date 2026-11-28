/**
 * Préférences : la langue du navigateur est respectée quand elle est prise en
 * charge, sinon l'interface retombe sur le français. Thème, accent et direction
 * RTL sont appliqués au document.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../providers/app';
import { App } from '../App';
import { mockFetch, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

function mount() {
  clearQueryCache();
  window.sessionStorage.setItem('arev:intro', '1');
  mockFetch({ authenticated: true, user: DEMO_USER });
  render(
    <MemoryRouter initialEntries={['/']}>
      <AppProviders>
        <App />
      </AppProviders>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
  window.localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('préférences de langue et de direction', () => {
  it('suit la langue du navigateur quand elle est prise en charge', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es-ES');
    mount();
    await waitFor(() => expect(document.documentElement.lang).toBe('es'));
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('retombe sur le français pour une langue non prise en charge', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja-JP');
    mount();
    await waitFor(() => expect(document.documentElement.lang).toBe('fr'));
    await waitFor(() => expect(document.body.textContent).toMatch(/Capitalisation totale|Tableau de bord/), {
      timeout: 10_000,
    });
  });

  it('applique le sens droite-à-gauche et l’accent enregistrés', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ar');
    localStorage.setItem(
      'arev:prefs:v1',
      JSON.stringify({ locale: 'ar', theme: 'light', accent: '#3E9BFF', currency: 'USD', reduceMotion: true }),
    );
    mount();
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#3E9BFF');
  });
});
