// Reusable flow: enter details -> review dialog -> (PIN) -> confirm -> success.
// Each page sets its options with data-* attributes on <main data-flow ...>.
(function () {
  const root = document.querySelector('[data-flow]');
  if (!root) return;
  Api.requireLogin();

  const cfg = {
    type: root.dataset.type,
    submitPath: root.dataset.submit,
    needsPin: root.dataset.pin === 'true',
    checkBalance: root.dataset.checkBalance === 'true',
    amountLabel: root.dataset.amountLabel || 'Amount',
    totalLabel: root.dataset.totalLabel || 'Total',
    successTitle: root.dataset.successTitle || 'Done',
  };

  const formCard = document.getElementById('form-card');
  const form = document.getElementById('flow-form');
  const reviewButton = form.querySelector('button[type="submit"]');
  let wallet = null;
  let pendingBody = null;

  // Text is always set with textContent so nothing typed by a user can inject HTML
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------- balance line ----------
  const availableEl = document.getElementById('available');
  if (availableEl) {
    Api.request('/wallet')
      .then((data) => {
        wallet = data.wallet;
        availableEl.textContent = 'Available balance: ' + Api.formatPesos(wallet.balance);
      })
      .catch(() => { availableEl.textContent = 'Could not load your balance right now.'; });
  }

  // ---------- review dialog (built once, static markup only) ----------
  const dialog = document.createElement('dialog');
  dialog.className = 'review';
  dialog.setAttribute('aria-labelledby', 'review-title');
  dialog.innerHTML = `
    <form id="review-form" novalidate>
      <h2 id="review-title">Review and confirm</h2>
      <dl class="breakdown" id="review-rows"></dl>
      <div class="field" id="pin-field" hidden>
        <label for="pin">Transaction PIN</label>
        <input id="pin" name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-describedby="err-pin">
        <p class="error" id="err-pin" role="alert"></p>
      </div>
      <p class="banner" role="alert"></p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-light" id="review-edit">Edit</button>
        <button type="submit" class="btn" id="review-confirm">Confirm</button>
      </div>
    </form>`;
  root.append(dialog);

  const reviewForm = dialog.querySelector('#review-form');
  const rows = dialog.querySelector('#review-rows');
  const editButton = dialog.querySelector('#review-edit');
  const confirmButton = dialog.querySelector('#review-confirm');
  dialog.querySelector('#pin-field').hidden = !cfg.needsPin;

  function addRow(label, value, isTotal) {
    const row = el('div', 'breakdown-row' + (isTotal ? ' total' : ''));
    row.append(el('dt', '', label), el('dd', 'money', value));
    rows.append(row);
  }

  function openReview(quote, body) {
    pendingBody = body;
    rows.replaceChildren();
    if (quote.recipient) addRow('To', `${quote.recipient.name} (${quote.recipient.walletNumber})`);
    addRow(cfg.amountLabel, Api.formatPesos(quote.amount));
    addRow('Fee', quote.fee === 0 ? 'Free' : Api.formatPesos(quote.fee));
    if (quote.channelLabel) addRow('Via', quote.channelLabel);
    addRow('Estimated status', capitalize(quote.status));
    addRow(cfg.totalLabel, Api.formatPesos(quote.total), true);

    reviewForm.reset();
    Ui.clearErrors(reviewForm);
    dialog.showModal();
    (cfg.needsPin ? reviewForm.elements.pin : confirmButton).focus();
  }

  editButton.addEventListener('click', () => dialog.close());
  // Block Esc / closing while a payment is processing
  dialog.addEventListener('cancel', (event) => { if (confirmButton.disabled) event.preventDefault(); });

  // ---------- step 1: details -> quote -> review ----------
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (reviewButton.disabled) return;
    Ui.clearErrors(form);

    const body = Object.fromEntries(new FormData(form));
    const errors = {};
    const amount = Ui.parseAmount(body.amount || '');
    if (amount.error) errors.amount = amount.error;
    if (form.elements.channel && !body.channel) errors.channel = 'Choose a channel.';
    if (form.elements.recipient && !(body.recipient || '').trim()) errors.recipient = 'Enter a wallet ID, email, or mobile number.';
    if (Ui.showFieldErrors(form, errors)) return;

    Ui.setBusy(reviewButton, true, 'Checking...');
    try {
      const { quote } = await Api.request('/transactions/quote', { method: 'POST', body: { type: cfg.type, ...body } });
      if (cfg.checkBalance && wallet && quote.total > wallet.balance) {
        Ui.showFieldErrors(form, {
          amount: `Insufficient balance. You need ${Api.formatPesos(quote.total)} including the fee.`,
        });
      } else {
        openReview(quote, body);
      }
    } catch (err) {
      if (!Ui.showFieldErrors(form, err.fields)) Ui.showBanner(form, err.message);
    } finally {
      Ui.setBusy(reviewButton, false);
    }
  });

  // ---------- step 2: confirm ----------
  reviewForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (confirmButton.disabled) return; // double-submit protection
    Ui.clearErrors(reviewForm);

    const body = { ...pendingBody };
    if (cfg.needsPin) {
      const pin = reviewForm.elements.pin.value;
      if (!/^\d{4,6}$/.test(pin)) {
        Ui.showFieldErrors(reviewForm, { pin: 'Enter your 4 to 6 digit PIN.' });
        return;
      }
      body.pin = pin;
    }

    Ui.setBusy(confirmButton, true, 'Processing...');
    editButton.disabled = true;
    try {
      const data = await Api.request(cfg.submitPath, { method: 'POST', body });
      dialog.close();
      showSuccess(data.receipt);
    } catch (err) {
      if (err.fields && err.fields.pin) {
        Ui.showFieldErrors(reviewForm, { pin: err.fields.pin });
        reviewForm.elements.pin.value = '';
      } else if (err.fields) {
        dialog.close(); // e.g. limit reached or insufficient balance: fix it on the form
        Ui.showFieldErrors(form, err.fields);
      } else {
        Ui.showBanner(reviewForm, err.message);
      }
      Ui.setBusy(confirmButton, false);
      editButton.disabled = false;
    }
  });

  // ---------- step 3: success ----------
  function showSuccess(receipt) {
    formCard.hidden = true;
    const card = el('section', 'card success');

    const icon = el('div', 'success-icon', '\u2713');
    icon.setAttribute('aria-hidden', 'true');
    const title = el('h1', '', cfg.successTitle);
    title.tabIndex = -1;
    const note = el('p', 'sub', receipt.status === 'pending'
      ? 'Your request is being processed. This usually takes 1 to 3 business days.'
      : 'Your wallet has been updated.');

    const list = el('dl', 'breakdown');
    const add = (label, value) => {
      const row = el('div', 'breakdown-row');
      row.append(el('dt', '', label), el('dd', 'money', value));
      list.append(row);
    };
    if (receipt.counterparty) add('To', receipt.counterparty.name);
    add('Amount', Api.formatPesos(receipt.amount));
    add('Fee', receipt.fee === 0 ? 'Free' : Api.formatPesos(receipt.fee));
    add('Status', capitalize(receipt.status));
    add('Reference', receipt.referenceId);
    add('Date', Format.formatDateTime(receipt.createdAt));

    const receiptLink = el('a', 'btn btn-light btn-link', 'View receipt');
    receiptLink.href = '/receipt.html?ref=' + encodeURIComponent(receipt.referenceId);
    const done = el('a', 'btn btn-link', 'Back to dashboard');
    done.href = '/dashboard.html';
    const actions = el('div', 'stack');
    actions.append(done, receiptLink);

    card.append(icon, title, note, list, actions);
    root.append(card);
    title.focus();
  }
})();
