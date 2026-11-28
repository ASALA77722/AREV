/**
 * AREV — recherche globale (⌘K / Ctrl+K).
 * Recherche dans les actifs du catalogue et dans les rubriques. Entièrement
 * navigable au clavier, sans dépendance externe.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, CornerDownLeft } from 'lucide-react';
import type { AssetWithQuote } from '@arev/shared';
import { formatCurrency } from '@arev/shared';
import { api, qs, type Envelope } from '../lib/api';
import { usePrefs } from '../providers/app';
import { ALL_NAV_ITEMS } from '../lib/nav';
import { AssetLogo } from './market';

export function CommandSearch({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [assets, setAssets] = useState<AssetWithQuote[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const { t, dateLocale } = usePrefs();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      setAssets([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      void api
        .get<Envelope<{ items: AssetWithQuote[] }>>(`/api/markets/assets${qs({ q, pageSize: 6 })}`, {
          signal: controller.signal,
        })
        .then((res) => setAssets(res.data.items))
        .catch(() => setAssets([]))
        .finally(() => setLoading(false));
    }, 140);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  const navMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_NAV_ITEMS.slice(0, 6);
    return ALL_NAV_ITEMS.filter((i) => t(i.labelKey).toLowerCase().includes(q) || i.to.slice(1).includes(q)).slice(0, 5);
  }, [query, t]);

  const results = useMemo(
    () => [
      ...assets.map((a) => ({ kind: 'asset' as const, to: `/coins/${a.id}`, asset: a })),
      ...navMatches.map((n) => ({ kind: 'nav' as const, to: n.to, item: n })),
    ],
    [assets, navMatches],
  );

  useEffect(() => {
    setActive(0);
  }, [query]);

  const go = (to: string) => {
    navigate(to);
    onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="modal"
        style={{ padding: 0, width: 'min(600px, 100%)', alignSelf: 'start', marginTop: '10vh' }}
        role="dialog"
        aria-modal="true"
        aria-label={t('common.search')}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderBottom: '1px solid var(--line-soft)' }}>
          <Search size={17} style={{ color: 'var(--text-faint)', flex: 'none' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('markets.searchCoins')}
            aria-label={t('markets.searchCoins')}
            role="combobox"
            aria-expanded="true"
            aria-controls="arev-command-results"
            aria-autocomplete="list"
            aria-activedescendant={results[active] ? `arev-command-option-${active}` : undefined}
            style={{ flex: 1, fontSize: 14, background: 'none' }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(results.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === 'Enter' && results[active]) {
                go(results[active].to);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
          />
          {loading ? <span className="spinner" /> : <kbd style={{ fontSize: 10, color: 'var(--text-faint)' }}>ESC</kbd>}
        </div>
        <ul
          id="arev-command-results"
          style={{ maxHeight: 380, overflowY: 'auto', padding: 6 }}
          role="listbox"
          aria-label={t('markets.searchCoins')}
        >
          {results.length === 0 ? (
            <li style={{ padding: '22px 14px', textAlign: 'center', color: 'var(--text-faint)', fontSize: 12.5 }}>
              {query ? t('common.noResults') : t('common.search')}
            </li>
          ) : (
            results.map((r, i) => (
              <li key={`${r.kind}-${r.to}`} id={`arev-command-option-${i}`} role="option" aria-selected={i === active}>
                <button
                  onClick={() => go(r.to)}
                  onMouseEnter={() => setActive(i)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    width: '100%',
                    padding: '9px 10px',
                    borderRadius: 9,
                    textAlign: 'left',
                    background: i === active ? 'var(--surface-2)' : 'transparent',
                  }}
                >
                  {r.kind === 'asset' ? (
                    <>
                      <AssetLogo asset={r.asset} size="sm" />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontWeight: 500 }}>{r.asset.name}</span>{' '}
                        <span className="faint" style={{ fontSize: 11 }}>{r.asset.symbol}</span>
                      </span>
                      <span className="num faint" style={{ fontSize: 11.5 }}>
                        {r.asset.quote?.price != null
                          ? formatCurrency(r.asset.quote.price, { locale: dateLocale })
                          : '—'}
                      </span>
                    </>
                  ) : (
                    <>
                      <r.item.icon size={15} style={{ color: 'var(--accent)' }} />
                      <span style={{ flex: 1 }}>{t(r.item.labelKey)}</span>
                      <span className="faint" style={{ fontSize: 11 }}>{r.item.to}</span>
                    </>
                  )}
                  {i === active ? <CornerDownLeft size={12} className="faint" /> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
