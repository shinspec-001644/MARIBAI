Api.requireLogin();

const $ = (id) => document.getElementById(id);

document.getElementById('logout').addEventListener('click', () => {
  Api.clearToken();
  window.location.replace('/login.html');
});
$('retry').addEventListener('click', load);

function render(user, transactions) {
  $('avatar').textContent = Format.initials(user.displayName);
  $('greeting').textContent = 'Hello, ' + user.displayName;
  $('status').textContent = user.status === 'verified' ? 'Verified' : 'Unverified';
  $('status').className = 'badge badge-' + user.status;
  $('balance').textContent = Api.formatPesos(user.wallet.balance);
  $('wallet-id').textContent = user.wallet.walletNumber;

  const list = $('recent');
  list.replaceChildren(...transactions.map(Format.createTransactionRow));
  list.hidden = transactions.length === 0;
  $('empty').hidden = transactions.length > 0;
  $('activity-loading').hidden = true;
}

async function load() {
  $('load-error').hidden = true;
  $('activity-loading').hidden = false;
  try {
    // Both requests run at the same time
    const [me, history] = await Promise.all([
      Api.request('/auth/me'),
      Api.request('/transactions?limit=5'),
    ]);
    render(me.user, history.transactions);
  } catch (err) {
    $('activity-loading').hidden = true;
    $('load-error-msg').textContent = err.message;
    $('load-error').hidden = false;
  }
}

load();
