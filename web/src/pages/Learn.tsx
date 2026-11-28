/**
 * AREV — centre d'apprentissage : leçons, glossaire, quiz et parcours.
 * Contenu pédagogique original, prudent et vérifiable : pas de promesse de
 * rendement, pas de conseil d'investissement.
 */
import { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, GraduationCap, HelpCircle, RotateCcw, Search, XCircle } from 'lucide-react';
import { usePrefs } from '../providers/app';
import { Alert, Badge, Button, Card, CardHead, Chip, EmptyState, Input, Segmented, Tabs } from '../components/ui';

type Tab = 'lessons' | 'glossary' | 'quiz' | 'paths';

const LESSONS: { id: string; title: string; level: 'beginner' | 'intermediate' | 'advanced'; minutes: number; body: string[] }[] = [
  {
    id: 'bitcoin',
    title: 'Bitcoin : ce que le protocole garantit réellement',
    level: 'beginner',
    minutes: 6,
    body: [
      'Bitcoin est un registre public répliqué sur des milliers de nœuds. Les transactions sont regroupées en blocs, chacun référençant le précédent par un hachage cryptographique : modifier un bloc passé invaliderait toute la chaîne suivante.',
      'La création monétaire est fixée par le protocole et décroissante (halving tous les 210 000 blocs), avec un plafond de 21 millions d’unités. Ce sont des règles vérifiables dans le code, pas des promesses.',
      'Ce que le protocole ne garantit pas : la valeur en monnaie fiduciaire, la liquidité, ni la sécurité de votre clé privée. « Not your keys, not your coins » résume ce risque de garde.',
    ],
  },
  {
    id: 'wallets',
    title: 'Wallets et clés : la nuance entre possession et accès',
    level: 'beginner',
    minutes: 5,
    body: [
      'Un wallet ne « contient » pas de cryptomonnaies : il détient les clés qui permettent de signer des transactions sur des soldes inscrits dans la blockchain.',
      'Une clé privée ne doit jamais être saisie sur un site. AREV, par conception, ne demande jamais de clé privée ni de phrase de récupération.',
      'Les wallets matériels isolent la signature du réseau. Ils réduisent un risque, sans supprimer celui de la perte de sauvegarde.',
    ],
  },
  {
    id: 'stablecoins',
    title: 'Stablecoins : mécanismes et fragilités',
    level: 'intermediate',
    minutes: 7,
    body: [
      'Un stablecoin vise une parité (souvent 1 USD). La parité peut être adossée à des réserves, à du collatéral crypto-surcollatéralisé, ou à des algorithmes.',
      'Chaque mécanisme a ses modes de défaillance : qualité et transparence des réserves, risque de contrepartie, risque de liquidation en cascade.',
      'Un prix proche de 1 sur un marché secondaire ne prouve pas que la conversion à 1 est garantie : vérifiez la documentation de l’émetteur.',
    ],
  },
  {
    id: 'defi',
    title: 'DeFi : comprendre la liquidité avant le rendement',
    level: 'intermediate',
    minutes: 8,
    body: [
      'Les protocoles DeFi exécutent des règles dans des smart contracts. Le rendement affiché provient de frais, d’émissions de jetons, ou d’incitations : leur durabilité varie fortement.',
      'Risques principaux : bugs de contrat, oracles manipulables, pertes impermanentes pour les fournisseurs de liquidité, retraits bloqués par la gouvernance.',
      'Un taux de rendement élevé est souvent la contrepartie d’un risque élevé. AREV n’affiche aucun produit de rendement et ne recommande aucun protocole.',
    ],
  },
  {
    id: 'tokenomics',
    title: 'Tokenomics : lire une distribution sans se raconter d’histoires',
    level: 'intermediate',
    minutes: 6,
    body: [
      'Une tokenomics décrit l’offre (circulante, totale, maximale), les émissions futures et la répartition entre équipe, investisseurs, communauté et trésorerie.',
      'La « fully diluted valuation » projette le prix sur l’offre maximale : c’est un scénario, pas une valorisation réalisée.',
      'Les calendriers de déverrouillage (unlocks) peuvent augmenter l’offre circulante : vérifiez les dates dans la documentation officielle.',
    ],
  },
  {
    id: 'volatility',
    title: 'Volatilité : mesurer l’amplitude, pas prédire la direction',
    level: 'advanced',
    minutes: 7,
    body: [
      'La volatilité est l’écart-type des rendements. Annualisée, elle permet de comparer des actifs sur une base commune.',
      'Une volatilité de 80 % n’implique aucune direction : elle décrit seulement la dispersion des variations.',
      'Les estimateurs sont instables sur de courtes fenêtres, et les rendements crypto présentent des queues épaisses : les grands mouvements sont plus fréquents qu’une loi normale ne le suggère.',
    ],
  },
  {
    id: 'charts',
    title: 'Lire un graphique en chandeliers',
    level: 'beginner',
    minutes: 5,
    body: [
      'Chaque bougie résume une période : ouverture, plus haut, plus bas, clôture. Le corps montre ouverture → clôture, les mèches les extrêmes.',
      'Les indicateurs (RSI, MACD, moyennes) sont des transformations du prix : ils ne contiennent aucune information supplémentaire sur l’avenir.',
      'Le volume contexte un mouvement : une hausse sur volume faible n’a pas la même signification qu’une hausse sur volume élevé.',
    ],
  },
  {
    id: 'security',
    title: 'Sécurité opérationnelle : les erreurs coûtent plus que les piratages',
    level: 'advanced',
    minutes: 6,
    body: [
      'La majorité des pertes individuelles proviennent d’erreurs d’usage : mauvais réseau, adresse erronée, phishing, sauvegarde perdue.',
      'Vérifiez toujours l’adresse de destination sur l’appareil de signature, pas seulement à l’écran de l’ordinateur.',
      'Un mot de passe unique et long par service, un gestionnaire de mots de passe et la double authentification réduisent drastiquement le risque de compromission de compte.',
    ],
  },
  {
    id: 'risk',
    title: 'Risques des crypto-actifs : une revue honnête',
    level: 'beginner',
    minutes: 5,
    body: [
      'Volatilité extrême, risque de liquidité, risque de contrepartie, risque réglementaire, risque technologique, risque de fraude.',
      'Aucun rendement passé n’est une garantie. Les projections sont des hypothèses, jamais des engagements.',
      'AREV ne fournit ni conseil en investissement, ni exécution d’ordres. Les informations présentées doivent être vérifiées à la source.',
    ],
  },
];

