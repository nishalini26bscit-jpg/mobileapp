function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadSafety() {
  const res = await fetch('/api/safety');
  const data = await res.json();

  document.getElementById('safety-contacts').innerHTML = data.emergencyContacts
    .map((c) => `<span><strong>${esc(c.label)}:</strong> ${esc(c.number)}</span>`)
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

loadSafety().catch((err) => {
  document.getElementById('safety-sections').innerHTML = `<div class="card"><p class="meta">${esc(err.message)}</p></div>`;
});
