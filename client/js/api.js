// All communication with the server lives here. Pages never call fetch() directly.
(function () {
  const TOKEN_KEY = 'token';

  class ApiError extends Error {
    constructor(message, status, fields) {
      super(message);
      this.status = status;
      this.fields = fields || null; // per-input messages, e.g. { email: '...' }
    }
  }

  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
  const setToken = (t) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* storage blocked */ } };
  const clearToken = () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } };

  async function request(path, { method = 'GET', body } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    let res;
    try {
      res = await fetch('/api' + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    } catch {
      throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
    }

    let data = {};
    try { data = await res.json(); } catch { /* non-JSON response */ }

    if (!res.ok) {
      // Expired or invalid session: send the user back to log in
      if (res.status === 401 && token && path !== '/auth/login') {
        clearToken();
        window.location.replace('/login.html');
      }
      throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status, data.fields);
    }
    return data;
  }

  function requireLogin() {
    if (!getToken()) window.location.replace('/login.html');
  }

  // Display only: the server always works in whole centavos
  function formatPesos(centavos) {
    return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(centavos / 100);
  }

  window.Api = { request, getToken, setToken, clearToken, requireLogin, formatPesos, ApiError };
})();
