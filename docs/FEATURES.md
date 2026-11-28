# Écrans et fonctionnalités

Chaque écran indique ce qu'il fait, sur quelles données il s'appuie et ce qu'il
s'interdit de conclure. Toute mention « — » en colonne *Auth* signifie accessible
sans compte.

| Route | Écran | Auth | Données | Interdits respectés |
|---|---|---|---|---|
| `/` | Accueil | — | global, catalogue, radar, actualités, calendrier | valeurs absentes affichées « indisponible » |
| `/markets` | Marchés | — | catalogue paginé | pas de classement inventé |
| `/coins` | Toutes les cryptomonnaies | — | catalogue complet (193), recherche, filtres, favoris | pas de plafond à 100 |
| `/coins/:id` | Fiche actif | — | cotation, bougies, actualités, provenance par donnée | identifié par id unique |
| `/news` | Actualités | — | flux RSS dédupliqué | pas de recopie intégrale |
| `/news` (onglet Impact) | News Impact | — | bougies autour de la publication | aucune causalité affirmée |
| `/radar` | Radar | — | signaux calculés | pas de recommandation |
| `/intelligence` | Intelligence | — | analyse explicable + question | IA désactivée annoncée |
| `/charts` | Graphiques | — (configs : compte) | bougies + indicateurs | — |
| `/portfolio` | Portefeuille virtuel | compte | simulation, frais, CSV | bannière SIMULATION |
| `/compare` | Comparateur | — | ≤ 10 actifs, corrélation | comparaison, pas de verdict |
| `/map` | Market Map | — | secteurs, réseaux | — |
| `/calendar` | Calendrier économique | — | référence étiquetée | synthétique déclaré |
| `/learn` | Apprentissage | — | leçons, glossaire, quiz | pas de conseil personnalisé |
| `/support` | Support | — / compte | FAQ, tickets | jamais de secret demandé |
| `/profile` | Profil | compte | activité, favoris, alertes | — |
| `/settings` | Paramètres | — / compte | thème, accent, langue, export, suppression | limite de devise affichée |
| `/admin` | Administration | admin | utilisateurs, tickets, services, audit | RBAC serveur |
| `/status` | État des services | — | disponibilité mesurée | pas de fausse disponibilité |
| `/replay` | Market Replay | — | historique rejoué | « passé uniquement » |
| `/dna` | Crypto DNA | — | faits fournisseur vs déclaratif | distinction explicite |
| `/scam` | Scam Signals | — | vérifications + limites | aucune garantie de sécurité |
| `/whales` | Whale Tracker | — | transferts étiquetés | aucune identité déduite |
| `/explorer` | Blockchain Explorer | — | état d'intégration, liens officiels | aucun bloc inventé |
| `/privacy` `/terms` | Informations légales | — | — | — |
| `/docs` | Documentation | — | — | — |
| `*` | 404 | — | — | — |

## Détail par écran

### Accueil
Widgets personnalisables (réordonner / masquer, persistés) : KPI globaux, indice
de peur et d'avidité, plus fortes hausses/baisses, carte thermique, actualités
majeures, aperçu portefeuille, favoris, alertes, calendrier.

### Marchés / Toutes les cryptomonnaies
Recherche par nom, symbole, réseau ou adresse de contrat ; filtres avancés
(réseau, catégorie, vérification) ; tri ; pagination ; favoris. Trois états de
qualité sont distingués : `verified`, `unverified`, `insufficient`.

### Fiche actif
Onglets Vue d'ensemble, Graphique, Marchés, Tokenomics, Sécurité et risques,
Actualités, Liens officiels. Chaque bloc affiche sa source et sa date.

### Graphiques
Bougies ou ligne, volume, RSI, MACD, SMA/EMA, Bollinger, VWAP ; plein écran ;
zoom et déplacement ; 7 horizons ; configurations sauvegardées côté serveur.

### Pourquoi une donnée peut être absente
Aucune valeur de remplacement n'est calculée. Si un fournisseur est injoignable,
le module concerné affiche son état et propose de réessayer.
