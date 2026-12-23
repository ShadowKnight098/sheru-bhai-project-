export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  roll_number: string | null;
  unique_code: string | null;
  oauth_provider: string;
  needs_roll_number: boolean;
}

export interface StickerHistoryItem {
  id: string;
  qr_code: string;
  sticker_number: number;
  created_at: string;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  roll_number: string | null;
  unique_code: string | null;
  stickers: number;
  last_scanned_at: string | null;
  created_at: string;
}

export interface AdminOverview {
  qr: {
    code: string;
    claim_url: string;
    qr_data_url: string;
  };
  max_stickers: number;
  stats: {
    total_stickers: number;
    users_with_stickers: number;
    completed_cards: number;
  };
  users: AdminUserRow[];
}
