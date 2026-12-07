function normalizePhone(input) {
  const cleaned = String(input ?? '').trim().replace(/[\s\-().]/g, '');

  if (/^09\d{9}$/.test(cleaned)) return '+63' + cleaned.slice(1); // 09171234567
  if (/^9\d{9}$/.test(cleaned)) return '+63' + cleaned;           // 9171234567
  if (/^639\d{9}$/.test(cleaned)) return '+' + cleaned;           // 639171234567
  if (/^\+630\d{10}$/.test(cleaned)) return '+63' + cleaned.slice(4); // +6309171234567 (stray 0)
  if (/^\+\d{8,15}$/.test(cleaned)) return cleaned;               // numbers from other countries
  return null;
}

module.exports = { normalizePhone };