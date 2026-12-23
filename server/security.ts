import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateDispatchCode(prefix = 'CARD'): string {
  const part = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) {
      out += ALPHABET[bytes[i] % ALPHABET.length];
    }
    return out;
  };
  return `${prefix}-${part(4)}-${part(4)}`;
}

export function generateUnique5Digits(exists: (code: string) => boolean): string {
  for (let i = 0; i < 200; i++) {
    const code = String(crypto.randomInt(10000, 100000));
    if (!exists(code)) return code;
  }
  return String(10000 + (Date.now() % 90000));
}

export function normalizeRollNumber(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function safeText(val: unknown, maxLen = 200): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

/**
 * Extracts a dispatch code like CARD-XXXX-XXXX from either a raw code
 * or a full URL like https://example.com/claim/CARD-XXXX-XXXX
 */
export function extractDispatchCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const u = new URL(trimmed);
      const match = u.pathname.match(/\/claim\/([A-Za-z0-9-]+)/);
      if (match?.[1]) return match[1].toUpperCase();
    }
  } catch {
    // ignore URL parse error
  }
  const pathMatch = trimmed.match(/\/claim\/([A-Za-z0-9-]+)/);
  if (pathMatch?.[1]) return pathMatch[1].toUpperCase();
  return trimmed.toUpperCase();
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 80,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait a few minutes.' },
});

export const claimLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many QR scan requests. Please wait a moment.' },
});
