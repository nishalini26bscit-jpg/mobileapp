const registerForm = document.getElementById('register-form');
const errorEl = document.getElementById('register-error');

function showRegisterError(msg) {
  if (!msg) {
    errorEl.className = 'toast err';
    errorEl.textContent = '';
    return;
  }
  errorEl.textContent = msg;
  errorEl.className = 'toast show err';
}

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  showRegisterError('');
  const fd = new FormData(registerForm);

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fd.get('name'),
        email: fd.get('email'),
        password: fd.get('password')
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    window.location.href = '/app';
  } catch (err) {
    showRegisterError(err.message);
  }
});