const GLOSSARY: { term: string; definition: string }[] = [
  { term: 'Blockchain', definition: 'Registre répliqué et append-only dont l’intégrité est assurée par des hachages chaînés et un consensus.' },
  { term: 'Capitalisation (market cap)', definition: 'Prix × offre circulante. Ne mesure ni la liquidité ni la valeur intrinsèque.' },
  { term: 'FDV', definition: 'Fully diluted valuation : prix × offre maximale. Scénario, pas une valorisation réalisée.' },
  { term: 'Liquidité', definition: 'Capacité à échanger un actif sans déplacer fortement son prix. Dépend du volume et de la profondeur du carnet.' },
  { term: 'Slippage', definition: 'Écart entre le prix attendu et le prix exécuté, dû à la profondeur limitée du marché.' },
  { term: 'RSI', definition: 'Indicateur borné 0–100 comparant hausses et baisses moyennes sur une période. Convention de surachat/survente, pas un signal d’ordre.' },
  { term: 'MACD', definition: 'Différence entre deux moyennes exponentielles, comparée à sa propre moyenne (ligne de signal).' },
  { term: 'VWAP', definition: 'Prix moyen pondéré par le volume, cumulé depuis le début de la période affichée.' },
  { term: 'Dominance', definition: 'Part d’un actif dans la capitalisation totale d’un univers donné. Dépend du périmètre choisi.' },
  { term: 'Corrélation', definition: 'Mesure de co-variation entre −1 et +1. Ne prouve aucune causalité, et varie selon la période.' },
  { term: 'Whale', definition: 'Détenteur de montants importants. Une adresse publique est pseudonyme : elle n’identifie pas une personne.' },
  { term: 'Honeypot', definition: 'Contrat qui permet d’acheter mais bloque la vente. Nécessite une analyse du bytecode pour être détecté.' },
  { term: 'Rug pull', definition: 'Retrait soudain de liquidité ou de contrôle par les créateurs d’un projet.' },
  { term: 'Unlock', definition: 'Déverrouillage programmé de jetons jusqu’ici non circulants, augmentant l’offre disponible.' },
  { term: 'Oracle', definition: 'Composant fournissant des données externes à un smart contract. Une manipulation d’oracle est un vecteur d’attaque classique.' },
  { term: 'Consensus', definition: 'Mécanisme par lequel les nœuds s’accordent sur l’état du registre (preuve de travail, preuve d’enjeu…).' },
];

