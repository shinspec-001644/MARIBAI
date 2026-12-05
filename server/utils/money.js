const AppError = require('./AppError');

// "100.50" -> 10050 (centavos). Uses string math only, never floats.
function parsePesos(input, field = 'amount') {
  const text = String(input ?? '').trim().replace(/,/g, '');

  if (text === '') throw AppError.field(field, 'Enter an amount.');
  if (text.startsWith('-')) throw AppError.field(field, 'Amount cannot be negative.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw AppError.field(field, 'Enter a valid amount (numbers only, up to 2 decimals).');
  }

  const [whole, fraction = ''] = text.split('.');
  const centavos = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));

  if (!Number.isSafeInteger(centavos)) throw AppError.field(field, 'That amount is too large.');
  if (centavos <= 0) throw AppError.field(field, 'Amount must be greater than zero.');
  return centavos;
}

// 10050 -> "₱100.50" (for messages only)
function formatPesos(centavos) {
  const whole = Math.floor(centavos / 100).toLocaleString('en-PH');
  const fraction = String(centavos % 100).padStart(2, '0');
  return `₱${whole}.${fraction}`;
}

module.exports = { parsePesos, formatPesos };
