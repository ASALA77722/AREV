/**
 * AREV — salle de rédaction et module « News Impact ».
 * Aucun article n'est recopié : titre, résumé court et lien vers la source.
 * Le module d'impact affiche les mouvements observés autour de la publication
 * sans jamais affirmer un lien de causalité.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Newspaper, Search, Star } from 'lucide-react';
import { formatDateTime, formatPercent, formatRelative, type MessageKey } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useCandles, useNews } from '../lib/hooks';
import { Badge, Button, Card, CardHead, EmptyState, ErrorState, ProvenanceTag, Skeleton } from '../components/ui';
import { Periods, Tabs } from '../components/layout';

type Mode = 'feed' | 'impact';

/**
 * Correspondance entre les catégories produites par le serveur et les libellés
 * traduits. Une catégorie inconnue s'affiche telle quelle : on ne masque rien.
 */
const RUBRIC: Record<string, string> = {
  Bitcoin: 'news.rubricBitcoin',
  Ethereum: 'news.rubricEthereum',
  Altcoins: 'news.rubricAltcoins',
  Reglementation: 'news.rubricRegulation',
  'Banques centrales': 'news.rubricCentralBanks',
  Blockchain: 'news.rubricBlockchain',
  'Economie mondiale': 'news.rubricWorld',
  DeFi: 'news.rubricDefi',
  Stablecoins: 'news.rubricStablecoins',
  Cybersecurite: 'news.rubricSecurity',
  Technologie: 'news.rubricTech',
  NFT: 'news.rubricNft',
  Gaming: 'news.rubricGaming',
  'Marches financiers': 'news.rubricMarkets',
  Finance: 'news.rubricFinance',
  Inflation: 'news.rubricInflation',
};

export default function NewsPage() {
  const { t, dateLocale } = usePrefs();
  const [mode, setMode] = useState<Mode>('feed');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const news = useNews();
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const n of news.data ?? []) for (const c of n.categories) set.add(c);
    return ['all', ...[...set].sort()];
  }, [news.data]);

  const filtered = useMemo(() => {
    let items = news.data ?? [];
    if (category !== 'all') items = items.filter((n) => n.categories.includes(category));
    if (query.trim()) {
      const q = query.toLowerCase();
      items = items.filter((n) => n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q));
    }
    return items;
  }, [news.data, category, query]);

  return (
    <div>
      <div className="pv-page-head">
        <div>
          <h1 className="pv-page-head__title">{t('news.title')}</h1>
          <p className="pv-page-head__sub">{t('news.subtitle')}</p>
        </div>
        <div className="pv-page-head__actions">
          <ProvenanceTag provenance={news.provenance} demo={news.demo} compact />
          <Periods
            ariaLabel={t('news.mode')}
            value={mode}
            onChange={setMode}
            items={[
              { id: 'feed' as Mode, label: t('news.all') },
              { id: 'impact' as Mode, label: t('news.impact') },
            ]}
          />
        </div>
      </div>

      {mode === 'feed' ? (
        <>
          {/* Rubriques : les catégories viennent des articles réellement servis
              par l'API, pas d'une liste décorative. */}
          <div className="nw-toolbar">
            <div className="mk-search">
              <Search size={16} aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('news.search')}
                aria-label={t('news.search')}
                enterKeyHint="search"
              />
            </div>
            <button type="button" className="nw-refresh" onClick={news.refetch}>
              {t('common.retry')}
            </button>
          </div>
          <Tabs
            ariaLabel={t('news.mode')}
            value={category}
            onChange={setCategory}
            items={categories.map((c) => ({
              id: c,
              label: c === 'all' ? t('news.all') : RUBRIC[c] ? t(RUBRIC[c] as MessageKey) : c,
            }))}
          />

          {news.loading && !news.data ? (
            <div className="stack">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} height={72} />
              ))}
            </div>
          ) : news.error && !news.data ? (
            <ErrorState message={news.error.message} onRetry={news.refetch} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Newspaper size={22} />}
              title={t('common.noResults')}
              description={t('news.noMatch')}
            />
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              {filtered.map((n, index) => (
                <Card key={n.id} className={`card--hover news-card${index === 0 ? ' news-card--lead' : ''}`}>
                  <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="news-card__meta">
                        <span className="news-card__source">{n.source}</span>
                        {n.assets.slice(0, 2).map((a) => (
                          <Link key={a.assetId} to={`/coins/${a.assetId}`} className="news-card__asset" title={`${a.symbol} · ${a.assetId}`}>
                            {a.symbol}
                          </Link>
                        ))}
                        {news.demo ? <span className="news-card__demo" title={t('common.synthetic')}>DEMO</span> : null}
                      </div>
                      <a href={n.url} target="_blank" rel="noopener noreferrer nofollow" className="news-card__link">
                        <h3 className="news-card__title">{n.title}</h3>
                        {n.summary ? (
                          <p className="news-card__summary">
                            {n.summary.length > 150 ? `${n.summary.slice(0, 147)}…` : n.summary}
                          </p>
                        ) : null}
                      </a>
                      <div className="news-card__foot">
                        <time dateTime={n.publishedAt} title={formatDateTime(n.publishedAt, dateLocale)}>
                          {formatRelative(n.publishedAt, dateLocale)}
                        </time>
                        <span>·</span>
                        <span>{n.sourceDomain}</span>
                        <span className="spacer" />
                        <a href={n.url} target="_blank" rel="noopener noreferrer nofollow" className="news-card__open">
                          {t('news.readSource')} <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : (
        <ImpactView />
      )}
    </div>
  );
}

