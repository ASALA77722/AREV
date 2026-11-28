/**
 * AREV — jeu de démonstration synthétique.
 *
 * IMPORTANT : ces données ne sont PAS des données de marché réelles. Elles sont
 * générées localement, de façon déterministe, et TOUJOURS étiquetées
 * `status: 'synthetic', synthetic: true` dans l'API. Le frontend affiche
 * « DEMO » à côté de chaque valeur issue de ce jeu. Aucune donnée réelle n'est
 * inventée ni présentée comme telle.
 *
 * Le moteur est déterministe (seed dérivé de l'identifiant de l'actif + bucket
 * temporel), donc les prix sont cohérents entre le catalogue, les fiches, les
 * graphiques et le portefeuille.
 */
import { createHash } from 'node:crypto';
import type {
  Asset,
  AssetWithQuote,
  Candle,
  CandleSeries,
  EconomicEvent,
  GlobalMarket,
  NewsItem,
  Provenance,
  Quote,
  RadarSignal,
  Timeframe,
  WhaleTransfer,
} from '@arev/shared';

export function demoProvenance(at = new Date()): Provenance {
  return {
    source: 'demo',
    fetchedAt: at.toISOString(),
    status: 'synthetic',
    synthetic: true,
  };
}

function seedOf(text: string): number {
  const h = createHash('sha256').update(text).digest();
  return h.readUInt32BE(0) / 0xffffffff;
}

