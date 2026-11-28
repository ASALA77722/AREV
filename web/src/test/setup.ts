/**
 * Environnement de test : DOM jsdom + polyfills minimaux requis par
 * lightweight-charts et les APIs navigateur utilisées par l'interface.
 */
import { afterEach, vi } from 'vitest';

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// jsdom n'implémente pas ResizeObserver.
window.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
window.HTMLElement.prototype.scrollIntoView = () => {};
window.scrollTo = (() => {}) as typeof window.scrollTo;
if (!('IntersectionObserver' in window)) {
  // @ts-expect-error — stub minimal
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  // Isole les tests : les préférences (langue, thème, accent) sont persistées
  // dans localStorage par l'application.
  window.localStorage.clear();
  window.sessionStorage.removeItem('arev:intro');
  document.documentElement.removeAttribute('style');
  document.documentElement.setAttribute('dir', 'ltr');
  document.documentElement.setAttribute('lang', 'en');
});
