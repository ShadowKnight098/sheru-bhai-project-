import crypto from 'node:crypto';
import { db } from './db.js';
import { hashPassword } from './security.js';

function daysAgoIso(days: number, hour = 11): string {
  const d = new Date(Date.now() - days * 86400_000);
  d.setUTCHours(hour, 20, 0, 0);
  return d.toISOString();
}

export function seedDatabaseIfEmpty(): void {
  const now = new Date().toISOString();

  // Single permanent counter QR code
  const existingQr = db.prepare('SELECT id FROM shop_qr WHERE id = 1').get();
  if (!existingQr) {
    db.prepare(`INSERT INTO shop_qr (id, code, created_at, updated_at) VALUES (1, 'PUNCHLY-MAIN', ?, ?)`).run(now, now);
  }

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@punchly.local').toLowerCase();
  const existingAdmin = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
  if (existingAdmin) return;

  const adminId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO users (id, email, name, role, roll_number, unique_code, oauth_provider, password_hash, created_at, last_login_at)
     VALUES (?, ?, ?, 'admin', NULL, NULL, 'password', ?, ?, ?)`
  ).run(adminId, adminEmail, 'Shop Admin', hashPassword(process.env.ADMIN_PASSWORD || 'admin123'), daysAgoIso(30), now);

  // Seed 2 realistic users with unique 5-digit codes and stickers (max 6 each)
  const u1Id = crypto.randomUUID();
  const u2Id = crypto.randomUUID();

  db.prepare(
    `INSERT INTO users (id, email, name, role, roll_number, unique_code, oauth_provider, oauth_sub, created_at, last_login_at)
     VALUES (?, ?, ?, 'user', ?, ?, 'local_oauth', ?, ?, ?)`
  ).run(u1Id, 'maya.lin@campus.edu', 'Maya Lin', '22CS041', '48291', 'google-demo-maya', daysAgoIso(12), now);

  db.prepare(
    `INSERT INTO users (id, email, name, role, roll_number, unique_code, oauth_provider, oauth_sub, created_at, last_login_at)
     VALUES (?, ?, ?, 'user', ?, ?, 'local_oauth', ?, ?, ?)`
  ).run(u2Id, 'alex.rivera@campus.edu', 'Alex Rivera', '22EC018', '73904', 'google-demo-alex', daysAgoIso(9), daysAgoIso(1));

  const addSticker = (userId: string, num: number, daysAgo: number, hour: number) => {
    db.prepare(
      `INSERT INTO sticker_claims (id, user_id, qr_code, sticker_number, created_at)
       VALUES (?, ?, 'PUNCHLY-MAIN', ?, ?)`
    ).run(crypto.randomUUID(), userId, num, daysAgoIso(daysAgo, hour));
  };

  // Maya has 4/6 stickers
  addSticker(u1Id, 1, 10, 9);
  addSticker(u1Id, 2, 7, 11);
  addSticker(u1Id, 3, 4, 14);
  addSticker(u1Id, 4, 1, 10);

  // Alex has 2/6 stickers
  addSticker(u2Id, 1, 8, 12);
  addSticker(u2Id, 2, 2, 16);
}
