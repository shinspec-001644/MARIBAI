-- E-Wallet schema (SQLite)
-- All money values are INTEGERS in centavos: PHP 100.50 = 10050

PRAGMA foreign_keys = ON;

-- ---------- USERS ----------
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  full_name     TEXT NOT NULL,
  display_name  TEXT,
  contact       TEXT UNIQUE,                 -- mobile number or handle, e.g. @juan
  password_hash TEXT NOT NULL,               -- bcrypt hash, never plain text
  pin_hash      TEXT,                        -- bcrypt hash of the 4-6 digit PIN
  status        TEXT NOT NULL DEFAULT 'unverified'
                CHECK (status IN ('unverified', 'verified')),
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ---------- WALLETS (one per user) ----------
CREATE TABLE IF NOT EXISTS wallets (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL UNIQUE REFERENCES users(id),
  wallet_number  TEXT NOT NULL UNIQUE,       -- public ID, e.g. EW-20481937
  balance        INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  per_txn_limit  INTEGER NOT NULL DEFAULT 5000000,   -- PHP 50,000
  daily_limit    INTEGER NOT NULL DEFAULT 10000000   -- PHP 100,000
);

-- ---------- TRANSACTIONS (immutable ledger) ----------
CREATE TABLE IF NOT EXISTS transactions (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_id           TEXT NOT NULL UNIQUE,       -- e.g. TXN-20261204-00042
  wallet_id              INTEGER NOT NULL REFERENCES wallets(id),
  type                   TEXT NOT NULL
                         CHECK (type IN ('cash_in', 'send', 'receive', 'cash_out')),
  counterparty_wallet_id INTEGER REFERENCES wallets(id),
  amount                 INTEGER NOT NULL CHECK (amount > 0),
  fee                    INTEGER NOT NULL DEFAULT 0 CHECK (fee >= 0),
  status                 TEXT NOT NULL
                         CHECK (status IN ('completed', 'pending', 'failed')),
  channel                TEXT,                       -- e.g. BDO Bank, 7-Eleven
  created_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Speeds up history, filtering, and daily-limit checks
CREATE INDEX IF NOT EXISTS idx_txn_wallet_date
  ON transactions (wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_txn_wallet_type_status
  ON transactions (wallet_id, type, status);

-- Ledger protection: block edits and deletes on transaction rows
CREATE TRIGGER IF NOT EXISTS transactions_no_update
BEFORE UPDATE ON transactions
BEGIN
  SELECT RAISE(ABORT, 'Transactions are immutable. Add a reversal entry instead.');
END;

CREATE TRIGGER IF NOT EXISTS transactions_no_delete
BEFORE DELETE ON transactions
BEGIN
  SELECT RAISE(ABORT, 'Transactions cannot be deleted.');
END;
