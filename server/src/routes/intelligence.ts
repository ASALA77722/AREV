import { Router } from 'express';
import { z } from 'zod';
import { HttpError, validate } from '../middleware.js';
import { getAsset, getCandles, getCatalog } from '../services/market.js';
import {
  annualizedVolatility,
  bollinger,
  correlation,
  ema,
  macd,
  rsi,
  sma,
  trendAnalysis,
  vwap,
  volumeAnomaly,
} from '../services/analytics.js';

export const intelligenceRouter = Router();

const analyzeSchema = z.object({
  assetId: z.string().min(1).max(120),
  timeframe: z.enum(['7D', '30D', '90D', '1Y']).default('90D'),
});

intelligenceRouter.get('/analyze', async (req, res, next) => {
  try {
    const { assetId, timeframe } = analyzeSchema.parse(req.query);
    const [{ asset }, series] = await Promise.all([getAsset(assetId), getCandles(assetId, timeframe)]);
    if (!asset) throw new HttpError(404, 'asset_not_found', 'Asset not found.');
    const closes = series.candles.map((c) => c.close);
    const rsiSeries = rsi(closes);
    const macdSeries = macd(closes);
    const trend = trendAnalysis(series.candles);
    const vol = annualizedVolatility(series.candles);
    const va = volumeAnomaly(series.candles);
    const last = <T,>(arr: (T | null)[]): T | null => [...arr].reverse().find((v) => v != null) ?? null;
    res.json({
      data: {
        asset,
        timeframe,
        provenance: series.provenance,
        indicators: {
          rsi14: last(rsiSeries),
          macd: last(macdSeries.macd),
          macdSignal: last(macdSeries.signal),
          macdHistogram: last(macdSeries.histogram),
          sma50: last(sma(closes, 50)),
          sma200: last(sma(closes, 200)),
          ema20: last(ema(closes, 20)),
          bollinger: {
            upper: last(bollinger(closes).upper),
            middle: last(bollinger(closes).middle),
            lower: last(bollinger(closes).lower),
          },
          vwap: last(vwap(series.candles)),
          annualizedVolatilityPct: vol,
          volumeRatio: va?.ratio ?? null,
        },
        trend,
        sampleSize: series.candles.length,
        method:
          'Indicators computed server-side from the provider series only. RSI(14) Wilder, MACD(12,26,9), SMA/EMA on closes, Bollinger(20,2), VWAP on (H+L+C)/3 weighted by volume, volatility from log-returns annualised by bar interval.',
        limitations: [
          'Indicators describe past price behaviour; they do not predict future returns.',
          'Short sample windows produce unstable estimates.',
          'Volume figures depend on the exchanges aggregated by the provider.',
        ],
      },
    });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/correlation', async (req, res, next) => {
  try {
    const ids = String(req.query.ids ?? 'bitcoin,ethereum')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    const timeframe = (req.query.timeframe as '30D' | '90D' | '1Y') ?? '90D';
    const series = await Promise.all(ids.map(async (id) => ({ id, series: await getCandles(id, timeframe) })));
    const matrix: { a: string; b: string; value: number | null; sample: number }[] = [];
    for (let i = 0; i < series.length; i++) {
      for (let j = 0; j < series.length; j++) {
        if (j < i) continue;
        const left = series[i].series.candles;
        const right = series[j].series.candles;
        const map = new Map(right.map((c) => [c.time, c.close]));
        const a: number[] = [];
        const b: number[] = [];
        for (const c of left) {
          const r = map.get(c.time);
          if (r != null) {
            a.push(c.close);
            b.push(r);
          }
        }
        const retA: number[] = [];
        const retB: number[] = [];
        for (let k = 1; k < a.length; k++) {
          if (a[k - 1] > 0 && b[k - 1] > 0) {
            retA.push(Math.log(a[k] / a[k - 1]));
            retB.push(Math.log(b[k] / b[k - 1]));
          }
        }
        matrix.push({ a: series[i].id, b: series[j].id, value: correlation(retA, retB), sample: retA.length });
      }
    }
    res.json({ data: { timeframe, ids, matrix } });
  } catch (e) {
    next(e);
  }
});

intelligenceRouter.get('/dominance', async (_req, res, next) => {
  try {
    const catalog = await getCatalog({ maxPages: 2 });
    const cap = catalog.assets.reduce((a, x) => a + (x.quote?.marketCap ?? 0), 0);
    const byCategory = new Map<string, { cap: number; volume: number; count: number; change: number[] }>();
    for (const asset of catalog.assets) {
      const cat = asset.categories[0] ?? 'Other';
      const entry = byCategory.get(cat) ?? { cap: 0, volume: 0, count: 0, change: [] };
      entry.cap += asset.quote?.marketCap ?? 0;
      entry.volume += asset.quote?.volume24h ?? 0;
      entry.count += 1;
      if (asset.quote?.change24h != null) entry.change.push(asset.quote.change24h);
      byCategory.set(cat, entry);
    }
    const sectors = [...byCategory.entries()]
      .map(([sector, v]) => ({
        sector,
        marketCap: v.cap,
        volume24h: v.volume,
        share: cap > 0 ? (v.cap / cap) * 100 : 0,
        assets: v.count,
        avgChange24h: v.change.length ? v.change.reduce((a, b) => a + b, 0) / v.change.length : null,
      }))
      .sort((a, b) => b.marketCap - a.marketCap);
    const byNetwork = new Map<string, { cap: number; count: number }>();
    for (const asset of catalog.assets) {
      for (const net of asset.networks) {
        const e = byNetwork.get(net) ?? { cap: 0, count: 0 };
        e.cap += asset.quote?.marketCap ?? 0;
        e.count += 1;
        byNetwork.set(net, e);
      }
    }
    res.json({
      data: {
        totalMarketCap: cap,
        sectors,
        networks: [...byNetwork.entries()]
          .map(([network, v]) => ({ network, marketCap: v.cap, assets: v.count, share: cap > 0 ? (v.cap / cap) * 100 : 0 }))
          .sort((a, b) => b.marketCap - a.marketCap),
        provenance: catalog.provenance,
        demo: catalog.demo,
      },
    });
  } catch (e) {
    next(e);
  }
});

/**
 * Assistant « éducatif » optionnel.
 * Aucun modèle de langage n'est disponible dans cette version : le moteur
 * répond à partir de règles déterministes et de ses propres calculs. Il ne
 * génère jamais de chiffre ni de prédiction.
 */
const askSchema = z.object({ question: z.string().min(3).max(400) });

intelligenceRouter.post('/ask', validate(askSchema), async (req, res, next) => {
  try {
    const { question } = req.body as z.infer<typeof askSchema>;
    const q = question.toLowerCase();
    const links: { label: string; href: string }[] = [];
    let answer: string;
    if (/rsi/.test(q)) {
      answer =
        'Le RSI (Relative Strength Index) compare la moyenne des hausses à celle des baisses sur une période — 14 séances par défaut. Il est borné entre 0 et 100. Au-dessus de 70, on parle traditionnellement de « surachat », en dessous de 30 de « survente ». Ce sont des conventions statistiques, pas des signaux d’achat ou de vente : un actif peut rester en surachat longtemps.';
      links.push({ label: 'Graphiques', href: '/charts' });
    } else if (/macd/.test(q)) {
      answer =
        'Le MACD est la différence entre deux moyennes mobiles exponentielles (12 et 26 périodes), comparée à sa propre moyenne (signal, 9 périodes). La différence entre MACD et signal forme l’histogramme. Il mesure la dynamique de tendance, sans garantie sur la direction future.';
    } else if (/volatil/.test(q)) {
      answer =
        'La volatilité mesure l’amplitude des variations. AREV calcule l’écart-type des rendements logarithmiques puis l’annualise selon l’intervalle des bougies. Une volatilité annualisée de 60 % signifie que des mouvements d’une telle ampleur sur un an sont statistiquement plausibles — ce n’est pas une prévision.';
    } else if (/liquidit/.test(q)) {
      answer =
        'La liquidité désigne la capacité à échanger un actif sans déplacer fortement son prix. On l’observe via le volume, la profondeur des carnets d’ordres et l’écart acheteur-vendeur. Un volume élevé ne garantit pas une bonne liquidité si le carnet est mince.';
    } else if (/corr[ée]lation/.test(q)) {
      answer =
        'La corrélation mesure la co-variation de deux séries entre −1 et +1. AREV l’estime sur les rendements alignés par horodatage. Une corrélation forte n’implique ni causalité, ni stabilité dans le temps.';
    } else if (/dominance|bitcoin dominance/.test(q)) {
      answer =
        'La dominance est la part de capitalisation d’un actif dans la capitalisation totale du marché suivi. Elle varie avec les prix et avec l’univers suivi : comparez toujours des dominances calculées sur le même périmètre.';
    } else if (/portefeuille|portfolio|diversif/.test(q)) {
      answer =
        'Le Portfolio Lab est un simulateur virtuel. Il permet de mesurer l’effet des frais, de la répartition et de scénarios de choc. Il ne constitue pas un conseil en investissement et n’utilise aucun argent réel.';
    } else if (/arnaque|scam|s[ée]curit/.test(q)) {
      answer =
        'Les indicateurs Scam Signals proviennent de données publiques : contrat vérifié, fonctions sensibles, concentration des détenteurs, liquidité. Aucun outil ne peut garantir qu’un token est sûr. Vérifiez toujours la source officielle du projet.';
    } else if (/blockchain|bloc/.test(q)) {
      answer =
        'Une blockchain est un registre répliqué où chaque bloc référence le précédent par un hachage. La validation dépend du mécanisme de consensus (preuve de travail ou preuve d’enjeu). La finalité d’une transaction varie selon le réseau.';
    } else {
      answer =
        'Je réponds uniquement sur des notions vérifiables et calculables à partir des données AREV : indicateurs (RSI, MACD, volatilité, corrélation), liquidité, dominance, tokenomics, sécurité, ou fonctionnement du simulateur. Posez une question sur l’un de ces sujets.';
    }
    res.json({
      data: {
        answer,
        engine: 'deterministic-rules',
        aiEnabled: false,
        note: 'No language model is configured. This answer is generated from fixed educational rules and contains no generated figures.',
        links,
      },
    });
  } catch (e) {
    next(e);
  }
});
