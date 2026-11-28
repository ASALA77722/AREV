# Données et provenance

## 1. Règle fondamentale

> AREV ne présente jamais une donnée inventée comme réelle.

Chaque valeur exposée par l'API porte une **provenance** :

```ts
interface Provenance {
  source: string;                       // 'coingecko' | 'coinpaprika' | 'rss:coindesk' | 'demo' | 'arev'
  sourceUrl?: string;
  fetchedAt: string;                    // ISO 8601 UTC
  status: 'live' | 'cached' | 'stale' | 'synthetic' | 'unavailable';
  synthetic?: boolean;
}
```

`status` signifie :

| Statut | Signification | Affichage |
|---|---|---|
| `live` | récupéré à l'instant depuis le fournisseur | badge neutre + horodatage |
| `cached` | servi depuis le cache TTL, encore valide | badge « cached » |
| `stale` | cache servi après échec du fournisseur | badge « stale » + âge |
| `synthetic` | jeu de démonstration généré localement | badge **DEMO** systématique |
| `unavailable` | aucune donnée | « Indisponible », jamais `0` |

## 2. Modes de données (`DATA_MODE`)

| Mode | Comportement |
|---|---|
| `live` | uniquement les fournisseurs. En cas d'échec, `unavailable` avec horodatage — aucun repli silencieux. |
| `demo` | uniquement le jeu synthétique, entièrement étiqueté. |
| `hybrid` (défaut) | fournisseurs d'abord, repli synthétique **labellisé** si injoignable. |

Le mode courant est exposé par `GET /api/support/status` et affiché dans la barre
latérale et sur `/status`.

## 3. Fournisseurs

| Fournisseur | Usage | Configuration | Limite |
|---|---|---|---|
| CoinGecko | catalogue, cotations, bougies, marché global | `COINGECKO_API_KEY` | quota public très bas |
| CoinPaprika | secours catalogue/cotations | `COINPAPRIKA_API_KEY` | pas d'historique OHLC complet |
| Flux RSS (CoinDesk, Cointelegraph, The Block, Decrypt, ESMA…) | actualités | liste dans `config.news` | titre + résumé + lien uniquement |
| Calendrier | `synthetic` de référence | — | API commerciale requise pour du réel |
| On-chain (explorer, baleines, contrats) | non configuré | clé d'indexeur requise | affiché comme non disponible |

Tous les appels partent du **serveur** : aucune clé n'atteint le navigateur.

### Client HTTP (`server/src/providers/http.ts`)

- token bucket par fournisseur (respect des quotas) ;
- 2 tentatives avec back-off exponentiel sur 429/5xx ;
- timeout explicite ;
- cache persistant `kv_cache` avec TTL par domaine ;
- en cas d'échec : dernière valeur connue resservie en `stale`, sinon erreur
  `provider_unavailable` ;
- état enregistré dans `provider_state` (dernier succès, dernière erreur,
  latence) et exposé par `/api/providers`.

## 4. Indicateurs (`server/src/services/analytics.ts`)

| Indicateur | Méthode |
|---|---|
| SMA / EMA | moyenne simple / exponentielle (k = 2/(n+1)) |
| RSI | Wilder, période 14, borné [0,100] |
| MACD | EMA12 − EMA26, signal EMA9, histogramme |
| Bollinger | SMA20 ± 2σ (écart-type de population) |
| VWAP | Σ(prix typique × volume) / Σ volume |
| Volatilité | écart-type des log-rendements × √365 |
| Corrélation | Pearson sur rendements **alignés** (dates communes), `null` si série plate |
| Tendance | régression des moindres carrés sur le log-prix, seuils ±6 % / ±25 % |
| Anomalie de volume | volume courant / médiane de la fenêtre (seuil 3×) |

Chaque réponse d'intelligence inclut `method`, `sampleSize` et la provenance, afin
que le calcul soit reproductible et contestable.

## 5. Actualités

- Récupération RSS/Atom, parsing tolérant (RSS 2.0 et Atom), décodage des entités.
- **Déduplication** : URL canonique (paramètres de campagne retirés) + titre
  normalisé + préfixe de 60 caractères pour les quasi-doublons.
- Catégorisation par règles explicites (`Reglementation`, `Marches financiers`…).
- Les actifs cités sont résolus en `{ symbol, assetId }` : **jamais un symbole
  seul** comme identifiant.
- Aucun article n'est recopié : titre, résumé court (≤ 280 caractères) et lien
  vers la source.

### News Impact

Pour un article, AREV mesure la variation et le volume **observés** sur une
fenêtre autour de la publication, à partir des bougies disponibles. L'interface
affiche systématiquement :

> « Corrélation temporelle observée — aucune causalité n'est établie. »

## 6. Radar

`draftSignals()` produit des observations à partir de : variation de prix sur une
fenêtre, ratio de volume, rupture de tendance, variation de capitalisation. Chaque
signal expose :

- `metric`, `window` (ce qui est comparé à quoi) ;
- `observedValue` vs `comparisonValue` ;
- `confidence` (`low` / `medium` / `high`) dérivée d'un score borné ;
- `provenance`.

Un signal **n'est pas** une recommandation, ne prédit rien et n'est jamais
présenté comme une opportunité d'investissement.

## 7. Whale Tracker, Explorer, Scam Signals

Ces trois écrans dépendent d'un indexeur on-chain. Tant qu'aucune clé n'est
configurée :

- **Whale Tracker** sert un jeu synthétique marqué `DEMO` avec un avertissement
  visible, et rappelle qu'aucune identité de propriétaire n'est déduite.
- **Explorer** affiche l'état d'intégration réseau par réseau et renvoie vers les
  explorateurs officiels (mempool.space, Etherscan, Solscan…). Aucun bloc ni
  transaction n'est inventé.
- **Scam Signals** liste les vérifications possibles avec leur état réel
  (`pass` / `unknown` / `n/a`) et la **limite** de chacune. Un contrôle
  indisponible reste « non disponible » ; AREV ne garantit jamais qu'un actif est
  sûr.

## 8. Jeu de démonstration

`server/src/providers/demo-data.ts` génère un jeu **déterministe** (seed dérivé
de l'identifiant + bucket temporel) :

- 193 actifs avec identifiants canoniques (slug) et réseaux ;
- prix ancrés sur des ordres de grandeur plausibles, cohérents entre catalogue,
  fiches, bougies et portefeuille : `prix × offre ≈ capitalisation` ;
- séries OHLC respectant `low ≤ min(open, close) ≤ max(open, close) ≤ high` ;
- dominances BTC ≈ 65 %, ETH ≈ 12,5 %, capitalisation totale ≈ 3,26 T$ ;
- actualités, calendrier, transferts et signaux cohérents avec ces prix.

Propriétés vérifiées par `server/test/alerts.test.ts`.

## 9. Fraîcheur

- Le frontend affiche l'âge relatif (`il y a 3 min`) et un badge de couleur :
  frais / à rafraîchir / périmé / indisponible.
- Les sondages se mettent en pause quand l'onglet est masqué (`visibilitychange`).
- `staleMs` évite les appels redondants ; le rafraîchissement manuel est toujours
  disponible.

## 10. Devise

Les valeurs sont **cotées en USD** par les fournisseurs. Le sélecteur de devise
change le symbole et le format d'affichage selon la locale ; **aucune conversion
de change n'est appliquée**. Cette limite est affichée dans les paramètres.
