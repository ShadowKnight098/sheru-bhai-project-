import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Award, Sparkles, Star } from 'lucide-react';
import { StickerBurstOverlay } from '../components/StickerBurstOverlay';
import { api } from '../lib/api';
import type { User } from '../lib/types';

export function ClaimPage({ user }: { user: User | null }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const [valid, setValid] = useState<boolean | null>(null);
  const [maxStickers, setMaxStickers] = useState(6);
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<{
    sticker_number: number;
    max_stickers: number;
    is_new_user: boolean;
    completed: boolean;
    unique_code: string | null;
  } | null>(null);
  const [showBurst, setShowBurst] = useState(false);
  const autoAttempted = useRef(false);

  useEffect(() => {
    if (!code) return;
    api<{ qr: { code: string; max_stickers: number } }>(`/api/user/claim/${encodeURIComponent(code)}/preview`)
      .then((res) => {
        setValid(true);
        setMaxStickers(res.qr.max_stickers);
      })
      .catch((err) => {
        setValid(false);
        setError(err.message || 'Invalid QR code.');
      });
  }, [code]);

  const doClaim = async () => {
    if (!code) return;
    setClaiming(true);
    setError(null);
    try {
      const res = await api<{
        sticker_number: number;
        stickers: number;
        max_stickers: number;
        is_new_user: boolean;
        completed: boolean;
        unique_code: string | null;
      }>(`/api/user/claim/${encodeURIComponent(code)}`, { method: 'POST' });
      setClaimed(res);
      setShowBurst(true);
    } catch (err: any) {
      setError(err.message || 'Could not collect sticker.');
    } finally {
      setClaiming(false);
    }
  };

  useEffect(() => {
    if (
      !autoAttempted.current &&
      valid === true &&
      user &&
      user.role === 'user' &&
      !user.needs_roll_number
    ) {
      autoAttempted.current = true;
      void doClaim();
    }
  }, [valid, user]);

  if (valid === null) {
    return (
      <div className="container-narrow" style={{ maxWidth: 460, paddingBlock: '3rem', textAlign: 'center' }}>
        <span className="spinner spinner-dark" style={{ width: 28, height: 28 }} />
        <p className="text-sm text-muted mt-3">Checking QR…</p>
      </div>
    );
  }

  return (
    <div className="container-narrow" style={{ maxWidth: 460, paddingBlock: '2rem' }}>
      <div className="panel flex flex-col items-center gap-4" style={{ textAlign: 'center', padding: '2.25rem 1.75rem' }}>
        <div
          style={{
            width: 62,
            height: 62,
            borderRadius: '50%',
            background: claimed?.completed ? 'var(--amber-soft)' : 'var(--primary-soft)',
            color: claimed?.completed ? '#915206' : 'var(--primary-ink)',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {claimed?.completed ? <Award size={32} /> : <Star size={30} fill="currentColor" />}
        </div>

        {!valid ? (
          <>
            <h1 style={{ fontSize: '1.6rem' }}>Invalid QR Code</h1>
            <div className="banner banner-error w-full">
              <AlertCircle size={18} style={{ flexShrink: 0 }} /> <span>{error}</span>
            </div>
            <Link to={user ? '/my' : '/login'} className="btn btn-secondary">
              Go Home
            </Link>
          </>
        ) : claimed ? (
          <>
            <span className={`badge ${claimed.completed ? 'badge-reward' : 'badge-active'}`}>
              {claimed.completed ? 'Card Complete (6/6)!' : claimed.is_new_user ? 'Fresh Card Created!' : 'Sticker Added!'}
            </span>
            <h1 style={{ fontSize: '1.9rem' }}>
              Sticker {claimed.sticker_number} / {claimed.max_stickers}
            </h1>
            {claimed.unique_code && (
              <div className="qr-code-pill" style={{ fontSize: '1.05rem' }}>
                Your 5-Digit ID: {claimed.unique_code}
              </div>
            )}
            <Link to="/my" className="btn btn-primary btn-lg w-full mt-2">
              Open My Card &amp; History <ArrowRight size={17} />
            </Link>
          </>
        ) : (
          <>
            <span className="badge badge-reward">
              <Sparkles size={13} /> Collect Sticker
            </span>
            <h1 style={{ fontSize: '1.8rem' }}>Get Your Stamp Sticker</h1>
            <p className="text-sm text-muted">Collect up to {maxStickers} stickers on your digital card.</p>

            {error && (
              <div className="banner banner-warning w-full">
                <AlertCircle size={18} style={{ flexShrink: 0 }} /> <span>{error}</span>
              </div>
            )}

            {!user ? (
              <button
                type="button"
                className="btn btn-primary btn-lg w-full mt-1"
                onClick={() => navigate(`/login?next=${encodeURIComponent(`/claim/${code}`)}`)}
              >
                Continue with Google (OAuth) <ArrowRight size={17} />
              </button>
            ) : user.needs_roll_number ? (
              <button
                type="button"
                className="btn btn-primary btn-lg w-full mt-1"
                onClick={() => navigate(`/login?next=${encodeURIComponent(`/claim/${code}`)}`)}
              >
                Enter Roll Number &amp; Claim <ArrowRight size={17} />
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-lg w-full mt-1" disabled={claiming} onClick={() => void doClaim()}>
                {claiming ? 'Adding Sticker…' : 'Get Sticker'}
              </button>
            )}
          </>
        )}
      </div>

      <StickerBurstOverlay
        open={showBurst && Boolean(claimed)}
        stickerNumber={claimed?.sticker_number || 1}
        maxStickers={claimed?.max_stickers || 6}
        isNewUser={claimed?.is_new_user}
        completed={claimed?.completed}
        onDone={() => setShowBurst(false)}
      />
    </div>
  );
}
