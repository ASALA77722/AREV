/**
 * AREV — Types partagés entre le serveur et le client.
 * Toute donnée de marché transporte sa provenance (source), son horodatage
 * (fetchedAt) et son statut (stale / live / synthetic) : le frontend ne doit
 * jamais présenter une donnée ancienne comme temps réel.
 */

export type DataStatus = 'live' | 'cached' | 'stale' | 'unavailable' | 'synthetic';

export type ProviderId = 'coingecko' | 'coinpaprika' | 'geckoterminal' | 'defillama' | 'binance' | 'demo';

export interface Provenance {
  source: ProviderId | 'arev';
  /** URL publique de la source (traçabilité). */
  sourceUrl?: string;
  /** ISO-8601 : moment où la donnée a été obtenue du fournisseur. */
  fetchedAt: string;
  status: DataStatus;
  /** true si la donnée provient du jeu de démonstration synthétique. */
  synthetic?: boolean;
}

export type AssetVerification = 'verified' | 'unverified' | 'insufficient';

export interface Asset {
  /** Identifiant unique interne, jamais le symbole seul. */
  id: string;
  /** Identifiant fournisseur (slug CoinGecko / coinpaprika id). */
  providerIds: Partial<Record<ProviderId, string>>;
  name: string;
  symbol: string;
  /** Logo. null si aucun logo sous licence disponible. */
  image: string | null;
  networks: string[];
  contractAddresses: { network: string; address: string }[];
  rank: number | null;
  categories: string[];
  verification: AssetVerification;
  links?: { website?: string; whitepaper?: string; explorer?: string; twitter?: string; github?: string };
  description?: string;
  provenance: Provenance;
}

export interface Quote {
  assetId: string;
  price: number | null;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  marketCap: number | null;
  fullyDilutedValuation: number | null;
  volume24h: number | null;
  high24h: number | null;
  low24h: number | null;
  circulatingSupply: number | null;
  totalSupply: number | null;
  maxSupply: number | null;
  ath: number | null;
  athChangePercentage: number | null;
  atl: number | null;
  dominance?: number | null;
  provenance: Provenance;
}

export interface AssetWithQuote extends Asset {
  quote: Quote | null;
}

export interface Candle {
  /** secondes epoch (UTC) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CandleSeries {
  assetId: string;
  timeframe: Timeframe;
  candles: Candle[];
  provenance: Provenance;
}

export type Timeframe = '1H' | '24H' | '7D' | '30D' | '90D' | '1Y' | 'ALL';

export const TIMEFRAMES: Timeframe[] = ['1H', '24H', '7D', '30D', '90D', '1Y', 'ALL'];

export interface GlobalMarket {
  totalMarketCap: number | null;
  totalVolume24h: number | null;
  marketCapChange24h: number | null;
  btcDominance: number | null;
  ethDominance: number | null;
  assetsTracked: number;
  activeCryptocurrencies: number | null;
  fearGreed: { value: number; classification: string; at: string } | null;
  provenance: Provenance;
}

export type SignalKind =
  | 'price_spike'
  | 'price_drop'
  | 'volume_anomaly'
  | 'new_asset'
  | 'marketcap_shift'
  | 'liquidity_event'
  | 'onchain_activity'
  | 'data_change';

export interface RadarSignal {
  id: string;
  kind: SignalKind;
  assetId: string;
  assetName: string;
  assetSymbol: string;
  observedValue: number;
  comparisonValue: number;
  metric: string;
  window: string;
  at: string;
  confidence: 'low' | 'medium' | 'high';
  provenance: Provenance;
}

/** Référence d'actif citée dans un article. */
export interface NewsAssetRef {
  symbol: string;
  assetId: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  sourceDomain: string;
  publishedAt: string;
  categories: string[];
  /**
   * Actifs cités, identifiés par identifiant unique de catalogue ET symbole.
   * Un symbole seul n'est jamais utilisé comme identifiant : deux jetons
   * peuvent partager le même symbole sur des réseaux différents.
   */
  assets: NewsAssetRef[];
  imageUrl: string | null;
  language: string;
  provenance: Provenance;
}

export interface EconomicEvent {
  id: string;
  title: string;
  country: string;
  countryCode: string;
  category: 'rates' | 'inflation' | 'growth' | 'employment' | 'regulation' | 'blockchain' | 'other';
  importance: 'low' | 'medium' | 'high';
  scheduledAt: string;
  actual: string | null;
  forecast: string | null;
  previous: string | null;
  unit?: string | null;
  source: string;
  sourceUrl?: string;
  provenance: Provenance;
}

export interface ProviderHealth {
  id: ProviderId;
  label: string;
  configured: boolean;
  reachable: boolean;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  latencyMs: number | null;
  quota?: { remaining: number | null; limit: number | null };
  docsUrl: string;
}

export type Role = 'user' | 'moderator' | 'admin';

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  createdAt: string;
  locale: string;
  accent: string | null;
  theme: 'dark' | 'light';
  emailVerified: boolean;
  twoFactorEnabled: boolean;
}

