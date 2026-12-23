import { Router } from 'express';
import crypto from 'node:crypto';
import { db, MAX_STICKERS, plain, plainAll, withTransaction } from '../db.js';
import { requireAuth } from '../auth.js';
import { claimLimiter, extractDispatchCode } from '../security.js';

export const userRouter = Router();

/** Logged-in user: sticker count (out of 6) + history */
userRouter.get('/me-stickers', requireAuth, (req, res) => {
  const history = plainAll(
    db
      .prepare(
        `SELECT id, qr_code, sticker_number, created_at
         FROM sticker_claims
         WHERE user_id = ?
         ORDER BY sticker_number DESC`
      )
      .all(req.user!.id) as any[]
  );

  res.json({
    stickers: history.length,
    max_stickers: MAX_STICKERS,
    completed: history.length >= MAX_STICKERS,
    unique_code: req.user!.unique_code,
    history,
  });
});

/** Public preview when any phone camera scans the permanent QR link */
userRouter.get('/claim/:rawCode/preview', claimLimiter, (req, res) => {
  const code = extractDispatchCode(String(req.params.rawCode));
  const qr = plain(db.prepare('SELECT code FROM shop_qr WHERE id = 1').get() as { code: string } | undefined);

  if (!qr || !code || qr.code.toUpperCase() !== code) {
    res.status(404).json({ error: 'This QR code is not recognized.' });
    return;
  }

  res.json({ qr: { code: qr.code, max_stickers: MAX_STICKERS } });
});

/** Authenticated user scans permanent QR to collect next sticker (max 6) */
userRouter.post('/claim/:rawCode', requireAuth, claimLimiter, (req, res) => {
  if (req.user!.role !== 'user') {
    res.status(403).json({ error: 'Please sign in with a user account (OAuth + Roll Number) to collect stickers.' });
    return;
  }
  if (!req.user!.roll_number) {
    res.status(400).json({ error: 'Please enter your Roll Number first.', needsRollNumber: true });
    return;
  }

  const code = extractDispatchCode(String(req.params.rawCode));
  if (!code) {
    res.status(400).json({ error: 'Invalid QR code.' });
    return;
  }

  const result = withTransaction(() => {
    const qr = plain(db.prepare('SELECT code FROM shop_qr WHERE id = 1').get() as { code: string } | undefined);
    if (!qr || qr.code.toUpperCase() !== code) {
      return { status: 404, error: 'This QR code is invalid.' };
    }

    const countRow = db
      .prepare('SELECT COUNT(*) as total FROM sticker_claims WHERE user_id = ?')
      .get(req.user!.id) as { total: number };
    const current = Number(countRow.total);

    if (current >= MAX_STICKERS) {
      return {
        status: 400,
        error: `Card complete! You already have all ${MAX_STICKERS}/${MAX_STICKERS} stickers.`,
      };
    }

    // Small 5s guard against accidental double-refresh
    const last = db
      .prepare('SELECT created_at FROM sticker_claims WHERE user_id = ? ORDER BY sticker_number DESC LIMIT 1')
      .get(req.user!.id) as { created_at: string } | undefined;
    if (last) {
      const elapsedSec = Math.floor((Date.now() - new Date(last.created_at).getTime()) / 1000);
      if (elapsedSec < 5) {
        return {
          status: 429,
          error: `Sticker #${current} was just added! Wait ${5 - elapsedSec}s before scanning again.`,
        };
      }
    }

    const nextNum = current + 1;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO sticker_claims (id, user_id, qr_code, sticker_number, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), req.user!.id, qr.code, nextNum, now);

    return {
      ok: true,
      sticker_number: nextNum,
      stickers: nextNum,
      max_stickers: MAX_STICKERS,
      is_new_user: current === 0,
      completed: nextNum >= MAX_STICKERS,
      unique_code: req.user!.unique_code,
      claimed_at: now,
    };
  });

  if ('error' in result) {
    res.status(result.status!).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});
