// Small helpers for forms: inline errors and the "Processing..." button state.
(function () {
  function clearErrors(form) {
    form.querySelectorAll('.error').forEach((el) => { el.textContent = ''; });
    form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    const banner = form.querySelector('.banner');
    if (banner) banner.textContent = '';
  }

  // fields = { inputName: 'message' } -> shows each message under its input
  function showFieldErrors(form, fields) {
    let first = null;
    for (const [name, message] of Object.entries(fields || {})) {
      const input = form.elements[name];
      const error = form.querySelector('#err-' + name);
      if (error) error.textContent = message;
      if (input) { input.setAttribute('aria-invalid', 'true'); first = first || input; }
    }
    if (first) first.focus();
    return Boolean(first);
  }

  function showBanner(form, message) {
    const banner = form.querySelector('.banner');
    if (banner) banner.textContent = message;
  }

  // Double-submit protection: disabled + loading text while a request runs
  function setBusy(button, busy, busyText) {
    if (busy) {
      button.dataset.label = button.textContent;
      button.textContent = busyText || 'Processing...';
      button.disabled = true;
    } else {
      button.textContent = button.dataset.label || button.textContent;
      button.disabled = false;
    }
  }

  // "100.50" -> { centavos: 10050 } or { error: '...' }. String math only, never floats.
  function parseAmount(text) {
    const t = String(text).trim().replace(/,/g, '');
    if (t == '') return { error: 'Enter an amount.'};
    if (t.startsWith('-')) return { error: 'Enter a valid amount (Numbers only, up to 2 decimals).' };
    const [whole, fraction = ''] = t.split('.');
    const centavos = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (centavos <=0 ) return { error: 'Amount must be greater then zero'};
    return { centavos };
  }

  window.Ui = { clearErrors, showFieldErrors, showBanner, setBusy, parseAmount };
})();
