# Architecture

## 1. Vue d'ensemble

```
┌──────────────────────────── navigateur ─────────────────────────────┐
│  React 18 + TypeScript (Vite)                                       │
│  • 28 routes chargées à la demande                                  │
│  • client API typé (URL relatives uniquement)                       │
│  • cache mémoire + déduplication + sondage conditionnel             │
└───────────────────────────────┬─────────────────────────────────────┘
                                │ /api/*  (relatif, même origine)
┌───────────────────────────────▼─────────────────────────────────────┐
│  Express 4 + TypeScript (port 4000)                                 │
│  middlewares : contexte, sécurité, sessions, origine, CSRF, quota,  │
│                validation Zod, gestion d'erreurs                    │
│  routes : auth, profil, wishlist, alertes, marchés, actualités,     │
│           portefeuille, support, admin, intelligence               │
│  services : market, news, portfolio, analytics, events, auth        │
│  providers : CoinGecko, CoinPaprika, flux RSS (interchangeables)    │
│  cache persistant (SQLite, TTL) + état fournisseurs                 │
│  SQLite (node:sqlite) — schéma PostgreSQL documenté §6              │
└─────────────────────────────────────────────────────────────────────┘
```

## 2. Monorepo

| Workspace | Rôle | Sortie |
|---|---|---|
| `packages/shared` | types, formatage `Intl`, dictionnaires i18n | TS source + `dist` compilé |
| `server` | API HTTP, base, providers, services | `dist/` (tsc) |
| `web` | SPA React | `web/dist` (vite build) |

`@arev/shared` est consommé en source TypeScript par Vite (bundler) et via `dist`
par Node en production.

## 3. Frontend

### Routage
`web/src/App.tsx` déclare toutes les routes avec `React.lazy`. Un `Suspense`
affiche un écran de chargement (soleil AREV) pendant le chargement du chunk. Une
route inconnue tombe sur `NotFound`. `ScrollToTop` remonte la page à chaque
navigation.

### État
- `providers/app.tsx`
  - `ToastProvider` : notifications non bloquantes.
  - `PrefsProvider` : thème, accent (personnalisable), langue, devise, réduction
    des animations. Persistées dans `localStorage` (`arev:prefs:v1`) et, si
    connecté, synchronisées via `PATCH /api/profile`.
  - `AuthProvider` : `/api/auth/me`, jeton CSRF en mémoire (jamais en
    `localStorage`), `signIn`, `signUp`, `signOut`.
  - `WatchlistProvider` : favoris locaux pour les visiteurs, serveur pour les
    comptes connectés.

### Données
`web/src/lib/hooks.ts` implémente un cache module-level :
- clé = URL + paramètres ;
- déduplication des requêtes simultanées (`inflight`) ;
- `staleMs` : revalidation en arrière-plan ;
- `pollMs` : rafraîchissement seulement si l'onglet est visible ;
- en cas d'erreur, la dernière donnée connue est conservée et signalée comme
  périmée ; l'UI affiche « indisponible » quand aucune donnée n'existe.

### Design system
`web/src/styles/` :
- `tokens.css` — palette (`#080A0B`, `#111416`, `#202528`, `#FFFFFF`, `#A5ACB0`,
  `#20D69A`), typographie (Sora / Inter), rayons, ombres, durées ;
- `app.css` — structure (shell, grilles, hero, cartes KPI) ;
- `components.css` — boutons, champs, badges, tableaux, modales, toasts.
Le thème clair et l'accent utilisateur passent par des variables CSS
(`data-theme`, `--accent`). `prefers-reduced-motion` et le réglage manuel sont
respectés.

### Graphiques
`web/src/components/Chart.tsx` encapsule `lightweight-charts` (v4) : bougies,
ligne, histogramme de volume, RSI, MACD, SMA/EMA, Bollinger, VWAP, légende OHLC
au survol, redimensionnement par `ResizeObserver`.

## 4. Backend

### Chaîne de middlewares (`server/src/middleware.ts`)

1. `requestContext` — identifiant de requête (`x-request-id`).
2. `securityHeaders` — nosniff, frame-options, CSP, referrer-policy, permissions-policy.
3. `express.json` (256 kb) / `urlencoded` (64 kb).
4. `sessionMiddleware` — lit le cookie `arev_sid`, résout la session (SHA-256 du
   jeton), renouvelle l'activité.
