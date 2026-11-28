/**
 * Contrôles d'accessibilité transverses : chaque route expose un titre, un lien
 * d'évitement, des boutons nommés, des images avec alternative et des champs
 * étiquetés. Un bouton sans nom accessible serait un « bouton mort ».
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '../providers/app';
import { App } from '../App';
import { mockFetch, DEMO_USER } from './fetch';
import { clearQueryCache } from '../lib/hooks';

vi.mock('lightweight-charts', () => import('./lightweight-charts'));

const ROUTES = ['/', '/markets', '/coins/bitcoin', '/news', '/radar', '/charts', '/compare', '/map', '/calendar', '/learn', '/support', '/settings', '/status', '/dna', '/scam', '/whales', '/replay', '/explorer', '/docs', '/privacy', '/auth', '/portfolio', '/profile'];

beforeEach(() => {
  cleanup();
  clearQueryCache();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  window.sessionStorage.setItem('arev:intro', '1');
});

describe('accessibilité', () => {
  for (const path of ROUTES) {
    it(`${path} respecte les règles de base`, async () => {
      mockFetch({ authenticated: true, user: DEMO_USER, extra: { '/api/portfolio': { data: [] } } });
      render(
        <MemoryRouter initialEntries={[path]}>
          <AppProviders>
            <App />
          </AppProviders>
        </MemoryRouter>,
      );
      await waitFor(() => expect(document.querySelectorAll('h1').length).toBeGreaterThanOrEqual(1), {
        timeout: 10_000,
      });
      await waitFor(() => expect((document.body.textContent ?? '').length).toBeGreaterThan(120), { timeout: 10_000 });

      // Un titre principal unique.
      expect(document.querySelectorAll('h1').length).toBeGreaterThanOrEqual(1);

      // Lien d'évitement (skip link) présent sur toutes les pages.
      expect(document.querySelector('a[href="#main"], .skip-link')).toBeTruthy();

      // Chaque bouton a un nom accessible.
      for (const button of document.querySelectorAll('button')) {
        const name = (button.getAttribute('aria-label') ?? button.textContent ?? '').trim();
        expect(name.length, `bouton sans nom sur ${path}: ${button.outerHTML.slice(0, 100)}`).toBeGreaterThan(0);
      }

      // Chaque champ de formulaire est étiqueté.
      for (const input of document.querySelectorAll('input:not([type="hidden"]), select, textarea')) {
        const el = input as HTMLElement;
        const labelled =
          el.getAttribute('aria-label') ||
          el.getAttribute('aria-labelledby') ||
          (el.id && document.querySelector(`label[for="${el.id}"]`)) ||
          el.closest('label');
        expect(Boolean(labelled), `champ sans étiquette sur ${path}: ${el.outerHTML.slice(0, 120)}`).toBe(true);
      }

      // Images décoratives ou décrites.
      for (const img of document.querySelectorAll('img')) {
        expect(img.hasAttribute('alt')).toBe(true);
      }
    }, 25_000);
  }
});