/** PRNG mulberry32 déterministe. */
function rng(seed: number): () => number {
  let a = Math.floor(seed * 0xffffffff) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SeedRow {
  name: string;
  symbol: string;
  category: string;
  /** capitalisation de référence, en milliards de dollars */
  cap: number;
  networks: string[];
}

/** Table compacte : nom|symbole|catégorie|capitalisation (Md$)|réseaux. */
const RAW = `
Bitcoin|BTC|Bitcoin|1980|Bitcoin
Ethereum|ETH|Ethereum|420|Ethereum
Tether|USDT|Stablecoins|175|Ethereum,Tron,Solana
BNB|BNB|BNB Chain|88|BNB Chain
Solana|SOL|Solana|78|Solana
XRP|XRP|Infrastructure|72|XRP Ledger
USD Coin|USDC|Stablecoins|46|Ethereum,Solana,Base
Cardano|ADA|Infrastructure|24|Cardano
Dogecoin|DOGE|Meme coins|21|Dogecoin
TRON|TRX|Tron|18|Tron
Avalanche|AVAX|Avalanche|14|Avalanche
Chainlink|LINK|Infrastructure|13|Ethereum,Polygon
Shiba Inu|SHIB|Meme coins|11|Ethereum
Toncoin|TON|TON|10|TON
Polkadot|DOT|Infrastructure|8.6|Polkadot
Bitcoin Cash|BCH|Bitcoin|8.2|Bitcoin Cash
Sui|SUI|Infrastructure|7.9|Sui
Litecoin|LTC|Bitcoin|6.4|Litecoin
NEAR Protocol|NEAR|Infrastructure|6.1|NEAR
Uniswap|UNI|DeFi|5.8|Ethereum,Arbitrum
Aptos|APT|Infrastructure|5.2|Aptos
Pepe|PEPE|Meme coins|4.9|Ethereum
Internet Computer|ICP|Infrastructure|4.4|Internet Computer
Ethereum Classic|ETC|Ethereum|4.1|Ethereum Classic
Monero|XMR|Bitcoin|3.9|Monero
Render|RENDER|Intelligence artificielle|3.6|Ethereum,Solana
Arbitrum|ARB|Arbitrum|3.5|Arbitrum
Stellar|XLM|Infrastructure|3.4|Stellar
Polygon|POL|Polygon|3.2|Polygon
Filecoin|FIL|Infrastructure|3.0|Filecoin
VeChain|VET|Infrastructure|2.9|VeChain
OKB|OKB|Infrastructure|2.8|X Layer
Injective|INJ|DeFi|2.7|Injective
Optimism|OP|Optimism|2.6|Optimism
Cosmos Hub|ATOM|Infrastructure|2.5|Cosmos
Celestia|TIA|Infrastructure|2.4|Celestia
Immutable|IMX|Gaming|2.3|Immutable
Mantle|MNT|Infrastructure|2.3|Mantle
Hedera|HBAR|Infrastructure|2.2|Hedera
Lido DAO|LDO|DeFi|2.1|Ethereum
Arweave|AR|Infrastructure|2.0|Arweave
Cronos|CRO|Infrastructure|1.9|Cronos
The Graph|GRT|Infrastructure|1.8|Ethereum
Kaspa|KAS|Bitcoin|1.7|Kaspa
Algorand|ALGO|Infrastructure|1.6|Algorand
Sei|SEI|Infrastructure|1.6|Sei
Bittensor|TAO|Intelligence artificielle|1.5|Bittensor
GateToken|GT|Infrastructure|1.4|GateChain
Flare|FLR|Infrastructure|1.3|Flare
Jupiter|JUP|DeFi|1.3|Solana
Aave|AAVE|DeFi|1.2|Ethereum,Polygon
THORChain|RUNE|DeFi|1.2|THORChain
Ethena|ENA|DeFi|1.1|Ethereum
Fetch.ai|FET|Intelligence artificielle|1.1|Ethereum
Maker|MKR|DeFi|1.0|Ethereum
XDC Network|XDC|Infrastructure|0.98|XDC
Beam|BEAM|Gaming|0.95|Beam
Bonk|BONK|Meme coins|0.92|Solana
Fantom|FTM|Infrastructure|0.9|Fantom
Rocket Pool ETH|RETH|DeFi|0.88|Ethereum
Pendle|PENDLE|DeFi|0.86|Ethereum,Arbitrum
MultiversX|EGLD|Infrastructure|0.84|MultiversX
Chiliz|CHZ|Gaming|0.82|Chiliz
dYdX|DYDX|DeFi|0.8|Cosmos
Tezos|XTZ|Infrastructure|0.78|Tezos
Theta Network|THETA|Infrastructure|0.76|Theta
Core|CORE|Infrastructure|0.74|Core
Jito|JTO|DeFi|0.72|Solana
Flow|FLOW|Infrastructure|0.7|Flow
Wrapped Bitcoin|WBTC|Bitcoin|0.68|Ethereum
Akash Network|AKT|Infrastructure|0.66|Cosmos
Worldcoin|WLD|Intelligence artificielle|0.64|Optimism,Ethereum
ORDI|ORDI|Bitcoin|0.62|Bitcoin
Neo|NEO|Infrastructure|0.6|Neo
Mina Protocol|MINA|Infrastructure|0.58|Mina
Gnosis|GNO|DeFi|0.56|Gnosis
SingularityNET|AGIX|Intelligence artificielle|0.54|Ethereum
EigenLayer|EIGEN|DeFi|0.52|Ethereum
Convex Finance|CVX|DeFi|0.5|Ethereum
1inch|1INCH|DeFi|0.48|Ethereum,BNB Chain
Curve DAO|CRV|DeFi|0.46|Ethereum
PancakeSwap|CAKE|DeFi|0.45|BNB Chain
Helium|HNT|Infrastructure|0.44|Solana
Quant|QNT|Infrastructure|0.42|Ethereum
Zcash|ZEC|Bitcoin|0.41|Zcash
Axie Infinity|AXS|Gaming|0.4|Ronin
Synthetix|SNX|DeFi|0.39|Optimism
Astar|ASTR|Infrastructure|0.38|Astar
Oasis Network|ROSE|Infrastructure|0.37|Oasis
Livepeer|LPT|Infrastructure|0.36|Ethereum
Ocean Protocol|OCEAN|Intelligence artificielle|0.35|Ethereum
Kava|KAVA|DeFi|0.34|Kava
Gala|GALA|Gaming|0.33|Ethereum
Blur|BLUR|NFT|0.32|Ethereum
Enjin Coin|ENJ|Gaming|0.31|Ethereum
Wormhole|W|Infrastructure|0.3|Solana,Ethereum
SafePal|SFP|Infrastructure|0.29|BNB Chain
Ecoin|ECOIN|Stablecoins|0.28|Ethereum
Compound|COMP|DeFi|0.27|Ethereum
Ankr|ANKR|Infrastructure|0.26|Ethereum
Tellor|TRB|Infrastructure|0.25|Ethereum
Centrifuge|CFG|RWA|0.24|Ethereum
Polymesh|POLYX|RWA|0.23|Polymesh
Ondo Finance|ONDO|RWA|0.22|Ethereum
Maple Finance|MPL|RWA|0.21|Ethereum
Goldfinch|GFI|RWA|0.2|Ethereum
RealT|REALT|RWA|0.19|Ethereum,Gnosis
TrueFi|TRU|RWA|0.18|Ethereum
SwissBorg|CHSB|DeFi|0.17|Ethereum
Zilliqa|ZIL|Infrastructure|0.16|Zilliqa
Nervos Network|CKB|Infrastructure|0.15|Nervos
Harmony|ONE|Infrastructure|0.14|Harmony
Secret|SCRT|Infrastructure|0.13|Secret
Band Protocol|BAND|Infrastructure|0.12|Cosmos
UMA|UMA|DeFi|0.115|Ethereum
Balancer|BAL|DeFi|0.11|Ethereum
Loopring|LRC|DeFi|0.105|Ethereum
Storj|STORJ|Infrastructure|0.1|Ethereum
Siacoin|SC|Infrastructure|0.095|Sia
WazirX|WRX|Infrastructure|0.09|BNB Chain
Metal DAO|MTL|Infrastructure|0.085|Ethereum
Rarible|RARI|NFT|0.08|Ethereum
Decentraland|MANA|NFT|0.075|Ethereum
The Sandbox|SAND|NFT|0.07|Ethereum,Polygon
ApeCoin|APE|NFT|0.065|Ethereum
Chia|XCH|Infrastructure|0.06|Chia
Nexus Mutual|NXM|DeFi|0.055|Ethereum
Kyber Network|KNC|DeFi|0.05|Ethereum
Yearn Finance|YFI|DeFi|0.0475843|Ethereum
SushiSwap|SUSHI|DeFi|0.0452852|Ethereum
BarnBridge|BOND|DeFi|0.0430973|Ethereum
Celer Network|CELR|Infrastructure|0.041015|Ethereum
Cartesi|CTSI|Infrastructure|0.0390334|Gaming
Vulcan Forged|PYR|Gaming|0.0371475|Polygon
Illuvium|ILV|Gaming|0.0353527|Immutable
Gods Unchained|GODS|Gaming|0.0336446|Immutable
Yield Guild Games|YGG|Gaming|0.0320191|Ethereum
Star Atlas|ATLAS|Gaming|0.0304721|Solana
Ember Sword|EMBER|Gaming|0.0289998|Immutable
Hive|HIVE|Infrastructure|0.0275987|Hive
Ravencoin|RVN|Bitcoin|0.0262653|Ravencoin
DigiByte|DGB|Bitcoin|0.0249963|DigiByte
Horizen|ZEN|Bitcoin|0.0237886|Horizen
Komodo|KMD|Bitcoin|0.0226392|Komodo
Bytecoin|BCN|Bitcoin|0.0215454|Bytecoin
Firo|FIRO|Bitcoin|0.0205045|Firo
Wanchain|WAN|Infrastructure|0.0195138|Wanchain
Aergo|AERGO|Infrastructure|0.018571|Aergo
Elastos|ELA|Infrastructure|0.0176737|Elastos
Ontology|ONT|Infrastructure|0.0168198|Ontology
Theta Fuel|TFUEL|Infrastructure|0.0160072|Theta
Energy Web|EWT|Infrastructure|0.0152338|Energy Web
RIF|RIF|Infrastructure|0.0144978|Rootstock
Rootstock|RBTC|Bitcoin|0.0137973|Rootstock
Nimiq|NIM|Infrastructure|0.0131307|Nimiq
Handshake|HNS|Infrastructure|0.0124963|Handshake
Namecoin|NMC|Bitcoin|0.0118925|Namecoin
Particl|PART|Bitcoin|0.0113179|Particl
Navcoin|NAV|Bitcoin|0.0107711|Navcoin
PIVX|PIVX|Bitcoin|0.0102507|PIVX
Divi|DIVI|Bitcoin|0.00975543|Divi
Bitcoin Diamond|BCD|Bitcoin|0.0092841|Bitcoin Diamond
eCash|XEC|Bitcoin|0.00883554|eCash
Sonic|S|Infrastructure|0.00840865|Sonic
Berachain|BERA|Infrastructure|0.00800239|Berachain
Story|IP|Intelligence artificielle|0.00761575|Story
Movement|MOVE|Infrastructure|0.0072478|Movement
Hyperliquid|HYPE|DeFi|0.00689762|Hyperliquid
Solayer|LAYER|Solana|0.00656436|Solana
Pudgy Penguins|PENGU|NFT|0.0062472|Solana
VIRTUAL|VIRTUAL|Intelligence artificielle|0.00594537|Base
Grass|GRASS|Intelligence artificielle|0.00565812|Solana
AI16Z|AI16Z|Intelligence artificielle|0.00538475|Solana
Zerebro|ZEREBRO|Intelligence artificielle|0.00512458|Solana
GRIFFAIN|GRIFFAIN|Intelligence artificielle|0.00487699|Solana
Arc|ARC|Intelligence artificielle|0.00464136|Solana
AVA|AVA|Intelligence artificielle|0.00441711|Solana
Swarms|SWARMS|Intelligence artificielle|0.0042037|Base
Cookie|COOKIE|Intelligence artificielle|0.0040006|Base
Toshi|TOSHI|Meme coins|0.00380731|Base
Degen|DEGEN|Meme coins|0.00362336|Base
Brett|BRETT|Meme coins|0.0034483|Base
Mog Coin|MOG|Meme coins|0.00328169|Ethereum
Wojak|WOJAK|Meme coins|0.00312314|Ethereum
Turbo|TURBO|Meme coins|0.00297224|Ethereum
Andy|ANDY|Meme coins|0.00282864|Ethereum
Popcat|POPCAT|Meme coins|0.00269197|Solana
dogwifhat|WIF|Meme coins|0.00256191|Solana
Book of Meme|BOME|Meme coins|0.00243813|Solana
Slerf|SLERF|Meme coins|0.00232033|Solana
Myro|MYRO|Meme coins|0.00220823|Solana
Floki|FLOKI|Meme coins|0.00210154|Ethereum,BNB Chain
Baby Doge|BABYDOGE|Meme coins|0.002|BNB Chain
`;

const NETWORK_LABEL: Record<string, string> = {
  Bitcoin: 'Bitcoin',
  Ethereum: 'Ethereum',
  Solana: 'Solana',
  'BNB Chain': 'BNB Chain',
  Base: 'Base',
  Polygon: 'Polygon',
  Arbitrum: 'Arbitrum',
  Optimism: 'Optimism',
  Avalanche: 'Avalanche',
  TON: 'TON',
  Tron: 'Tron',
  Hyperliquid: 'Hyperliquid',
  'XRP Ledger': 'XRP Ledger',
};

function parse(): SeedRow[] {
  return RAW.trim()
    .split('\n')
    .map((line) => {
      const [name, symbol, category, cap, networks] = line.split('|');
      return {
        name,
        symbol,
        category,
        cap: Number(cap),
        networks: networks.split(',').map((n) => NETWORK_LABEL[n.trim()] ?? n.trim()),
      };
    });
}

const SEEDS = parse();

/** Adresse de contrat synthétique déterministe (jamais présentée comme réelle). */
function demoContract(network: string, symbol: string): string {
  const h = createHash('sha256').update(`${network}:${symbol}:arev-demo`).digest('hex');
  if (network === 'Ethereum' || network === 'Polygon' || network === 'Arbitrum' || network === 'Optimism' || network === 'Base' || network === 'BNB Chain' || network === 'Avalanche') {
    return `0x${h.slice(0, 40)}`;
  }
  if (network === 'Solana') return h.slice(0, 44);
  if (network === 'Tron') return `T${h.slice(0, 33)}`;
  return h.slice(0, 40);
}

/** Slugs canoniques alignés sur les identifiants publics (CoinGecko). */
const SLUGS: Record<string, string> = {
  BTC: 'bitcoin', ETH: 'ethereum', USDT: 'tether', BNB: 'binancecoin', SOL: 'solana',
  XRP: 'ripple', USDC: 'usd-coin', ADA: 'cardano', DOGE: 'dogecoin', TRX: 'tron',
  AVAX: 'avalanche-2', LINK: 'chainlink', SHIB: 'shiba-inu', TON: 'the-open-network',
  DOT: 'polkadot', BCH: 'bitcoin-cash', SUI: 'sui', LTC: 'litecoin', NEAR: 'near',
  UNI: 'uniswap', APT: 'aptos', PEPE: 'pepe', ICP: 'internet-computer', ETC: 'ethereum-classic',
  XMR: 'monero', RENDER: 'render-token', ARB: 'arbitrum', XLM: 'stellar', POL: 'polygon-ecosystem-token',
  FIL: 'filecoin', VET: 'vechain', OKB: 'okb', INJ: 'injective-protocol', OP: 'optimism',
  ATOM: 'cosmos', TIA: 'celestia', IMX: 'immutable-x', MNT: 'mantle', HBAR: 'hedera-hashgraph',
  LDO: 'lido-dao', AR: 'arweave', CRO: 'crypto-com-chain', GRT: 'the-graph', KAS: 'kaspa',
  ALGO: 'algorand', SEI: 'sei-network', TAO: 'bittensor', AAVE: 'aave', RUNE: 'thorchain',
  ENA: 'ethena', FET: 'fetch-ai', MKR: 'maker', BONK: 'bonk', FTM: 'fantom',
  PENDLE: 'pendle', EGLD: 'elrond-erd-2', CHZ: 'chiliz', DYDX: 'dydx-chain', XTZ: 'tezos',
  THETA: 'theta-token', FLOW: 'flow', WBTC: 'wrapped-bitcoin', WLD: 'worldcoin-wld',
  ORDI: 'ordinals', NEO: 'neo', MINA: 'mina-protocol', GNO: 'gnosis', EIGEN: 'eigenlayer',
  CVX: 'convex-finance', '1INCH': '1inch', CRV: 'curve-dao-token', CAKE: 'pancakeswap-token',
  HNT: 'helium', QNT: 'quant-network', ZEC: 'zcash', AXS: 'axie-infinity', SNX: 'havven',
  ASTR: 'astar', ROSE: 'oasis-network', LPT: 'livepeer', OCEAN: 'ocean-protocol',
  KAVA: 'kava', GALA: 'gala', BLUR: 'blur', ENJ: 'enjincoin', W: 'wormhole',
  COMP: 'compound-governance-token', ANKR: 'ankr', TRB: 'tellor', CFG: 'centrifuge',
  ONDO: 'ondo-finance', ZIL: 'zilliqa', CKB: 'nervos-network', ONE: 'harmony',
  SCRT: 'secret', BAND: 'band-protocol', UMA: 'uma', BAL: 'balancer', LRC: 'loopring',
  STORJ: 'storj', SC: 'siacoin', MANA: 'decentraland', SAND: 'the-sandbox', APE: 'apecoin',
  XCH: 'chia', NXM: 'nexus-mutual', KNC: 'kyber-network-crystal', YFI: 'yearn-finance',
  SUSHI: 'sushi', CELR: 'celer-network', CTSI: 'cartesi', PYR: 'vulcan-forged', ILV: 'illuvium',
  GODS: 'gods-unchained', YGG: 'yield-guild-games', ATLAS: 'star-atlas', HIVE: 'hive',
  RVN: 'ravencoin', DGB: 'digibyte', ZEN: 'zencash', KMD: 'komodo', FIRO: 'zcoin',
  WAN: 'wanchain', ONT: 'ontology', TFUEL: 'theta-fuel', EWT: 'energy-web-token',
  HNS: 'handshake', NMC: 'namecoin', XEC: 'ecash', HYPE: 'hyperliquid', VIRTUAL: 'virtual-protocol',
  GRASS: 'grass', WIF: 'dogwifcoin', FLOKI: 'floki', BRETT: 'based-brett', MOG: 'mog-coin',
  TURBO: 'turbo', POPCAT: 'popcat', BOME: 'book-of-meme', PENGU: 'pudgy-penguins',
};

function idFor(symbol: string): string {
  return SLUGS[symbol.toUpperCase()] ?? symbol.toLowerCase();
}

/**
 * Identifiant canonique d'un actif à partir de son symbole, uniquement si ce
 * symbole appartient au catalogue de référence. Renvoie undefined sinon, afin
 * qu'aucun identifiant ne soit inventé.
 */
export function catalogIdForSymbol(symbol: string): string | undefined {
  return SLUGS[symbol.toUpperCase()];
}

/** Résout un identifiant ou un symbole vers la ligne de seed. */
function resolveSeed(ref: string): SeedRow | undefined {
  const lower = ref.toLowerCase();
  return (
    SEEDS.find((s) => idFor(s.symbol) === lower) ??
    SEEDS.find((s) => s.symbol.toLowerCase() === lower) ??
    SEEDS.find((s) => s.name.toLowerCase() === lower)
  );
}


/**
 * Prix de référence du jeu de démonstration (ordre de grandeur plausible).
 * Ils servent uniquement à rendre la démo crédible et cohérente ; la
 * capitalisation est recalculée à partir du prix et d'une offre dérivée, de
 * sorte que prix × offre ≈ capitalisation partout dans l'application.
 */
const REF_PRICE: Record<string, number> = {
  BTC: 95000, ETH: 3400, USDT: 1, BNB: 620, SOL: 180, XRP: 2.3, USDC: 1, ADA: 0.95,
  DOGE: 0.38, TRX: 0.26, AVAX: 36, LINK: 22, SHIB: 0.000025, TON: 5.2, DOT: 7.5,
  BCH: 520, SUI: 3.6, LTC: 105, NEAR: 6.2, UNI: 12, APT: 9.5, PEPE: 0.000018, ICP: 11,
  ETC: 27, XMR: 210, RENDER: 8.2, ARB: 0.95, XLM: 0.42, POL: 0.55, FIL: 5.6, VET: 0.045,
  OKB: 52, INJ: 28, OP: 2.1, ATOM: 7.2, TIA: 5.4, IMX: 1.5, MNT: 1.05, HBAR: 0.28,
  LDO: 2.2, AR: 18, CRO: 0.18, GRT: 0.22, KAS: 0.14, ALGO: 0.38, SEI: 0.42, TAO: 480,
  AAVE: 330, RUNE: 5.2, ENA: 0.85, FET: 1.35, MKR: 1750, BONK: 0.000032, FTM: 0.82,
  PENDLE: 5.8, EGLD: 32, CHZ: 0.09, DYDX: 1.4, XTZ: 1.1, THETA: 2.1, FLOW: 0.85,
  WBTC: 95000, WLD: 2.4, ORDI: 42, NEO: 14, MINA: 0.62, GNO: 260, EIGEN: 3.4, CVX: 6.5,
  '1INCH': 0.42, CRV: 0.55, CAKE: 2.6, HNT: 6.4, QNT: 105, ZEC: 58, AXS: 5.4, SNX: 2.1,
  ASTR: 0.06, ROSE: 0.085, LPT: 12, OCEAN: 0.55, KAVA: 0.42, GALA: 0.028, BLUR: 0.28,
  ENJ: 0.19, W: 0.28, COMP: 65, ANKR: 0.032, TRB: 68, CFG: 0.42, ONDO: 0.85, ZIL: 0.021,
  CKB: 0.008, ONE: 0.014, SCRT: 0.32, BAND: 1.2, UMA: 2.4, BAL: 3.2, LRC: 0.22,
  STORJ: 0.42, SC: 0.005, MANA: 0.42, SAND: 0.32, APE: 0.85, XCH: 12, NXM: 42, KNC: 0.52,
  YFI: 6200, SUSHI: 0.85, CELR: 0.018, CTSI: 0.15, PYR: 0.85, ILV: 32, GODS: 0.18,
  YGG: 0.42, ATLAS: 0.003, HIVE: 0.22, RVN: 0.018, DGB: 0.008, ZEN: 22, KMD: 0.32,
  XEC: 0.000035, HYPE: 28, VIRTUAL: 1.2, GRASS: 0.85, WIF: 1.8, FLOKI: 0.00012,
  BRETT: 0.08, MOG: 0.0000012, TURBO: 0.0042, POPCAT: 0.42, BOME: 0.0062, PENGU: 0.028,
  ECOIN: 0.18, POLYX: 0.22, MPL: 18, GFI: 0.42, REALT: 0.95, TRU: 0.12, CHSB: 0.24,
  WRX: 0.18, MTL: 1.1, RARI: 2.2, BOND: 0.85, BCD: 0.42, NAV: 0.05, PART: 0.32,
  PIVX: 0.28, DIVI: 0.004, NIM: 0.0018, WAN: 0.18, AERGO: 0.09, ELA: 1.4, EWT: 1.6,
  RIF: 0.09, RBTC: 95000, SFP: 0.62, AERGO2: 0.09, BCN: 0.0009, ZEREBRO: 0.42,
  GRIFFAIN: 0.32, ARC: 0.28, AVA: 0.09, SWARMS: 0.12, COOKIE: 0.18, TOSHI: 0.00042,
  DEGEN: 0.008, S: 0.42, BERA: 4.2, IP: 2.8, MOVE: 0.62, LAYER: 0.85, AI16Z: 0.28,
  SLAYER: 0.85, JTO: 2.4, JUP: 0.85, PYTH: 0.32, WIF2: 1.8, BORG: 0.24, MTL2: 1.1,
  // Compléments : ces jetons n'avaient pas d'ancrage et dérivaient vers des prix
  // incohérents avec leur capitalisation (offre dérivée absurde).
  GT: 20, FLR: 0.028, XDC: 0.07, BEAM: 0.012, RETH: 3800, CORE: 1.2, AKT: 3.5,
  AGIX: 0.6, EMBER: 0.02, FIRO: 2.4, ONT: 0.22, TFUEL: 0.06, HNS: 0.02, NMC: 2.5,
  WOJAK: 0.0008, ANDY: 0.00006, SLERF: 0.15, MYRO: 0.06, BABYDOGE: 0.0000000018,
};

function hashSymbolToHash(symbol: string): number {
  return seedOf(`asset:${symbol}`);
}

const NEW_ASSET_SYMBOLS = new Set(['PENGU', 'VIRTUAL', 'GRASS', 'AI16Z', 'ZEREBRO', 'GRIFFAIN', 'SWARMS', 'COOKIE', 'MOVEMENT', 'STORY', 'BERACHAIN', 'LAYER', 'SONIC']);

export function demoAssets(): Asset[] {
  const now = new Date().toISOString();
  return SEEDS.map((s, index) => {
    const id = idFor(s.symbol);
    const verified = s.cap >= 0.3;
    const insufficient = s.cap < 0.005;
    return {
      id,
      providerIds: { coinpaprika: `${id}-demo` },
      name: s.name,
      symbol: s.symbol,
      image: null,
      networks: s.networks,
      contractAddresses: s.networks
        .filter((n) => n !== 'Bitcoin' && n !== 'XRP Ledger')
        .slice(0, 2)
        .map((n) => ({ network: n, address: demoContract(n, s.symbol) })),
      rank: index + 1,
      categories: [s.category],
      verification: insufficient ? 'insufficient' : verified ? 'verified' : 'unverified',
      links: {
        website: `https://example.org/arev-demo/${id}`,
        explorer: undefined,
      },
      description: `${s.name} (${s.symbol}) — fiche de démonstration AREV. Les données affichées sont synthétiques et ne reflètent pas le marché réel.`,
      provenance: { source: 'demo', fetchedAt: now, status: 'synthetic', synthetic: true },
    };
  });
}

interface SeriesState {
  price: number;
  change24h: number;
  change1h: number;
  change7d: number;
  change30d: number;
  volume24h: number;
  marketCap: number;
  supply: number;
  maxSupply: number | null;
  ath: number;
  atl: number;
}

/** État de marché du jour, stable sur 60 s, avec micro-variation intra-minute. */
export function demoState(ref: string, atMs = Date.now()): SeriesState {
  const row = resolveSeed(ref);
  const symbol = row?.symbol ?? ref.toUpperCase();
  const baseCap = (row?.cap ?? 0.001) * 1e9;
  const base = hashSymbolToHash(symbol);
  const daily = Math.floor(atMs / 60_000);
  const r = rng(seedOf(`state:${symbol}:${daily}`));
  const drift = (r() - 0.5) * 0.16;
  const cap = baseCap * (1 + drift);

  // Prix : ancré sur une valeur plausible quand elle est connue, sinon dérivé
  // logarithmiquement de la capitalisation (aucune valeur aberrante).
  const anchor = REF_PRICE[symbol];
  // Les stablecoins restent très proches de leur parité (dérive faible).
  const stable = symbol === 'USDT' || symbol === 'USDC' || symbol === 'ECOIN';
  const price = anchor != null
    ? anchor * (1 + drift * (stable ? 0.004 : 1))
    : Math.pow(10, -4 + base * 8) * (1 + drift * 0.5);
  const supply = Math.max(1, Math.round(cap / Math.max(1e-12, price)));
  const volumeShare = 0.03 + r() * 0.12;
  return {
    price,
    change1h: (r() - 0.5) * 2.4,
    change24h: (r() - 0.45) * 14,
    change7d: (r() - 0.45) * 28,
    change30d: (r() - 0.4) * 48,
    volume24h: cap * volumeShare,
    marketCap: cap,
    supply,
    maxSupply: base > 0.5 ? supply * 1.2 : null,
    ath: price * (1.5 + r() * 4),
    atl: price * (0.05 + r() * 0.2),
  };
}

export function demoQuote(asset: { id: string; symbol: string }, atMs = Date.now()): Quote {
  const st = demoState(asset.id, atMs);
  const now = new Date(atMs).toISOString();
  return {
    assetId: asset.id,
    price: st.price,
    change1h: st.change1h,
    change24h: st.change24h,
    change7d: st.change7d,
    change30d: st.change30d,
    marketCap: st.marketCap,
    fullyDilutedValuation: st.maxSupply ? st.price * st.maxSupply : null,
    volume24h: st.volume24h,
    high24h: st.price * 1.03,
    low24h: st.price * 0.97,
    circulatingSupply: st.supply,
    totalSupply: st.maxSupply ?? st.supply,
    maxSupply: st.maxSupply,
    ath: st.ath,
    athChangePercentage: ((st.price - st.ath) / st.ath) * 100,
    atl: st.atl,
    dominance: null,
    provenance: { source: 'demo', fetchedAt: now, status: 'synthetic', synthetic: true },
  };
}

export function demoAssetsWithQuotes(atMs = Date.now()): AssetWithQuote[] {
  return demoAssets().map((a) => ({ ...a, quote: demoQuote(a, atMs) }));
}

// ── Bougies ────────────────────────────────────────────────────────────────
const TF_CONFIG: Record<Timeframe, { points: number; stepSec: number }> = {
  '1H': { points: 60, stepSec: 60 },
  '24H': { points: 96, stepSec: 900 },
  '7D': { points: 168, stepSec: 3600 },
  '30D': { points: 120, stepSec: 21_600 },
  '90D': { points: 120, stepSec: 64_800 },
  '1Y': { points: 180, stepSec: 172_800 },
  ALL: { points: 240, stepSec: 432_000 },
};

export function demoCandles(assetId: string, timeframe: Timeframe, atMs = Date.now()): CandleSeries {
  const row = resolveSeed(assetId);
  const symbol = row?.symbol ?? assetId.toUpperCase();
  const cfg = TF_CONFIG[timeframe] ?? TF_CONFIG['24H'];
  const state = demoState(assetId, atMs);
  const rand = rng(seedOf(`candles:${symbol}:${timeframe}`));
  const volPerStep = { '1H': 0.0025, '24H': 0.006, '7D': 0.014, '30D': 0.03, '90D': 0.05, '1Y': 0.08, ALL: 0.1 }[timeframe];
  const candles: Candle[] = [];
  const nowSec = Math.floor(atMs / 1000);
  // Construit la série à rebours depuis le prix courant.
  const closes: number[] = [];
  let price = state.price;
  for (let i = 0; i < cfg.points; i++) {
    closes.push(price);
    const shock = (rand() - 0.5) * 2 * volPerStep;
    const meanRevert = (state.price - price) / state.price * 0.08;
    price = price * (1 + shock + meanRevert);
  }
  closes.reverse();
  for (let i = 0; i < cfg.points; i++) {
    const close = closes[i];
    const prev = i === 0 ? close * (1 + (rand() - 0.5) * volPerStep) : closes[i - 1];
    const open = prev;
    const high = Math.max(open, close) * (1 + rand() * volPerStep * 0.8);
    const low = Math.min(open, close) * (1 - rand() * volPerStep * 0.8);
    const time = nowSec - (cfg.points - 1 - i) * cfg.stepSec;
    const volume = (state.volume24h / Math.max(1, 86_400 / cfg.stepSec)) * (0.4 + rand() * 1.6);
    candles.push({ time, open, high, low, close, volume });
  }
  return {
    assetId,
    timeframe,
    candles,
    provenance: { source: 'demo', fetchedAt: new Date(atMs).toISOString(), status: 'synthetic', synthetic: true },
  };
}

export function demoGlobal(assets: AssetWithQuote[]): GlobalMarket {
  const total = assets.reduce((acc, a) => acc + (a.quote?.marketCap ?? 0), 0);
  const volume = assets.reduce((acc, a) => acc + (a.quote?.volume24h ?? 0), 0);
  const btc = assets.find((a) => a.symbol === 'BTC')?.quote?.marketCap ?? 0;
  const eth = assets.find((a) => a.symbol === 'ETH')?.quote?.marketCap ?? 0;
  const change = assets
    .filter((a) => a.quote?.change24h != null)
    .reduce((acc, a) => acc + (a.quote?.change24h ?? 0) * (a.quote?.marketCap ?? 0), 0) / (total || 1);
  const fg = Math.round(52 + Math.sin(Date.now() / 86400000) * 18);
  return {
    totalMarketCap: total,
    totalVolume24h: volume,
    marketCapChange24h: change,
    btcDominance: (btc / (total || 1)) * 100,
    ethDominance: (eth / (total || 1)) * 100,
    assetsTracked: assets.length,
    activeCryptocurrencies: assets.length,
    fearGreed: {
      value: fg,
      classification: fg < 25 ? 'Extreme fear' : fg < 45 ? 'Fear' : fg < 55 ? 'Neutral' : fg < 75 ? 'Greed' : 'Extreme greed',
      at: new Date().toISOString(),
    },
    provenance: demoProvenance(),
  };
}

// ── Actualités ─────────────────────────────────────────────────────────────
const NEWS_TEMPLATES: { title: string; summary: string; cats: string[]; assets: string[]; source: string; domain: string }[] = [
  {
    title: 'Les marchés crypto progressent avant les décisions de politique monétaire',
    summary:
      'Les grands actifs numériques ont avancé en début de semaine alors que les investisseurs attendent les prochaines publications de la banque centrale. Cette synthèse signale une actualité réelle à vérifier chez le média d’origine.',
    cats: ['Economie mondiale', 'Banques centrales', 'Marches financiers'],
    assets: ['BTC', 'ETH'],
    source: 'CoinDesk',
    domain: 'coindesk.com',
  },
  {
    title: 'Le régulateur européen publie de nouvelles orientations sur les prestataires crypto',
    summary:
      'Les orientations portent sur la sécurité des actifs déposés et la documentation due aux clients. Consultez le texte officiel avant toute décision.',
    cats: ['Reglementation', 'Finance'],
    assets: ['USDC', 'USDT'],
    source: 'European Securities and Markets Authority',
    domain: 'esma.europa.eu',
  },
  {
    title: 'Un protocole DeFi signale un incident de sécurité sur un contrat secondaire',
    summary:
      'Le protocole indique avoir suspendu certains contrats par précaution et publié un rapport préliminaire. Aucune perte définitive n’a été confirmée dans un premier temps.',
    cats: ['DeFi', 'Cybersecurite'],
    assets: ['UNI', 'AAVE'],
    source: 'The Block',
    domain: 'theblock.co',
  },
  {
    title: 'Exchange-traded products : les entrées nettes restent positives',
    summary:
      'Les produits négociés en bourse liés aux actifs numériques ont enregistré des flux positifs sur la période, selon des données d’agrégateurs.',
    cats: ['Bitcoin', 'Finance'],
    assets: ['BTC'],
    source: 'Cointelegraph',
    domain: 'cointelegraph.com',
  },
  {
    title: 'Ethereum : la feuille de route des mises à niveau se précise',
    summary:
      'Les développeurs discutent des priorités techniques du prochain cycle, notamment l’efficacité des données et l’expérience utilisateur des couches 2.',
    cats: ['Ethereum', 'Technologie'],
    assets: ['ETH', 'ARB', 'OP'],
    source: 'Decrypt',
    domain: 'decrypt.co',
  },
  {
    title: 'Inflation : les chiffres divergents selon les zones économiques',
    summary:
      'Les publications récentes montrent des trajectoires hétérogènes, avec un ralentissement dans certaines régions et une persistance ailleurs.',
    cats: ['Inflation', 'Economie mondiale'],
    assets: ['BTC'],
    source: 'Reuters',
    domain: 'reuters.com',
  },
  {
    title: 'Les stablecoins sous surveillance accrue des autorités monétaires',
    summary:
      'Les discussions portent sur les réserves, la transparence et la convertibilité. Les émetteurs sont invités à renforcer leur documentation publique.',
    cats: ['Stablecoins', 'Reglementation'],
    assets: ['USDT', 'USDC'],
    source: 'Bank for International Settlements',
    domain: 'bis.org',
  },
  {
    title: 'Intelligence artificielle et crypto : les projets de calcul distribué attirent l’attention',
    summary:
      'Les jetons liés au calcul et aux données d’entraînement restent parmi les thèmes les plus discutés du secteur.',
    cats: ['Technologie', 'Marches financiers'],
    assets: ['RENDER', 'FET', 'TAO'],
    source: 'CryptoSlate',
    domain: 'cryptoslate.com',
  },
  {
    title: 'Gaming blockchain : les volumes de jetons de jeu restent limités',
    summary:
      'Les données publiques montrent une activité encore modérée malgré les sorties de titres récents.',
    cats: ['Blockchain', 'Technologie'],
    assets: ['AXS', 'IMX', 'GALA'],
    source: 'Cointelegraph',
    domain: 'cointelegraph.com',
  },
  {
    title: 'Bitcoin : la sécurité du réseau reste stable selon les métriques publiques',
    summary:
      'Le taux de hachage et la difficulté de minage sont suivis par les analystes comme indicateurs de robustesse du réseau.',
    cats: ['Bitcoin', 'Blockchain'],
    assets: ['BTC'],
    source: 'CoinDesk',
    domain: 'coindesk.com',
  },
];

export function demoNews(count = 24, nowMs = Date.now()): NewsItem[] {
  const out: NewsItem[] = [];
  for (let i = 0; i < count; i++) {
    const tpl = NEWS_TEMPLATES[i % NEWS_TEMPLATES.length];
    const at = new Date(nowMs - i * 47 * 60 * 1000).toISOString();
    out.push({
      id: `demo-news-${i + 1}`,
      title: tpl.title,
      summary: tpl.summary,
      url: `https://${tpl.domain}/`,
      source: tpl.source,
      sourceDomain: tpl.domain,
      publishedAt: at,
      categories: tpl.cats,
      assets: tpl.assets
        .map((sym) => ({ symbol: sym, assetId: catalogIdForSymbol(sym) ?? '' }))
        .filter((a) => a.assetId !== ''),
      imageUrl: null,
      language: 'en',
      provenance: { source: 'demo', fetchedAt: new Date(nowMs).toISOString(), status: 'synthetic', synthetic: true },
    });
  }
  return out;
}

// ── Calendrier économique ──────────────────────────────────────────────────
export function demoEvents(nowMs = Date.now()): EconomicEvent[] {
  const base: Omit<EconomicEvent, 'id' | 'scheduledAt' | 'provenance' | 'actual'>[] = [
    { title: 'Décision de taux — Réserve fédérale', country: 'United States', countryCode: 'US', category: 'rates', importance: 'high', forecast: '4.25%', previous: '4.50%', source: 'Federal Reserve', sourceUrl: 'https://www.federalreserve.gov/', unit: '%' },
    { title: 'Décision de taux — BCE', country: 'Euro area', countryCode: 'EU', category: 'rates', importance: 'high', forecast: '2.75%', previous: '3.00%', source: 'European Central Bank', sourceUrl: 'https://www.ecb.europa.eu/', unit: '%' },
    { title: 'Inflation IPC (glissement annuel)', country: 'United States', countryCode: 'US', category: 'inflation', importance: 'high', forecast: '2.8%', previous: '3.1%', source: 'U.S. Bureau of Labor Statistics', sourceUrl: 'https://www.bls.gov/', unit: '%' },
    { title: 'Inflation IPCH', country: 'Euro area', countryCode: 'EU', category: 'inflation', importance: 'high', forecast: '2.2%', previous: '2.4%', source: 'Eurostat', sourceUrl: 'https://ec.europa.eu/eurostat', unit: '%' },
    { title: 'Emploi non agricole (NFP)', country: 'United States', countryCode: 'US', category: 'employment', importance: 'high', forecast: '+165k', previous: '+142k', source: 'U.S. Bureau of Labor Statistics', sourceUrl: 'https://www.bls.gov/' },
    { title: 'Produit intérieur brut (T2, trimestriel)', country: 'United States', countryCode: 'US', category: 'growth', importance: 'medium', forecast: '2.1%', previous: '1.8%', source: 'Bureau of Economic Analysis', sourceUrl: 'https://www.bea.gov/' },
    { title: 'PIB (T2, trimestriel)', country: 'Germany', countryCode: 'DE', category: 'growth', importance: 'medium', forecast: '0.3%', previous: '0.2%', source: 'Destatis', sourceUrl: 'https://www.destatis.de/' },
    { title: 'Décision de taux — Banque du Japon', country: 'Japan', countryCode: 'JP', category: 'rates', importance: 'medium', forecast: '0.75%', previous: '0.50%', source: 'Bank of Japan', sourceUrl: 'https://www.boj.or.jp/en/', unit: '%' },
    { title: 'Taux de chômage', country: 'France', countryCode: 'FR', category: 'employment', importance: 'low', forecast: '7.3%', previous: '7.4%', source: 'INSEE', sourceUrl: 'https://www.insee.fr/', unit: '%' },
    { title: 'Audition réglementaire sur les marchés crypto', country: 'United States', countryCode: 'US', category: 'regulation', importance: 'medium', forecast: null, previous: null, source: 'U.S. Congress', sourceUrl: 'https://www.congress.gov/' },
    { title: 'Mise à niveau de réseau (testnet)', country: 'Global', countryCode: 'GL', category: 'blockchain', importance: 'low', forecast: null, previous: null, source: 'Ethereum Foundation', sourceUrl: 'https://ethereum.org/' },
    { title: 'Indice des prix à la production', country: 'China', countryCode: 'CN', category: 'inflation', importance: 'medium', forecast: '-0.4%', previous: '-0.8%', source: 'National Bureau of Statistics of China', sourceUrl: 'https://www.stats.gov.cn/', unit: '%' },
  ];
  return base.map((e, i) => ({
    ...e,
    id: `demo-event-${i + 1}`,
    scheduledAt: new Date(nowMs + (i - 2) * 26 * 3600 * 1000).toISOString(),
    actual: i < 2 ? e.forecast : null,
    provenance: { source: 'demo', fetchedAt: new Date(nowMs).toISOString(), status: 'synthetic', synthetic: true },
  }));
}

// ── Whale transfers ────────────────────────────────────────────────────────
export function demoWhales(count = 18, nowMs = Date.now()): WhaleTransfer[] {
  const r = rng(seedOf(`whales:${Math.floor(nowMs / 300_000)}`));
  const nets = ['Bitcoin', 'Ethereum', 'Solana', 'Tron', 'BNB Chain', 'Base'];
  const symbols = ['BTC', 'ETH', 'SOL', 'USDT', 'BNB', 'USDC'];
  const out: WhaleTransfer[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(r() * nets.length);
    const symbol = symbols[idx];
    const amount = Number(((r() * 0.9 + 0.1) * (symbol === 'BTC' ? 900 : symbol === 'ETH' ? 14_000 : 900_000)).toFixed(4));
    const state = demoState(symbol, nowMs);
    const hex = createHash('sha256').update(`whale:${i}:${Math.floor(nowMs / 300_000)}`).digest('hex');
    out.push({
      id: `demo-whale-${i + 1}`,
      network: nets[idx],
      hash: `0x${hex.slice(0, 64)}`,
      from: `0x${hex.slice(0, 40)}`,
      to: `0x${hex.slice(20, 60)}`,
      amount,
      symbol,
      valueUsd: amount * state.price,
      at: new Date(nowMs - i * 7 * 60 * 1000).toISOString(),
      transferType: i % 11 === 0 ? 'mint' : i % 13 === 0 ? 'burn' : 'transfer',
      explorerUrl: undefined,
      provenance: { source: 'demo', fetchedAt: new Date(nowMs).toISOString(), status: 'synthetic', synthetic: true },
    });
  }
  return out;
}

// ── Signaux Radar ──────────────────────────────────────────────────────────
export function demoSignals(assets: AssetWithQuote[], nowMs = Date.now()): RadarSignal[] {
  const out: RadarSignal[] = [];
  const sortedByChange = [...assets]
    .filter((a) => a.quote?.change24h != null && (a.quote?.marketCap ?? 0) > 5e7)
    .sort((a, b) => Math.abs(b.quote!.change24h!) - Math.abs(a.quote!.change24h!));
  for (const a of sortedByChange.slice(0, 12)) {
    const change = a.quote!.change24h!;
    const kind = change > 0 ? 'price_spike' : 'price_drop';
    out.push({
      id: `sig-${a.id}-${Math.floor(nowMs / 300_000)}`,
      kind,
      assetId: a.id,
      assetName: a.name,
      assetSymbol: a.symbol,
      observedValue: change,
      comparisonValue: 0,
      metric: 'change_24h_pct',
      window: '24h',
      at: new Date(nowMs - Math.floor(seedOf(a.id) * 3_600_000)).toISOString(),
      confidence: Math.abs(change) > 8 ? 'high' : Math.abs(change) > 4 ? 'medium' : 'low',
      provenance: { source: 'demo', fetchedAt: new Date(nowMs).toISOString(), status: 'synthetic', synthetic: true },
    });
  }
  for (const a of assets.filter((x) => NEW_ASSET_SYMBOLS.has(x.symbol)).slice(0, 6)) {
    out.push({
      id: `sig-new-${a.id}`,
      kind: 'new_asset',
      assetId: a.id,
      assetName: a.name,
      assetSymbol: a.symbol,
      observedValue: 1,
      comparisonValue: 0,
      metric: 'first_seen',
      window: 'listing',
      at: new Date(nowMs - 3600_000 * 6).toISOString(),
      confidence: 'medium',
      provenance: { source: 'demo', fetchedAt: new Date(nowMs).toISOString(), status: 'synthetic', synthetic: true },
    });
  }
  return out;
}

export function isNewAsset(symbol: string): boolean {
  return NEW_ASSET_SYMBOLS.has(symbol);
}

export function demoAssetBySymbol(symbol: string): Asset | undefined {
  return demoAssets().find((a) => a.symbol.toLowerCase() === symbol.toLowerCase());
}

export { TF_CONFIG };
