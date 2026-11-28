/**
 * AREV — calendrier économique.
 * Les événements portent leur source, leur importance et leur provenance.
 * Tant qu'aucun fournisseur sous licence n'est branché, la mention DEMO reste
 * affichée (voir docs/DATA.md).
 */
import { useMemo, useState } from 'react';
import { CalendarDays, Info } from 'lucide-react';
import { formatDateTime, type EconomicEvent } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useEvents } from '../lib/hooks';
import { Alert, Badge, Card, CardHead, Chip, EmptyState, ErrorState, ProvenanceTag, Segmented, Skeleton } from '../components/ui';

type Filter = 'upcoming' | 'past' | 'all';

const CATEGORY_LABEL: Record<string, string> = {
  rates: 'Interest rates',
  inflation: 'Inflation',
  growth: 'Growth / GDP',
  employment: 'Employment',
  regulation: 'Regulation',
  blockchain: 'Blockchain',
  other: 'Other',
};

export default function CalendarPage() {
  const { t, dateLocale } = usePrefs();
  const events = useEvents();
  const [filter, setFilter] = useState<Filter>('upcoming');
  const [category, setCategory] = useState<string>('');

  const list = useMemo(() => {
    const now = Date.now();
    let items = events.data ?? [];
    if (filter === 'upcoming') items = items.filter((e) => new Date(e.scheduledAt).getTime() >= now - 3600_000);
    if (filter === 'past') items = items.filter((e) => new Date(e.scheduledAt).getTime() < now);
    if (category) items = items.filter((e) => e.category === category);
    return [...items].sort(
      (a, b) =>
        (filter === 'past' ? -1 : 1) *
        (new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    );
  }, [events.data, filter, category]);

  const grouped = useMemo(() => {
    const map = new Map<string, EconomicEvent[]>();
    for (const e of list) {
      const key = new Date(e.scheduledAt).toISOString().slice(0, 10);
      const arr = map.get(key) ?? [];
      arr.push(e);
      map.set(key, arr);
    }
    return [...map.entries()];
  }, [list]);

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.tools')}</span>
          <h1 style={{ marginTop: 6 }}>{t('calendar.title')}</h1>
          <p className="page-head__sub">{t('calendar.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={events.provenance} demo={events.demo} />
          <Segmented<Filter>
            label={t('common.window')}
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'past', label: 'Published' },
              { id: 'all', label: 'All' },
            ]}
          />
        </div>
      </div>

      <Alert tone="info" title={t('calendar.actual') + ' / ' + t('calendar.forecast')}>
        Economic events require a licensed calendar provider. Until one is configured, events below are demo
        placeholders with real institutional sources cited for reference — always verify at the source.
      </Alert>

      <div className="row row--wrap" style={{ gap: 6, margin: '14px 0' }}>
        <Chip active={category === ''} onClick={() => setCategory('')}>
          {t('common.all')}
        </Chip>
        {Object.entries(CATEGORY_LABEL).map(([key, label]) => (
          <Chip key={key} active={category === key} onClick={() => setCategory(key)}>
            {label}
          </Chip>
        ))}
      </div>

      {events.error && !events.data ? (
        <ErrorState message={events.error.message} onRetry={events.refetch} />
      ) : events.loading && !events.data ? (
        <Skeleton height={200} />
      ) : grouped.length === 0 ? (
        <EmptyState icon={<CalendarDays size={22} />} title={t('common.noResults')} description={t('calendar.noEvent')} />
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {grouped.map(([day, items]) => (
            <div key={day}>
              <div className="row" style={{ marginBottom: 8, gap: 8 }}>
                <h3 style={{ fontSize: 13 }}>{new Date(day).toLocaleDateString(dateLocale, { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' })}</h3>
                <span className="faint" style={{ fontSize: 11 }}>{items.length} events</span>
              </div>
              <Card style={{ padding: 0 }}>
                <div className="stack" style={{ gap: 0 }}>
                  {items.map((e) => (
                    <div key={e.id} style={{ padding: '12px 14px', borderBottom: '1px solid var(--line-soft)' }}>
                      <div className="row row--wrap" style={{ gap: 10, alignItems: 'flex-start' }}>
                        <span
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: 99,
                            marginTop: 6,
                            flex: 'none',
                            background: e.importance === 'high' ? 'var(--danger)' : e.importance === 'medium' ? 'var(--warn)' : 'var(--text-faint)',
                          }}
                          title={`Importance: ${e.importance}`}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 500 }}>{e.title}</div>
                          <div className="row row--wrap faint" style={{ fontSize: 11, gap: 8, marginTop: 3 }}>
                            <span>{e.country} ({e.countryCode})</span>
                            <span>·</span>
                            <span>{formatDateTime(e.scheduledAt, dateLocale)}</span>
                            <span>·</span>
                            <span>{e.source}</span>
                            {e.sourceUrl ? (
                              <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                                source ↗
                              </a>
                            ) : null}
                          </div>
                        </div>
                        <Badge tone="neutral">{CATEGORY_LABEL[e.category] ?? e.category}</Badge>
                        <div className="row" style={{ gap: 12, fontSize: 11.5 }}>
                          <div style={{ textAlign: 'right' }}>
                            <div className="faint" style={{ fontSize: 9.5, textTransform: 'uppercase' }}>{t('calendar.previous')}</div>
                            <div className="mono">{e.previous ?? '—'}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="faint" style={{ fontSize: 9.5, textTransform: 'uppercase' }}>{t('calendar.forecast')}</div>
                            <div className="mono">{e.forecast ?? '—'}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="faint" style={{ fontSize: 9.5, textTransform: 'uppercase' }}>{t('calendar.actual')}</div>
                            <div className="mono" style={{ color: e.actual ? 'var(--accent)' : undefined }}>{e.actual ?? '—'}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
