if (Api.getToken()) window.location.replace('/dashboard.html');

const form = document.getElementById('register-form');
const button = form.querySelector('button[type="submit"]');

// Quick checks for instant feedback. The server repeats every check.
function validate(v) {
  const errors = {};
  if (v.fullName.length < 2) errors.fullName = 'Full name is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.email = 'Enter a valid email address.';
  if (v.contact && !/^(\+?\d{7,15}|@[A-Za-z0-9_]{3,20})$/.test(v.contact)) errors.contact = 'Use a mobile number or a handle like @juan.';
  if (v.password.length < 8) errors.password = 'Password must be at least 8 characters.';
  if (!/^\d{4,6}$/.test(v.pin)) errors.pin = 'PIN must be 4 to 6 digits.';
  return errors;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  Ui.clearErrors(form);

  const values = {
    fullName: form.elements.fullName.value.trim(),
    email: form.elements.email.value.trim(),
    contact: form.elements.contact.value.trim(),
    password: form.elements.password.value,
    pin: form.elements.pin.value,
  };
  if (Ui.showFieldErrors(form, validate(values))) return;
  if (!values.contact) delete values.contact;

  Ui.setBusy(button, true, 'Creating account...');
  try {
    const data = await Api.request('/auth/register', { method: 'POST', body: values });
    Api.setToken(data.token);
    window.location.href = '/dashboard.html';
  } catch (err) {
    if (!Ui.showFieldErrors(form, err.fields)) Ui.showBanner(form, err.message);
    Ui.setBusy(button, false);
  }
});
