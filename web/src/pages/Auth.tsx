/**
 * AREV — connexion, inscription, mot de passe oublié.
 * Validation client + serveur, messages d'erreur non énumérants.
 */
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock, Mail, User } from 'lucide-react';
import { useApiError, useAuth, usePrefs, useToast } from '../providers/app';
import { api, type Envelope } from '../lib/api';
import { SunMark } from '../brand/Logo';
import { Alert, Button, Card, Field, Input } from '../components/ui';

type Mode = 'signin' | 'signup' | 'forgot' | 'reset';

export default function AuthPage() {
  const { t } = usePrefs();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin');
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();
  const { push } = useToast();
  const onError = useApiError();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signIn(email, password);
        push({ kind: 'success', title: t('auth.welcome') });
        navigate('/');
      } else if (mode === 'signup') {
        if (password.length < 10) {
          setFormError(t('auth.weakPassword'));
          return;
        }
        await signUp(email, password, displayName || email.split('@')[0]);
        push({ kind: 'success', title: t('auth.welcome') });
        navigate('/');
      } else if (mode === 'forgot') {
        const res = await api.post<Envelope<{ ok: boolean; devToken?: string }>>('/api/auth/forgot-password', { email });
        push({ kind: 'info', title: t('auth.resetSent'), message: res.data.devToken ? `Dev token: ${res.data.devToken}` : undefined });
        if (res.data.devToken) {
          setToken(res.data.devToken);
          setMode('reset');
        }
      } else {
        await api.post('/api/auth/reset-password', { token, password });
        push({ kind: 'success', title: t('auth.resetSent') });
        setMode('signin');
        setPassword('');
      }
    } catch (err) {
      const message = (err as Error).message;
      setFormError(message);
      onError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 440, margin: '0 auto', paddingTop: 20 }}>
      <Link to="/" className="row faint" style={{ fontSize: 12, marginBottom: 18, gap: 5 }}>
        <ArrowLeft size={13} /> {t('error.goHome')}
      </Link>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 18 }}>
        <span style={{ color: 'var(--accent)' }}>
          <SunMark size={40} />
        </span>
        <h1 style={{ fontSize: 21, letterSpacing: '0.06em' }}>AREV</h1>
        <span className="faint" style={{ fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase' }}>
          {t('brand.slogan')}
        </span>
      </div>

      <Card>
        <h2 style={{ fontSize: 16, marginBottom: 14 }}>
          {mode === 'signin' ? t('auth.signInTitle') : mode === 'signup' ? t('auth.signUpTitle') : mode === 'forgot' ? t('auth.forgot') : 'Reset password'}
        </h2>

        {formError ? (
          <div style={{ marginBottom: 12 }}>
            <Alert tone="danger">{formError}</Alert>
          </div>
        ) : null}

        <form className="stack" style={{ gap: 12 }} onSubmit={submit}>
          {mode === 'signup' ? (
            <Field label={t('common.name')} hint={t('common.optional')}>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="nickname" maxLength={80} />
            </Field>
          ) : null}

          {mode !== 'reset' ? (
            <Field label={t('common.email')}>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                aria-label={t('common.email')}
              />
            </Field>
          ) : null}

          {mode !== 'forgot' ? (
            <Field
              label={mode === 'reset' ? 'New password' : t('common.password')}
              hint={mode === 'signup' ? 'At least 10 characters, with a letter and a number or symbol.' : undefined}
            >
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                minLength={mode === 'signin' ? 1 : 10}
                aria-label={t('common.password')}
              />
            </Field>
          ) : null}

          {mode === 'reset' ? (
            <Field label="Reset token" hint="Provided in the reset email.">
              <Input value={token} onChange={(e) => setToken(e.target.value)} required />
            </Field>
          ) : null}

          <Button type="submit" variant="primary" block loading={busy} size="lg">
            {mode === 'signin' ? t('common.signIn') : mode === 'signup' ? t('common.signUp') : t('common.submit')}
          </Button>
        </form>

        <div className="stack" style={{ gap: 8, marginTop: 14, fontSize: 12 }}>
          {mode === 'signin' ? (
            <>
              <button className="faint" onClick={() => setMode('forgot')} style={{ textAlign: 'left' }}>
                {t('auth.forgot')}
              </button>
              <span className="faint">
                {t('auth.noAccount')}{' '}
                <button style={{ color: 'var(--accent)' }} onClick={() => setMode('signup')}>
                  {t('common.signUp')}
                </button>
              </span>
            </>
          ) : (
            <span className="faint">
              {t('auth.haveAccount')}{' '}
              <button style={{ color: 'var(--accent)' }} onClick={() => setMode('signin')}>
                {t('common.signIn')}
              </button>
            </span>
          )}
        </div>
      </Card>

      <Card style={{ marginTop: 12, background: 'var(--surface-2)' }}>
        <div className="row" style={{ gap: 8 }}>
          <Lock size={14} style={{ color: 'var(--accent)' }} />
          <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
            Passwords are hashed with scrypt. Sessions use HttpOnly cookies and CSRF tokens.
          </span>
        </div>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <User size={14} className="faint" />
          <span className="faint" style={{ fontSize: 11.5 }}>
            Demo account: <code>demo@arev.finance</code> / <code>Arev!Demo-2026</code>
          </span>
        </div>
      </Card>
    </div>
  );
}
