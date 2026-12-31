const state = {
  shelters: [],
  residents: [],
  supplies: [],
  history: [],
  emergencyItems: [],
  kitFilter: 'all',
  shelterFilter: 'all',
  shelterQuery: '',
  residentQuery: '',
  historyFilter: 'all',
  historyShelter: '',
  historyDate: '',
  historyQuery: ''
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

function renderSheltersList() {
  const q = state.shelterQuery.trim().toLowerCase();
  const filtered = state.shelters.filter((s) => {
    if (state.shelterFilter !== 'all' && s.status !== state.shelterFilter) return false;
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.location.toLowerCase().includes(q)
    );
  });

  document.getElementById('shelter-list').innerHTML = filtered.length
    ? filtered
        .map((s) => {
          const pct = s.occupancyPercent ?? (s.capacity > 0 ? Math.min(100, Math.round((s.occupied / s.capacity) * 100)) : 0);
          const fill = pct >= 100 ? 'full' : pct >= 80 ? 'high' : '';
          const next = s.status === 'standby' ? 'open' : 'standby';
          const available = s.availableBeds ?? Math.max(0, s.capacity - s.occupied);
          return `
            <article class="card">
              <div class="card-top">
                <div>
                  <h3>${esc(s.name)}</h3>
                  <span class="shelter-id-pill">ID: ${esc(s.id)}</span>
                </div>
                <span class="badge badge-${esc(s.status)}">${esc(s.status)}</span>
              </div>
              <p class="meta">${esc(s.location)} &bull; ${esc(s.contact)}</p>
              <div class="occupancy-box">
                <span><strong>Occupied:</strong> ${s.occupied} / ${s.capacity}</span>
                <span><strong>Available:</strong> ${available} beds</span>
                <span><strong>Load:</strong> ${pct}%</span>
              </div>
              <div class="tag-row">
                ${s.medicalStation ? '<span class="tag-pill">Medical Station</span>' : ''}
                ${s.petFriendly ? '<span class="tag-pill">Pet Friendly</span>' : ''}
              </div>
              <div class="progress-track"><div class="progress-fill ${fill}" style="width:${pct}%"></div></div>
              <div class="card-foot">
                <span><strong>${s.occupied}</strong>/${s.capacity} beds (${pct}%)</span>
                <div class="btn-group">
                  <button class="btn-ghost" data-shelter-details="${esc(s.id)}">Details</button>
                  <button class="btn-ghost" data-toggle-shelter="${esc(s.id)}" data-next="${next}">
                    ${s.status === 'standby' ? 'Activate' : 'Standby'}
                  </button>
                </div>
              </div>
            </article>
          `;
        })
        .join('')
    : '<div class="card"><p class="meta">No shelters match your filter.</p></div>';
}

