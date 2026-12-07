const crypto = require('crypto');
const db = require('../db/connection');
const AppError = require('../utils/AppError');
const { parsePesos, formatPesos } = require('../utils/money');
const { CHANNELS, SEND_FEE, quote } = require('./feeService');
const { getWalletRow, getWallet, assertPerTxnLimit, assertDailyLimit } = require('./walletService');
const { verifyPin } = require('./pinService');
const { normalizePhone } = require('../utils/phone');

const TYPES = ['cash_in', 'send', 'receive', 'cash_out'];
const STATUSES = ['completed', 'pending', 'failed'];
const INCOMING = ['cash_in', 'receive'];

// TXN-20261204-A1B2C3 (date in Philippine time)
function newReference() {
  const day = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
  return `TXN-${day}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function insertTransaction(t) {
  db.prepare(
    `INSERT INTO transactions
       (reference_id, wallet_id, type, counterparty_wallet_id, amount, fee, status, channel)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(t.referenceId, t.walletId, t.type, t.counterpartyWalletId || null, t.amount, t.fee, t.status, t.channel || null);
}

// Insufficient balance: the money does not move, but we keep an audit record of the attempt
function insufficientError(message) {
  const err = AppError.field('amount', message);
  err.insufficient = true;
  return err;
}
function recordFailedAttempt(userId, t) {
  const wallet = getWalletRow(userId);
  insertTransaction({ referenceId: newReference(), walletId: wallet.id, status: 'failed', ...t });
}

// ---------- CASH IN ----------
function cashIn(userId, { amount, channel }) {
  const q = quote('cash_in', amount, channel);

  const run = db.transaction(() => {
    const wallet = getWalletRow(userId);
    assertPerTxnLimit(wallet, q.amount);

    const referenceId = newReference();
    db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ?').run(q.amount, wallet.id);
    insertTransaction({
      referenceId, walletId: wallet.id, type: 'cash_in',
      amount: q.amount, fee: q.fee, status: 'completed', channel: q.channel,
    });
    return referenceId;
  });

  const referenceId = run.immediate();
  return { receipt: getReceipt(userId, referenceId), wallet: getWallet(userId) };
}

// ---------- CASH OUT ----------
function cashOut(userId, { amount, channel, pin }) {
  const q = quote('cash_out', amount, channel);
  verifyPin(userId, pin);

  const run = db.transaction(() => {
    // Re-read the wallet INSIDE the transaction so the balance is always fresh
    const wallet = getWalletRow(userId);
    assertPerTxnLimit(wallet, q.amount);
    assertDailyLimit(wallet, q.amount);

    const insufficient = () =>
      insufficientError(`Insufficient balance. You need ${formatPesos(q.total)} (amount + ${formatPesos(q.fee)} fee).`);
    if (wallet.balance < q.total) throw insufficient();

    // "AND balance >= ?" makes this safe even if two requests arrive together
    const result = db
      .prepare('UPDATE wallets SET balance = balance - ? WHERE id = ? AND balance >= ?')
      .run(q.total, wallet.id, q.total);
    if (result.changes !== 1) throw insufficient();

    const referenceId = newReference();
    insertTransaction({
      referenceId, walletId: wallet.id, type: 'cash_out',
      amount: q.amount, fee: q.fee, status: q.status, channel: q.channel,
    });
    return referenceId;
  });

  let referenceId;
  try {
    referenceId = run.immediate();
  } catch (err) {
    if (err.insufficient) recordFailedAttempt(userId, { type: 'cash_out', amount: q.amount, fee: q.fee, channel: q.channel });
    throw err;
  }
  return { receipt: getReceipt(userId, referenceId), wallet: getWallet(userId) };
}

// ---------- SEND MONEY (peer to peer) ----------
// Finds a recipient by wallet ID, email, or mobile number
function findRecipient(senderUserId, input) {
  const q = String(input ?? '').trim();
  if (!q) throw AppError.field('recipient', 'Enter a wallet ID, email, or mobile number.');

  const row = db
    .prepare(
      `SELECT u.id AS user_id, u.full_name, u.display_name, u.status,
              w.id AS wallet_id, w.wallet_number
       FROM users u JOIN wallets w ON w.user_id = u.id
       WHERE w.wallet_number = ? OR lower(u.email) = lower(?) OR lower(u.contact) = lower(?)`
    )
    .get(q.toUpperCase(), q, normalizePhone(q) || q);

  if (!row) throw AppError.field('recipient', 'No account found. Check the wallet ID, email, or mobile number.', 404);
  if (row.user_id === senderUserId) throw AppError.field('recipient', 'You cannot send money to yourself.');
  return row;
}

// Only what the sender needs to confirm who they are paying (no email, no contact)
const publicRecipient = (r) => ({
  name: r.display_name || r.full_name,
  walletNumber: r.wallet_number,
  status: r.status,
});

function lookupRecipient(userId, q) {
  return { recipient: publicRecipient(findRecipient(userId, q)) };
}

// Review-step numbers for a transfer: recipient, amount, fee, total
function quoteSend(userId, { recipient, amount }) {
  const centavos = parsePesos(amount);
  const target = findRecipient(userId, recipient);
  return {
    type: 'send',
    amount: centavos,
    fee: SEND_FEE,
    total: centavos + SEND_FEE,
    status: 'completed',
    recipient: publicRecipient(target),
  };
}

