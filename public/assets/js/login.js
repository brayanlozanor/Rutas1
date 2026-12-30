function togglePassword(button){
  const input = document.getElementById('password');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  if (button) {
    button.classList.toggle('is-visible', show);
    button.setAttribute('aria-label', show ? 'Ocultar contrasena' : 'Mostrar contrasena');
    button.setAttribute('title', show ? 'Ocultar contrasena' : 'Mostrar contrasena');
  }
}

document.getElementById('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  const rememberMe = Boolean(document.getElementById('remember-me')?.checked);
  if (!username || !password) {
    notify('Ingresa usuario y contrasena.', 'err');
    return;
  }
  try {
    delayedLoading('Entrando...', 'Validando acceso.', 350);
    const res = await fetch(`${API}/api/login?t=${Date.now()}`, {
      cache: 'no-store',
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, rememberMe })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 401) throw createApiError(res, data, 'el inicio de sesion');
    if (!res.ok || !data.success) {
      notify(data.message || 'Usuario o contrasena incorrectos.', 'err');
      return;
    }
    localStorage.removeItem('netops_dirty');
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user || {}));
    const role = (data.user?.role || '').toLowerCase();
    location.href = role === 'tecnico' ? 'planificar.html' : 'dashboard.html';
  } catch (error) {
    notify(typeof describeSyncError === 'function' ? describeSyncError(error) : `Error de conexion: ${error?.message || error}`, 'err');
  } finally {
    stopDelayedLoading();
  }
});

function openPasswordResetModal() {
  const uEl = document.getElementById('pw-reset-username');
  const noteEl = document.getElementById('pw-reset-note');
  if (uEl) uEl.value = document.getElementById('username')?.value.trim() || '';
  if (noteEl) noteEl.value = '';
  OM('pw-reset-mo');
}

async function submitPasswordResetRequest() {
  const username = document.getElementById('pw-reset-username')?.value.trim() || '';
  const note = document.getElementById('pw-reset-note')?.value.trim() || '';
  if (!username) {
    notify('Escribe tu usuario para solicitar el restablecimiento.', 'err');
    return;
  }
  try {
    const res = await fetch(`${API}/api/password-reset-request?t=${Date.now()}`, {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, note })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || 'No se pudo enviar la solicitud');
    CM('pw-reset-mo');
    notify(data.message || 'Solicitud enviada al administrador.', 'ok');
  } catch (e) {
    notify(String(e?.message || e), 'err');
  }
}
