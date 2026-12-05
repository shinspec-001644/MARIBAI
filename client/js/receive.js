Api.requireLogin();

const $ = (id) => document.getElementById(id);
let user = null;
let debounce = null;

// 25050 -> "250.50" using whole-number math (no floating point)
const toPesoText = (centavos) => `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;

function buildLink(amountCentavos) {
  const url = new URL('/send.html', window.location.origin);
  url.searchParams.set('to', user.wallet.walletNumber);
  if (amountCentavos) url.searchParams.set('amount', toPesoText(amountCentavos));
  return url.toString();
}

function drawQr(text) {
  const box = $('qr');
  box.replaceChildren();
  if (typeof QRCode === 'undefined') { // library blocked or offline: the card still works
    $('qr-fallback').hidden = false;
    box.hidden = true;
    return;
  }
  $('qr-fallback').hidden = true;
  box.hidden = false;
  new QRCode(box, { text, width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M });
}

// Rebuilds the request card from the optional amount field
function refresh() {
  const raw = $('req-amount').value.trim();
  const error = $('err-req-amount');
  error.textContent = '';
  $('req-amount').removeAttribute('aria-invalid');

  let centavos = 0;
  if (raw !== '') {
    const parsed = Ui.parseAmount(raw);
    if (parsed.error) {
      error.textContent = parsed.error;
      $('req-amount').setAttribute('aria-invalid', 'true');
      return; // keep the last good card on screen
    }
    centavos = parsed.centavos;
  }

  const link = buildLink(centavos);
  $('r-link').value = link;
  $('r-amount-row').hidden = centavos === 0;
  if (centavos) $('r-amount').textContent = Api.formatPesos(centavos);
  $('copy-status').textContent = '';
  drawQr(link);
}

async function copyLink() {
  const field = $('r-link');
  try {
    await navigator.clipboard.writeText(field.value);
    $('copy-status').textContent = 'Link copied.';
  } catch {
    field.select(); // clipboard blocked: select it so the user can press Ctrl+C
    $('copy-status').textContent = 'Press Ctrl+C to copy the selected link.';
  }
}

async function load() {
  try {
    user = (await Api.request('/auth/me')).user;
  } catch (err) {
    $('load-error').textContent = err.message;
    $('load-error').hidden = false;
    return;
  }

  $('r-name').textContent = user.displayName;
  $('r-wallet').textContent = user.wallet.walletNumber;
  if (user.contact) {
    $('r-handle').textContent = user.contact;
    $('r-handle-row').hidden = false;
  }
  $('request-card').hidden = false;
  refresh();
}

$('req-amount').addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = setTimeout(refresh, 250); // wait until the user pauses typing
});
$('copy-link').addEventListener('click', copyLink);
$('r-link').addEventListener('focus', (event) => event.target.select());

if (navigator.share) {
  $('share').hidden = false;
  $('share').addEventListener('click', () => {
    navigator.share({ title: 'Pay me on MARIBAI', text: `Send money to ${user.displayName}`, url: $('r-link').value }).catch(() => {});
  });
}

load();