/**
 * News Impact : pour un article, on mesure la variation observée avant/après la
 * publication sur les actifs associés, à partir de la série de bougies.
 */
function ImpactView() {
  const { t, dateLocale } = usePrefs();
  const news = useNews();
  const [selected, setSelected] = useState(0);
  const items = (news.data ?? []).filter((n) => n.assets.length > 0).slice(0, 12);
  const article = items[selected] ?? items[0];
  const assetId = article?.assets[0]?.assetId;
  const candles = useCandles(assetId, '7D');

  const impact = useMemo(() => {
    if (!article || !candles.data) return null;
    const at = new Date(article.publishedAt).getTime() / 1000;
    const series = candles.data.candles;
    const before = [...series].filter((c) => c.time <= at).slice(-6);
    const after = series.filter((c) => c.time > at).slice(0, 6);
    const pBefore = before.at(-1)?.close ?? null;
    const pAfter = after.at(-1)?.close ?? null;
    const change = pBefore && pAfter ? ((pAfter - pBefore) / pBefore) * 100 : null;
    const volAfter = after.reduce((a, c) => a + c.volume, 0);
    const volBefore = before.reduce((a, c) => a + c.volume, 0);
    return {
      change,
      volAfter,
      volBefore,
      sampleBefore: before.length,
      sampleAfter: after.length,
    };
  }, [article, candles.data]);

  if (!items.length) {
    return <EmptyState icon={<Newspaper size={22} />} title={t('common.noResults')} description={t('news.impactNote')} />;
  }

  return (
    <div className="grid grid--2">
      <Card>
        <CardHead title={t('news.impact')} sub={t('news.impactNote')} />
        <div className="stack" style={{ gap: 6 }}>
          {items.map((n, i) => (
            <button
              key={n.id}
              onClick={() => setSelected(i)}
              style={{
                textAlign: 'left',
                padding: '9px 10px',
                borderRadius: 9,
                background: i === selected ? 'var(--accent-soft)' : 'transparent',
                border: `1px solid ${i === selected ? 'var(--accent-line)' : 'transparent'}`,
              }}
            >
              <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>{n.title}</div>
              <div className="faint row" style={{ gap: 6, fontSize: 10.5, marginTop: 3 }}>
                <span>{n.source}</span>
                <span>·</span>
                <span>{formatRelative(n.publishedAt, dateLocale)}</span>
                <span>·</span>
                <span>{n.assets.slice(0, 3).map((a) => a.symbol).join(', ')}</span>
              </div>
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <CardHead
          title={article?.title ?? '—'}
          sub={
            <span className="row" style={{ gap: 6 }}>
              <Badge tone="accent">{article?.assets[0]?.symbol ?? '—'}</Badge>
              <ProvenanceTag provenance={candles.provenance} demo={candles.demo} />
            </span>
          }
        />
        {!impact ? (
          <Skeleton height={120} />
        ) : (
          <div className="stack" style={{ gap: 14 }}>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <div className="faint" style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  {t('news.before')}
                </div>
                <div className="mono" style={{ fontSize: 15 }}>
                  {impact.volBefore.toLocaleString(dateLocale, { maximumFractionDigits: 0 })}
                </div>
                <div className="faint" style={{ fontSize: 10.5 }}>
                  volume · {impact.sampleBefore} candles
                </div>
              </div>
              <div>
                <div className="faint" style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  {t('news.after')}
                </div>
                <div className="mono" style={{ fontSize: 15 }}>
                  {impact.volAfter.toLocaleString(dateLocale, { maximumFractionDigits: 0 })}
                </div>
                <div className="faint" style={{ fontSize: 10.5 }}>
                  volume · {impact.sampleAfter} candles
                </div>
              </div>
            </div>
            <div className="card" style={{ background: 'var(--surface-2)' }}>
              <div className="row">
                <span className="dim" style={{ fontSize: 12 }}>
                  Observed price change around publication
                </span>
                <span className="spacer" />
                <span className={impact.change != null && impact.change >= 0 ? 'up mono' : 'down mono'} style={{ fontSize: 16 }}>
                  {formatPercent(impact.change, dateLocale)}
                </span>
              </div>
            </div>
            <div className="alert alert--warn" style={{ fontSize: 11.5 }}>
              {t('news.impactNote')}
            </div>
            <a href={article!.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn--secondary btn--sm" style={{ justifyContent: 'space-between' }}>
              {t('news.readSource')} <ExternalLink size={12} />
            </a>
          </div>
        )}
      </Card>
    </div>
  );
}
