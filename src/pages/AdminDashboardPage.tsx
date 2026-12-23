import React, { useEffect, useState } from 'react';
import { Award, Copy, Printer, RefreshCw, RotateCcw, Search, Star, Users } from 'lucide-react';
import { Modal } from '../components/Modal';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { useToast } from '../components/ToastRegion';
import { api, formatRelativeDate } from '../lib/api';
import type { AdminOverview } from '../lib/types';

export function AdminDashboardPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const load = async () => {
    try {
      const res = await api<AdminOverview>('/api/admin/overview');
      setData(res);
    } catch (err: any) {
      pushToast('error', 'Failed to load dashboard', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const id = window.setInterval(() => {
      void load();
    }, 5000);
    return () => window.clearInterval(id);
  }, []);

  const copyLink = async () => {
    if (!data?.qr.claim_url) return;
    try {
      await navigator.clipboard.writeText(data.qr.claim_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleResetQr = async () => {
    setRotating(true);
    try {
      const res = await api<{ qr: AdminOverview['qr'] }>('/api/admin/qr/rotate', { method: 'POST' });
      setData((prev) => (prev ? { ...prev, qr: res.qr } : prev));
      setConfirmResetOpen(false);
      pushToast('success', 'New QR generated!', `Code is now ${res.qr.code}. Previous QR stopped working.`);
    } catch (err: any) {
      pushToast('error', 'Could not reset QR', err.message);
    } finally {
      setRotating(false);
    }
  };

  const printQr = () => {
    if (!data?.qr) return;
    const w = window.open('', '_blank', 'width=540,height=680');
    if (!w) return;
    w.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Shop QR — ${data.qr.code}</title>
          <style>
            body { font-family: system-ui, sans-serif; text-align: center; padding: 40px 20px; color: #1F1916; }
            .box { max-width: 420px; margin: 0 auto; border: 2px dashed #C7B9A6; border-radius: 24px; padding: 32px 24px; }
            h1 { margin: 0 0 8px; font-size: 28px; }
            p { color: #6B5F58; margin: 0 0 20px; font-size: 15px; }
            img { width: 340px; height: 340px; }
            .code { margin-top: 16px; font-family: monospace; font-size: 20px; font-weight: 700; letter-spacing: 2px; }
          </style>
        </head>
        <body>
          <div class="box">
            <h1>Scan for a Sticker</h1>
            <p>Collect all ${data.max_stickers} stickers!</p>
            <img src="${data.qr.qr_data_url}" alt="Shop QR" />
            <div class="code">${data.qr.code}</div>
          </div>
          <script>window.onload = () => setTimeout(() => window.print(), 200);</script>
        </body>
      </html>
    `);
    w.document.close();
  };

  const filteredUsers = (data?.users || []).filter((u) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.roll_number || '').toLowerCase().includes(q) ||
      (u.unique_code || '').toLowerCase().includes(q)
    );
  });

  if (loading || !data) {
    return (
      <div className="flex flex-col gap-4">
        <div className="skeleton" style={{ height: 100, borderRadius: 'var(--radius-lg)' }} />
        <div className="skeleton" style={{ height: 340, borderRadius: 'var(--radius-lg)' }} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Admin Dashboard</h1>
          <p className="page-subtitle">Stickers given, users with stickers, and your large permanent QR code.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {/* 3 Simple Numbers */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <div className="stat-card">
          <span className="stat-label"><Star size={15} /> Stickers Given</span>
          <span className="stat-value" style={{ color: 'var(--primary)' }}>{data.stats.total_stickers}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label"><Users size={15} /> Users With Stickers</span>
          <span className="stat-value">{data.stats.users_with_stickers}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label"><Award size={15} /> Completed Cards ({data.max_stickers}/{data.max_stickers})</span>
          <span className="stat-value" style={{ color: 'var(--sage)' }}>{data.stats.completed_cards}</span>
        </div>
      </div>

      {/* Large Permanent QR Code Card */}
      <section className="panel flex flex-col items-center gap-4" style={{ textAlign: 'center', padding: '2rem 1.5rem' }}>
        <span className="badge badge-active">Permanent Shop QR</span>

        <div
          style={{
            padding: 14,
            borderRadius: 20,
            border: '2px solid var(--border)',
            background: '#fff',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <img
            src={data.qr.qr_data_url}
            alt={`Permanent shop QR code ${data.qr.code}`}
            width={290}
            height={290}
            style={{ width: 'min(74dvw, 290px)', height: 'auto', display: 'block' }}
          />
        </div>

        <div className="qr-code-pill" style={{ fontSize: '1.2rem' }}>{data.qr.code}</div>

        <p className="text-sm text-muted" style={{ maxWidth: 420 }}>
          Users must scan this QR using their live camera (photo uploads disabled). Each user can collect up to{' '}
          <strong>{data.max_stickers} stickers</strong>.
        </p>

        <div className="flex gap-2 flex-wrap" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary" onClick={printQr}>
            <Printer size={16} /> Print QR
          </button>
          <button type="button" className="btn btn-secondary" onClick={copyLink}>
            <Copy size={15} /> {copied ? 'Copied!' : 'Copy Link'}
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmResetOpen(true)}>
            <RotateCcw size={15} /> Replace / Reset QR
          </button>
        </div>
      </section>

      {/* Who Got Stickers Table */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2>Who Got Stickers ({filteredUsers.length})</h2>
          <div style={{ position: 'relative', minWidth: 'min(100%, 280px)' }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
            <input
              type="search"
              placeholder="Verify 5-digit ID, roll no, or name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%',
                padding: '0.58rem 0.9rem 0.58rem 2.25rem',
                borderRadius: 'var(--radius-pill)',
                border: '1.5px solid var(--border-strong)',
                background: 'var(--surface)',
              }}
            />
          </div>
        </div>

        <ResponsiveTable
          caption="Users who received stickers with 5-digit verification ID"
          rows={filteredUsers}
          rowKey={(u) => u.id}
          columns={[
            {
              key: 'user',
              label: 'User',
              isRowHeader: true,
              render: (u) => (
                <div>
                  <div className="font-semibold">{u.name}</div>
                  <div className="text-xs text-muted">{u.email}</div>
                </div>
              ),
            },
            {
              key: 'code5',
              label: '5-Digit ID',
              render: (u) => (
                <span
                  className="mono font-bold"
                  style={{
                    padding: '0.3rem 0.65rem',
                    borderRadius: 8,
                    background: 'var(--amber-soft)',
                    color: '#7A4600',
                    letterSpacing: '0.1em',
                    fontSize: '0.94rem',
                  }}
                >
                  {u.unique_code || '—'}
                </span>
              ),
            },
            {
              key: 'roll',
              label: 'Roll Number',
              render: (u) => <span className="mono text-sm font-semibold">{u.roll_number || 'Pending'}</span>,
            },
            {
              key: 'stickers',
              label: 'Stickers',
              render: (u) => (
                <div className="flex items-center gap-2">
                  <div className="flex gap-1" aria-hidden="true">
                    {Array.from({ length: data.max_stickers }, (_, i) => (
                      <span
                        key={i}
                        style={{
                          width: 11,
                          height: 11,
                          borderRadius: '50%',
                          background: i < u.stickers ? (u.stickers >= data.max_stickers ? 'var(--amber)' : 'var(--sage)') : 'var(--border)',
                        }}
                      />
                    ))}
                  </div>
                  <span className={`badge ${u.stickers >= data.max_stickers ? 'badge-reward' : 'badge-active'}`}>
                    {u.stickers}/{data.max_stickers}
                  </span>
                </div>
              ),
            },
            {
              key: 'last',
              label: 'Last Scanned',
              render: (u) => (
                <span className="text-xs text-muted">
                  {u.last_scanned_at ? formatRelativeDate(u.last_scanned_at) : 'Not scanned yet'}
                </span>
              ),
            },
          ]}
        />
      </section>

      {/* Replace / Reset QR Confirmation Modal */}
      <Modal open={confirmResetOpen} onClose={() => setConfirmResetOpen(false)} title="Replace / Reset QR Code?">
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            This will generate a brand-new permanent QR code. The old code (<strong>{data.qr.code}</strong>) will stop
            working immediately, so anyone with an old screenshot or printout won&rsquo;t be able to scan it.
          </p>
          <p className="text-xs text-muted">All users&rsquo; existing stickers and 5-digit IDs stay completely safe.</p>
          <div className="flex gap-2 justify-between">
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmResetOpen(false)} autoFocus>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" disabled={rotating} onClick={() => void handleResetQr()}>
              <RotateCcw size={15} /> {rotating ? 'Generating…' : 'Generate New QR'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
