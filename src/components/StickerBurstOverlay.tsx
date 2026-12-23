import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Award, Check, Sparkles, Star } from 'lucide-react';

interface StickerBurstOverlayProps {
  open: boolean;
  stickerNumber: number;
  maxStickers?: number;
  isNewUser?: boolean;
  completed?: boolean;
  onDone: () => void;
}

export function StickerBurstOverlay({
  open,
  stickerNumber,
  maxStickers = 6,
  isNewUser = false,
  completed = false,
  onDone,
}: StickerBurstOverlayProps) {
  useEffect(() => {
    if (!open) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      confetti({
        particleCount: completed ? 140 : 85,
        spread: completed ? 95 : 68,
        startVelocity: completed ? 42 : 34,
        origin: { y: 0.52 },
        colors: ['#D95D39', '#F8D47C', '#247156', '#FF9F68', '#FFFFFF'],
      });
      if (completed) {
        window.setTimeout(() => {
          confetti({
            particleCount: 80,
            angle: 60,
            spread: 55,
            origin: { x: 0.1, y: 0.65 },
            colors: ['#F8D47C', '#D95D39', '#247156'],
          });
          confetti({
            particleCount: 80,
            angle: 120,
            spread: 55,
            origin: { x: 0.9, y: 0.65 },
            colors: ['#F8D47C', '#D95D39', '#247156'],
          });
        }, 260);
      }
    }

    const timer = window.setTimeout(onDone, completed ? 3200 : 2500);
    return () => window.clearTimeout(timer);
  }, [open, completed, onDone]);

  if (!open) return null;

  return (
    <div
      className="sticker-overlay"
      role="status"
      aria-live="polite"
      onClick={onDone}
    >
      <div className="sticker-burst-card" onClick={(e) => e.stopPropagation()}>
        <div className="sticker-stamp-stage">
          <div className="sticker-ripple" aria-hidden="true" />
          <div className="sticker-ripple delay" aria-hidden="true" />
          <div className={`sticker-badge-slam${completed ? ' gold' : ''}`}>
            {completed ? (
              <Award size={54} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Star size={54} fill="currentColor" strokeWidth={1.6} aria-hidden="true" />
            )}
          </div>
          <Sparkles className="sticker-spark s1" size={22} aria-hidden="true" />
          <Sparkles className="sticker-spark s2" size={18} aria-hidden="true" />
          <Sparkles className="sticker-spark s3" size={20} aria-hidden="true" />
        </div>

        <span className={`badge ${completed ? 'badge-reward' : 'badge-active'}`}>
          {completed
            ? 'All 6/6 Stickers Collected!'
            : isNewUser
              ? 'Welcome! First Sticker Unlocked'
              : `Sticker #${stickerNumber} Added!`}
        </span>

        <h2 style={{ fontSize: '1.9rem', marginTop: 4 }}>
          {completed ? 'Card Complete!' : `+1 Sticker`}
        </h2>

        <div className="sticker-mini-row" aria-label={`${stickerNumber} of ${maxStickers} stickers`}>
          {Array.from({ length: maxStickers }, (_, i) => {
            const n = i + 1;
            const filled = n <= stickerNumber;
            const isFresh = n === stickerNumber;
            return (
              <div
                key={n}
                className={`sticker-mini-dot${filled ? ' filled' : ''}${isFresh ? ' fresh' : ''}`}
              >
                {filled ? <Check size={14} strokeWidth={3} /> : n}
              </div>
            );
          })}
        </div>

        <button type="button" className="btn btn-primary btn-sm mt-2" onClick={onDone}>
          Awesome!
        </button>
      </div>
    </div>
  );
}
