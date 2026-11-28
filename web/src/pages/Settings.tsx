/**
 * AREV — paramètres : apparence (thème, couleur d'accent personnalisable),
 * langue, devise, animations, notifications, export et suppression du compte.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Download, Languages, Palette, ShieldAlert, Trash2, User } from 'lucide-react';
import { LOCALES, LOCALE_META, type Locale } from '@arev/shared';
import { ACCENT_PRESETS, useApiError, useAuth, usePrefs, useToast } from '../providers/app';
import { api, downloadFile, type Envelope } from '../lib/api';
import { Alert, Badge, Button, Card, CardHead, Field, Input, Modal, Segmented, Select, Switch } from '../components/ui';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CHF', 'JPY', 'CNY', 'AED', 'RUB', 'AMD'];

export default function SettingsPage() {
  const { t, prefs, setPrefs } = usePrefs();
  const { user, updateUser, signOut } = useAuth();
  const { push } = useToast();
  const onError = useApiError();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(user?.displayName ?? '');
  }, [user]);

  const persist = async (patch: Record<string, unknown>, local?: () => void) => {
    local?.();
    if (!user) return;
    try {
      const res = await api.patch<Envelope<{ id: string; displayName: string; locale: string; theme: 'dark' | 'light'; accent: string | null }>>(
        '/api/profile',
        patch,
      );
      updateUser({ displayName: res.data.displayName, locale: res.data.locale, theme: res.data.theme, accent: res.data.accent });
    } catch (err) {
      onError(err, 'Preferences not synced');
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <span className="eyebrow">{t('nav.account')}</span>
          <h1 style={{ marginTop: 6 }}>{t('settings.title')}</h1>
          <p className="page-head__sub">
            {user ? `Signed in as ${user.email}` : 'Preferences are stored on this device. Sign in to sync them.'}
          </p>
        </div>
      </div>

      <div className="grid grid--2">
        <Card>
          <CardHead title={t('settings.appearance')} icon={<Palette size={15} />} />
          <div className="stack" style={{ gap: 14 }}>
            <Field label={t('settings.theme')}>
              <Segmented
                label={t('settings.theme')}
                value={prefs.theme}
                onChange={(v) => {
                  setPrefs({ theme: v as 'dark' | 'light' });
                  void persist({ theme: v });
                }}
                options={[
                  { id: 'dark', label: t('settings.dark') },
                  { id: 'light', label: t('settings.light') },
                ]}
              />
            </Field>

            <Field label={t('settings.accent')} hint="Any colour. Presets below.">
              <div className="row row--wrap" style={{ gap: 8 }}>
                {ACCENT_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    aria-label={p.name}
                    title={p.name}
                    onClick={() => {
                      setPrefs({ accent: p.value });
                      void persist({ accent: p.value });
                    }}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: p.value,
                      border: prefs.accent.toLowerCase() === p.value.toLowerCase() ? '2px solid var(--text)' : '1px solid var(--line)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                  >
                    {prefs.accent.toLowerCase() === p.value.toLowerCase() ? <Check size={13} style={{ color: '#04120c' }} /> : null}
                  </button>
                ))}
                <label
                  className="chip"
                  style={{ cursor: 'pointer', gap: 6 }}
                  title="Custom colour"
                >
                  Custom
                  <input
                    type="color"
                    value={prefs.accent}
                    onChange={(e) => {
                      setPrefs({ accent: e.target.value });
                      void persist({ accent: e.target.value });
                    }}
                    style={{ width: 20, height: 20, border: 'none', background: 'none', padding: 0, cursor: 'pointer' }}
                    aria-label={t('settings.accent')}
                  />
                </label>
              </div>
            </Field>

            <div className="row">
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12.5 }}>{t('settings.motion')}</div>
                <div className="faint" style={{ fontSize: 11 }}>
                  The system preference is respected automatically.
                </div>
              </div>
              <Switch
                checked={prefs.reduceMotion}
                onChange={(v) => {
                  setPrefs({ reduceMotion: v });
                  void persist({ reduceMotion: v });
                }}
                label={t('settings.motion')}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHead title={t('settings.language')} icon={<Languages size={15} />} />
          <div className="stack" style={{ gap: 14 }}>
            <Field label={t('settings.language')}>
              <Select
                value={prefs.locale}
                onChange={(e) => {
                  const locale = e.target.value as Locale;
                  setPrefs({ locale, currency: LOCALE_META[locale].currency });
                  void persist({ locale });
                }}
              >
                {LOCALES.map((l) => (
                  <option key={l} value={l}>
                    {LOCALE_META[l].label} — {LOCALE_META[l].english}
                    {LOCALE_META[l].dir === 'rtl' ? ' (RTL)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t('settings.currency')} hint="Display only. Values are not converted.">
              <Select
                value={prefs.currency}
                onChange={(e) => {
                  setPrefs({ currency: e.target.value });
                  void persist({ currency: e.target.value });
                }}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Alert tone="info">
              Market values are quoted in USD by providers. AREV does not perform currency conversion; the symbol
              changes to match your locale and this is stated explicitly.
            </Alert>
            {user ? (
              <Field label={t('common.name')}>
                <div className="row" style={{ gap: 6 }}>
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={80}
                    aria-label={t('common.name')}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={saving}
                    onClick={async () => {
                      setSaving(true);
                      await persist({ displayName });
                      setSaving(false);
                      push({ kind: 'success', title: t('common.save') });
                    }}
                  >
                    {t('common.save')}
                  </Button>
                </div>
              </Field>
            ) : null}
          </div>
        </Card>

        {user ? (
          <Card>
            <CardHead title={t('settings.notifications')} icon={<User size={15} />} />
            <div className="stack" style={{ gap: 12 }}>
              <div className="row">
                <span style={{ flex: 1, fontSize: 12.5 }}>{t('settings.priceAlerts')}</span>
                <Switch checked={true} onChange={() => push({ kind: 'info', title: 'Alerts', message: 'Alerts are evaluated server-side; delivery channels are not configured in this build.' })} label={t('settings.priceAlerts')} />
              </div>
              <div className="row">
                <span style={{ flex: 1, fontSize: 12.5 }}>{t('settings.weeklyDigest')}</span>
                <Switch checked={false} onChange={() => push({ kind: 'info', title: 'Digest', message: 'Email delivery is not configured in this build.' })} label={t('settings.weeklyDigest')} />
              </div>
              <Alert tone="warn">
                Email delivery requires an SMTP configuration. AREV does not pretend to send emails it cannot send.
              </Alert>
            </div>
          </Card>
        ) : null}

        <Card>
          <CardHead title={t('settings.data')} icon={<Download size={15} />} />
          <div className="stack" style={{ gap: 10 }}>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download size={14} />}
              disabled={!user}
              onClick={async () => {
                try {
                  await downloadFile('/api/profile/export', 'arev-export.json');
                  push({ kind: 'success', title: t('settings.exportData') });
                } catch (err) {
                  onError(err);
                }
              }}
            >
              {t('settings.exportData')}
            </Button>
            <div className="faint" style={{ fontSize: 11.5 }}>
              JSON export of your account, watchlist, alerts, portfolios, transactions and tickets. Passwords and tokens
              are never included.
            </div>
            <hr className="hr" />
            <div className="alert alert--danger" role="alert">
              <ShieldAlert size={15} />
              <div style={{ flex: 1 }}>
                <strong style={{ display: 'block', marginBottom: 3 }}>{t('settings.deleteWarning')}</strong>
                <Button variant="danger" size="sm" icon={<Trash2 size={13} />} disabled={!user} onClick={() => setDeleteOpen(true)}>
                  {t('settings.deleteAccount')}
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('settings.deleteAccount')}
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(false)}>{t('common.cancel')}</Button>
            <Button
              variant="danger"
              size="sm"
              onClick={async () => {
                try {
                  await api.del('/api/profile', { password: confirmPassword });
                  await signOut();
                  push({ kind: 'info', title: t('settings.deleteAccount') });
                  navigate('/');
                } catch (err) {
                  onError(err);
                }
              }}
            >
              {t('common.confirm')}
            </Button>
          </>
        }
      >
        <Alert tone="danger">{t('settings.deleteWarning')}</Alert>
        <Field label={`${t('common.password')} (confirm)`}>
          <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="current-password" />
        </Field>
      </Modal>
    </div>
  );
}
