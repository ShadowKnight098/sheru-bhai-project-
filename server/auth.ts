import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, plain } from './db.js';
import { sha256Hex } from './security.js';

export const SESSION_COOKIE = 'punchly_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  roll_number: string | null;
  unique_code: string | null;
  oauth_provider: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function createSession(userId: string, res: Response): void {
  const raw = crypto.randomBytes(32).toString('hex');
  const hash = sha256Hex(raw);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, hash, expiresAt.toISOString(), now.toISOString());

  res.cookie(SESSION_COOKIE, raw, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.ALLOW_INSECURE_COOKIES !== 'true',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function destroySession(req: Request, res: Response): void {
  const raw = req.cookies?.[SESSION_COOKIE];
  if (raw) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(raw));
  }
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const raw = req.cookies?.[SESSION_COOKIE];
  if (!raw || typeof raw !== 'string') return next();
  const hash = sha256Hex(raw);

  const row = plain(
    db
      .prepare(
        `SELECT u.id, u.email, u.name, u.role, u.roll_number, u.unique_code, u.oauth_provider, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(hash) as (AuthUser & { expires_at: string }) | undefined
  );

  if (!row) return next();
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash);
    return next();
  }

  req.user = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    roll_number: row.roll_number,
    unique_code: row.unique_code,
    oauth_provider: row.oauth_provider,
  };
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Please sign in as admin.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}
