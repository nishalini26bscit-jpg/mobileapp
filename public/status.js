function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadStatus() {
  const res = await fetch('/api/status');
  const data = await res.json();

  document.getElementById('st-total').textContent = String(data.records.totalRecords);
  document.getElementById('st-active').textContent = String(data.records.activeCount);
  document.getElementById('st-out').textContent = String(data.records.checkedOutCount);
  document.getElementById('st-free').textContent = String(data.records.totalSpacesAvailable);
  document.getElementById('st-record-count').textContent = String(data.records.totalRecords);

  document.getElementById('st-shelter-summary').innerHTML = `
    <span><strong>Shelters:</strong> ${data.shelters.total}</span>
    <span><strong>Open:</strong> ${data.shelters.open}</span>
    <span><strong>Full:</strong> ${data.shelters.full}</span>
    <span><strong>Standby:</strong> ${data.shelters.standby}</span>
  `;

  document.getElementById('st-supply-summary').innerHTML = `
    <span><strong>Supplies:</strong> ${data.supplies.total}</span>
    <span><strong>Adequate:</strong> ${data.supplies.adequate}</span>
    <span><strong>Low Stock:</strong> ${data.supplies.lowStock}</span>
  `;

  document.getElementById('st-age-summary').innerHTML = `
    <span><strong>Adults:</strong> ${data.records.byAgeGroup.adult}</span>
    <span><strong>Children:</strong> ${data.records.byAgeGroup.child}</span>
    <span><strong>Seniors:</strong> ${data.records.byAgeGroup.senior}</span>
  `;

  const list = document.getElementById('status-records-list');
  list.innerHTML = data.allRecords.length
    ? data.allRecords
        .map(
          (r) => `
        <article class="card">
          <div class="card-top">
            <div>
              <h3>${esc(r.fullName)}</h3>
              <span class="shelter-id-pill">ID: ${esc(r.id)}</span>
            </div>
            <span class="badge ${r.status === 'active' ? 'badge-open' : 'badge-standby'}">
              ${r.status === 'active' ? 'ACTIVE' : 'CHECKED OUT'}
            </span>
          </div>
          <p class="meta">Shelter: ${esc(r.shelterName)} [<code>${esc(r.shelterId)}</code>] &bull; Party: ${r.familySize || 1} bed(s)</p>
          <p class="meta">Check-In: ${esc(r.checkInDate || (r.checkedInAt || '').slice(0, 10))} ${esc(r.checkInTime || '')}</p>
          ${
            r.status === 'checked-out'
              ? `<p class="meta">Check-Out: ${esc(r.checkOutDate || '')} ${esc(r.checkOutTime || '')} &bull; ${esc(r.destination || 'Returned home')}</p>`
              : ''
          }
        </article>
      `
        )
        .join('')
    : '<div class="card"><p class="meta">No records found.</p></div>';
}

loadStatus().catch((err) => {
  document.getElementById('status-records-list').innerHTML = `<div class="card"><p class="meta">${esc(err.message)}</p></div>`;
});
