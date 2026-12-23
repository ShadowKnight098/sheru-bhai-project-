import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Hash, QrCode, ShieldCheck, Stamp } from 'lucide-react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import type { User } from '../lib/types';

interface LoginPageProps {
  user: User | null;
  onAuth: (user: User) => void;
}

export function LoginPage({ user, onAuth }: LoginPageProps) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextPath = params.get('next') && params.get('next')!.startsWith('/') ? params.get('next')! : '/my';
  const urlError = params.get('error');

  const [oauthMode, setOauthMode] = useState<'google_oauth' | 'local_oauth_simulator'>('local_oauth_simulator');
  const [showAdmin, setShowAdmin] = useState(params.get('mode') === 'admin');

  // Local OAuth modal
  const [oauthOpen, setOauthOpen] = useState(false);
  const [oauthName, setOauthName] = useState('');
  const [oauthEmail, setOauthEmail] = useState('');

  // Roll number prompt (after OAuth if missing)
  const [rollNumber, setRollNumber] = useState('');

  // Admin login
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    urlError ? 'Google sign-in could not be completed. Please try again.' : null
  );

  useEffect(() => {
    api<{ googleEnabled: boolean; mode: 'google_oauth' | 'local_oauth_simulator' }>('/api/auth/oauth-config')
      .then((res) => setOauthMode(res.mode))
      .catch(() => {});
  }, []);

  // Redirect once fully authenticated
  useEffect(() => {
    if (!user) return;
    if (user.role === 'admin') {
      navigate('/admin', { replace: true });
    } else if (!user.needs_roll_number) {
      navigate(nextPath, { replace: true });
    }
  }, [user, nextPath, navigate]);

  const handleGoogleClick = () => {
    setError(null);
    if (oauthMode === 'google_oauth') {
      window.location.href = `/api/auth/google?next=${encodeURIComponent(nextPath)}`;
    } else {
      setOauthOpen(true);
    }
  };

  const submitLocalOAuth = async (emailVal: string, nameVal: string) => {
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ user: User }>('/api/auth/oauth-demo', {
        method: 'POST',
        body: JSON.stringify({ email: emailVal, name: nameVal }),
      });
      setOauthOpen(false);
      onAuth(res.user);
      if (!res.user.needs_roll_number) {
        navigate(nextPath, { replace: true });
      }
    } catch (err: any) {
      setError(err.message || 'OAuth sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const submitRollNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ user: User }>('/api/auth/roll-number', {
        method: 'POST',
        body: JSON.stringify({ roll_number: rollNumber }),
      });
      onAuth(res.user);
      navigate(nextPath, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Could not save roll number.');
    } finally {
      setBusy(false);
    }
  };

  const submitAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ user: User }>('/api/auth/admin-login', {
        method: 'POST',
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      onAuth(res.user);
      navigate('/admin', { replace: true });
    } catch (err: any) {
      setError(err.message || 'Admin sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  // Step 2 for new OAuth user: ask for Roll Number!
  if (user && user.role === 'user' && user.needs_roll_number) {
    return (
      <div className="container-narrow" style={{ maxWidth: 460, paddingBlock: '2rem' }}>
        <div className="panel flex flex-col gap-4" style={{ padding: '2rem 1.75rem' }}>
          <div className="badge badge-active" style={{ alignSelf: 'flex-start' }}>
            Signed in as {user.email}
          </div>
          <div>
            <h1 style={{ fontSize: '1.75rem' }}>Enter your Roll Number</h1>
            <p className="page-subtitle">
              One quick step so your cards stay linked to you{nextPath.startsWith('/claim/') ? ' and we can issue your scanned card right away.' : '.'}
            </p>
          </div>

          {error && (
            <div className="banner banner-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0 }} /> <span>{error}</span>
            </div>
          )}

          <form onSubmit={submitRollNumber} className="form-stack">
            <div className="field">
              <label htmlFor="roll-input" className="flex items-center gap-1">
                <Hash size={15} /> Roll Number
              </label>
              <span id="roll-hint" className="hint">Example: 22CS041 (letters, numbers, dashes)</span>
              <input
                id="roll-input"
                type="text"
                required
                minLength={2}
                maxLength={32}
                pattern="[A-Za-z0-9\-_/]+"
                placeholder="22CS041"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
                className="mono"
                aria-describedby="roll-hint"
                autoFocus
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
              {busy ? 'Saving…' : nextPath.startsWith('/claim/') ? 'Save & Claim My Card' : 'Save & Continue'}
              <ArrowRight size={17} />
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="container-narrow" style={{ maxWidth: 460, paddingBlock: '1.5rem 2.5rem' }}>
      <div className="panel flex flex-col gap-5" style={{ padding: '2.1rem 1.75rem' }}>
        <div style={{ textAlign: 'center' }}>
          <div
            className="brand-mark"
            style={{ width: 52, height: 52, borderRadius: 16, marginInline: 'auto', marginBottom: 14 }}
          >
            <Stamp size={26} />
          </div>
          <h1 style={{ fontSize: '1.9rem' }}>{showAdmin ? 'Admin Sign In' : 'Punchly Stamp Cards'}</h1>
          <p className="page-subtitle">
            {showAdmin
              ? 'View dispatched cards, user counts, and show QR codes.'
              : nextPath.startsWith('/claim/')
                ? 'Sign in with OAuth + Roll Number to receive your card.'
                : 'Sign in once, scan the merchant QR, and track your cards.'}
          </p>
        </div>

        {error && (
          <div className="banner banner-error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0 }} /> <span>{error}</span>
          </div>
        )}

        {!showAdmin ? (
          <div className="flex flex-col gap-4">
            <button
              type="button"
              className="btn btn-secondary btn-lg w-full"
              style={{
                background: '#fff',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-xs)',
                justifyContent: 'center',
              }}
              onClick={handleGoogleClick}
              disabled={busy}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.82-.07-1.64-.22-2.43H12v4.61h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.18 3.55-8.8Z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"/>
                <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.1Z"/>
                <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"/>
              </svg>
              <span>Continue with Google (OAuth)</span>
            </button>

            <div className="panel-muted text-xs text-muted flex flex-col gap-1">
              <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--ink-soft)' }}>
                <QrCode size={14} /> How it works for users
              </div>
              <div>1. Sign in with OAuth and enter your Roll Number (first time only).</div>
              <div>2. Scan the merchant QR code to receive your card &amp; view history.</div>
            </div>

            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setError(null); setShowAdmin(true); }}>
              <ShieldCheck size={15} /> Merchant / Admin Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={submitAdmin} className="form-stack">
            <div className="field">
              <label htmlFor="adm-email">Admin Email</label>
              <input
                id="adm-email"
                type="email"
                required
                placeholder="admin@punchly.local"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="adm-pw">Password</label>
              <input
                id="adm-pw"
                type="password"
                required
                placeholder="••••••••"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign In as Admin'}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm w-full"
              disabled={busy}
              onClick={() => {
                setAdminEmail('admin@punchly.local');
                setAdminPassword('admin123');
              }}
            >
              Fill Seeded Admin (admin@punchly.local / admin123)
            </button>

            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setError(null); setShowAdmin(false); }}>
              ← Back to User OAuth Sign In
            </button>
          </form>
        )}
      </div>

      {/* Local OAuth Simulator Modal (shown when GOOGLE_CLIENT_ID is not set in env) */}
      <Modal open={oauthOpen} onClose={() => setOauthOpen(false)} title="Continue with Google (Local OAuth)">
        <div className="flex flex-col gap-4">
          <div className="banner banner-info text-xs">
            <ShieldCheck size={16} style={{ flexShrink: 0 }} />
            <span>
              Real Google OAuth 2.0 activates automatically when <code>GOOGLE_CLIENT_ID</code> and{' '}
              <code>GOOGLE_CLIENT_SECRET</code> are set in env. Use this local OAuth step to sign in now.
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitLocalOAuth(oauthEmail, oauthName);
            }}
            className="form-stack"
          >
            <div className="field">
              <label htmlFor="oa-name">Full Name</label>
              <input
                id="oa-name"
                type="text"
                required
                minLength={2}
                placeholder="e.g. Priya Sharma"
                value={oauthName}
                onChange={(e) => setOauthName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="oa-email">Google Email</label>
              <input
                id="oa-email"
                type="email"
                required
                placeholder="priya@campus.edu"
                value={oauthEmail}
                onChange={(e) => setOauthEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
              {busy ? 'Signing in…' : 'Continue'}
            </button>
          </form>

          <div className="panel-muted flex flex-col gap-2">
            <div className="text-xs font-bold text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Quick Returning User
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm justify-between w-full"
              disabled={busy}
              onClick={() => void submitLocalOAuth('maya.lin@campus.edu', 'Maya Lin')}
            >
              <span>Maya Lin</span>
              <span className="mono text-xs text-muted">22CS041</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
