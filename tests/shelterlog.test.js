const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server');

function setupServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shelterlog-mobile-'));
  const dataFile = path.join(tmpDir, 'shelterlog.json');
  const server = createServer(dataFile);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        baseUrl: `http://127.0.0.1:${server.address().port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              done();
            });
          })
      });
    });
  });
}

test('ShelterLog mobile API and PWA shell', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const health = await fetch(`${ctx.baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).service, 'shelterlog-mobile');

  const home = await fetch(`${ctx.baseUrl}/`);
  assert.equal(home.status, 200);
  const homeHtml = await home.text();
  assert.match(homeHtml, /ShelterLog/);
  assert.match(homeHtml, /logo\.svg/);

  const logo = await fetch(`${ctx.baseUrl}/logo.svg`);
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get('content-type'), /image\/svg\+xml/);

  const appPage = await fetch(`${ctx.baseUrl}/app`);
  assert.equal(appPage.status, 200);
  assert.match(await appPage.text(), /Active Evacuees/);

  const shelterRes = await fetch(`${ctx.baseUrl}/api/shelters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Eastside Annex', location: '44 Main St', capacity: 1 })
  });
  assert.equal(shelterRes.status, 201);
  const shelter = await shelterRes.json();

  const checkIn = await fetch(`${ctx.baseUrl}/api/residents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'Alex Kim', ageGroup: 'adult', shelterId: shelter.id })
  });
  assert.equal(checkIn.status, 201);

  const fullAttempt = await fetch(`${ctx.baseUrl}/api/residents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName: 'Jamie Wu', ageGroup: 'adult', shelterId: shelter.id })
  });
  assert.equal(fullAttempt.status, 409);
});
