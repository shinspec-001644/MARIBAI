Api.requireLogin();

const $ = (id) => document.getElementById(id);
const form = $('profile-form');
const saveButton = form.querySelector('button[type="submit"]');

function renderUser(user) {
    $('avatar').textContent = Format.initials(user.displayName);
    $('account-title').textContent = user.displayName;
    $('status').textContent = user.status === 'verified' ? 'Verified' : 'Unverified';
    $('status').className = 'badge badge-' + user.status;
    $('p-email').textContent = user.email;
    $('p-wallet').textContent = user.wallet.walletNumber;
    $('verify-box').hidden = user.status === 'verified';
}

function renderLimits(wallet) {
    $('l-per').textContent = Api.formatPesos(wallet.perTxnLimit);
    $('l-daily').textContent = Api.formatPesos(wallet.dailyLimit);
    $('l-used').textContent = Api.formatPesos(wallet.dailyUsed);
    $('l-left').textContent = Api.formatPesos(wallet.dailyRemaining);
}

async function load() {
    $('load-error').hidden = true;
    $('loading').hidden = false;
  try {
    const [me, wallet] = await Promise.all([Api.request('/auth/me'), Api.request('/wallet')]);
    renderUser(me.user);
    renderLimits(wallet.wallet);
    form.elements.displayName.value = me.user.displayName;
    form.elements.contact.value = me.user.contact || '';
    $('content').hidden = false;
  } catch (err) {
    $('load-error-msg').textContent = err.message;
    $('load-error').hidden = false;
  } finally {
    $('loading').hidden = true;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saveButton.disabled) return;
  Ui.clearErrors(form);
  $('saved').textContent = '';

  const displayName = form.elements.displayName.value.trim().replace(/\s+/g, ' ');
  const contact = form.elements.contact.value.trim();
  const errors = {};
  if (displayName.length < 2 || displayName.length > 40) errors.displayName = 'Display name must be 2 to 40 characters.';
  if (contact && !/^\+?[\d\s().-]{7,20}$/.test(contact)) errors.contact = 'Enter a valid mobile number, like 0917 123 4567.';
  if (Ui.showFieldErrors(form, errors)) return;

  Ui.setBusy(saveButton, true, 'Saving...');
  try {
    const data = await Api.request('/auth/profile', { method: 'PATCH', body: { displayName, contact } });
    renderUser(data.user);
    form.elements.displayName.value = data.user.displayName;
    form.elements.contact.value = data.user.contact || '';
    $('saved').textContent = 'Your changes were saved.';
  } catch (err) {
    if (!Ui.showFieldErrors(form, err.fields)) Ui.showBanner(form, err.message);
  } finally {
    Ui.setBusy(saveButton, false);
  }
});

$('verify').addEventListener('click', async () => {
  const button = $('verify');
  if (button.disabled) return;
  $('verify-error').textContent = '';
  Ui.setBusy(button, true, 'Verifying...');
  try {
    const data = await Api.request('/auth/verify', { method: 'POST' });
    renderUser(data.user);
  } catch (err) {
    $('verify-error').textContent = err.message;
    Ui.setBusy(button, false);
  }
});

$('logout').addEventListener('click', () => {
  Api.clearToken();
  window.location.replace('/login.html');
});
$('retry').addEventListener('click', load);

load();
