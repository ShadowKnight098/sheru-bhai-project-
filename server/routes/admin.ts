import { Router } from 'express';
import QRCode from 'qrcode';
import { db, MAX_STICKERS, plain, plainAll } from '../db.js';
import { requireAdmin } from '../auth.js';
import { generateDispatchCode } from '../security.js';

export const adminRouter = Router();

adminRouter.use(requireAdmin);

function getBaseUrl(req: any): string {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.startsWith('http')) return origin.replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

async function buildQrPayload(req: any) {
  const qrRow = plain(db.prepare('SELECT * FROM shop_qr WHERE id = 1').get() as { code: string })!;
  const claimUrl = `${getBaseUrl(req)}/claim/${qrRow.code}`;
  const qrDataUrl = await QRCode.toDataURL(claimUrl, {
    width: 480,
    margin: 2,
    color: { dark: '#1F1916', light: '#FFFFFF' },
    errorCorrectionLevel: 'H',
  });
  return {
    code: qrRow.code,
    claim_url: claimUrl,
    qr_data_url: qrDataUrl,
  };
}

/** Simple admin overview: big permanent QR + 3 counts + who got stickers */
adminRouter.get('/overview', async (req, res) => {
  const qr = await buildQrPayload(req);

  const stats = plain(
    db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM sticker_claims) as total_stickers,
           (SELECT COUNT(DISTINCT user_id) FROM sticker_claims) as users_with_stickers,
           (SELECT COUNT(*) FROM (SELECT user_id FROM sticker_claims GROUP BY user_id HAVING COUNT(*) >= ?)) as completed_cards`
      )
      .get(MAX_STICKERS) as { total_stickers: number; users_with_stickers: number; completed_cards: number }
  )!;

  const users = plainAll(
    db
      .prepare(
        `SELECT u.id, u.name, u.email, u.roll_number, u.unique_code, u.created_at,
                (SELECT COUNT(*) FROM sticker_claims sc WHERE sc.user_id = u.id) as stickers,
                (SELECT MAX(sc.created_at) FROM sticker_claims sc WHERE sc.user_id = u.id) as last_scanned_at
         FROM users u
         WHERE u.role = 'user'
         ORDER BY stickers DESC, last_scanned_at DESC, u.created_at DESC`
      )
      .all() as any[]
  );

  res.json({ qr, max_stickers: MAX_STICKERS, stats, users });
});

/** Reset / replace the permanent QR code with a brand-new code (invalidates the old QR immediately) */
adminRouter.post('/qr/rotate', async (req, res) => {
  const current = plain(db.prepare('SELECT code FROM shop_qr WHERE id = 1').get() as { code: string } | undefined);
  let newCode = generateDispatchCode('SHOP');
  while (current && newCode === current.code) {
    newCode = generateDispatchCode('SHOP');
  }
  db.prepare('UPDATE shop_qr SET code = ?, updated_at = ? WHERE id = 1').run(newCode, new Date().toISOString());
  res.json({ qr: await buildQrPayload(req) });
});
