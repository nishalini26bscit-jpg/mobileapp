const state = {
  shelters: [],
  residents: [],
  supplies: []
};

function showToast(msg, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast show ${isError ? 'err' : 'ok'}`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.className = 'toast';
  }, 3200);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shelterName(id) {
  return state.shelters.find((s) => s.id === id)?.name || id;
}

function renderAll(data) {
  state.shelters = data.shelters;
  state.residents = data.residents;
  state.supplies = data.supplies;

  document.getElementById('kpi-shelters').textContent = `${data.metrics.openShelters}/${data.metrics.totalShelters}`;
  document.getElementById('kpi-occupancy').textContent = `${data.metrics.totalOccupied}/${data.metrics.totalCapacity}`;
  document.getElementById('kpi-residents').textContent = String(data.metrics.activeResidents);
  document.getElementById('kpi-low-stock').textContent = String(data.metrics.lowStockSupplies);

  document.getElementById('shelter-list').innerHTML = state.shelters
    .map((s) => {
      const pct = s.capacity > 0 ? Math.min(100, Math.round((s.occupied / s.capacity) * 100)) : 0;
      const fill = pct >= 100 ? 'full' : pct >= 80 ? 'high' : '';
      const next = s.status === 'standby' ? 'open' : 'standby';
      return `
        <article class="card">
          <div class="card-top">
            <h3>${esc(s.name)}</h3>
            <span class="badge badge-${esc(s.status)}">${esc(s.status)}</span>
          </div>
          <p class="meta">${esc(s.location)} &bull; ${esc(s.contact)}</p>
          <div class="progress-track"><div class="progress-fill ${fill}" style="width:${pct}%"></div></div>
          <div class="card-foot">
            <span><strong>${s.occupied}</strong>/${s.capacity} beds (${pct}%)</span>
            <button class="btn-ghost" data-toggle-shelter="${esc(s.id)}" data-next="${next}">
              ${s.status === 'standby' ? 'Activate' : 'Standby'}
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  const options = state.shelters
    .map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${s.occupied}/${s.capacity})</option>`)
    .join('');
  document.getElementById('resident-shelter-select').innerHTML = options;
  document.getElementById('supply-shelter-select').innerHTML = options;

  const activeResidents = state.residents.filter((r) => !r.checkedOutAt);
  document.getElementById('resident-list').innerHTML = activeResidents.length
    ? activeResidents
        .map(
          (r) => `
        <article class="card">
          <div class="card-top">
            <h3>${esc(r.fullName)}</h3>
            <span class="badge badge-open">${esc(r.ageGroup)}</span>
          </div>
          <p class="meta">${esc(shelterName(r.shelterId))} &bull; Needs: ${esc(r.specialNeeds)}</p>
          <div class="card-foot">
            <span>ICE: ${esc(r.emergencyContact)}</span>
            <button class="btn-ghost" data-checkout="${esc(r.id)}">Check Out</button>
          </div>
        </article>
      `
        )
        .join('')
    : '<div class="card"><p class="meta">No active evacuees checked in.</p></div>';

  document.getElementById('supply-list').innerHTML = state.supplies
    .map((item) => {
      const low = item.quantity <= item.minThreshold;
      return `
        <article class="card">
          <div class="card-top">
            <h3>${esc(item.item)}</h3>
            <span class="badge ${low ? 'badge-full' : 'badge-open'}">${low ? 'LOW STOCK' : 'OK'}</span>
          </div>
          <p class="meta">${esc(shelterName(item.shelterId))} &bull; ${esc(item.category)}</p>
          <div class="card-foot">
            <span><strong>${item.quantity}</strong> ${esc(item.unit)}</span>
            <span>Min alert: ${item.minThreshold}</span>
          </div>
        </article>
      `;
    })
    .join('');
}

async function refresh() {
  renderAll(await api('/api/dashboard'));
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`view-${btn.dataset.view}`).classList.add('active');
  });
});

document.getElementById('shelter-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/shelters', {
      method: 'POST',
      body: JSON.stringify({
        name: fd.get('name'),
        location: fd.get('location'),
        capacity: Number(fd.get('capacity')),
        contact: fd.get('contact'),
        medicalStation: fd.get('medicalStation') === 'on',
        petFriendly: fd.get('petFriendly') === 'on'
      })
    });
    e.target.reset();
    await refresh();
    showToast('Shelter added.');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('resident-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/residents', {
      method: 'POST',
      body: JSON.stringify({
        fullName: fd.get('fullName'),
        ageGroup: fd.get('ageGroup'),
        shelterId: fd.get('shelterId'),
        specialNeeds: fd.get('specialNeeds'),
        emergencyContact: fd.get('emergencyContact')
      })
    });
    e.target.reset();
    await refresh();
    showToast('Evacuee checked in.');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('supply-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('/api/supplies', {
      method: 'POST',
      body: JSON.stringify({
        shelterId: fd.get('shelterId'),
        item: fd.get('item'),
        category: fd.get('category'),
        unit: fd.get('unit'),
        quantity: Number(fd.get('quantity')),
        minThreshold: Number(fd.get('minThreshold'))
      })
    });
    e.target.reset();
    await refresh();
    showToast('Supply saved.');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.addEventListener('click', async (e) => {
  const toggleBtn = e.target.closest('[data-toggle-shelter]');
  if (toggleBtn) {
    try {
      await api(`/api/shelters/${toggleBtn.dataset.toggleShelter}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: toggleBtn.dataset.next })
      });
      await refresh();
      showToast('Shelter status updated.');
    } catch (err) {
      showToast(err.message, true);
    }
    return;
  }

  const outBtn = e.target.closest('[data-checkout]');
  if (outBtn) {
    try {
      await api(`/api/residents/${outBtn.dataset.checkout}/checkout`, { method: 'POST' });
      await refresh();
      showToast('Evacuee checked out.');
    } catch (err) {
      showToast(err.message, true);
    }
  }
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
});

refresh().catch((err) => showToast(err.message, true));
