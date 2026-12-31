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

test('ShelterLog mobile login page and email/password auth', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const loginPage = await fetch(`${ctx.baseUrl}/login`);
  assert.equal(loginPage.status, 200);
  assert.match(await loginPage.text(), /Coordinator Sign In/);

  const badLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'coordinator@shelterlog.org', password: 'wrong' })
  });
  assert.equal(badLogin.status, 401);

  const okLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'coordinator@shelterlog.org', password: 'shelter123' })
  });
  assert.equal(okLogin.status, 200);
  const cookie = okLogin.headers.get('set-cookie').split(';')[0];

  const meRes = await fetch(`${ctx.baseUrl}/api/auth/me`, {
    headers: { Cookie: cookie }
  });
  assert.equal(meRes.status, 200);
  assert.equal((await meRes.json()).user.email, 'coordinator@shelterlog.org');
});

test('ShelterLog registration page and user creation', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const regPage = await fetch(`${ctx.baseUrl}/register`);
  assert.equal(regPage.status, 200);
  assert.match(await regPage.text(), /Create Account/);

  const regRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Riley Morgan',
      email: 'riley@shelterlog.org',
      password: 'password123'
    })
  });
  assert.equal(regRes.status, 201);
  const created = await regRes.json();
  assert.equal(created.user.name, 'Riley Morgan');
  assert.equal(created.user.email, 'riley@shelterlog.org');

  const dupRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Riley Morgan',
      email: 'riley@shelterlog.org',
      password: 'password123'
    })
  });
  assert.equal(dupRes.status, 409);
});

test('ShelterLog shelter details endpoint returns occupancy and residents', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const detailRes = await fetch(`${ctx.baseUrl}/api/shelters/sh-central`);
  assert.equal(detailRes.status, 200);
  const detail = await detailRes.json();
  assert.equal(detail.shelter.id, 'sh-central');
  assert.equal(detail.shelter.name, 'Central Community Hall');
  assert.equal(detail.shelter.availableBeds, detail.shelter.capacity - detail.shelter.occupied);
  assert.equal(typeof detail.shelter.occupancyPercent, 'number');
  assert.ok(Array.isArray(detail.activeResidents));
  assert.ok(Array.isArray(detail.supplies));
});

test('ShelterLog check-in form supports party size and /checkin route', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const checkinPage = await fetch(`${ctx.baseUrl}/checkin`);
  assert.equal(checkinPage.status, 200);
  assert.match(await checkinPage.text(), /Shelter Check-In Form/);

  const shelterRes = await fetch(`${ctx.baseUrl}/api/shelters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Family Annex', location: '10 Oak St', capacity: 4 })
  });
  const shelter = await shelterRes.json();

  const groupCheckIn = await fetch(`${ctx.baseUrl}/api/residents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Carlos Diaz',
      age: 38,
      phone: '555-0333',
      location: '22 River Rd',
      checkInDate: '2026-12-31',
      checkInTime: '13:20',
      familySize: 3,
      petCount: 1,
      shelterId: shelter.id
    })
  });
  assert.equal(groupCheckIn.status, 201);
  const resData = await groupCheckIn.json();
  assert.equal(resData.age, 38);
  assert.equal(resData.phone, '555-0333');
  assert.equal(resData.location, '22 River Rd');
  assert.equal(resData.checkInDate, '2026-12-31');
  assert.equal(resData.checkInTime, '13:20');
  assert.equal(resData.familySize, 3);
  assert.equal(resData.petCount, 1);

  const detail = await (await fetch(`${ctx.baseUrl}/api/shelters/${shelter.id}`)).json();
  assert.equal(detail.shelter.occupied, 3);
  assert.equal(detail.shelter.availableBeds, 1);
});

