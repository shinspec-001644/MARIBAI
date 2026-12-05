(function () {
    const input = document.getElementById('recipient');
    const button = document.getElementById('lookup');
    const result = document.getElementById('recipient-result');
    const error = document.getElementById('err-recipient');
    if (!input || !button) return;

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return;
    }

    function clearResult() {
        result.hidden = true;
        result.replaceChildren();
    }

    function showError(message) {
        error.textContent = message;
        input.setAttribute('aria-invalid', 'true');
    }

    function showRecipient(recipient) {
        const avatar = el('div', 'avatar', Format.initials(recipient.name));
        avatar.setAttribute('aria-hidden', 'true');
        const text = el('div', 'recipient-text');
        text.append(
            el('p', 'recipient-name', recipient.name),
            el('p', 'recipient-wallet money', recipient.walletNumber),
            el('span', 'badge badge-' + recipient.status, recipient.status === 'verified' ? 'Verified' : 'Unverified')
        );

        result.replaceChildren(avatar, text);
        result.hidden = false;
    }

        async function lookup() {
            if (button.disabled) return;
            const query = input.value.trim();
            error.textContent = '';
            input.removeAttribute('aria-invalid');
            clearResult();

            if (!query) {
            showError('Enter a wallet ID, email, or handle.');
            input.focus();
            return;
        }

        Ui.setBusy(button, true, 'Searching...');
            try {
            const data = await Api.request('/recipients/lookup?q=' + encodeURIComponent(query));
            showRecipient(data.recipient);
            } catch (err) {
            showError(err.message);
            } finally {
            Ui.setBusy(button, false);
        }
    }

    button.addEventListener('click', lookup);
    input.addEventListener('input', clearResult); // a changed value invalidates the preview
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); lookup(); } // Enter = Find, not submit
    });

    // /send.html?to=EW-12345678 pre-fills the recipient (used later by the Receive page)
    const params = new URLSearchParams(window.location.search);
    const presetAmount = params.get('amount');
    if (presetAmount) document.getElementById('amount').value = presetAmount;
    const preset = params.get('to');
    if (preset) { input.value = preset; lookup(); }
})();