function sendMoney(userId, { recipient, amount, pin }) {
  const centavos = parsePesos(amount);
  const target = findRecipient(userId, recipient);
  verifyPin(userId, pin);
  const total = centavos + SEND_FEE;

  // ONE database transaction: deduct, credit, and both ledger rows all happen, or none do
  const run = db.transaction(() => {
    const sender = getWalletRow(userId);
    assertPerTxnLimit(sender, centavos);
    assertDailyLimit(sender, centavos);

    const insufficient = () =>
      insufficientError(`Insufficient balance. You need ${formatPesos(total)} but have ${formatPesos(sender.balance)}.`);
    if (sender.balance < total) throw insufficient();

    const debit = db
      .prepare('UPDATE wallets SET balance = balance - ? WHERE id = ? AND balance >= ?')
      .run(total, sender.id, total);
    if (debit.changes !== 1) throw insufficient();

    db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ?').run(centavos, target.wallet_id);

    const base = newReference();
    const senderRef = `${base}-S`;
    insertTransaction({
      referenceId: senderRef, walletId: sender.id, type: 'send', counterpartyWalletId: target.wallet_id,
      amount: centavos, fee: SEND_FEE, status: 'completed',
    });
    insertTransaction({
      referenceId: `${base}-R`, walletId: target.wallet_id, type: 'receive', counterpartyWalletId: sender.id,
      amount: centavos, fee: 0, status: 'completed',
    });
    return senderRef;
  });

  let referenceId;
  try {
    referenceId = run.immediate();
  } catch (err) {
    if (err.insufficient) {
      recordFailedAttempt(userId, { type: 'send', amount: centavos, fee: SEND_FEE, counterpartyWalletId: target.wallet_id });
    }
    throw err;
  }
  return { receipt: getReceipt(userId, referenceId), wallet: getWallet(userId) };
}

// ---------- HISTORY & RECEIPTS ----------
const SELECT_TXN = `
  SELECT t.reference_id, t.type, t.amount, t.fee, t.status, t.channel, t.created_at,
         cu.full_name AS cp_name, cw.wallet_number AS cp_wallet
  FROM transactions t
  LEFT JOIN wallets cw ON cw.id = t.counterparty_wallet_id
  LEFT JOIN users cu ON cu.id = cw.user_id`;

function toApi(row) {
  const incoming = INCOMING.includes(row.type);
  const channelInfo = CHANNELS[row.type] && CHANNELS[row.type][row.channel];
  let netAmount = incoming ? row.amount : -(row.amount + row.fee);
  if (row.status === 'failed') netAmount = 0; // failed attempts never move money

  return {
    referenceId: row.reference_id,
    type: row.type,
    status: row.status,
    direction: incoming ? 'in' : 'out',
    amount: row.amount,
    fee: row.fee,
    netAmount, // real effect on the wallet: + money in, - (amount + fee) money out, 0 if failed
    counterparty: row.cp_name ? { name: row.cp_name, walletNumber: row.cp_wallet } : null,
    channel: row.channel,
    channelLabel: channelInfo ? channelInfo.label : null,
    createdAt: row.created_at.replace(' ', 'T') + 'Z', // ISO UTC; browser converts to local time
  };
}

function listTransactions(userId, query = {}) {
  const wallet = getWalletRow(userId);
  const where = ['t.wallet_id = ?'];
  const params = [wallet.id];

  if (query.type) {
    if (!TYPES.includes(query.type)) throw new AppError('Invalid type filter.', 400);
    where.push('t.type = ?'); params.push(query.type);
  }
  if (query.status) {
    if (!STATUSES.includes(query.status)) throw new AppError('Invalid status filter.', 400);
    where.push('t.status = ?'); params.push(query.status);
  }
  for (const [key, op] of [['from', '>='], ['to', '<=']]) {
    if (query[key]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(query[key])) throw new AppError(`Invalid "${key}" date. Use YYYY-MM-DD.`, 400);
      where.push(`date(t.created_at, '+8 hours') ${op} ?`); params.push(query[key]);
    }
  }
  if (query.q && String(query.q).trim()) {
    const like = `%${String(query.q).trim()}%`;
    where.push('(t.reference_id LIKE ? OR t.channel LIKE ? OR cu.full_name LIKE ? OR cw.wallet_number LIKE ?)');
    params.push(like, like, like, like);
  }

  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const offset = Math.max(parseInt(query.offset, 10) || 0, 0);
  const whereSql = where.join(' AND ');

  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM transactions t
              LEFT JOIN wallets cw ON cw.id = t.counterparty_wallet_id
              LEFT JOIN users cu ON cu.id = cw.user_id WHERE ${whereSql}`)
    .get(...params).n;
  const rows = db
    .prepare(`${SELECT_TXN} WHERE ${whereSql} ORDER BY t.created_at DESC, t.id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  return { transactions: rows.map(toApi), total, limit, offset };
}

// Only the owner of the wallet can open a receipt
function getReceipt(userId, referenceId) {
  const wallet = getWalletRow(userId);
  const row = db
    .prepare(`${SELECT_TXN} WHERE t.reference_id = ? AND t.wallet_id = ?`)
    .get(referenceId, wallet.id);
  if (!row) throw new AppError('Receipt not found.', 404);
  return toApi(row);
}

module.exports = {
  cashIn, cashOut, sendMoney, quoteSend, lookupRecipient, listTransactions, getReceipt,
};
