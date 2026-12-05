if (Api.getToken()) window.location.replace('/dashboard.html');

const form = document.getElementById('login-form');
const button = form.querySelector('button[type="submit"]');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return; // already submitting
  Ui.clearErrors(form);

  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  const errors = {};
  if (!email) errors.email = 'Enter your email.';
  if (!password) errors.password = 'Enter your password.';
  if (Ui.showFieldErrors(form, errors)) return;

  Ui.setBusy(button, true, 'Logging in...');
  try {
    const data = await Api.request('/auth/login', { method: 'POST', body: { email, password } });
    Api.setToken(data.token);
    window.location.href = '/dashboard.html';
  } catch (err) {
    Ui.showBanner(form, err.message);
    Ui.setBusy(button, false);
  }
});
