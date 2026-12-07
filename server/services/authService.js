const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../db/connection');
const AppError = require('../utils/AppError');
const { normalizePhone } = require('../utils/phone');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_RE = /^\d{4,6}$/;
const PHONE_MESSAGE = 'Enter a valid mobile number, like 0917 123 4567.';

function validateRegistration({ email, fullName, password, pin, contact }) {
  const errors = {};
  if (!fullName || fullName.trim().length < 2) errors.fullName = 'Full name is required.';
  if (!email || !EMAIL_RE.test(email.trim())) errors.email = 'Enter a valid email address.';
  if (!password || password.length < 8) errors.password = 'Password must be at least 8 characters.';
  if (!pin || !PIN_RE.test(pin)) errors.pin = 'PIN must be 4 to 6 digits.';
  if (contact && !normalizePhone(contact)) errors.contact = PHONE_MESSAGE;
  return errors;
}

function signToken(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: '2h' });
}

function generateWalletNumber() {
  return 'EW-' + crypto.randomInt(10000000, 100000000);
}

// Safe version of the user: never includes password_hash or pin_hash
function getProfile(userId) {
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.display_name, u.contact, u.status,
              w.wallet_number, w.balance
       FROM users u JOIN wallets w ON w.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId);
  if (!row) throw new AppError('User not found.', 404);
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    displayName: row.display_name,
    contact: row.contact,
    status: row.status,
    wallet: { walletNumber: row.wallet_number, balance: row.balance }, // balance in centavos
  };
}

function register(input) {
  const errors = validateRegistration(input);
  if (Object.keys(errors).length) {
    throw new AppError('Please fix the highlighted fields.', 400, errors);
  }

  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const contact = input.contact ? normalizePhone(input.contact) : null; // saved in one standard form

  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    throw new AppError('Please fix the highlighted fields.', 409, { email: 'Email is already registered.' });
  }
  if (contact && db.prepare('SELECT 1 FROM users WHERE contact = ?').get(contact)) {
    throw new AppError('Please fix the highlighted fields.', 409, { contact: 'This mobile number is already in use.' });
  }

  const passwordHash = bcrypt.hashSync(input.password, 10);
  const pinHash = bcrypt.hashSync(input.pin, 10);

  // User + wallet are created together or not at all
  const createAccount = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (email, full_name, display_name, contact, password_hash, pin_hash)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(email, fullName, fullName, contact, passwordHash, pinHash);
    const userId = Number(info.lastInsertRowid);

    // Retry in the unlikely case the random wallet number already exists
    for (let i = 0; i < 5; i++) {
      try {
        db.prepare('INSERT INTO wallets (user_id, wallet_number) VALUES (?, ?)').run(
          userId,
          generateWalletNumber()
        );
        return userId;
      } catch (err) {
        if (!String(err.message).includes('UNIQUE')) throw err;
      }
    }
    throw new AppError('Could not create wallet. Please try again.', 500);
  });

  const userId = createAccount();
  return { token: signToken(userId), user: getProfile(userId) };
}

function login({ email, password }) {
  // Same message for unknown email and wrong password (don't reveal which)
  const invalid = new AppError('Invalid email or password.', 401);
  if (!email || !password) throw invalid;

  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE email = ?')
    .get(email.trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) throw invalid;

  return { token: signToken(user.id), user: getProfile(user.id) };
}


// Edit display name and/or contact. Fields you don't send stay unchanged.
function updateProfile(userId, { displayName, contact }) {
  const errors = {};
  const updates = {};

  if (displayName !== undefined) {
    const name = String(displayName).trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 40) errors.displayName = 'Display name must be 2 to 40 characters.';
    else updates.display_name = name;
  }

  if (contact !== undefined) {
    const raw = String(contact || '').trim();
    const phone = raw === '' ? null : normalizePhone(raw);
    if (raw === '') {
      updates.contact = null; // empty = remove the number
    } else if (!phone) {
      errors.contact = PHONE_MESSAGE;
    } else if (db.prepare('SELECT 1 FROM users WHERE contact = ? AND id != ?').get(phone, userId)) {
      errors.contact = 'This mobile number is already in use.';
    } else {
      updates.contact = phone;
    }
  }

  if (Object.keys(errors).length) throw new AppError('Please fix the highlighted fields.', 400, errors);
  if (Object.keys(updates).length === 0) throw new AppError('Nothing to update.', 400);

  // Column names come from our own code above (never from the request), so this is safe
  const sets = Object.keys(updates).map((col) => `${col} = ?`).join(', ');
  db.prepare(`UPDATE users SET ${sets} WHERE id = ?`).run(...Object.values(updates), userId);
  return getProfile(userId);
}

// Simulated verification (a real app would check an ID document)
function verifyAccount(userId) {
  db.prepare("UPDATE users SET status = 'verified' WHERE id = ?").run(userId);
  return getProfile(userId);
}

module.exports = { register, login, getProfile, updateProfile, verifyAccount };
