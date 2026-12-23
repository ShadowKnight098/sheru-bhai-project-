import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'stampcard.sqlite');
export const MAX_STICKERS = 6;

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
    roll_number TEXT UNIQUE COLLATE NOCASE,
    unique_code TEXT UNIQUE,
    oauth_provider TEXT NOT NULL DEFAULT 'google',
    oauth_sub TEXT,
    password_hash TEXT,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shop_qr (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    code TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sticker_claims (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    qr_code TEXT NOT NULL,
    sticker_number INTEGER NOT NULL CHECK (sticker_number >= 1 AND sticker_number <= 6),
    created_at TEXT NOT NULL,
    UNIQUE(user_id, sticker_number)
  );

  CREATE INDEX IF NOT EXISTS idx_claims_user ON sticker_claims(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_users_role ON users(role, created_at DESC);
`);

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function plain<T>(row: T | undefined): T | undefined {
  return row ? ({ ...row } as T) : undefined;
}

export function plainAll<T>(rows: T[]): T[] {
  return rows.map((r) => ({ ...r } as T));
}
