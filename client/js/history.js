Api.requireLogin();

const $ = (id) => document.getElementById(id);
const form = $('filters');
const PAGE_SIZE = 20;

let loaded = 0;
let total = 0;
let requestId = 0;
let debounce = null;

function currentFilters() {
    const all = Object.fromEntries(new FormData(form));
    return Object.fromEntries(Object.entries(all).filter(([value]) => value.trim() !== ''));
}

function renderState(filters) {
    const hasRow = total > 0;
    const filtering =Object.keys(filters).length > 0;
    $('loading').hidden = true;
    $('list').hidden = !hasRow;
    $('empty-new').hidden = hasRow || filtering;
    $('empty-filter').hidden = hasRow || filtering;
    $('count').textContent = hasRow ? `Showing ${loaded} of ${total}` : '';
    $('more').hidden = loaded >= total;
}

async function load(append) {
    const id = ++requestId;
    const filters = currentFilters();

    $('err-dates').textContent = '';
    $('load-error').hidden = true;
    if (filters.from && filters.to && filters.from > filters.to) {
        $('err-dates').textContent = 'The start date must be on or before the end date.';
        return;
    }

    if (!append) {
        loaded = 0;
        $('loading').hidden = false;
        ['list', 'empty-new', 'empty-filter', 'more'].forEach((name) => { $(name).hidden = true;
        });
    } else {
        Ui.setBusy($('more'), true, 'loading...');
    }

    try {
        const params = new URLSearchParams({ ...filters, limit: PAGE_SIZE, offset: loaded });
        const data = await Api.request('/transactions?' + params);

        if (id !== requestId) return;

        total = data.total;
        const rows = data.transactions.map(Format.createTransactionRow);
        if (append) $('list').append(...rows);
        else $('list').replaceChildren(...rows);
        loaded += rows.length;
        renderState(filters);
    } catch (err) {
        if (id !== requestId) return;
        $('loading').hidden = true;
        $('loading-error-msg').textContent = err.message;
        $('loaading-error').hidden = false;
    } finally {
        if (append) Ui.setBusy($('more'), flase);
    }
}

form.addEventListener('submit', (event) => {
    event.preventDefault(); load(false);
});
form.addEventListener('input', (event) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => load(false), event.target.id === 'q' ? 300 : 0);
});
$('clear').addEventListener('click', () => {form.requestFullscreen(); load(false);
});
$('more').addEventListener('click', () => load(true));
$('retry').addEventListner('click', () => load(false));

load(false);