const QUIZ: { id: number; question: string; options: string[]; answer: number; explanation: string }[] = [
  {
    id: 1,
    question: 'Que mesure la capitalisation boursière d’un crypto-actif ?',
    options: ['Sa liquidité disponible', 'Prix × offre circulante', 'Le montant total investi', 'Sa valorisation pleinement diluée'],
    answer: 1,
    explanation: 'La capitalisation est le produit du prix par l’offre circulante. Elle ne mesure ni la liquidité ni l’argent réellement entré.',
  },
  {
    id: 2,
    question: 'Un RSI au-dessus de 70 signifie que…',
    options: ['Il faut acheter', 'Le prix va baisser', 'La convention de surachat est atteinte', 'Le volume est anormal'],
    answer: 2,
    explanation: 'Le RSI au-dessus de 70 correspond à une convention de surachat. Ce n’est pas une prévision directionnelle.',
  },
  {
    id: 3,
    question: 'Pourquoi AREV ne nomme-t-il pas les propriétaires d’adresses « whales » ?',
    options: ['Par manque de données', 'Parce qu’une adresse n’est pas une identité', 'Parce que c’est interdit', 'Parce que les montants sont faux'],
    answer: 1,
    explanation: 'Une adresse publique est pseudonyme. Attribuer une identité sans divulgation publique serait une spéculation.',
  },
  {
    id: 4,
    question: 'Que garantit un audit de smart contract ?',
    options: ['L’absence totale de risque', 'La rentabilité du token', 'Une revue du code à une date donnée', 'La liquidité du pool'],
    answer: 2,
    explanation: 'Un audit est une revue à un instant donné, par un auditeur donné. Il ne garantit ni sécurité absolue ni performance.',
  },
  {
    id: 5,
    question: 'La corrélation entre deux actifs à +0,9 implique que…',
    options: ['L’un cause l’autre', 'Ils varient ensemble sur la période étudiée', 'Ils varieront toujours ensemble', 'Leur volatilité est identique'],
    answer: 1,
    explanation: 'La corrélation décrit une co-variation historique sur une fenêtre donnée : ni causalité, ni stabilité garantie.',
  },
  {
    id: 6,
    question: 'Le Portfolio Lab d’AREV permet de…',
    options: ['Acheter de vrais actifs', 'Simuler des transactions avec de l’argent virtuel', 'Transférer des fonds', 'Recevoir des intérêts'],
    answer: 1,
    explanation: 'Le Portfolio Lab est un simulateur. Aucun ordre réel, aucun dépôt, aucun actif conservé.',
  },
];

const PATHS = [
  {
    level: 'beginner',
    title: 'Parcours débutant',
    lessons: ['bitcoin', 'wallets', 'charts', 'risk'],
    goal: 'Comprendre les bases techniques et les risques avant toute décision.',
  },
  {
    level: 'intermediate',
    title: 'Parcours intermédiaire',
    lessons: ['stablecoins', 'tokenomics', 'defi'],
    goal: 'Analyser un projet et sa tokenomics sans se limiter au discours marketing.',
  },
  {
    level: 'advanced',
    title: 'Parcours avancé',
    lessons: ['volatility', 'security'],
    goal: 'Interpréter les métriques quantitatives et sécuriser sa pratique.',
  },
] as const;

