import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, plain } from '../db.js';
import { createSession, destroySession, requireAuth } from '../auth.js';
import {
  authLimiter,
  generateUnique5Digits,
  normalizeRollNumber,
  safeText,
  verifyPassword,
} from '../security.js';

export const authRouter = Router();

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/auth/google/callback';
const googleEnabled = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);

function serializeUser(u: {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  roll_number: string | null;
  unique_code: string | null;
  oauth_provider: string;
}) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    roll_number: u.roll_number,
    unique_code: u.unique_code,
    oauth_provider: u.oauth_provider,
    needs_roll_number: u.role === 'user' && !u.roll_number,
  };
}

function upsertOAuthUser(emailRaw: string, nameRaw: string, provider: 'google' | 'local_oauth', sub: string) {
  const email = emailRaw.trim().toLowerCase();
  const name = safeText(nameRaw, 100) || email.split('@')[0];
  const now = new Date().toISOString();

  const existing = plain(
    db
      .prepare('SELECT id, email, name, role, roll_number, unique_code, oauth_provider FROM users WHERE email = ?')
      .get(email) as
      | {
          id: string;
          email: string;
          name: string;
          role: 'user' | 'admin';
          roll_number: string | null;
          unique_code: string | null;
          oauth_provider: string;
        }
      | undefined
  );

  if (existing) {
    if (existing.role === 'admin') {
      return { error: 'This email belongs to an admin account. Please use Admin Sign In.' as const };
    }
    db.prepare('UPDATE users SET last_login_at = ?, oauth_sub = COALESCE(oauth_sub, ?) WHERE id = ?').run(now, sub, existing.id);
    return { user: existing, isNewAccount: false };
  }

  const id = crypto.randomUUID();
  const uniqueCode = generateUnique5Digits((code) => Boolean(db.prepare('SELECT id FROM users WHERE unique_code = ?').get(code)));

  db.prepare(
    `INSERT INTO users (id, email, name, role, roll_number, unique_code, oauth_provider, oauth_sub, password_hash, created_at, last_login_at)
     VALUES (?, ?, ?, 'user', NULL, ?, ?, ?, NULL, ?, ?)`
  ).run(id, email, name, uniqueCode, provider, sub, now, now);

  return {
    user: { id, email, name, role: 'user' as const, roll_number: null, unique_code: uniqueCode, oauth_provider: provider },
    isNewAccount: true,
  };
}

authRouter.get('/me', (req, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: serializeUser(req.user) });
});

authRouter.get('/oauth-config', (_req, res) => {
  res.json({
    googleEnabled,
    mode: googleEnabled ? 'google_oauth' : 'local_oauth_simulator',
  });
});

authRouter.get('/google', (req, res) => {
  if (!googleEnabled) {
    res.status(400).json({ error: 'Google OAuth is not configured on this server.' });
    return;
  }
  const nextPath = typeof req.query.next === 'string' && req.query.next.startsWith('/') ? req.query.next : '/my';
  const state = Buffer.from(JSON.stringify({ nonce: crypto.randomBytes(12).toString('hex'), next: nextPath })).toString('base64url');
  res.cookie('oauth_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000, path: '/' });

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', GOOGLE_CLIENT_ID);
  url.searchParams.set('redirect_uri', GOOGLE_REDIRECT_URI);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('prompt', 'select_account');
  res.redirect(url.toString());
});

authRouter.get('/google/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');
  const savedState = req.cookies?.oauth_state;
  res.clearCookie('oauth_state', { path: '/' });

  if (!googleEnabled || !code || !state || state !== savedState) {
    res.redirect('/login?error=oauth_failed');
    return;
  }

  let nextPath = '/my';
  try {
    const parsed = JSON.parse(Buffer.from(state, 'base64url').toString('utf8'));
    if (typeof parsed.next === 'string' && parsed.next.startsWith('/')) nextPath = parsed.next;
  } catch {
    // ignore
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) {
      res.redirect('/login?error=oauth_token_failed');
      return;
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = (await profileRes.json()) as { email?: string; name?: string; sub?: string };
    if (!profile.email || !profile.sub) {
      res.redirect('/login?error=oauth_profile_failed');
      return;
    }

    const result = upsertOAuthUser(profile.email, profile.name || profile.email, 'google', profile.sub);
    if ('error' in result) {
      res.redirect('/login?error=admin_email');
      return;
    }
    createSession(result.user.id, res);
    res.redirect(nextPath);
  } catch {
    res.redirect('/login?error=oauth_error');
  }
});

authRouter.post('/oauth-demo', authLimiter, (req, res) => {
  const schema = z.object({
    email: z.string().email('Please enter a valid email address.').max(160),
    name: z.string().min(2, 'Please enter your name.').max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OAuth details.' });
    return;
  }

  const sub = `local-oauth-${crypto.createHash('sha256').update(parsed.data.email.toLowerCase()).digest('hex').slice(0, 16)}`;
  const result = upsertOAuthUser(parsed.data.email, parsed.data.name, 'local_oauth', sub);
  if ('error' in result) {
    res.status(403).json({ error: result.error });
    return;
  }

  createSession(result.user.id, res);
  res.json({ user: serializeUser(result.user), isNewAccount: result.isNewAccount });
});

authRouter.post('/roll-number', requireAuth, authLimiter, (req, res) => {
  if (req.user!.role !== 'user') {
    res.status(400).json({ error: 'Roll number is only for user accounts.' });
    return;
  }
  const schema = z.object({
    roll_number: z
      .string()
      .min(2, 'Roll number must be at least 2 characters.')
      .max(32, 'Roll number is too long.')
      .regex(/^[A-Za-z0-9\-_/]+$/, 'Use only letters, numbers, dashes, or slashes.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid roll number.' });
    return;
  }

  const normalized = normalizeRollNumber(parsed.data.roll_number);
  const taken = db.prepare('SELECT id FROM users WHERE roll_number = ? AND id != ?').get(normalized, req.user!.id);
  if (taken) {
    res.status(409).json({ error: `Roll number "${normalized}" is already registered.` });
    return;
  }

  db.prepare('UPDATE users SET roll_number = ? WHERE id = ?').run(normalized, req.user!.id);
  res.json({ user: serializeUser({ ...req.user!, roll_number: normalized }) });
});

authRouter.post('/admin-login', authLimiter, (req, res) => {
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter email and password.' });
    return;
  }

  const row = plain(
    db
      .prepare('SELECT id, email, name, role, roll_number, unique_code, oauth_provider, password_hash FROM users WHERE email = ? AND role = ?')
      .get(parsed.data.email.trim().toLowerCase(), 'admin') as
      | {
          id: string;
          email: string;
          name: string;
          role: 'admin';
          roll_number: string | null;
          unique_code: string | null;
          oauth_provider: string;
          password_hash: string | null;
        }
      | undefined
  );

  if (!row || !row.password_hash || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid admin email or password.' });
    return;
  }

  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), row.id);
  createSession(row.id, res);
  res.json({ user: serializeUser(row) });
});

authRouter.post('/logout', (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});
