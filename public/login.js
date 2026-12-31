let authMode = 'login';

const form = document.getElementById('login-form');
const nameInput = document.getElementById('name-input');
const submitBtn = document.getElementById('login-submit');
const errEl = document.getElementById('login-error');

function showErr(msg) {
  if (!msg) {
    errEl.className = 'toast err';
    errEl.textContent = '';
    return;
  }
  errEl.textContent = msg;
  errEl.className = 'toast show err';
}

document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    authMode = btn.dataset.authMode;
    document.querySelectorAll('[data-auth-mode]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    showErr('');

    if (authMode === 'register') {
      nameInput.classList.remove('hidden');
      submitBtn.textContent = 'Create Account';
    } else {
      nameInput.classList.add('hidden');
      submitBtn.textContent = 'Sign In';
    }
  });
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  showErr('');
  const fd = new FormData(form);
  const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: fd.get('name'),
        email: fd.get('email'),
        password: fd.get('password')
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Sign in failed');
    window.location.href = '/app';
  } catch (err) {
    showErr(err.message);
  }
});
