# API

Base : `/api`. Toutes les réponses sont JSON. Les mutations exigent
`x-csrf-token` (fourni par `POST /auth/login` ou `GET /auth/me`).

> Les chemins de ce document sont complets : `/api/markets/global`,
> `/api/compare`, `/api/portfolio`, etc. Le tableau ci-dessous omet le préfixe
> `/api` pour la lisibilité.

## Enveloppes

Succès :

```json
{ "data": …, "provenance": { "source": "…", "fetchedAt": "…", "status": "live" }, "demo": false }
```

Erreur :

```json
{ "error": { "code": "validation_error", "message": "…", "details": [ … ], "requestId": "…" } }
```

Codes HTTP : `200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `503`.

| `code` | Sens |
|---|---|
| `validation_error` | corps ou paramètres invalides (422) |
| `unauthorized` | session absente ou expirée (401) |
| `forbidden` | rôle insuffisant (403) |
| `csrf_failed` | jeton CSRF absent ou invalide (403) |
| `bad_origin` | origine non autorisée (403) |
| `rate_limited` | quota dépassé (429) |
| `not_found` | ressource inconnue (404) |
| `provider_unavailable` | fournisseur injoignable (503) |

## Santé

| Méthode | Chemin | Auth | Description |
|---|---|---|---|
| GET | `/health` | — | statut, uptime, mode de données |
| GET | `/providers` | — | état mesuré de chaque fournisseur |
| GET | `/support/status` | — | mode, base, cache, fournisseurs, avertissement |

## Authentification et compte

| Méthode | Chemin | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | — | inscription (`email`, `password`, `displayName`) |
| POST | `/auth/login` | — | connexion → `{ user, csrfToken }` |
| POST | `/auth/logout` | session | révoque la session |
| GET | `/auth/me` | — | `{ user, csrfToken, expiresAt }` ou `data: null` |
| POST | `/auth/forgot-password` | — | jeton de réinitialisation (dev : renvoyé explicitement) |
| POST | `/auth/reset-password` | — | `{ token, password }` |
| PATCH | `/profile` | session | nom, langue, thème, accent, devise, animations |
| GET | `/profile/preferences` | session | préférences serveur |
| GET | `/profile/export` | session | export JSON complet (sans secrets) |
| DELETE | `/profile` | session | suppression du compte (`password`) |

## Marchés

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/markets/global` | capitalisation, volumes, dominances, peur/avidité, provenance |
| GET | `/markets/assets` | catalogue paginé : `q`, `network`, `category`, `verification`, `sort`, `dir`, `page`, `pageSize` (≤ 250) |
| GET | `/markets/assets/:idOrSymbol` | fiche actif (identifiant unique prioritaire) |
| GET | `/markets/assets/:id/candles` | bougies `timeframe=1H\|24H\|7D\|30D\|90D\|1Y\|ALL` |
| GET | `/markets/radar` | signaux d'anomalie (`kind` optionnel) |
| GET | `/compare` | `ids` (≤ 10, séparés par virgule), `timeframe` |
| GET | `/news` | actualités dédupliquées : `category`, `q`, `refresh=1` |
| GET | `/events` | calendrier économique |
| GET | `/whales` | transferts importants (jeu étiqueté selon le mode) |

## Alertes

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/alerts` | règles de l'utilisateur |
| POST | `/alerts` | `{ assetId, kind, threshold, note? }` |
| DELETE | `/alerts/:id` | suppression |
| GET | `/alerts/evaluate` | évalue les règles sur les données actuelles |

Les alertes sont des **notifications d'observation**, jamais des recommandations.

## Portefeuille virtuel

Simulation uniquement (`simulationOnly: true` sur toutes les réponses).

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/portfolio` | liste |
| POST | `/portfolio` | `{ name, initialCash, feeBps? }` |
| GET | `/portfolio/:id` | résumé : liquidités, positions, plus/moins-values, historique |
| POST | `/portfolio/:id/trade` | `{ assetId, side, quantity, note? }` — frais appliqués |
| POST | `/portfolio/:id/reset` | réinitialise au capital de départ |
| POST | `/portfolio/:id/scenario` | simulation « et si » |
| GET | `/portfolio/:id/export.csv` | export CSV (en-tête « simulation ») |

## Intelligence

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/intelligence/analyze?assetId=` | tendance, volatilité, indicateurs, méthode, taille d'échantillon |
| GET | `/intelligence/correlation?ids=` | matrice de corrélation sur rendements alignés |
| GET | `/intelligence/dominance` | répartition par secteur et par réseau |
| POST | `/intelligence/ask` | `{ question }` → `{ aiEnabled: false, engine: 'deterministic-rules', … }` |

## Support

| Méthode | Chemin | Auth | Description |
|---|---|---|---|
| GET | `/support/faq` | — | questions fréquentes |
| GET | `/support/tickets` | session | tickets de l'utilisateur |
| POST | `/support/tickets` | session | `{ subject, category, message, priority? }` |
| GET | `/support/tickets/:id` | session | ticket + messages |
| POST | `/support/tickets/:id/messages` | session | `{ body }` |

## Administration (rôle `admin`)

| Méthode | Chemin | Description |
|---|---|---|
| GET | `/admin/stats` | volumes d'usage |
| GET | `/admin/users?q=` | utilisateurs |
| PATCH | `/admin/users/:id/role` | `{ role }` (révoque les sessions de la cible) |
| GET | `/admin/audit?limit=` | journal d'audit |
| GET | `/admin/tickets?status=` | tickets de tous les utilisateurs |
| PATCH | `/admin/tickets/:id` | statut / priorité |
| GET | `/admin/services` | état des fournisseurs |
| GET/PUT | `/admin/settings` | réglages de service |
| GET | `/admin/data-quality` | actifs sans prix ou insuffisants |

## Divers

| Méthode | Chemin | Auth | Description |
|---|---|---|---|
| GET/POST | `/watchlist` | session | favoris |
| DELETE | `/watchlist/:assetId` | session | retrait |
| GET/POST | `/news-favorites` | session | articles enregistrés |
| GET/POST/DELETE | `/chart-configs` | session | configurations de graphique sauvegardées |

## Quotas

Limites par IP et par fenêtre glissante (voir `config.rateLimits`) :
`default`, `auth` (connexion/inscription), `write` (mutations). Au-delà :
`429 rate_limited`, en-tête `retry-after`. Les compteurs sont purgés
périodiquement.
