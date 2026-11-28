# Sécurité

## 1. Actifs à protéger

| Actif | Sensibilité | Protection |
|---|---|---|
| Mots de passe | critique | scrypt + sel, jamais affichés ni journalisés |
| Jetons de session | critique | aléatoires 256 bits, cookie HttpOnly, hash SHA-256 en base |
| Jeton CSRF | élevée | par session, mémoire côté client, comparaison à temps constant |
| Données personnelles | moyenne | minimisation, export et suppression sur demande |
| Clés de fournisseurs | critique | variables d'environnement serveur uniquement |
| Journal d'audit | élevée | écriture serveur, lecture réservée aux admins |

## 2. Modèle de menaces

| Menace | Contre-mesure | Vérifié par |
|---|---|---|
| Vol de base → réutilisation de mots de passe | scrypt + sel unique par utilisateur | `security.test.ts` |
| Vol de base → réutilisation de sessions | seul le SHA-256 du jeton est stocké | `security.test.ts` |
| XSS → vol de session | cookie `HttpOnly`, CSP `script-src 'self'` | tests API (en-têtes) |
| CSRF | jeton par session obligatoire sur toute mutation, contrôle d'origine | `api.test.ts` (3 cas) |
| Fixation de session | nouveau jeton à la connexion, ancien révoqué | `api.test.ts` |
| Énumération de comptes | message d'erreur identique, délai constant | `api.test.ts` |
| Force brute | quota `auth`, verrouillage progressif | `api.test.ts` (quota) |
| Élévation de privilèges | `requireRole` serveur, révocation des sessions au changement de rôle | `api.test.ts` |
| IDOR (accès aux données d'autrui) | toutes les requêtes sont filtrées par `user_id` | `api.test.ts` (portefeuille) |
| Injection SQL | requêtes paramétrées uniquement | revue de code |
| Corps énorme | limite 256 kB (JSON) / 64 kB (form) | middleware |
| Fuite entre origines | `originGuard` sur les mutations | middleware |
| Clickjacking | `X-Frame-Options: SAMEORIGIN`, `frame-ancestors` | tests API |
| Fuite de secrets dans les logs | aucun log de mot de passe, jeton ou en-tête d'autorisation | revue de code |

## 3. Mots de passe et sessions

- Hachage : `scrypt` avec sel aléatoire, sortie auto-descriptive
  (`scrypt$N$r$p$sel$hash`).
- Politique : ≥ 10 caractères, au moins une lettre et un chiffre ou symbole.
  Message d'erreur explicite côté serveur, sans révéler si le compte existe.
- Session : jeton `base64url` de 32 octets, cookie `arev_sid`
  (`HttpOnly`, `SameSite=Lax`, `Secure` en production, `Path=/`), 7 jours.
- Renouvellement : `last_seen` mis à jour, expiration prolongée à l'usage.
- Révocation : déconnexion, changement de rôle, suppression du compte.

## 4. CSRF

- À la connexion (ou `GET /auth/me`), l'API renvoie `csrfToken` lié à la session.
- Le client le conserve **en mémoire** (jamais `localStorage`, jamais un cookie
  lisible).
- Toute mutation (`POST`, `PATCH`, `PUT`, `DELETE`) exige l'en-tête
  `x-csrf-token`, comparé en temps constant au jeton de la session.
- Un jeton d'une autre session est refusé (test dédié).

## 5. Contrôle d'origine

Les mutations dont l'`Origin` est présent doivent provenir :
- de la même origine (`Origin.host === Host`) ;
- de `PUBLIC_URL` ;
- de `localhost` / `127.0.0.1` (développement) ;
- des domaines de prévisualisation `*.e2b.app` et `*.arena.ai` (nécessaires au
  proxy de prévisualisation).

Toute autre origine reçoit `403 bad_origin`.

## 6. Autorisation

| Route | Anonyme | `user` | `moderator` | `admin` |
|---|---|---|---|---|
| Catalogue, actualités, radar, intelligence | ✅ | ✅ | ✅ | ✅ |
| Préférences, favoris, alertes, portefeuille | — | ✅ | ✅ | ✅ |
| Support (ses tickets) | — | ✅ | ✅ | ✅ |
| Support (tous les tickets) | — | — | ✅ | ✅ |
| `/admin/*` | — | — | — | ✅ |

Le rôle est toujours lu en base au moment de la requête, jamais depuis le client.

## 7. Quotas

Fenêtres glissantes par IP sur les routes sensibles :

- `auth` : connexion / inscription / réinitialisation — fenêtre courte et stricte ;
- `default` : lectures — tolérant, pensé pour un usage normal ;
- `write` : mutations — protège contre les scripts.

Réponse : `429 rate_limited` avec `retry-after`. Les compteurs sont purgés
périodiquement pour éviter la croissance mémoire.

## 8. En-têtes HTTP

```
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), microphone=(), camera=()
Cross-Origin-Opener-Policy: same-origin
Content-Security-Policy: default-src 'self'; script-src 'self';
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src 'self' https://fonts.gstatic.com data:;
  img-src 'self' data: blob: https:; connect-src 'self';
  frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'
Strict-Transport-Security: max-age=15552000; includeSubDomains   (production)
```

`style-src 'unsafe-inline'` est nécessaire : l'accent et le thème sont appliqués
par variables CSS inline (personnalisation utilisateur). Aucun script inline n'est
autorisé.

## 9. Confidentialité

- Données collectées : e-mail, nom affiché, préférences, favoris, alertes,
  portefeuilles virtuels, tickets.
- **Jamais** : clé privée, phrase de récupération, identifiants bancaires.
- Export JSON complet via `GET /profile/export` (sans hachage ni jeton).
- Suppression définitive via `DELETE /profile` (confirmation du mot de passe,
  cascade sur toutes les tables liées).
- Aucun traceur publicitaire, aucune police auto-hébergée tierce, aucun CDN de
  script.

## 10. Journal d'audit

`audit_log` enregistre : acteur, action, cible, métadonnées, IP, horodatage.
Événements journalisés : connexion administrateur, changement de rôle, mise à jour
de ticket, changement de réglage de service, création de ticket.

## 11. Divulgation responsable

Une vulnérabilité doit être signalée via le centre de support, catégorie
« Security ». Ne jamais inclure de secret dans un ticket.

## 12. Non couvert par cette version

- 2FA (schéma présent, flux non implémenté) ;
- rotation des secrets de session à grande échelle (multi-instances) ;
- WAF / limitation de débit distribuée ;
- signature des webhooks (aucun webhook entrant).
Ces points sont documentés ici pour ne pas laisser croire qu'ils sont actifs.
