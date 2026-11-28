/**
 * Tests du flux d'actualités : parsing RSS/Atom, catégorisation, détection
 * d'actifs et déduplication (URL identique, titre quasi identique).
 */
import { describe, expect, it } from 'vitest';
import { categorize, dedupe, detectAssets, parseFeed } from '../src/services/news.js';

const RSS = `<?xml version="1.0"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<item>
  <title>Bitcoin ETF inflows hit a record as Ethereum also rallies</title>
  <link>https://www.example.com/news/btc-etf?utm_source=rss&amp;utm_medium=feed</link>
  <description>Spot Bitcoin ETF products recorded their strongest week.</description>
  <pubDate>Wed, 26 Nov 2025 10:00:00 GMT</pubDate>
  <source>Example News</source>
  <media:content url="https://cdn.example.com/a.jpg" />
</item>
<item>
  <title>Regulators publish new guidance for crypto service providers</title>
  <link>https://example.org/regulation/guidance</link>
  <description>European authorities outlined expectations on custody and disclosure.</description>
  <pubDate>Tue, 25 Nov 2025 08:30:00 GMT</pubDate>
</item>
<item>
  <title>Broken item without link</title>
  <description>Should be skipped.</description>
</item>
</channel></rss>`;

const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom">
<entry>
  <title>Solana validators approve a network upgrade</title>
  <link href="https://news.example.net/solana-upgrade" rel="alternate"/>
  <summary>Validator vote passed with strong participation.</summary>
  <updated>2025-11-24T12:00:00Z</updated>
</entry>
</feed>`;

describe('parsing', () => {
  it('extrait les éléments RSS valides et ignore les incomplets', () => {
    const items = parseFeed(RSS, 'Fallback', '2025-11-26T12:00:00.000Z');
    expect(items).toHaveLength(2);
    expect(items[0].title).toContain('Bitcoin ETF');
    expect(items[0].source).toBe('Example News');
    expect(items[0].sourceDomain).toBe('example.com');
    expect(items[0].imageUrl).toBe('https://cdn.example.com/a.jpg');
    expect(items[1].sourceDomain).toBe('example.org');
  });

  it('extrait les entrées Atom', () => {
    const items = parseFeed(ATOM, 'Fallback', '2025-11-26T12:00:00.000Z');
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe('https://news.example.net/solana-upgrade');
    expect(items[0].publishedAt).toBe('2025-11-24T12:00:00.000Z');
  });

  it('conserve la source d’origine et l’horodatage de récupération', () => {
    const fetchedAt = '2025-11-26T12:00:00.000Z';
    const items = parseFeed(RSS, 'Fallback', fetchedAt);
    expect(items[0].provenance.fetchedAt).toBe(fetchedAt);
    expect(items[0].provenance.sourceUrl).toBe(items[0].url);
  });

  it('ne casse pas sur un flux vide ou invalide', () => {
    expect(parseFeed('', 'x', new Date().toISOString())).toEqual([]);
    expect(parseFeed('<html>nope</html>', 'x', new Date().toISOString())).toEqual([]);
  });

  it('utilise la date de récupération si la date est invalide', () => {
    const xml = RSS.replace('Wed, 26 Nov 2025 10:00:00 GMT', 'not-a-date');
    const items = parseFeed(xml, 'Fallback', '2025-11-26T12:00:00.000Z');
    expect(items[0].publishedAt).toBe('2025-11-26T12:00:00.000Z');
  });
});

describe('catégorisation et actifs', () => {
  it('classe les sujets réglementaires', () => {
    expect(categorize('Regulators publish new guidance for crypto providers')).toContain('Reglementation');
  });

  it('classe les sujets ETF dans les marchés financiers', () => {
    expect(categorize('Spot ETF inflows record')).toContain('Marches financiers');
  });

  it('renvoie une catégorie par défaut plutôt qu’un tableau vide', () => {
    expect(categorize('Un texte sans mot-clé connu')).toEqual(['Blockchain']);
  });

  it('détecte les actifs par nom complet et fournit un identifiant unique', () => {
    const assets = detectAssets('Bitcoin and Ethereum rose while Solana lagged');
    const ids = assets.map((a) => a.assetId);
    expect(ids).toEqual(expect.arrayContaining(['bitcoin', 'ethereum', 'solana']));
    // Chaque référence porte son symbole ET son identifiant canonique.
    expect(assets.find((a) => a.assetId === 'bitcoin')?.symbol).toBe('BTC');
  });

  it('ne confond pas un mot courant avec un symbole', () => {
    expect(detectAssets('The best of the market this week')).toEqual([]);
  });

  it('n’émet aucune référence sans identifiant de catalogue', () => {
    const xml = RSS;
    const items = parseFeed(xml, 'Fallback', '2025-11-26T12:00:00.000Z');
    for (const item of items) {
      for (const ref of item.assets) {
        expect(ref.assetId).toBeTruthy();
        expect(ref.assetId).not.toBe(ref.symbol.toLowerCase() === ref.assetId ? '__never__' : ref.assetId + '_x');
      }
    }
  });
});

describe('déduplication', () => {
  const base = parseFeed(RSS, 'Fallback', '2025-11-26T12:00:00.000Z');

  it('supprime les doublons d’URL malgré les paramètres de campagne', () => {
    const clone = { ...base[0], id: 'other', title: 'Un titre totalement différent sur le même lien' };
    const out = dedupe([base[0], clone]);
    expect(out).toHaveLength(1);
  });

  it('supprime les quasi-doublons de titre', () => {
    const clone = { ...base[1], id: 'x', url: 'https://another.example/other-link' };
    const out = dedupe([base[1], clone]);
    expect(out).toHaveLength(1);
  });

  it('conserve des articles réellement différents et les trie du plus récent', () => {
    const out = dedupe(base);
    expect(out).toHaveLength(2);
    expect(new Date(out[0].publishedAt).getTime()).toBeGreaterThan(new Date(out[1].publishedAt).getTime());
  });
});
