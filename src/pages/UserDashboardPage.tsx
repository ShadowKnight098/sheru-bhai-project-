import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, CheckCircle2, History, QrCode, RefreshCw, Star } from 'lucide-react';
import { QRScanner } from '../components/QRScanner';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { StickerBurstOverlay } from '../components/StickerBurstOverlay';
import { useToast } from '../components/ToastRegion';
import { api, formatRelativeDate } from '../lib/api';
import type { StickerHistoryItem, User } from '../lib/types';

export function UserDashboardPage({ user }: { user: User }) {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [stickers, setStickers] = useState(0);
  const [maxStickers, setMaxStickers] = useState(6);
  const [completed, setCompleted] = useState(false);
  const [history, setHistory] = useState<StickerHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanOpen, setScanOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);

  // Cool animation state
  const [burst, setBurst] = useState<{ open: boolean; num: number; isNew: boolean; completed: boolean }>({
    open: false,
    num: 0,
    isNew: false,
    completed: false,
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<{
        stickers: number;
        max_stickers: number;
        completed: boolean;
        history: StickerHistoryItem[];
      }>('/api/user/me-stickers');
      setStickers(res.stickers);
      setMaxStickers(res.max_stickers);
      setCompleted(res.completed);
      setHistory(res.history);
    } catch (err: any) {
      pushToast('error', 'Could not load stickers', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user.needs_roll_number) {
      navigate('/login', { replace: true });
      return;
    }
    void load();
  }, [user.needs_roll_number]);

  const handleScan = async (decoded: string) => {
    setClaiming(true);
    try {
      let code = decoded.trim();
      const match = code.match(/\/claim\/([A-Za-z0-9-]+)/);
      if (match?.[1]) code = match[1];

      const res = await api<{
        sticker_number: number;
        stickers: number;
        max_stickers: number;
        is_new_user: boolean;
        completed: boolean;
      }>(`/api/user/claim/${encodeURIComponent(code)}`, { method: 'POST' });

      setScanOpen(false);
      setStickers(res.stickers);
      setMaxStickers(res.max_stickers);
      setCompleted(res.completed);
      setBurst({ open: true, num: res.sticker_number, isNew: res.is_new_user, completed: res.completed });
      void load();
    } catch (err: any) {
      pushToast('error', 'Could not add sticker', err.message);
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="container-narrow flex flex-col gap-5">
      {/* Main 6-Sticker Card */}
      <section
        className="stamp-card"
        style={{
          background: completed
            ? 'linear-gradient(135deg, #6E470A 0%, #B37212 58%, #D99B29 100%)'
            : 'linear-gradient(135deg, #2C1E18 0%, #4A3125 60%, #6B4634 100%)',
          color: '#FFF9F2',
          padding: '1.75rem',
        }}
      >
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <div style={{ fontSize: '0.76rem', textTransform: 'uppercase', letterSpacing: '0.07em', opacity: 0.78, fontWeight: 700 }}>
              {user.email}
            </div>
            <h1 style={{ fontSize: 'clamp(1.6rem, 4vw, 2.2rem)', color: '#FFF9F2', marginTop: 2 }}>
              {user.name}
            </h1>
          </div>

          {/* 5-Digit Verification Code + Roll Number */}
          <div className="flex flex-col gap-1" style={{ alignItems: 'flex-end' }}>
            {user.unique_code && (
              <span
                className="mono"
                title="Your unique 5-digit code for admin verification"
                style={{
                  padding: '0.4rem 0.9rem',
                  borderRadius: 'var(--radius-pill)',
                  background: '#F8D47C',
                  color: '#2C1A00',
                  fontWeight: 700,
                  fontSize: '1.05rem',
                  letterSpacing: '0.12em',
                }}
              >
                ID: {user.unique_code}
              </span>
            )}
            {user.roll_number && (
              <span className="mono text-xs" style={{ opacity: 0.85 }}>
                Roll: {user.roll_number}
              </span>
            )}
          </div>
        </div>

        <hr className="stamp-card-divider" />

        {/* Exactly 6 Visual Sticker Slots */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <span style={{ fontWeight: 700, fontSize: '0.92rem', opacity: 0.92 }}>
              {completed ? '🎉 Card Complete — Show your 5-digit ID to admin!' : `${stickers} of ${maxStickers} stickers collected`}
            </span>
            <span style={{ fontWeight: 700, fontSize: '1.1rem', color: '#F8D47C' }}>
              {stickers}/{maxStickers}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
              gap: '0.65rem',
            }}
            aria-label={`${stickers} of ${maxStickers} stickers collected`}
          >
            {Array.from({ length: maxStickers }, (_, idx) => {
              const num = idx + 1;
              const filled = num <= stickers;
              const isFinal = num === maxStickers;
              return (
                <div
                  key={num}
                  className={`stamp-slot ${filled ? 'collected' : 'empty'}${isFinal ? ' reward-slot' : ''}`}
                  style={{
                    backgroundColor: filled ? '#F6E7D4' : undefined,
                    color: filled ? '#3A2318' : 'rgba(255,245,232,0.72)',
                    ['--slot-empty-border' as string]: 'rgba(255,245,232,0.38)',
                    ['--slot-empty-color' as string]: 'rgba(255,245,232,0.72)',
                    maxWidth: 68,
                    marginInline: 'auto',
                    width: '100%',
                  }}
                >
                  {filled ? (
                    isFinal ? <Award size={24} strokeWidth={2.4} /> : <Star size={22} fill="currentColor" strokeWidth={1.6} />
                  ) : isFinal ? (
                    <Award size={20} style={{ opacity: 0.8 }} />
                  ) : (
                    <span>{num}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3 mt-1">
          <div className="text-xs" style={{ opacity: 0.82 }}>
            Admin verifies you with your unique 5-digit ID <strong>{user.unique_code}</strong>.
          </div>

          <button
            type="button"
            className="btn btn-lg"
            disabled={completed}
            style={{
              background: completed ? 'rgba(44, 26, 0, 0.42)' : '#FFF8F1',
              color: completed ? '#FFF9F2' : '#2C1E18',
              opacity: completed ? 1 : undefined,
              border: completed ? '1px solid rgba(255,249,242,0.35)' : undefined,
              boxShadow: completed ? 'none' : '0 8px 20px rgba(0,0,0,0.22)',
            }}
            onClick={() => setScanOpen(true)}
          >
            <QrCode size={20} aria-hidden="true" />
            {completed ? 'All 6/6 Collected' : 'Scan Merchant QR'}
          </button>
        </div>
      </section>

      {/* Clean History */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2">
            <History size={20} aria-hidden="true" /> History
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            <RefreshCw size={14} aria-hidden="true" /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="skeleton" style={{ height: 150, borderRadius: 'var(--radius-md)' }} />
        ) : history.length === 0 ? (
          <div className="empty-state">
            <Star size={32} style={{ color: 'var(--muted)', opacity: 0.6 }} />
            <h3>No stickers yet</h3>
            <p className="text-sm text-muted">Tap &ldquo;Scan Merchant QR&rdquo; above to collect your first sticker!</p>
          </div>
        ) : (
          <ResponsiveTable
            caption="Sticker claim history"
            rows={history}
            rowKey={(h) => h.id}
            columns={[
              {
                key: 'num',
                label: 'Sticker',
                isRowHeader: true,
                render: (h) => (
                  <span className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 size={16} style={{ color: 'var(--sage)' }} />
                    Sticker #{h.sticker_number} of {maxStickers}
                  </span>
                ),
              },
              { key: 'qr', label: 'QR Code', render: (h) => <span className="mono text-xs">{h.qr_code}</span> },
              { key: 'when', label: 'When', render: (h) => <span className="text-xs text-muted">{formatRelativeDate(h.created_at)}</span> },
            ]}
          />
        )}
      </section>

      {/* Full-Screen Live Camera QR Scanner (no modal wrapper, no upload) */}
      <QRScanner
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onScan={(code) => void handleScan(code)}
        busy={claiming}
      />

      {/* Cool Scan Success Animation */}
      <StickerBurstOverlay
        open={burst.open}
        stickerNumber={burst.num}
        maxStickers={maxStickers}
        isNewUser={burst.isNew}
        completed={burst.completed}
        onDone={() => setBurst((b) => ({ ...b, open: false }))}
      />
    </div>
  );
}