export default function LearnPage() {
  const { t, prefs } = usePrefs();
  const [tab, setTab] = useState<Tab>('lessons');
  const [level, setLevel] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [search, setSearch] = useState('');
  const [openLesson, setOpenLesson] = useState<string | null>(null);

  const lessons = useMemo(
    () =>
      LESSONS.filter(
        (l) =>
          (level === 'all' || l.level === level) &&
          (!search.trim() || l.title.toLowerCase().includes(search.toLowerCase()) || l.body.join(' ').toLowerCase().includes(search.toLowerCase())),
      ),
    [level, search],
  );

  const glossary = useMemo(
    () => GLOSSARY.filter((g) => !search.trim() || g.term.toLowerCase().includes(search.toLowerCase()) || g.definition.toLowerCase().includes(search.toLowerCase())),
    [search],
  );

  const active = LESSONS.find((l) => l.id === openLesson);

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.explore')}</span>
          <h1 style={{ marginTop: 6 }}>{t('learn.title')}</h1>
          <p className="page-head__sub">{t('learn.subtitle')}</p>
          {prefs.locale !== 'fr' ? <Alert tone="info">{t('content.referenceNotice')}</Alert> : null}
        </div>
        <div className="page-head__actions">
          <Segmented
            label={t('learn.paths')}
            value={level}
            onChange={(v) => setLevel(v as typeof level)}
            options={[
              { id: 'all', label: t('common.all') },
              { id: 'beginner', label: t('learn.beginner') },
              { id: 'intermediate', label: t('learn.intermediate') },
              { id: 'advanced', label: t('learn.advanced') },
            ]}
          />
        </div>
      </div>

      <Tabs<Tab>
        ariaLabel="Learning sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'lessons', label: t('learn.lesson'), count: LESSONS.length },
          { id: 'glossary', label: t('learn.glossary'), count: GLOSSARY.length },
          { id: 'quiz', label: t('learn.quiz'), count: QUIZ.length },
          { id: 'paths', label: t('learn.paths'), count: PATHS.length },
        ]}
      />

      {tab !== 'quiz' ? (
        <div className="searchbox" style={{ maxWidth: 380, marginBottom: 14 }}>
          <Search size={15} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('common.search')} aria-label={t('common.search')} />
        </div>
      ) : null}

      {tab === 'lessons' ? (
        <div className="grid grid--3">
          {lessons.map((l) => (
            <Card key={l.id} className="card--interactive" onClick={() => setOpenLesson(l.id === openLesson ? null : l.id)}>
              <div className="row" style={{ gap: 6, marginBottom: 6 }}>
                <Badge tone={l.level === 'beginner' ? 'up' : l.level === 'intermediate' ? 'warn' : 'accent'}>
                  {t(`learn.${l.level}` as 'learn.beginner')}
                </Badge>
                <span className="faint" style={{ fontSize: 10.5 }}>{l.minutes} min</span>
              </div>
              <h3 style={{ fontSize: 14, lineHeight: 1.35 }}>{l.title}</h3>
              <p className="faint" style={{ fontSize: 11.5, marginTop: 5 }}>
                {l.body[0].slice(0, 110)}…
              </p>
            </Card>
          ))}
          {lessons.length === 0 ? <EmptyState title={t('common.noResults')} /> : null}
        </div>
      ) : null}

      {active ? (
        <Card style={{ marginTop: 16 }}>
          <CardHead
            title={active.title}
            icon={<BookOpen size={15} />}
            action={
              <div className="row" style={{ gap: 6 }}>
                <Badge tone="accent">{active.minutes} min</Badge>
                <Button size="sm" variant="ghost" onClick={() => setOpenLesson(null)}>{t('common.close')}</Button>
              </div>
            }
          />
          <div className="stack" style={{ gap: 10, fontSize: 13, lineHeight: 1.75, color: 'var(--text-dim)' }}>
            {active.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </Card>
      ) : null}

      {tab === 'glossary' ? (
        <div className="grid grid--2">
          {glossary.map((g) => (
            <Card key={g.term}>
              <h3 style={{ fontSize: 13.5, marginBottom: 4 }}>{g.term}</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.65 }}>{g.definition}</p>
            </Card>
          ))}
          {glossary.length === 0 ? <EmptyState title={t('common.noResults')} /> : null}
        </div>
      ) : null}

      {tab === 'quiz' ? <Quiz /> : null}

      {tab === 'paths' ? (
        <div className="grid grid--3">
          {PATHS.map((p) => (
            <Card key={p.level} className="card--accent">
              <div className="row" style={{ gap: 6 }}>
                <GraduationCap size={16} style={{ color: 'var(--accent)' }} />
                <h3 style={{ fontSize: 14 }}>{p.title}</h3>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-dim)', margin: '7px 0 10px', lineHeight: 1.6 }}>{p.goal}</p>
              <div className="stack" style={{ gap: 5 }}>
                {p.lessons.map((id, i) => {
                  const lesson = LESSONS.find((l) => l.id === id);
                  if (!lesson) return null;
                  return (
                    <button
                      key={id}
                      className="row"
                      style={{ fontSize: 12, textAlign: 'left', gap: 8 }}
                      onClick={() => {
                        setTab('lessons');
                        setOpenLesson(id);
                      }}
                    >
                      <span className="mono faint" style={{ fontSize: 10 }}>{i + 1}</span>
                      <span style={{ flex: 1 }}>{lesson.title}</span>
                      <span className="faint" style={{ fontSize: 10.5 }}>{lesson.minutes}m</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Quiz() {
  const { t } = usePrefs();
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const score = QUIZ.filter((q) => answers[q.id] === q.answer).length;

  return (
    <div className="stack" style={{ gap: 14 }}>
      <Card>
        <CardHead
          title={t('learn.quiz')}
          icon={<HelpCircle size={15} />}
          action={
            submitted ? (
              <div className="row" style={{ gap: 8 }}>
                <Badge tone={score >= QUIZ.length * 0.7 ? 'up' : 'warn'}>
                  {t('learn.score')}: {score}/{QUIZ.length}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw size={13} />}
                  onClick={() => {
                    setAnswers({});
                    setSubmitted(false);
                  }}
                >
                  {t('common.reset')}
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="primary" onClick={() => setSubmitted(true)} disabled={Object.keys(answers).length < QUIZ.length}>
                {t('common.submit')} ({Object.keys(answers).length}/{QUIZ.length})
              </Button>
            )
          }
        />
        <div className="stack" style={{ gap: 18 }}>
          {QUIZ.map((q, qi) => (
            <div key={q.id}>
              <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 7 }}>
                {qi + 1}. {q.question}
              </div>
              <div className="stack" style={{ gap: 5 }}>
                {q.options.map((opt, oi) => {
                  const chosen = answers[q.id] === oi;
                  const correct = submitted && oi === q.answer;
                  const wrong = submitted && chosen && oi !== q.answer;
                  return (
                    <button
                      key={oi}
                      onClick={() => !submitted && setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 11px',
                        borderRadius: 8,
                        border: `1px solid ${correct ? 'var(--accent-line)' : wrong ? 'color-mix(in srgb, var(--danger) 40%, transparent)' : chosen ? 'var(--accent-line)' : 'var(--line-soft)'}`,
                        background: correct ? 'var(--accent-soft)' : wrong ? 'color-mix(in srgb, var(--danger) 10%, transparent)' : chosen ? 'var(--accent-soft)' : 'var(--surface-2)',
                        textAlign: 'left',
                        fontSize: 12.5,
                        cursor: submitted ? 'default' : 'pointer',
                      }}
                      aria-pressed={chosen}
                    >
                      {correct ? <CheckCircle2 size={14} style={{ color: 'var(--accent)' }} /> : wrong ? <XCircle size={14} style={{ color: 'var(--danger)' }} /> : <span style={{ width: 14 }} />}
                      {opt}
                    </button>
                  );
                })}
              </div>
              {submitted ? (
                <p className="faint" style={{ fontSize: 11.5, marginTop: 6, lineHeight: 1.6 }}>
                  {q.explanation}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
