/**
 * AREV — Scam Signals.
 * Outil de risque : liste les vérifications POSSIBLES et leurs limites. Aucun
 * résultat n'est simulé. Un contrôle indisponible est affiché comme tel, jamais
 * comme « sûr ».
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, Search, ShieldAlert, XCircle } from 'lucide-react';
import { usePrefs } from '../providers/app';
import { useAsset, useCatalog } from '../lib/hooks';
import { AssetPicker } from './Charts';
import { AssetLogo } from '../components/market';
import { Alert, Badge, Button, Card, CardHead, EmptyState, ProvenanceTag, Skeleton } from '../components/ui';

type CheckState = 'pass' | 'fail' | 'unknown' | 'na';

interface Check {
  id: string;
  label: string;
  state: CheckState;
  detail: string;
  limit: string;
}

export default function ScamPage() {
  const { t } = usePrefs();
  const [assetId, setAssetId] = useState('bitcoin');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [ran, setRan] = useState(false);
  const catalog = useCatalog({ pageSize: 250, sort: 'cap' }, 120_000);
  const assetQ = useAsset(assetId);
  const asset = assetQ.data;

  const checks: Check[] = asset
    ? [
        {
          id: 'contract',
          label: t('scam.contractVerified'),
          state: asset.contractAddresses.length === 0 ? 'na' : 'unknown',
          detail:
            asset.contractAddresses.length === 0
              ? 'No contract address for this asset (native coin or unsupported network).'
              : `Contract known on ${asset.contractAddresses[0].network}. Source-code verification needs an explorer API key.`,
          limit: 'Verification status depends on the block explorer; a verified contract can still contain malicious logic.',
        },
        {
          id: 'mint',
          label: t('scam.mintable'),
          state: 'unknown',
          detail: 'Requires bytecode analysis. No keyed contract-analysis provider is configured.',
          limit: 'A missing mint function at deployment does not preclude later upgrades via proxy contracts.',
        },
        {
          id: 'freeze',
          label: t('scam.freezable'),
          state: 'unknown',
          detail: 'Requires bytecode analysis of transfer hooks and role permissions.',
          limit: 'Even without explicit freeze functions, owner-controlled blacklists can block transfers.',
        },
        {
          id: 'holders',
          label: t('scam.holderConcentration'),
          state: 'unknown',
          detail: 'Requires an on-chain holder indexer. AREV does not estimate distribution.',
          limit: 'Concentration among exchange wallets is normal and can look like whale concentration.',
        },
        {
          id: 'liquidity',
          label: t('scam.liquidity'),
          state: asset.networks.some((n) => ['Ethereum', 'Solana', 'Base', 'BNB Chain'].includes(n)) ? 'unknown' : 'na',
          detail: 'Liquidity pools require DEX indexing (GeckoTerminal-style provider).',
          limit: 'Liquidity can be withdrawn at any time by the pool owner unless locked and verifiable.',
        },
        {
          id: 'audit',
          label: t('scam.audits'),
          state: 'unknown',
          detail: 'Only publicly published and verifiable audits are listed. None referenced here.',
          limit: 'An audit is a point-in-time review, never a guarantee.',
        },
        {
          id: 'official',
          label: t('scam.official'),
          state: asset.links?.website ? 'pass' : 'unknown',
          detail: asset.links?.website ?? 'No official link referenced by the provider.',
          limit: 'An official website can itself be compromised or impersonated.',
        },
      ]
    : [];

  const known = checks.filter((c) => c.state === 'pass').length;
  const unknown = checks.filter((c) => c.state === 'unknown').length;

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.signals')}</span>
          <h1 style={{ marginTop: 6 }}>{t('scam.title')}</h1>
          <p className="page-head__sub">{t('scam.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={asset?.provenance} demo={assetQ.demo} />
          <Button size="sm" variant="secondary" icon={<Search size={14} />} onClick={() => setPickerOpen(true)}>
            {asset?.symbol ?? assetId}
          </Button>
        </div>
      </div>

      <Alert tone="danger" title={t('common.highRisk')}>
        {t('scam.subtitle')} AREV ne garantit jamais qu’un token est sans danger. L’absence d’alerte n’est pas une preuve
        de sécurité.
      </Alert>

      {assetQ.loading && !asset ? (
        <Skeleton height={240} />
      ) : !asset ? (
        <EmptyState title={t('error.notFound')} />
      ) : (
        <>
          <Card style={{ marginTop: 14, marginBottom: 16 }}>
            <div className="row row--wrap" style={{ gap: 12 }}>
              <AssetLogo asset={asset} size="lg" />
              <div>
                <h2 style={{ fontSize: 18 }}>{asset.name}</h2>
                <div className="faint" style={{ fontSize: 11.5 }}>
                  {asset.symbol} · {asset.networks.join(' · ')}
                </div>
              </div>
              <span className="spacer" />
              <div className="row" style={{ gap: 8 }}>
                <Badge tone="up">{known} checks passed</Badge>
                <Badge tone="warn">{unknown} unavailable</Badge>
                {!ran ? (
                  <Button size="sm" variant="primary" onClick={() => setRan(true)}>
                    Run checks
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" onClick={() => setRan(false)}>
                    {t('common.reset')}
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {ran ? (
            <div className="grid grid--2">
              {checks.map((c) => (
                <Card key={c.id}>
                  <div className="row" style={{ gap: 8, marginBottom: 6 }}>
                    {c.state === 'pass' ? (
                      <CheckCircle2 size={15} style={{ color: 'var(--emerald)' }} />
                    ) : c.state === 'fail' ? (
                      <XCircle size={15} style={{ color: 'var(--danger)' }} />
                    ) : c.state === 'unknown' ? (
                      <HelpCircle size={15} style={{ color: 'var(--warn)' }} />
                    ) : (
                      <AlertTriangle size={15} className="faint" />
                    )}
                    <span style={{ fontWeight: 500, fontSize: 12.5, flex: 1 }}>{c.label}</span>
                    <Badge tone={c.state === 'pass' ? 'up' : c.state === 'fail' ? 'down' : c.state === 'unknown' ? 'warn' : 'neutral'}>
                      {c.state === 'unknown' ? 'not available' : c.state === 'na' ? 'n/a' : c.state}
                    </Badge>
                  </div>
                  <p style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>{c.detail}</p>
                  <div className="note-box" style={{ marginTop: 8, fontSize: 11 }}>
                    <strong>{t('scam.limits')}: </strong>
                    {c.limit}
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardHead title={t('common.filters')} icon={<ShieldAlert size={15} />} />
              <p style={{ fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.7 }}>
                Press “Run checks” to execute the verifications AREV can perform from its configured data providers. Each
                check states its own limit. Unavailable checks stay explicitly marked as unavailable — AREV will not
                display a reassuring status it cannot substantiate.
              </p>
            </Card>
          )}
        </>
      )}

      <AssetPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        assets={catalog.data?.items ?? []}
        onSelect={(a) => {
          setAssetId(a.id);
          setRan(false);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
