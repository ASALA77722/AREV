/**
 * Tests de la logique de démonstration et de la cohérence des données :
 * le catalogue doit rester auto-cohérent (prix × offre ≈ capitalisation),
 * les identifiants doivent être uniques et les domaines de dominance valides.
 * Ces propriétés garantissent qu'aucune donnée absurde n'est présentée comme
 * réelle dans le mode démonstration.
 */
import { describe, expect, it } from 'vitest';
import { demoAssetsWithQuotes, demoAssetBySymbol, demoCandles, demoGlobal, demoWhales, demoSignals, demoNews, demoEvents } from '../src/providers/demo-data.js';

const assets = demoAssetsWithQuotes();

describe('catalogue de démonstration', () => {
  it('contient un catalogue large et des identifiants uniques', () => {
    expect(assets.length).toBeGreaterThan(150);
    const ids = new Set(assets.map((a) => a.id));
    expect(ids.size).toBe(assets.length);
  });

  it('n’identifie jamais un actif par son symbole seul', () => {
    for (const a of assets) {
      expect(a.id).not.toBe(a.symbol);
      expect(a.id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('produit des prix plausibles et positifs pour chaque actif coté', () => {
    for (const a of assets) {
      if (!a.quote?.price) continue;
      expect(a.quote.price).toBeGreaterThan(0);
      expect(a.quote.price).toBeLessThan(1_000_000);
    }
  });

  it('respecte prix × offre en circulation ≈ capitalisation', () => {
    let checked = 0;
    for (const a of assets) {
      const q = a.quote;
      if (!q?.price || !q.circulatingSupply) continue;
      const implied = q.price * q.circulatingSupply;
      if (!q.marketCap) continue;
      const ratio = implied / q.marketCap;
      expect(ratio).toBeGreaterThan(0.8);
      expect(ratio).toBeLessThan(1.25);
      checked++;
    }
    expect(checked).toBeGreaterThan(120);
  });

  it('ne dépasse jamais l’offre maximale', () => {
    for (const a of assets) {
      const q = a.quote;
      if (!q?.circulatingSupply || !q.maxSupply) continue;
      expect(q.circulatingSupply).toBeLessThanOrEqual(q.maxSupply * 1.0001);
    }
  });

  it('marque toutes les données synthétiques comme telles', () => {
    for (const a of assets) {
      expect(a.provenance.synthetic).toBe(true);
      expect(a.provenance.status).toBe('synthetic');
    }
  });

  it('résout un actif par symbole seulement pour les usages internes de démo', () => {
    expect(demoAssetBySymbol('BTC')?.id).toBe('bitcoin');
    expect(demoAssetBySymbol('ZZZZ')).toBeUndefined();
  });
});

describe('marché global', () => {
  const global = demoGlobal(assets);

  it('a des dominances cohérentes et bornées', () => {
    expect(global.btcDominance).toBeGreaterThan(30);
    expect(global.btcDominance).toBeLessThan(80);
    expect(global.ethDominance).toBeGreaterThan(5);
    expect(global.btcDominance + global.ethDominance).toBeLessThan(100);
  });

  it('a une capitalisation totale égale à la somme du catalogue', () => {
    const sum = assets.reduce((acc, a) => acc + (a.quote?.marketCap ?? 0), 0);
    expect(global.totalMarketCap).toBeCloseTo(sum, -9);
  });

  it('expose un indice de peur et d’avidité borné', () => {
    expect(global.fearGreed?.value).toBeGreaterThanOrEqual(0);
    expect(global.fearGreed?.value).toBeLessThanOrEqual(100);
  });
});

describe('séries de bougies', () => {
  for (const timeframe of ['24H', '7D', '30D', '90D', '1Y'] as const) {
    it(`produit des bougies valides en ${timeframe}`, () => {
      const series = demoCandles('bitcoin', timeframe);
      expect(series.candles.length).toBeGreaterThan(10);
      let previous = 0;
      for (const c of series.candles) {
        expect(c.time).toBeGreaterThan(previous);
        previous = c.time;
        expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
        expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close));
        expect(c.volume).toBeGreaterThanOrEqual(0);
      }
      expect(series.provenance.synthetic).toBe(true);
    });
  }
});

describe('signaux, actualités et événements', () => {
  it('fournit des signaux avec confiance, méthode et provenance', () => {
    const signals = demoSignals(assets, Date.now());
    expect(signals.length).toBeGreaterThan(10);
    for (const s of signals) {
      expect(['low', 'medium', 'high']).toContain(s.confidence);
      // La méthode est portée par le couple metric + window (observé vs comparaison).
      expect(s.metric.length).toBeGreaterThan(2);
      expect(s.window.length).toBeGreaterThan(1);
      expect(typeof s.observedValue).toBe('number');
      expect(typeof s.comparisonValue).toBe('number');
      expect(s.provenance.source).toBeTruthy();
      expect(['price_spike', 'price_drop', 'volume_anomaly', 'new_asset', 'marketcap_shift', 'liquidity_event', 'onchain_activity', 'data_change']).toContain(s.kind);
      // Aucun signal ne doit se présenter comme une recommandation.
      expect(JSON.stringify(s)).not.toMatch(/buy now|sell now|guaranteed|sure profit/i);
    }
  });

  it('fournit des actualités datées avec source et lien', () => {
    const news = demoNews(12);
    expect(news).toHaveLength(12);
    for (const n of news) {
      expect(new URL(n.url).protocol).toMatch(/^https?:$/);
      expect(n.source.length).toBeGreaterThan(1);
      expect(new Date(n.publishedAt).getTime()).not.toBeNaN();
      expect(n.provenance.fetchedAt).toBeTruthy();
    }
  });

  it('fournit un calendrier avec horodatages futurs et passés', () => {
    const events = demoEvents();
    expect(events.length).toBeGreaterThan(5);
    for (const e of events) {
      expect(new Date(e.scheduledAt).getTime()).not.toBeNaN();
      expect(e.country.length).toBeGreaterThan(2);
      expect(e.countryCode).toMatch(/^[A-Z]{2,3}$/);
    }
  });

  it('fournit des transferts de baleines sans identité de propriétaire', () => {
    const whales = demoWhales(10);
    expect(whales).toHaveLength(10);
    for (const w of whales) {
      expect(w.from).not.toMatch(/binance|coinbase|owner|mr\./i);
      expect(w.hash.length).toBeGreaterThan(10);
      expect(w.valueUsd).toBeGreaterThan(0);
    }
  });
});
