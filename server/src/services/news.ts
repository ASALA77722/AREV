/**
 * AREV — actualités.
 * Sources : flux RSS/Atom publics (CoinDesk, Cointelegraph, The Block…).
 * Règles : jamais de recopie intégrale, seuls titre + résumé court + lien
 * original. Déduplication par titre normalisé et par URL canonique.
 */
import type { NewsAssetRef, NewsItem } from '@arev/shared';
import { config } from '../config.js';
import { cache } from '../db/index.js';
import { catalogIdForSymbol, demoNews } from '../providers/demo-data.js';
import { fetchText } from '../providers/http.js';

const CATEGORY_RULES: { pattern: RegExp; category: string }[] = [
  { pattern: /\b(bitcoin|btc|halving|satoshi)\b/i, category: 'Bitcoin' },
  { pattern: /\b(ethereum|eth|layer 2|l2|rollup)\b/i, category: 'Ethereum' },
  { pattern: /\b(defi|uniswap|aave|lending|liquidity)\b/i, category: 'DeFi' },
  { pattern: /\b(sec|cftc|esma|regulations?|regulators?|laws?|legal|bans?)\b/i, category: 'Reglementation' },
  { pattern: /\b(inflation|cpi|federal reserve|ecb|central bank|rate decision|interest rate)\b/i, category: 'Banques centrales' },
  { pattern: /\b(hack|exploit|breach|phishing|scam|vulnerab)\b/i, category: 'Cybersecurite' },
  { pattern: /\b(stablecoin|usdt|usdc|tether)\b/i, category: 'Stablecoins' },
  { pattern: /\b(ai|artificial intelligence|machine learning|gpu)\b/i, category: 'Technologie' },
  { pattern: /\b(nft|collectible|tokenized art)\b/i, category: 'NFT' },
  { pattern: /\b(game|gaming|metaverse)\b/i, category: 'Gaming' },
  { pattern: /\b(etfs?|funds?|institutions?|banks?|blackrock|fidelity)\b/i, category: 'Marches financiers' },
  { pattern: /\b(altcoin|solana|cardano|ripple|xrp|bnb)\b/i, category: 'Altcoins' },
  { pattern: /\b(economy|gdp|recession|growth|unemployment)\b/i, category: 'Economie mondiale' },
];

const SIMPLE_ENTITY: Record<string, RegExp> = {
  BTC: /\b(bitcoin|btc)\b/i,
  ETH: /\b(ethereum|ether|eth)\b/i,
  SOL: /\bsolana\b/i,
  XRP: /\b(ripple|xrp)\b/i,
  USDT: /\btether\b/i,
  USDC: /\busd coin\b/i,
  BNB: /\bbnb\b/i,
  DOGE: /\bdogecoin\b/i,
  ADA: /\bcardano\b/i,
  AVAX: /\bavalanche\b/i,
  LINK: /\bchainlink\b/i,
  UNI: /\buniswap\b/i,
  ARB: /\barbitrum\b/i,
  OP: /\boptimism\b/i,
  TON: /\btoncoin\b/i,
};

export function categorize(text: string): string[] {
  const cats = new Set<string>();
  for (const rule of CATEGORY_RULES) if (rule.pattern.test(text)) cats.add(rule.category);
  if (cats.size === 0) cats.add('Blockchain');
  return [...cats];
}

/**
 * Détecte les actifs cités par leur nom complet et renvoie une référence
 * `{ symbol, assetId }`. L'identifiant unique est résolu via le catalogue
 * canonique : un symbole seul n'est jamais utilisé comme identifiant.
 */
export function detectAssets(text: string): NewsAssetRef[] {
  const out: NewsAssetRef[] = [];
  for (const [sym, re] of Object.entries(SIMPLE_ENTITY)) {
    if (!re.test(text)) continue;
    const assetId = catalogIdForSymbol(sym);
    if (!assetId) continue;
    out.push({ symbol: sym, assetId });
  }
  return out;
}

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickTag(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : null;
}