function renderAll(data) {
  state.shelters = data.shelters;
  state.residents = data.residents;
  state.supplies = data.supplies;

  const checkedInPeople = data.metrics.checkedInPeople ?? data.metrics.totalOccupied;
  const freeBeds = data.metrics.availableSpaces ?? Math.max(0, data.metrics.totalCapacity - data.metrics.totalOccupied);

  document.getElementById('kpi-shelters').textContent = `${data.metrics.openShelters}/${data.metrics.totalShelters}`;
  document.getElementById('kpi-residents').textContent = String(checkedInPeople);
  document.getElementById('kpi-available-spaces').textContent = String(freeBeds);
  document.getElementById('kpi-low-stock').textContent = String(data.metrics.lowStockSupplies);

  document.getElementById('summary-checked-in').textContent = String(checkedInPeople);
  document.getElementById('summary-available-spaces').textContent = `${freeBeds} / ${data.metrics.totalCapacity}`;
  document.getElementById('beds-available-summary').textContent =
    `${freeBeds} available spaces across ${data.metrics.openShelters} open shelters`;

  renderSheltersList();

  const options = state.shelters
    .map((s) => {
      const free = s.availableBeds ?? Math.max(0, s.capacity - s.occupied);
      return `<option value="${esc(s.id)}">${esc(s.name)} [${esc(s.id)}] — ${s.occupied}/${s.capacity} (${free} free)</option>`;
    })
    .join('');
  document.getElementById('resident-shelter-select').innerHTML = options;
  document.getElementById('supply-shelter-select').innerHTML = options;
  document.getElementById('edit-shelterId').innerHTML = options;
  const historyShelterSelect = document.getElementById('history-shelter-filter');
  const prevHistoryShelter = historyShelterSelect.value;
  historyShelterSelect.innerHTML =
    '<option value="">All Shelters</option>' +
    state.shelters.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} [${esc(s.id)}]</option>`).join('');
  historyShelterSelect.value = prevHistoryShelter;

  const activeResidents = state.residents.filter((r) => !r.checkedOutAt);
  const checkedOutResidents = state.residents.filter((r) => Boolean(r.checkedOutAt));

  document.getElementById('checkout-resident-select').innerHTML = activeResidents.length
    ? activeResidents
        .map(
          (r) =>
            `<option value="${esc(r.id)}">${esc(r.fullName)} — ${esc(shelterName(r.shelterId))} (${r.familySize || 1} bed(s))</option>`
        )
        .join('')
    : '<option value="">No active evacuees</option>';

  document.getElementById('checkout-history-list').innerHTML = checkedOutResidents.length
    ? checkedOutResidents
        .map(
          (r) => `
        <article class="card">
          <div class="card-top">
            <h3>${esc(r.fullName)}</h3>
            <span class="badge badge-standby">Checked Out</span>
          </div>
          <p class="meta">${esc(shelterName(r.shelterId))} &bull; ${esc(r.checkOutDate || '')} ${esc(r.checkOutTime || '')}</p>
          <p class="meta">Destination: ${esc(r.destination || 'Returned home')}${r.checkOutNotes ? ` &bull; ${esc(r.checkOutNotes)}` : ''}</p>
        </article>
      `
        )
        .join('')
    : '<div class="card"><p class="meta">No check-outs recorded yet.</p></div>';

function renderResidentsList() {
  const rq = state.residentQuery.trim().toLowerCase();
  const activeResidents = state.residents.filter((r) => {
    if (r.checkedOutAt) return false;
    if (!rq) return true;
    const sName = shelterName(r.shelterId).toLowerCase();
    return (
      String(r.fullName || '').toLowerCase().includes(rq) ||
      String(r.id || '').toLowerCase().includes(rq) ||
      String(r.location || '').toLowerCase().includes(rq) ||
      String(r.shelterId || '').toLowerCase().includes(rq) ||
      sName.includes(rq)
    );
  });
  document.getElementById('resident-list').innerHTML = activeResidents.length
    ? activeResidents
        .map(
          (r) => `
        <article class="card">
          <div class="card-top">
            <div>
              <h3>${esc(r.fullName)}${r.age !== null && r.age !== undefined ? ` (${r.age})` : ''}</h3>
              <span class="shelter-id-pill">ID: ${esc(r.id)}</span>
            </div>
            <span class="badge badge-open">${esc(r.ageGroup)} &bull; ${r.familySize || 1} bed(s)</span>
          </div>
          <p class="meta">${esc(shelterName(r.shelterId))} &bull; From: ${esc(r.location || 'N/A')} &bull; ${esc(r.checkInDate || '')} ${esc(r.checkInTime || '')}</p>
          <p class="meta">Phone: ${esc(r.phone || r.emergencyContact)} &bull; Needs: ${esc(r.specialNeeds)}${r.petCount ? ` &bull; ${r.petCount} pet(s)` : ''}</p>
          <div class="card-foot">
            <span>ICE: ${esc(r.emergencyContact)}</span>
            <div class="btn-group">
              <button class="btn-ghost" data-edit-record="${esc(r.id)}">Edit</button>
              <button class="btn-ghost" data-checkout="${esc(r.id)}">Check Out</button>
              <button class="btn-ghost btn-danger-ghost" data-delete-record="${esc(r.id)}">Delete</button>
            </div>
          </div>
        </article>
      `
        )
        .join('')
    : '<div class="card"><p class="meta">No active evacuees match your search.</p></div>';
}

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

  renderResidentsList();
}

function renderHistoryList() {
  const q = state.historyQuery.trim().toLowerCase();
  const records = state.history.filter((r) => {
    if (state.historyFilter !== 'all' && r.status !== state.historyFilter) return false;
    if (state.historyShelter && r.shelterId !== state.historyShelter) return false;
    if (state.historyDate) {
      const recDate = String(r.checkInDate || (r.checkedInAt || '').slice(0, 10));
      if (recDate !== state.historyDate) return false;
    }
    if (!q) return true;
    return (
      String(r.fullName || '').toLowerCase().includes(q) ||
      String(r.id || '').toLowerCase().includes(q) ||
      String(r.phone || '').toLowerCase().includes(q) ||
      String(r.location || '').toLowerCase().includes(q) ||
      String(r.shelterName || '').toLowerCase().includes(q) ||
      String(r.shelterId || '').toLowerCase().includes(q)
    );
  });

  document.getElementById('history-count-heading').textContent = `Check-In History (${records.length})`;
  document.getElementById('history-list').innerHTML = records.length
    ? records
        .map(
          (r) => `
        <article class="card">
          <div class="card-top">
            <div>
              <h3>${esc(r.fullName)}${r.age !== null && r.age !== undefined ? ` (${r.age})` : ''}</h3>
              <span class="shelter-id-pill">ID: ${esc(r.id)}</span>
            </div>
            <span class="badge ${r.status === 'active' ? 'badge-open' : 'badge-standby'}">
              ${r.status === 'active' ? 'ACTIVE' : 'CHECKED OUT'}
            </span>
          </div>
          <p class="meta">Shelter: ${esc(r.shelterName)} [<code>${esc(r.shelterId)}</code>]</p>
          <p class="meta">Check-In: ${esc(r.checkInDate || (r.checkedInAt || '').slice(0, 10))} ${esc(r.checkInTime || '')} &bull; Party: ${r.familySize || 1} bed(s)</p>
          <p class="meta">Phone: ${esc(r.phone || r.emergencyContact)} &bull; From: ${esc(r.location || 'N/A')}</p>
          ${
            r.status === 'checked-out'
              ? `<p class="meta">Check-Out: ${esc(r.checkOutDate || '')} ${esc(r.checkOutTime || '')} &bull; Destination: ${esc(r.destination || 'Returned home')}</p>`
              : ''
          }
          <div class="card-foot">
            <span>Needs: ${esc(r.specialNeeds || 'None')}</span>
            <div class="btn-group">
              <button class="btn-ghost" data-edit-record="${esc(r.id)}">Edit Record</button>
              <button class="btn-ghost btn-danger-ghost" data-delete-record="${esc(r.id)}">Delete</button>
            </div>
          </div>
        </article>
      `
        )
        .join('')
    : '<div class="card"><p class="meta">No saved check-in records match your filter.</p></div>';
}

function renderEmergencyItems() {
  const items = state.emergencyItems.filter(
    (i) => state.kitFilter === 'all' || i.category === state.kitFilter
  );
  document.getElementById('emergency-items-list').innerHTML = items.length
    ? items
        .map(
          (i) => `
        <article class="card">
          <div class="card-top">
            <h3>${esc(i.title)}</h3>
            <span class="badge badge-open">${esc(i.category)}</span>
          </div>
          <p class="meta">${esc(i.recommended)}</p>
          ${
            i.shelterStock && i.shelterStock.length
              ? `<div class="tag-row">${i.shelterStock
                  .map((s) => `<span class="tag-pill">${esc(s.item)}: ${s.quantity} ${esc(s.unit)}</span>`)
                  .join('')}</div>`
              : '<p class="meta">Personal carry-on item</p>'
          }
        </article>
      `
        )
        .join('')
    : '<div class="card"><p class="meta">No emergency items in this category.</p></div>';
}

async function refresh() {
  const [dashboard, history, emergency] = await Promise.all([
    api('/api/dashboard'),
    api('/api/history'),
    api('/api/emergency-items')
  ]);
  state.history = history;
  state.emergencyItems = emergency.items || [];
  renderAll(dashboard);
  renderHistoryList();
  renderEmergencyItems();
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

function setDefaultCheckInDateTime() {
  const now = new Date();
  const dateEl = document.getElementById('checkin-date');
  const timeEl = document.getElementById('checkin-time');
  if (dateEl && !dateEl.value) {
    dateEl.value = now.toISOString().slice(0, 10);
  }
  if (timeEl && !timeEl.value) {
    timeEl.value = now.toTimeString().slice(0, 5);
  }
}

function setDefaultCheckOutDateTime() {
  const now = new Date();
  const dateEl = document.getElementById('checkout-date');
  const timeEl = document.getElementById('checkout-time');
  if (dateEl && !dateEl.value) {
    dateEl.value = now.toISOString().slice(0, 10);
  }
  if (timeEl && !timeEl.value) {
    timeEl.value = now.toTimeString().slice(0, 5);
  }
}

setDefaultCheckInDateTime();
setDefaultCheckOutDateTime();

document.getElementById('checkout-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const residentId = fd.get('residentId');
  if (!residentId) {
    showToast('No active evacuee selected.', true);
    return;
  }
  try {
    await api(`/api/residents/${residentId}/checkout`, {
      method: 'POST',
      body: JSON.stringify({
        checkOutDate: fd.get('checkOutDate'),
        checkOutTime: fd.get('checkOutTime'),
        destination: fd.get('destination'),
        notes: fd.get('notes')
      })
    });
    e.target.reset();
    setDefaultCheckOutDateTime();
    await refresh();
    showToast('Evacuee checked out.');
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
        age: Number(fd.get('age')),
        phone: fd.get('phone'),
        location: fd.get('location'),
        checkInDate: fd.get('checkInDate'),
        checkInTime: fd.get('checkInTime'),
        familySize: Number(fd.get('familySize') || 1),
        petCount: Number(fd.get('petCount') || 0),
        shelterId: fd.get('shelterId'),
        specialNeeds: fd.get('specialNeeds'),
        emergencyContact: fd.get('emergencyContact')
      })
    });
    e.target.reset();
    function setDefaultCheckOutDateTime() {
  const now = new Date();
  const dateEl = document.getElementById('checkout-date');
  const timeEl = document.getElementById('checkout-time');
  if (dateEl && !dateEl.value) {
    dateEl.value = now.toISOString().slice(0, 10);
  }
  if (timeEl && !timeEl.value) {
    timeEl.value = now.toTimeString().slice(0, 5);
  }
}

setDefaultCheckInDateTime();
setDefaultCheckOutDateTime();

document.getElementById('checkout-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const residentId = fd.get('residentId');
  if (!residentId) {
    showToast('No active evacuee selected.', true);
    return;
  }
  try {
    await api(`/api/residents/${residentId}/checkout`, {
      method: 'POST',
      body: JSON.stringify({
        checkOutDate: fd.get('checkOutDate'),
        checkOutTime: fd.get('checkOutTime'),
        destination: fd.get('destination'),
        notes: fd.get('notes')
      })
    });
    e.target.reset();
    setDefaultCheckOutDateTime();
    await refresh();
    showToast('Evacuee checked out.');
  } catch (err) {
    showToast(err.message, true);
  }
});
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
    return;
  }

  const detailBtn = e.target.closest('[data-shelter-details]');
  if (detailBtn) {
    try {
      const detail = await api(`/api/shelters/${detailBtn.dataset.shelterDetails}`);
      const s = detail.shelter;
      document.getElementById('modal-shelter-name').textContent = s.name;
      document.getElementById('modal-shelter-body').innerHTML = `
        <div class="meta">Shelter ID: <code>${esc(s.id)}</code> &bull; ${esc(s.location)} &bull; Contact: ${esc(s.contact)}</div>
        <div class="occupancy-box">
          <span><strong>Occupied:</strong> ${s.occupied} / ${s.capacity}</span>
          <span><strong>Available:</strong> ${s.availableBeds} beds</span>
          <span><strong>Load:</strong> ${s.occupancyPercent ?? 0}%</span>
        </div>
        <div class="tag-row">
          <span class="badge badge-${esc(s.status)}">${esc(s.status)}</span>
          ${s.medicalStation ? '<span class="tag-pill">Medical Station</span>' : ''}
          ${s.petFriendly ? '<span class="tag-pill">Pet Friendly</span>' : ''}
        </div>
        <div>
          <strong>Active Evacuees (${detail.activeResidents.length})</strong>
          <ul class="detail-list">
            ${
              detail.activeResidents.length
                ? detail.activeResidents.map((r) => `<li>${esc(r.fullName)} (${esc(r.ageGroup)}) — ${esc(r.specialNeeds)}</li>`).join('')
                : '<li>None checked in</li>'
            }
          </ul>
        </div>
        <div>
          <strong>Supplies (${detail.supplies.length})</strong>
          <ul class="detail-list">
            ${
              detail.supplies.length
                ? detail.supplies.map((i) => `<li>${esc(i.item)}: ${i.quantity} ${esc(i.unit)}</li>`).join('')
                : '<li>No supplies logged</li>'
            }
          </ul>
        </div>
        ${
          s.status === 'open'
            ? `<button type="button" class="btn-primary" data-checkin-shelter="${esc(s.id)}">Check In Here</button>`
            : ''
        }
      `;
      document.getElementById('shelter-modal').classList.remove('hidden');
    } catch (err) {
      showToast(err.message, true);
    }
    return;
  }

  const checkinJump = e.target.closest('[data-checkin-shelter]');
  if (checkinJump) {
    document.getElementById('shelter-modal').classList.add('hidden');
    document.getElementById('resident-shelter-select').value = checkinJump.dataset.checkinShelter;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
    document.querySelector('.nav-btn[data-view="intake"]').classList.add('active');
    document.getElementById('view-intake').classList.add('active');
    return;
  }

  const editBtn = e.target.closest('[data-edit-record]');
  if (editBtn) {
    const record = state.residents.find((r) => r.id === editBtn.dataset.editRecord);
    if (!record) return;
    document.getElementById('edit-record-id').value = record.id;
    document.getElementById('edit-fullName').value = record.fullName || '';
    document.getElementById('edit-age').value = record.age ?? '';
    document.getElementById('edit-phone').value = record.phone && record.phone !== 'N/A' ? record.phone : '';
    document.getElementById('edit-location').value = record.location && record.location !== 'N/A' ? record.location : '';
    document.getElementById('edit-checkInDate').value = record.checkInDate || (record.checkedInAt || '').slice(0, 10);
    document.getElementById('edit-checkInTime').value = record.checkInTime || '';
    document.getElementById('edit-shelterId').value = record.shelterId || '';
    document.getElementById('edit-familySize').value = record.familySize || 1;
    document.getElementById('edit-petCount').value = record.petCount || 0;
    document.getElementById('edit-emergencyContact').value =
      record.emergencyContact && record.emergencyContact !== 'N/A' ? record.emergencyContact : '';
    document.getElementById('edit-specialNeeds').value = record.specialNeeds || '';
    document.getElementById('edit-record-modal').classList.remove('hidden');
    return;
  }

  const deleteBtn = e.target.closest('[data-delete-record]');
  if (deleteBtn) {
    try {
      await api(`/api/residents/${deleteBtn.dataset.deleteRecord}`, { method: 'DELETE' });
      await refresh();
      showToast('Record deleted.');
    } catch (err) {
      showToast(err.message, true);
    }
  }
});

document.getElementById('close-edit-modal').addEventListener('click', () => {
  document.getElementById('edit-record-modal').classList.add('hidden');
});

document.getElementById('edit-record-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const id = fd.get('id');
  try {
    await api(`/api/residents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: fd.get('fullName'),
        age: fd.get('age'),
        phone: fd.get('phone'),
        location: fd.get('location'),
        checkInDate: fd.get('checkInDate'),
        checkInTime: fd.get('checkInTime'),
        shelterId: fd.get('shelterId'),
        familySize: Number(fd.get('familySize') || 1),
        petCount: Number(fd.get('petCount') || 0),
        emergencyContact: fd.get('emergencyContact'),
        specialNeeds: fd.get('specialNeeds')
      })
    });
    document.getElementById('edit-record-modal').classList.add('hidden');
    await refresh();
    showToast('Record updated.');
  } catch (err) {
    showToast(err.message, true);
  }
});

