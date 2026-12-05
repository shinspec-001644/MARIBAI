// Display helpers shared by the dashboard, history and receipt pages.
// Text is always inserted with textContent, never innerHTML, so user data cannot inject HTML.
(function () {
  const TYPE_LABELS = { cash_in: 'Cash In', send: 'Send', receive: 'Receive', cash_out: 'Cash Out' };
  const TYPE_GLYPHS = { cash_in: '+', send: '\u2197', receive: '\u2199', cash_out: '\u2212' };

  const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function formatDateTime(iso) {
    return new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
  }

  // +\u20b11,000.00 for money in, -\u20b1200.00 for money out. Failed attempts show no sign.
  function formatSigned(tx) {
    if (tx.status === 'failed') return Api.formatPesos(tx.amount);
    const sign = tx.netAmount > 0 ? '+' : '-';
    return sign + Api.formatPesos(Math.abs(tx.netAmount));
  }

  function describe(tx) {
    if (tx.type === 'send') return 'To ' + (tx.counterparty ? tx.counterparty.name : 'recipient');
    if (tx.type === 'receive') return 'From ' + (tx.counterparty ? tx.counterparty.name : 'sender');
    return tx.channelLabel || tx.channel || '';
  }

  function initials(name) {
    return (name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // One row of the activity list. Clicking it opens the receipt.
  function createTransactionRow(tx) {
    const li = el('li');
    const link = el('a', 'txn');
    link.href = '/receipt.html?ref=' + encodeURIComponent(tx.referenceId);

    const amountText = formatSigned(tx);
    link.setAttribute('aria-label', `${TYPE_LABELS[tx.type]}, ${describe(tx)}, ${amountText}, ${tx.status}`);

    const icon = el('span', 'txn-icon', TYPE_GLYPHS[tx.type]);
    icon.setAttribute('aria-hidden', 'true');

    const main = el('span', 'txn-main');
    main.append(el('span', 'txn-title', TYPE_LABELS[tx.type]), el('span', 'txn-sub', `${describe(tx)} \u00b7 ${formatDateTime(tx.createdAt)}`));

    const side = el('span', 'txn-side');
    const amountClass = tx.status === 'failed' ? 'neutral' : tx.netAmount > 0 ? 'in' : 'out';
    side.append(el('span', `amount money ${amountClass}`, amountText), el('span', `status status-${tx.status}`, capitalize(tx.status)));

    link.append(icon, main, side);
    li.append(link);
    return li;
  }

  window.Format = { TYPE_LABELS, formatDateTime, formatSigned, describe, initials, createTransactionRow };
})();
