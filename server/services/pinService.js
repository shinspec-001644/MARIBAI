const bcrypt = require('bcryptjs');
const db = require('../db/connection');
const AppError = require('../utils/AppError');

// Call this before any action that moves money out of the wallet
function verifyPin(userId, pin) {
  if (!pin || !/^\d{4,6}$/.test(String(pin))) {
    throw AppError.field('pin', 'Enter your 4 to 6 digit PIN.');
  }
  const user = db.prepare('SELECT pin_hash FROM users WHERE id = ?').get(userId);
  if (!user || !bcrypt.compareSync(String(pin), user.pin_hash)) {
    throw AppError.field('pin', 'Incorrect PIN.', 403);
  }
}

module.exports = { verifyPin };