if (window.location.pathname === '/checkin') {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelector('.nav-btn[data-view="intake"]').classList.add('active');
  document.getElementById('view-intake').classList.add('active');
} else if (window.location.pathname === '/checkout') {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelector('.nav-btn[data-view="checkout"]').classList.add('active');
  document.getElementById('view-checkout').classList.add('active');
} else if (window.location.pathname === '/history') {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelector('.nav-btn[data-view="history"]').classList.add('active');
  document.getElementById('view-history').classList.add('active');
}

document.getElementById('history-search').addEventListener('input', (e) => {
  state.historyQuery = e.target.value;
  renderHistoryList();
});

document.getElementById('history-date-filter').addEventListener('change', (e) => {
  state.historyDate = e.target.value;
  renderHistoryList();
});

document.getElementById('history-shelter-filter').addEventListener('change', (e) => {
  state.historyShelter = e.target.value;
  renderHistoryList();
});

document.getElementById('clear-history-filters').addEventListener('click', () => {
  state.historyFilter = 'all';
  state.historyShelter = '';
  state.historyDate = '';
  state.historyQuery = '';
  document.getElementById('history-search').value = '';
  document.getElementById('history-date-filter').value = '';
  document.getElementById('history-shelter-filter').value = '';
  document.querySelectorAll('[data-history-filter]').forEach((c) => {
    c.classList.toggle('active', c.dataset.historyFilter === 'all');
  });
  renderHistoryList();
});

