/**
 * AREV — Crypto DNA : fiche fondamentale d'un projet.
 * Séparation stricte entre FAITS VÉRIFIÉS (issus des données fournisseur) et
 * INFORMATIONS DÉCLARATIVES (renvoyées à la source officielle). AREV ne produit
 * aucun récit marketing et n'invente aucune équipe.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Dna as DnaIcon, Search } from 'lucide-react';
import { formatCompactNumber, formatCurrency, formatPercent } from '@arev/shared';
import { usePrefs } from '../providers/app';
import { useAsset, useCatalog } from '../lib/hooks';
import { AssetPicker } from './Charts';
import { AssetLogo, ChangeText } from '../components/market';
import { Alert, Badge, Button, Card, CardHead, EmptyState, ProvenanceTag, Skeleton } from '../components/ui';

export default function DnaPage() {
  const { t, dateLocale } = usePrefs();
  const [assetId, setAssetId] = useState('bitcoin');
  const [pickerOpen, setPickerOpen] = useState(false);
  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);
  const assetQ = useAsset(assetId);
  const asset = assetQ.data;
  const q = asset?.quote;

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.tools')}</span>
          <h1 style={{ marginTop: 6 }}>{t('dna.title')}</h1>
          <p className="page-head__sub">{t('dna.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={asset?.provenance} demo={assetQ.demo} />
          <Button size="sm" variant="secondary" icon={<Search size={14} />} onClick={() => setPickerOpen(true)}>
            {asset?.symbol ?? assetId}
          </Button>
        </div>
      </div>

      {assetQ.loading && !asset ? (
        <Skeleton height={260} />
      ) : !asset ? (
        <EmptyState icon={<DnaIcon size={22} />} title={t('error.notFound')} description={assetQ.error?.message} />
      ) : (
        <>
          <Card style={{ marginBottom: 16 }}>
            <div className="row row--wrap" style={{ gap: 12 }}>
              <AssetLogo asset={asset} size="lg" />
              <div>
                <h2 style={{ fontSize: 19 }}>{asset.name}</h2>
                <div className="faint" style={{ fontSize: 11.5 }}>
                  {asset.symbol} · {asset.networks.join(' · ')} · #{asset.rank ?? '—'}
                </div>
              </div>
              <span className="spacer" />
              <div style={{ textAlign: 'right' }}>
                <div className="mono" style={{ fontSize: 17 }}>
                  {q?.price != null ? formatCurrency(q.price, { locale: dateLocale }) : '—'}
                </div>
                <ChangeText value={q?.change24h} digits={2} arrow />
              </div>
            </div>
          </Card>

          <div className="grid grid--2">
            <Card>
              <CardHead title={t('dna.origin')} sub={<Badge tone="up">{t('dna.fact')}</Badge>} />
              <dl className="keyval">
                <dt>{t('dna.catalogueSource')}</dt>
                <dd style={{ fontFamily: 'var(--font-sans)' }}>{asset.provenance.source}</dd>
                <dt>{t('common.rank')}</dt>
                <dd>{asset.rank ?? '—'}</dd>
                <dt>{t('markets.network')}</dt>
                <dd style={{ fontFamily: 'var(--font-sans)' }}>{asset.networks.join(', ')}</dd>
                <dt>{t('asset.contract')}</dt>
                <dd style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>
                  {asset.contractAddresses[0]?.address ?? '—'}
                </dd>
                <dt>{t('common.verification')}</dt>
                <dd style={{ fontFamily: 'var(--font-sans)' }}>
                  <Badge tone={asset.verification === 'verified' ? 'up' : asset.verification === 'unverified' ? 'warn' : 'neutral'}>
                    {asset.verification}
                  </Badge>
                </dd>
              </dl>
            </Card>

            <Card>
              <CardHead title={t('asset.tokenomics')} sub={<Badge tone="up">{t('dna.fact')}</Badge>} />
              <dl className="keyval">
                <dt>{t('asset.circulating')}</dt>
                <dd>{q?.circulatingSupply != null ? formatCompactNumber(q.circulatingSupply, dateLocale) : '—'}</dd>
                <dt>{t('asset.total')}</dt>
                <dd>{q?.totalSupply != null ? formatCompactNumber(q.totalSupply, dateLocale) : '—'}</dd>
                <dt>{t('asset.max')}</dt>
                <dd>{q?.maxSupply != null ? formatCompactNumber(q.maxSupply, dateLocale) : '—'}</dd>
                <dt>{t('markets.marketCap')}</dt>
                <dd>{q?.marketCap != null ? formatCurrency(q.marketCap, { locale: dateLocale, compact: true }) : '—'}</dd>
                <dt>{t('asset.fdv')}</dt>
                <dd>{q?.fullyDilutedValuation != null ? formatCurrency(q.fullyDilutedValuation, { locale: dateLocale, compact: true }) : '—'}</dd>
                <dt>30d change</dt>
                <dd>{formatPercent(q?.change30d, dateLocale)}</dd>
              </dl>
            </Card>

            <Card>
              <CardHead title={t('dna.team')} sub={<Badge tone="warn">{t('dna.claim')}</Badge>} />
              <EmptyState
                title={t('dna.unknown')}
                description={t('dna.teamNote')}
              />
              {asset.links?.website ? (
                <a href={asset.links.website} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm btn--block">
                  {t('asset.links')} ↗
                </a>
              ) : null}
            </Card>

            <Card>
              <CardHead title={t('dna.audits')} sub={<Badge tone="warn">{t('dna.claim')}</Badge>} />
              <EmptyState
                title={t('dna.unknown')}
                description={t('dna.auditsNote')}
              />
              <Alert tone="info">{t('dna.auditNotGuarantee')}</Alert>
            </Card>

            <Card>
              <CardHead title={t('dna.risks')} />
              <ul className="stack" style={{ gap: 7, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.65, paddingLeft: 0 }}>
                <li>· Volatilité du prix et risque de perte en capital.</li>
                <li>· Risque de liquidité : le volume ne garantit pas la profondeur du marché.</li>
                <li>· Risque technologique : bugs, gouvernance, dépendances externes.</li>
                <li>· Risque réglementaire selon les juridictions.</li>
                <li>· Risque de contrepartie si vos actifs sont détenus par un tiers.</li>
                <li>· Informations déclaratives non vérifiées : à contrôler à la source.</li>
              </ul>
            </Card>

            <Card>
              <CardHead title={t('dna.sources')} />
              <div className="stack" style={{ gap: 6, fontSize: 11.5 }}>
                <div className="row">
                  <span className="faint">{t('common.provider')}</span>
                  <span className="spacer" />
                  <span>{asset.provenance.source}</span>
                </div>
                <div className="row">
                  <span className="faint">{t('dna.fetchedAt')}</span>
                  <span className="spacer" />
                  <span className="mono">{asset.provenance.fetchedAt}</span>
                </div>
                <div className="row">
                  <span className="faint">{t('common.status')}</span>
                  <span className="spacer" />
                  <Badge tone={asset.provenance.synthetic ? 'demo' : 'up'}>{asset.provenance.status}</Badge>
                </div>
                {asset.links?.website ? (
                  <a href={asset.links.website} className="row" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                    Official website ↗
                  </a>
                ) : null}
                <Link to={`/coins/${asset.id}`} className="row" style={{ color: 'var(--accent)' }}>
                  Full asset page →
                </Link>
              </div>
            </Card>
          </div>
        </>
      )}

      <AssetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        assets={catalog.data?.items ?? []}
        onSelect={(a) => {
          setAssetId(a.id);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
