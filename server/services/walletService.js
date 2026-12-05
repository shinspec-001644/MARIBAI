const db = require('../db/connection');
const AppError = require('../utils/AppError');
const { formatPesos } = require('../utils/money');

function getWalletRow(userId) {
  const wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
  if (!wallet) throw new AppError('Wallet not found.', 404);
  return wallet;
}

// "Today" uses Philippine time (UTC+8). Timestamps are stored in UTC.
function getTodayOutgoing(walletId) {
  return db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS used FROM transactions
       WHERE wallet_id = ? AND type IN ('send', 'cash_out') AND status != 'failed'
         AND date(created_at, '+8 hours') = date('now', '+8 hours')`
    )
    .get(walletId).used;
}

function getWallet(userId) {
  const w = getWalletRow(userId);
  const used = getTodayOutgoing(w.id);
  return {
    walletNumber: w.wallet_number,
    balance: w.balance,
    perTxnLimit: w.per_txn_limit,
    dailyLimit: w.daily_limit,
    dailyUsed: used,
    dailyRemaining: Math.max(0, w.daily_limit - used),
  };
}

function assertPerTxnLimit(wallet, amount) {
  if (amount > wallet.per_txn_limit) {
    throw AppError.field('amount', `Maximum per transaction is ${formatPesos(wallet.per_txn_limit)}.`);
  }
}

function assertDailyLimit(wallet, amount) {
  const remaining = Math.max(0, wallet.daily_limit - getTodayOutgoing(wallet.id));
  if (amount > remaining) {
    throw AppError.field('amount', `Daily limit reached. You can still send or cash out ${formatPesos(remaining)} today.`);
  }
}

module.exports = { getWalletRow, getWallet, assertPerTxnLimit, assertDailyLimit };