document.querySelectorAll('[data-history-filter]').forEach((chip) => {
  chip.addEventListener('click', () => {
    state.historyFilter = chip.dataset.historyFilter;
    document.querySelectorAll('[data-history-filter]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    renderHistoryList();
  });
});

document.querySelectorAll('[data-kit-filter]').forEach((chip) => {
  chip.addEventListener('click', () => {
    state.kitFilter = chip.dataset.kitFilter;
    document.querySelectorAll('[data-kit-filter]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    renderEmergencyItems();
  });
});

document.getElementById('close-shelter-modal').addEventListener('click', () => {
  document.getElementById('shelter-modal').classList.add('hidden');
});

document.getElementById('shelter-search').addEventListener('input', (e) => {
  state.shelterQuery = e.target.value;
  renderSheltersList();
});

document.getElementById('resident-search').addEventListener('input', (e) => {
  state.residentQuery = e.target.value;
  renderResidentsList();
});

document.querySelectorAll('[data-shelter-filter]').forEach((chip) => {
  chip.addEventListener('click', () => {
    state.shelterFilter = chip.dataset.shelterFilter;
    document.querySelectorAll('[data-shelter-filter]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    renderSheltersList();
  });
});

fetch('/api/auth/me')
  .then((r) => (r.ok ? r.json() : null))
  .then((res) => {
    if (res && res.user) {
      document.getElementById('coordinator-greeting').textContent = `Welcome, ${res.user.name}`;
    }
  })
  .catch(() => {});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
});

refresh().catch((err) => showToast(err.message, true));
