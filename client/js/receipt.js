Api.requireLogin();

const $ = (id) => document.getElementById(id);
const reference = new URLSearchParams(window.location.search).get('ref');
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function addRow(label, value, isTotal) {
    const row = document.createElement('div');
    row.className = 'breakdown-row' + (isTotal ? ' total' : '');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.className = 'money';
    dd.textContent = value;
    row.append(dt, dd);
    $('r-rows').append(row);
}

function showError(message) {
    $('loading').hidden = true;
    $('error').textContent = message;
    $('error').hidden = false;
}

function noteFor(r) {
    if (r.status === 'failed') return 'This attempt did not go through. No money was moved.';
    if (r.status === 'pending') return 'This is being processed. It usually takes 1 to 3 business days.';
    if (r.type === 'cash_in' && r.fee > 0) return 'The fee is charged by your funding source, not taken from your wallet.';
    return '';
}

function render(r) {
    const netText = r.status === 'failed' ? Api.formatPesos(0) : Format.formatSigned(r);

    $('r-type').textContent = Format.TYPE_LABELS[r.type];
    $('r-amount').textContent = r.status === 'failed' ? Api.formatPesos(r.amount) : netText;
    $('r-status').textContent = capitalize(r.status);
    $('r-status').className = 'badge badge-' + r.status;
    $('r-note').textContent = noteFor(r);

    addRow('Reference ID', r.referenceId);
    addRow('Date and time', Format.formatDateTime(r.createdAt));
    if (r.counterparty) {
        addRow(r.type === 'send' ? 'To' : 'From', `${r.counterparty.name} (${r.counterparty.walletNumber})`);
    }
    if (r.channelLabel) addRow('Channel', r.channelLabel);
    addRow('Amount', Api.formatPesos(r.amount));
    addRow('Fee', r.fee === 0 ? 'Free' : Api.formatPesos(r.fee));
    addRow('Net amount', netText, true);

    $('loading').hidden = true;
    $('content').hidden = false;
}

async function load() {
    if (!reference) {
        showError('No receipt selected. Open a transaction from your history.');
        return;
    }
    try {
        const data = await Api.request('/transactions/' + encodeURIComponent(reference));
        render(data.receipt);
    } catch (err) {
        showError(err.status === 404 ? 'We could not find that receipt.' : err.message);
    }
}

$('print').addEventListener('click', () => window.print());
load();
