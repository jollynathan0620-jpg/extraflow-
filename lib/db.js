// Base de données SQLite embarquée (node:sqlite, zéro dépendance)
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = process.env.DATA_DIR || path.join(import.meta.dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, process.env.DB_FILE || 'extraflow.db'));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  siret TEXT DEFAULT '',
  address TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  iban TEXT DEFAULT '',
  bic TEXT DEFAULT '',
  brand_color TEXT DEFAULT '#0F766E',
  sector TEXT DEFAULT 'btp',
  sms_sender TEXT DEFAULT '',
  deposit_threshold INTEGER DEFAULT 150000,   -- centimes TTC : en dessous => paiement 100 %
  deposit_pct INTEGER DEFAULT 30,             -- % d'acompte au-dessus du seuil
  card_cap INTEGER DEFAULT 180000,            -- plafond carte (centimes) pour éviter les refus CB
  field_can_send INTEGER DEFAULT 0,           -- 0 = mode "2 temps" (le bureau valide le prix)
  remind_after_min INTEGER DEFAULT 120,
  webhook_url TEXT DEFAULT '',
  stripe_account_id TEXT DEFAULT '',
  plan TEXT DEFAULT 'trial',
  is_demo INTEGER DEFAULT 0,
  seq INTEGER DEFAULT 0,
  terms_accepted_at TEXT DEFAULT '',
  terms_version TEXT DEFAULT '',
  mediator TEXT DEFAULT '',
  insurance TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT DEFAULT '',
  pass_hash TEXT,
  role TEXT NOT NULL DEFAULT 'owner',         -- owner | field
  field_token TEXT UNIQUE,
  active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT DEFAULT '',
  kind TEXT DEFAULT 'b2c',                    -- b2c | b2b
  project TEXT DEFAULT '',
  base_quote_ref TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS catalog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  unit TEXT DEFAULT 'u',
  unit_price INTEGER NOT NULL,                -- centimes HT
  keywords TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS avenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  created_by INTEGER REFERENCES users(id),
  number TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  transcript TEXT DEFAULT '',
  lines_json TEXT DEFAULT '[]',
  vat_rate REAL DEFAULT 20,
  total_ht INTEGER DEFAULT 0,
  total_ttc INTEGER DEFAULT 0,
  delay_days INTEGER DEFAULT 0,
  photo TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',       -- draft | to_validate | sent | viewed | signed | paid | refused | expired | cancelled
  token TEXT UNIQUE NOT NULL,
  doc_hash TEXT DEFAULT '',
  proof_hash TEXT DEFAULT '',
  otp_hash TEXT DEFAULT '',
  otp_expires INTEGER DEFAULT 0,
  otp_attempts INTEGER DEFAULT 0,
  otp_verified_at TEXT DEFAULT '',
  signer_name TEXT DEFAULT '',
  signature_png TEXT DEFAULT '',
  sign_ip TEXT DEFAULT '',
  sign_ua TEXT DEFAULT '',
  b2c_waiver INTEGER DEFAULT 0,
  contract_mode TEXT DEFAULT 'distance',      -- distance | off_premises | urgent
  pay_unlock_at INTEGER DEFAULT 0,
  pay_link_sent INTEGER DEFAULT 0,
  ai_assisted INTEGER DEFAULT 0,
  refuse_reason TEXT DEFAULT '',
  deposit_amount INTEGER DEFAULT 0,
  paid_amount INTEGER DEFAULT 0,
  platform_fee INTEGER DEFAULT 0,
  payment_status TEXT DEFAULT 'none',         -- none | transfer_pending | paid
  payment_method TEXT DEFAULT '',
  payment_ref TEXT DEFAULT '',
  invoiced_at TEXT DEFAULT '',
  reminders_sent INTEGER DEFAULT 0,
  last_reminder_at INTEGER DEFAULT 0,
  sent_at INTEGER DEFAULT 0,
  viewed_at INTEGER DEFAULT 0,
  signed_at TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  avenant_id INTEGER NOT NULL REFERENCES avenants(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  detail TEXT DEFAULT '',
  ip TEXT DEFAULT '',
  at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sms_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER,
  to_phone TEXT,
  body TEXT,
  kind TEXT,
  provider TEXT,
  status TEXT,
  at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS idx_av_company ON avenants(company_id, status);
CREATE INDEX IF NOT EXISTS idx_ev_av ON events(avenant_id);
`);

// Migrations sûres pour les bases existantes
function addCol(table, col, def) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
addCol('companies', 'terms_accepted_at', "TEXT DEFAULT ''");
addCol('companies', 'terms_version', "TEXT DEFAULT ''");
addCol('companies', 'mediator', "TEXT DEFAULT ''");
addCol('companies', 'insurance', "TEXT DEFAULT ''");
addCol('companies', 'legal_form', "TEXT DEFAULT ''");
addCol('companies', 'vat_exempt', 'INTEGER DEFAULT 0');
addCol('catalog', 'ref', "TEXT DEFAULT ''");
addCol('avenants', 'contract_mode', "TEXT DEFAULT 'distance'");
addCol('avenants', 'pay_unlock_at', 'INTEGER DEFAULT 0');
addCol('avenants', 'pay_link_sent', 'INTEGER DEFAULT 0');
addCol('avenants', 'ai_assisted', 'INTEGER DEFAULT 0');
addCol('avenants', 'doc_type', "TEXT DEFAULT 'avenant'");

export const one = (sql, ...p) => db.prepare(sql).get(...p);
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);

export function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