test('ShelterLog check-out form records departure details and frees beds', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const checkoutPage = await fetch(`${ctx.baseUrl}/checkout`);
  assert.equal(checkoutPage.status, 200);
  assert.match(await checkoutPage.text(), /Shelter Check-Out Form/);

  const checkOutRes = await fetch(`${ctx.baseUrl}/api/residents/res-1001/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      checkOutDate: '2026-12-31',
      checkOutTime: '14:30',
      destination: 'Sister home in Northside',
      notes: 'Provided 2 days water'
    })
  });
  assert.equal(checkOutRes.status, 200);
  const updated = await checkOutRes.json();
  assert.ok(updated.checkedOutAt);
  assert.equal(updated.destination, 'Sister home in Northside');
  assert.equal(updated.checkOutDate, '2026-12-31');
  assert.equal(updated.checkOutTime, '14:30');
});

test('ShelterLog history endpoint and /history route show saved check-in records', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const historyPage = await fetch(`${ctx.baseUrl}/history`);
  assert.equal(historyPage.status, 200);
  assert.match(await historyPage.text(), /Saved Check-In Records/);

  await fetch(`${ctx.baseUrl}/api/residents/res-1001/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ destination: 'Home' })
  });

  const allHistory = await (await fetch(`${ctx.baseUrl}/api/history`)).json();
  assert.ok(allHistory.length >= 3);
  assert.ok(allHistory.some((r) => r.id === 'res-1001' && r.status === 'checked-out'));
  assert.ok(allHistory.some((r) => r.status === 'active' && r.shelterName));

  const activeOnly = await (await fetch(`${ctx.baseUrl}/api/history?status=active`)).json();
  assert.ok(activeOnly.every((r) => r.status === 'active'));
});

test('ShelterLog edit record endpoint updates resident fields and occupancy', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const patchRes = await fetch(`${ctx.baseUrl}/api/residents/res-1002`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Arthur Pendelton Jr.',
      age: 72,
      phone: '555-9900',
      location: '15 Maple Ln',
      familySize: 2,
      specialNeeds: 'Oxygen + wheelchair'
    })
  });
  assert.equal(patchRes.status, 200);
  const updated = await patchRes.json();
  assert.equal(updated.fullName, 'Arthur Pendelton Jr.');
  assert.equal(updated.age, 72);
  assert.equal(updated.phone, '555-9900');
  assert.equal(updated.location, '15 Maple Ln');
  assert.equal(updated.familySize, 2);

  const detail = await (await fetch(`${ctx.baseUrl}/api/shelters/sh-central`)).json();
  assert.equal(detail.shelter.occupied, 3);
});

test('ShelterLog delete record endpoint removes resident and updates occupancy', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const delRes = await fetch(`${ctx.baseUrl}/api/residents/res-1001`, { method: 'DELETE' });
  assert.equal(delRes.status, 200);
  const body = await delRes.json();
  assert.equal(body.deleted, true);
  assert.equal(body.id, 'res-1001');

  const history = await (await fetch(`${ctx.baseUrl}/api/history`)).json();
  assert.ok(!history.some((r) => r.id === 'res-1001'));

  const detail = await (await fetch(`${ctx.baseUrl}/api/shelters/sh-central`)).json();
  assert.equal(detail.shelter.occupied, 1);

  const missing = await fetch(`${ctx.baseUrl}/api/residents/res-1001`, { method: 'DELETE' });
  assert.equal(missing.status, 404);
});

test('ShelterLog search by name, ID, and location filters shelters and history', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const byShelterId = await (await fetch(`${ctx.baseUrl}/api/shelters?q=sh-harbor`)).json();
  assert.equal(byShelterId.length, 1);
  assert.equal(byShelterId[0].name, 'Harbor Relief Annex');

  const byShelterLoc = await (await fetch(`${ctx.baseUrl}/api/shelters?q=Oakridge`)).json();
  assert.equal(byShelterLoc.length, 1);
  assert.equal(byShelterLoc[0].id, 'sh-northside');

  const byResidentId = await (await fetch(`${ctx.baseUrl}/api/history?q=res-1002`)).json();
  assert.equal(byResidentId.length, 1);
  assert.equal(byResidentId[0].fullName, 'Arthur Pendelton');

  const byResidentName = await (await fetch(`${ctx.baseUrl}/api/history?q=Maya`)).json();
  assert.equal(byResidentName.length, 1);
  assert.equal(byResidentName[0].id, 'res-1001');
});