export type PortfolioKind = 'paper';

export interface Portfolio {
  id: string;
  userId: string;
  name: string;
  currency: string;
  cash: number;
  initialCash: number;
  feeBps: number;
  createdAt: string;
  /** Les portefeuilles AREV sont toujours virtuels : aucun actif réel n'est détenu. */
  simulationOnly: true;
}

export interface PortfolioTransaction {
  id: string;
  portfolioId: string;
  assetId: string;
  assetSymbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  fee: number;
  total: number;
  at: string;
  note?: string | null;
}

export interface Position {
  assetId: string;
  symbol: string;
  name: string;
  quantity: number;
  avgCost: number;
  invested: number;
  price: number | null;
  value: number | null;
  pnl: number | null;
  pnlPct: number | null;
  allocation: number | null;
}

export interface PortfolioSummary {
  portfolio: Portfolio;
  positions: Position[];
  cash: number;
  totalValue: number;
  invested: number;
  pnl: number;
  pnlPct: number;
  feesPaid: number;
  transactions: PortfolioTransaction[];
  provenance: Provenance;
  /**
   * Référence de comparaison « achat-conservation » sur la même période que le
   * portefeuille (pas une recommandation, uniquement un point de repère).
   */
  benchmark?: PortfolioBenchmark | null;
}

/** Point de repère pour comparer une performance simulée. */
export interface PortfolioBenchmark {
  assetId: string;
  symbol: string;
  /** Variation en % entre l'ouverture et la dernière bougie disponible. */
  returnPct: number | null;
  /** Nombre de bougies utilisées (taille d'échantillon). */
  samples: number;
  since: string;
  provenance: Provenance;
}

export interface Alert {
  id: string;
  userId: string;
  assetId: string | null;
  kind: 'price_above' | 'price_below' | 'change_24h_above' | 'change_24h_below' | 'volume_above' | 'radar_signal';
  threshold: number;
  active: boolean;
  createdAt: string;
  triggeredAt: string | null;
  note?: string | null;
}

export interface WatchlistEntry {
  assetId: string;
  addedAt: string;
}

export interface WhaleTransfer {
  id: string;
  network: string;
  hash: string;
  from: string;
  to: string;
  amount: number;
  symbol: string;
  valueUsd: number | null;
  at: string;
  transferType: 'transfer' | 'mint' | 'burn' | 'swap';
  explorerUrl?: string;
  provenance: Provenance;
}

export interface SupportTicket {
  id: string;
  userId: string;
  subject: string;
  category: string;
  status: 'open' | 'pending' | 'resolved' | 'closed';
  priority: 'low' | 'normal' | 'high';
  createdAt: string;
  updatedAt: string;
  messages: SupportMessage[];
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  authorId: string;
  authorRole: Role;
  body: string;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  target: string | null;
  meta: unknown;
  ip: string | null;
  at: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown; requestId?: string };
}

export interface ApiOk<T> {
  data: T;
  provenance?: Provenance;
  requestId?: string;
}

export interface Disclaimer {
  id: string;
  text: string;
}