5. `originGuard` — bloque les mutations d'origine inconnue.
6. `rateLimit('default')` — quota par IP.
7. `csrfGuard` — compare `x-csrf-token` au jeton de session (temps constant).
8. `requireAuth` / `requireRole` par route.
9. `validate(schema)` — Zod, erreurs 422 normalisées.
10. `errorHandler` — enveloppe `{ error: { code, message, details, requestId } }`.

### Services

| Service | Responsabilité |
|---|---|
| `market.ts` | catalogue paginé, fiche actif, bougies, marché global, comparaison |
| `news.ts` | fetch RSS/Atom, parsing, catégorisation, déduplication |
| `analytics.ts` | SMA, EMA, RSI, MACD, Bollinger, VWAP, volatilité, corrélation, tendance, anomalies, signaux |
| `portfolio.ts` | portefeuilles virtuels, ordres simulés avec frais, résumé, CSV |
| `events.ts` | calendrier économique (référence synthétique étiquetée) |
| `auth.ts` | inscription, connexion, sessions, réinitialisation, seed |
| `health.ts` | état des fournisseurs et du mode de données |
| `providers/http.ts` | client HTTP : token bucket, retries, cache persistant, repli sur données périmées |

### Cache

Deux niveaux :
1. `kv_cache` en base — réponses fournisseurs sérialisées avec TTL, utilisables
   après redémarrage ; en cas d'échec, la valeur périmée est resservie avec
   `status: 'stale'` et son horodatage d'origine.
2. cache mémoire court dans les hooks frontend.

### Jobs

`server/src/index.ts` planifie le rafraîchissement du catalogue, des actualités
et des événements, la purge des sessions expirées, des compteurs de quota et du
cache expiré. Les tâches sont `unref()` pour ne pas bloquer l'arrêt.

## 5. Schéma de base (SQLite, migration v1)

Tables (migration v1) : `users`, `sessions`, `password_resets`, `watchlist`,
`alerts`, `portfolios`, `positions`, `portfolio_transactions`, `tickets`,
`ticket_messages`, `saved_chart_configs`, `news_favorites`, `audit_log`,
`kv_cache`, `provider_state`, `asset_verification`, `service_settings`,
`schema_migrations`.

Principes :
- clés étrangères `ON DELETE CASCADE` sur les données utilisateur ;
- index sur les colonnes de filtre (`user_id`, `asset_id`, `created_at`) ;
- horodatages ISO 8601 UTC stockés en `TEXT` ;
- montants en `REAL` (portefeuille virtuel uniquement, aucune valeur monétaire
  réelle n'est manipulée).

## 6. Migration PostgreSQL (cible de production)

Le dialecte est isolé dans `server/src/db/index.ts` (`sql.get`, `sql.all`,
`sql.run`, `sql.transaction`). Pour passer à PostgreSQL :

```sql
CREATE TABLE users (
  id            text PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name  text NOT NULL,
  role          text NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin')),
  locale        text NOT NULL DEFAULT 'en',
  theme         text NOT NULL DEFAULT 'dark',
  accent        text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id    text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen  timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE portfolios (
  id           text PRIMARY KEY,
  user_id      text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         text NOT NULL,
  currency     text NOT NULL DEFAULT 'USD',
  cash         numeric(24,8) NOT NULL,
  initial_cash numeric(24,8) NOT NULL,
  fee_bps      integer NOT NULL DEFAULT 10,
  created_at   timestamptz NOT NULL DEFAULT now()
);
-- … autres tables : voir migrations v1 dans server/src/db/index.ts
```

Points d'attention lors de la migration :
- remplacer `INTEGER PRIMARY KEY AUTOINCREMENT` (aucun ici) et `INSERT OR IGNORE`
  par `ON CONFLICT DO NOTHING` ;
- passer les montants en `numeric` et adapter le mapping `summarize()` ;
- conserver la même sérialisation camelCase côté API (aucun changement frontend).

## 7. Déploiement

Un seul processus Node sert l'API et le SPA compilé (`web/dist`). Les fichiers
statiques sont mis en cache un an (hash dans le nom), `index.html` en `no-cache`.
Le serveur écoute sur `0.0.0.0` pour fonctionner derrière un proxy.