test('ShelterLog filters history by date, shelterId, and status', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  await fetch(`${ctx.baseUrl}/api/residents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Nora Vale',
      age: 29,
      phone: '555-0411',
      location: '10 Harbor Way',
      checkInDate: '2026-12-30',
      checkInTime: '09:15',
      shelterId: 'sh-northside'
    })
  });

  const byDate = await (await fetch(`${ctx.baseUrl}/api/history?date=2026-12-30`)).json();
  assert.equal(byDate.length, 1);
  assert.equal(byDate[0].fullName, 'Nora Vale');

  const byShelterAndStatus = await (
    await fetch(`${ctx.baseUrl}/api/history?shelterId=sh-northside&status=active`)
  ).json();
  assert.ok(byShelterAndStatus.length >= 2);
  assert.ok(byShelterAndStatus.every((r) => r.shelterId === 'sh-northside' && r.status === 'active'));
});

test('ShelterLog availability endpoint reports checked-in people and available spaces', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const avail = await (await fetch(`${ctx.baseUrl}/api/availability`)).json();
  assert.equal(avail.checkedInPeople, 3);
  assert.equal(avail.totalCapacity, 450);
  assert.equal(avail.availableSpaces, 447);
  assert.equal(avail.shelters.length, 3);
  assert.equal(avail.shelters[0].checkedInPeople + avail.shelters[0].availableSpaces, avail.shelters[0].capacity);
});

test('ShelterLog status page and /api/status report all records', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const statusPage = await fetch(`${ctx.baseUrl}/status`);
  assert.equal(statusPage.status, 200);
  assert.match(await statusPage.text(), /Records Status/);

  await fetch(`${ctx.baseUrl}/api/residents/res-1001/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ destination: 'Home' })
  });

  const statusData = await (await fetch(`${ctx.baseUrl}/api/status`)).json();
  assert.equal(statusData.records.totalRecords, 3);
  assert.equal(statusData.records.activeCount, 2);
  assert.equal(statusData.records.checkedOutCount, 1);
  assert.equal(statusData.shelters.total, 3);
  assert.equal(statusData.allRecords.length, 3);
});

test('ShelterLog safety guidelines page and /api/safety endpoint', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const safetyPage = await fetch(`${ctx.baseUrl}/safety`);
  assert.equal(safetyPage.status, 200);
  assert.match(await safetyPage.text(), /Safety Guidelines/);

  const safetyData = await (await fetch(`${ctx.baseUrl}/api/safety`)).json();
  assert.equal(safetyData.title, 'Emergency Safety Guidelines');
  assert.ok(Array.isArray(safetyData.emergencyContacts) && safetyData.emergencyContacts.length >= 3);
  assert.ok(Array.isArray(safetyData.sections) && safetyData.sections.length >= 3);
  assert.deepEqual(
    safetyData.hazards.map((h) => h.id),
    ['flood', 'cyclone', 'earthquake']
  );

  const cycloneOnly = await (await fetch(`${ctx.baseUrl}/api/safety?hazard=cyclone`)).json();
  assert.equal(cycloneOnly.hazards.length, 1);
  assert.equal(cycloneOnly.hazards[0].name, 'Cyclone Safety');
});

test('ShelterLog safety checklist toggles completion and persists', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const initial = await (await fetch(`${ctx.baseUrl}/api/safety/checklist`)).json();
  assert.equal(initial.totalCount, 5);
  assert.equal(initial.completedCount, 0);

  const toggled = await (
    await fetch(`${ctx.baseUrl}/api/safety/checklist/chk-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: true })
    })
  ).json();
  assert.equal(toggled.completedCount, 1);
  assert.equal(toggled.completionPercent, 20);
  assert.equal(toggled.items.find((i) => i.id === 'chk-1').completed, true);
});

test('ShelterLog emergency items endpoint lists food, water, medicines, and documents', async (t) => {
  const ctx = await setupServer();
  t.after(() => ctx.close());

  const allItems = await (await fetch(`${ctx.baseUrl}/api/emergency-items`)).json();
  assert.deepEqual(allItems.categories, ['food', 'water', 'medicines', 'documents']);
  assert.equal(allItems.items.length, 4);

  const docsOnly = await (await fetch(`${ctx.baseUrl}/api/emergency-items?category=documents`)).json();
  assert.equal(docsOnly.items.length, 1);
  assert.equal(docsOnly.items[0].title, 'Essential Documents');
});