function pickAttr(block: string, tag: string, attr: string): string | null {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']+)["'][^>]*>`, 'i');
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : null;
}

function pickLink(block: string): string | null {
  // RSS : <link>…</link> ; Atom : <link href="…"/>
  const href = pickAttr(block, 'link', 'href');
  if (href) return href;
  return pickTag(block, 'link');
}

function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const p of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref', 'source']) u.searchParams.delete(p);
    return `${u.origin}${u.pathname}${u.search ? u.search : ''}`.replace(/\/$/, '').toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

function normalizeTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9\u00C0-\u024F\u0530-\u058F\u0600-\u06FF]+/g, ' ').trim();
}

export interface ParsedFeed {
  items: NewsItem[];
  fetchedAt: string;
  source: string;
}

export function parseFeed(xml: string, fallbackSource: string, fetchedAt: string): NewsItem[] {
  const blocks = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi)].map((m) => m[0]);
  const items: NewsItem[] = [];
  for (const block of blocks) {
    const title = pickTag(block, 'title');
    const link = pickLink(block);
    if (!title || !link) continue;
    const summaryRaw =
      pickTag(block, 'description') ?? pickTag(block, 'summary') ?? pickTag(block, 'content:encoded') ?? '';
    const summary = summaryRaw.length > 280 ? `${summaryRaw.slice(0, 277).trim()}…` : summaryRaw;
    const published =
      pickTag(block, 'pubDate') ?? pickTag(block, 'published') ?? pickTag(block, 'updated') ?? fetchedAt;
    const date = new Date(published);
    const iso = Number.isNaN(date.getTime()) ? fetchedAt : date.toISOString();
    let domain = '';
    try {
      domain = new URL(link).hostname.replace(/^www\./, '');
    } catch {
      domain = '';
    }
    const source = pickTag(block, 'source') ?? domain ?? fallbackSource;
    const media = pickAttr(block, 'media:content', 'url') ?? pickAttr(block, 'enclosure', 'url');
    const text = `${title} ${summary}`;
    items.push({
      id: `n_${Buffer.from(canonicalUrl(link)).toString('base64url').slice(0, 24)}`,
      title,
      summary,
      url: link,
      source: source || fallbackSource,
      sourceDomain: domain,
      publishedAt: iso,
      categories: categorize(text),
      assets: detectAssets(text),
      imageUrl: media && /^https?:\/\//.test(media) ? media : null,
      language: 'en',
      provenance: { source: 'arev', sourceUrl: link, fetchedAt, status: 'live' },
    });
  }
  return items;
}

export function dedupe(items: NewsItem[]): NewsItem[] {
  const seenUrl = new Set<string>();
  const seenTitle = new Set<string>();
  const out: NewsItem[] = [];
  for (const item of items) {
    const u = canonicalUrl(item.url);
    const t = normalizeTitle(item.title);
    if (seenUrl.has(u)) continue;
    if (seenTitle.has(t)) continue;
    // Détection de quasi-doublons : même 60 premiers caractères normalisés.
    const prefix = t.slice(0, 60);
    if (prefix.length > 30 && seenTitle.has(prefix)) continue;
    seenUrl.add(u);
    seenTitle.add(t);
    if (prefix.length > 30) seenTitle.add(prefix);
    out.push(item);
  }
  return out.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

export async function getNews(forceRefresh = false): Promise<{ items: NewsItem[]; demo: boolean; fetchedAt: string }> {
  const cacheKey = 'news:aggregate';
  if (!forceRefresh) {
    const hit = cache.get<{ items: NewsItem[]; fetchedAt: string; demo: boolean }>(cacheKey);
    if (hit && new Date(hit.expiresAt).getTime() > Date.now()) {
      return { items: hit.value.items, demo: hit.value.demo, fetchedAt: hit.value.fetchedAt };
    }
  }
  if (config.dataMode !== 'demo') {
    const collected: NewsItem[] = [];
    let anySuccess = false;
    await Promise.allSettled(
      config.newsFeeds.map(async (feed) => {
        const [url, name] = feed.split('|');
        try {
          const res = await fetchText('rss-feeds' as never, url, {
            timeoutMs: 7000,
            ttlMs: config.cacheTtlMs.news,
            rateLimitPerMin: 30,
          });
          const parsed = parseFeed(res.data, name ?? 'RSS', res.fetchedAt);
          if (parsed.length > 0) anySuccess = true;
          collected.push(...parsed);
        } catch {
          /* une source en échec ne doit pas casser l'agrégat */
        }
      }),
    );
    if (anySuccess) {
      const items = dedupe(collected).slice(0, 200);
      const fetchedAt = new Date().toISOString();
      cache.set(cacheKey, { items, fetchedAt, demo: false }, config.cacheTtlMs.news);
      return { items, demo: false, fetchedAt };
    }
    if (config.dataMode === 'live') {
      return { items: [], demo: false, fetchedAt: new Date().toISOString() };
    }
  }
  const items = demoNews(40);
  const fetchedAt = new Date().toISOString();
  cache.set(cacheKey, { items, fetchedAt, demo: true }, config.cacheTtlMs.news);
  return { items, demo: true, fetchedAt };
}
