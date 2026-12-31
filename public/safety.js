function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let activeHazard = 'all';

async function loadSafety(hazard = 'all') {
  const query = hazard && hazard !== 'all' ? `?hazard=${encodeURIComponent(hazard)}` : '';
  const res = await fetch(`/api/safety${query}`);
  const data = await res.json();

  document.getElementById('safety-contacts').innerHTML = data.emergencyContacts
    .map((c) => `<span><strong>${esc(c.label)}:</strong> ${esc(c.number)}</span>`)
    .join('');

  document.getElementById('safety-hazards').innerHTML = (data.hazards || [])
    .map(
      (h) => `
      <article class="card">
        <div class="card-top">
          <h3>${esc(h.name)}</h3>
          <span class="badge ${h.alertLevel === 'critical' ? 'badge-full' : 'badge-standby'}">${esc(h.alertLevel)}</span>
        </div>
        <p class="meta">${esc(h.summary)}</p>
        <ul class="detail-list">
          ${h.steps.map((step) => `<li>${esc(step)}</li>`).join('')}
        </ul>
      </article>
    `
    )
    .join('');

  document.getElementById('safety-sections').innerHTML = data.sections
    .map(
      (sec) => `
      <article class="card">
        <h2>${esc(sec.category)}</h2>
        <ul class="detail-list">
          ${sec.tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}
        </ul>
      </article>
    `
    )
    .join('');
}

document.querySelectorAll('[data-hazard-filter]').forEach((chip) => {
  chip.addEventListener('click', () => {
    activeHazard = chip.dataset.hazardFilter;
    document.querySelectorAll('[data-hazard-filter]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    loadSafety(activeHazard).catch(() => {});
  });
});

loadSafety().catch((err) => {
  document.getElementById('safety-sections').innerHTML = `<div class="card"><p class="meta">${esc(err.message)}</p></div>`;
});
