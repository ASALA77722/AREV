/**
 * AREV — Whale Tracker.
 * Les transferts proviennent d'un fournisseur on-chain indexé. Tant qu'il n'est
 * pas configuré, le jeu de démonstration est affiché avec la mention DEMO et un
 * avertissement explicite : AREV ne prétend jamais connaître l'identité d'un
 * propriétaire.
 */
import { useState } from 'react';
import { ExternalLink, Filter, Waves } from 'lucide-react';
import { formatAddress, formatCurrency, formatDateTime, formatNumber } from '@arev/shared';
import type { WhaleTransfer } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useQuery } from '../lib/hooks';
import { api, qs, type Envelope } from '../lib/api';
import { Alert, Badge, Button, Card, CardHead, Chip, EmptyState, ProvenanceTag, Select, Skeleton } from '../components/ui';

const NETWORKS = ['Bitcoin', 'Ethereum', 'Solana', 'Tron', 'BNB Chain', 'Base'];
const MIN_VALUES = [0, 100_000, 1_000_000, 10_000_000];

export default function WhalesPage() {
  const { t, dateLocale } = usePrefs();
  const [network, setNetwork] = useState('');
  const [minValue, setMinValue] = useState(0);
  const query = useQuery<WhaleTransfer[]>(
    `whales:${network}:${minValue}`,
    () => api.get<Envelope<WhaleTransfer[]>>(`/api/whales${qs({ network, minValue })}`),
    { pollMs: 120_000, staleMs: 60_000 },
  );
  const items = query.data ?? [];

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.signals')}</span>
          <h1 style={{ marginTop: 6 }}>{t('whales.title')}</h1>
          <p className="page-head__sub">{t('whales.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={query.provenance} demo={query.demo} />
        </div>
      </div>

      {query.demo ? (
        <Alert tone="warn" title={t('whales.demoTitle')}>
          Whale tracking requires a paid on-chain provider (e.g. a large-transfer feed or a keyed explorer). The rows
          below are synthetic and clearly labelled DEMO — they are not real transactions.
        </Alert>
      ) : null}

      <Alert tone="info" title={t('whales.privacy')}>
        AREV only states what is publicly verifiable: amounts, networks, addresses and hashes. We never infer or
        speculate about who owns a wallet.
      </Alert>

      <Card style={{ margin: '14px 0' }}>
        <div className="row row--wrap" style={{ gap: 8 }}>
          <Filter size={14} className="faint" />
          <Chip active={network === ''} onClick={() => setNetwork('')}>
            {t('common.all')}
          </Chip>
          {NETWORKS.map((n) => (
            <Chip key={n} active={network === n} onClick={() => setNetwork(n)}>
              {n}
            </Chip>
          ))}
          <span className="spacer" />
          <Select
            value={minValue}
            onChange={(e) => setMinValue(Number(e.target.value))}
            aria-label={t('whales.minValue')}
            style={{ maxWidth: 190, height: 32, fontSize: 12 }}
          >
            {MIN_VALUES.map((v) => (
              <option key={v} value={v}>
                {v === 0 ? 'Any value' : `≥ ${formatCurrency(v, { locale: dateLocale, compact: true })}`}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {query.error && !query.data ? (
        <Card>
          <EmptyState title={t('common.unavailable')} description={query.error.message} icon={<Waves size={22} />} />
        </Card>
      ) : query.loading && !query.data ? (
        <Skeleton height={260} />
      ) : items.length === 0 ? (
        <EmptyState icon={<Waves size={22} />} title={t('common.noResults')} />
      ) : (
        <div className="table-wrap">
          <table className="table" style={{ minWidth: 780 }}>
            <thead>
              <tr>
                <th>{t('common.updated')}</th>
                <th>{t('markets.network')}</th>
                <th>{t('whales.amount')}</th>
                <th>{t('whales.value')}</th>
                <th>{t('whales.from')}</th>
                <th>{t('whales.to')}</th>
                <th>{t('whales.hash')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((w) => (
                <tr key={w.id}>
                  <td className="faint" style={{ fontSize: 11 }}>{formatDateTime(w.at, dateLocale)}</td>
                  <td>
                    <Badge tone="neutral">{w.network}</Badge>
                  </td>
                  <td className="mono">
                    {formatNumber(w.amount, dateLocale, 4)} {w.symbol}
                  </td>
                  <td className="mono">{w.valueUsd != null ? formatCurrency(w.valueUsd, { locale: dateLocale, compact: true }) : '—'}</td>
                  <td>
                    <abbr title={w.from} className="mono faint" style={{ textDecoration: 'none', fontSize: 11 }}>
                      {formatAddress(w.from)}
                    </abbr>
                  </td>
                  <td>
                    <abbr title={w.to} className="mono faint" style={{ textDecoration: 'none', fontSize: 11 }}>
                      {formatAddress(w.to)}
                    </abbr>
                  </td>
                  <td>
                    <abbr title={w.hash} className="mono faint" style={{ textDecoration: 'none', fontSize: 11 }}>
                      {formatAddress(w.hash, 8, 6)}
                    </abbr>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="faint" style={{ fontSize: 11, marginTop: 10 }}>
        Hashs et adresses de démonstration : ils ne correspondent à aucune transaction réelle et ne doivent pas être
        utilisés pour une vérification on-chain.
      </p>
    </div>
  );
}
