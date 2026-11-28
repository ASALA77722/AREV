/**
 * AREV — Blockchain Explorer.
 * Liste les réseaux pris en charge, les explorateurs officiels et l'état réel de
 * disponibilité des données on-chain. Aucune transaction n'est inventée.
 */
import { Blocks, ExternalLink, Info } from 'lucide-react';
import { usePrefs } from '../providers/app';
import { useQuery } from '../lib/hooks';
import { api, type Envelope } from '../lib/api';
import { Alert, Badge, Card, CardHead, ProvenanceTag, Skeleton } from '../components/ui';

interface Chain {
  network: string;
  symbol: string;
  explorer: string;
  explorerName: string;
  dataAvailable: boolean;
  reason: string;
}

const CHAINS: Chain[] = [
  { network: 'Bitcoin', symbol: 'BTC', explorer: 'https://mempool.space', explorerName: 'mempool.space', dataAvailable: false, reason: 'Requires an indexer API key (e.g. Esplora instance).' },
  { network: 'Ethereum', symbol: 'ETH', explorer: 'https://etherscan.io', explorerName: 'Etherscan', dataAvailable: false, reason: 'Requires an Etherscan API key.' },
  { network: 'Solana', symbol: 'SOL', explorer: 'https://solscan.io', explorerName: 'Solscan', dataAvailable: false, reason: 'Requires a Solana RPC endpoint.' },
  { network: 'BNB Chain', symbol: 'BNB', explorer: 'https://bscscan.com', explorerName: 'BscScan', dataAvailable: false, reason: 'Requires a BscScan API key.' },
  { network: 'Base', symbol: 'ETH', explorer: 'https://basescan.org', explorerName: 'BaseScan', dataAvailable: false, reason: 'Requires an explorer API key.' },
  { network: 'Arbitrum', symbol: 'ETH', explorer: 'https://arbiscan.io', explorerName: 'Arbiscan', dataAvailable: false, reason: 'Requires an explorer API key.' },
  { network: 'Optimism', symbol: 'ETH', explorer: 'https://optimistic.etherscan.io', explorerName: 'Optimism Explorer', dataAvailable: false, reason: 'Requires an explorer API key.' },
  { network: 'Polygon', symbol: 'POL', explorer: 'https://polygonscan.com', explorerName: 'PolygonScan', dataAvailable: false, reason: 'Requires an explorer API key.' },
  { network: 'Avalanche', symbol: 'AVAX', explorer: 'https://snowtrace.io', explorerName: 'Snowtrace', dataAvailable: false, reason: 'Requires an explorer API key.' },
  { network: 'TON', symbol: 'TON', explorer: 'https://tonviewer.com', explorerName: 'TON Viewer', dataAvailable: false, reason: 'Requires a TON API endpoint.' },
  { network: 'Tron', symbol: 'TRX', explorer: 'https://tronscan.org', explorerName: 'Tronscan', dataAvailable: false, reason: 'Requires a TronGrid key.' },
  { network: 'XRP Ledger', symbol: 'XRP', explorer: 'https://livenet.xrpl.org', explorerName: 'XRPL Explorer', dataAvailable: false, reason: 'Requires a public ledger websocket.' },
];

export default function ExplorerPage() {
  const { t } = usePrefs();
  const providers = useQuery<{ id: string; label: string; reachable: boolean }[]>('providers', () =>
    api.get<Envelope<{ id: string; label: string; reachable: boolean }[]>>('/api/providers'),
  );

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.signals')}</span>
          <h1 style={{ marginTop: 6 }}>{t('explorer.title')}</h1>
          <p className="page-head__sub">{t('explorer.subtitle')}</p>
        </div>
        <div className="page-head__actions">
          <ProvenanceTag provenance={providers.provenance} demo={providers.demo} />
        </div>
      </div>

      <Alert tone="info" title={t('explorer.notAvailable')}>
        Reading blocks, transactions and contract state requires a keyed on-chain indexer. AREV deliberately does not
        display fabricated blocks or transactions: below is the exact state of each integration, with official explorer
        links so you can verify data at the source.
      </Alert>

      <div className="grid grid--2" style={{ marginTop: 14 }}>
        <Card>
          <CardHead title={t('explorer.blocks')} icon={<Blocks size={15} />} sub="Integration status" />
          {providers.loading ? (
            <Skeleton height={160} />
          ) : (
            <div className="stack" style={{ gap: 0 }}>
              {CHAINS.map((c) => (
                <div key={c.network} className="row row--wrap" style={{ padding: '9px 0', borderBottom: '1px solid var(--line-soft)', gap: 8 }}>
                  <span className={`dot ${c.dataAvailable ? 'dot--live' : 'dot--off'}`} />
                  <span style={{ fontWeight: 500, fontSize: 12.5 }}>{c.network}</span>
                  <Badge tone="neutral">{c.symbol}</Badge>
                  <span className="spacer" />
                  <span className="faint" style={{ fontSize: 10.5, maxWidth: 260, textAlign: 'right' }}>{c.reason}</span>
                  <a href={c.explorer} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--sm" style={{ gap: 4, fontSize: 11 }}>
                    {c.explorerName} <ExternalLink size={10} />
                  </a>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHead title={t('explorer.fees')} sub="Where to verify" />
          <div className="stack" style={{ gap: 10, fontSize: 12.5, color: 'var(--text-dim)', lineHeight: 1.7 }}>
            <p>
              Network fees depend on block space demand and are best read from the official explorer’s fee estimator or a
              node’s <code>estimatesmartfee</code> call.
            </p>
            <p>
              AREV will surface fees, blocks and transactions once a provider key is configured in the server
              environment. See <code>docs/DATA.md</code> for the exact integration points.
            </p>
            <div className="note-box">
              <Info size={12} style={{ display: 'inline', marginRight: 4 }} />
              Claiming live on-chain data without a working integration would be misleading. This page states the limit
              explicitly instead.
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
