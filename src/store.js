const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_DATA_FILE = path.join(__dirname, '..', 'data', 'shelterlog.json');

function createSeedData() {
  const now = new Date().toISOString();
  return {
    shelters: [
      {
        id: 'sh-central',
        name: 'Central Community Hall',
        location: '120 Civic Center Blvd',
        capacity: 150,
        occupied: 2,
        status: 'open',
        contact: '555-0101',
        medicalStation: true,
        petFriendly: true,
        updatedAt: now
      },
      {
        id: 'sh-northside',
        name: 'Northside High Gym',
        location: '480 Oakridge Ave',
        capacity: 220,
        occupied: 1,
        status: 'open',
        contact: '555-0144',
        medicalStation: true,
        petFriendly: false,
        updatedAt: now
      },
      {
        id: 'sh-harbor',
        name: 'Harbor Relief Annex',
        location: '18 Pierfront Rd',
        capacity: 80,
        occupied: 0,
        status: 'standby',
        contact: '555-0199',
        medicalStation: false,
        petFriendly: true,
        updatedAt: now
      }
    ],
    residents: [
      {
        id: 'res-1001',
        fullName: 'Maya Lin',
        ageGroup: 'adult',
        shelterId: 'sh-central',
        specialNeeds: 'Asthma inhaler',
        emergencyContact: '555-0211',
        checkedInAt: now,
        checkedOutAt: null
      },
      {
        id: 'res-1002',
        fullName: 'Arthur Pendelton',
        ageGroup: 'senior',
        shelterId: 'sh-central',
        specialNeeds: 'Wheelchair access',
        emergencyContact: '555-0245',
        checkedInAt: now,
        checkedOutAt: null
      },
      {
        id: 'res-1003',
        fullName: 'Elena Rostova',
        ageGroup: 'adult',
        shelterId: 'sh-northside',
        specialNeeds: 'None',
        emergencyContact: '555-0288',
        checkedInAt: now,
        checkedOutAt: null
      }
    ],
    supplies: [
      {
        id: 'sup-2001',
        shelterId: 'sh-central',
        item: 'Bottled Water (1L)',
        category: 'water',
        quantity: 320,
        unit: 'bottles',
        minThreshold: 150,
        updatedAt: now
      },
      {
        id: 'sup-2002',
        shelterId: 'sh-central',
        item: 'First Aid Trauma Kits',
        category: 'medical',
        quantity: 8,
        unit: 'kits',
        minThreshold: 12,
        updatedAt: now
      }
    ],
    users: [
      {
        id: 'usr-admin',
        name: 'Shift Coordinator',
        email: 'coordinator@shelterlog.org',
        passwordHash: hashPassword('shelter123'),
        createdAt: now
      }
    ],
    safetyChecklist: createDefaultChecklist()
  };
}

function createDefaultChecklist() {
  return [
    { id: 'chk-1', category: 'Power', title: 'Verify backup generator fuel and outdoor ventilation', completed: false, completedAt: null },
    { id: 'chk-2', category: 'Medical', title: 'Restock first aid trauma kits and AED battery check', completed: false, completedAt: null },
    { id: 'chk-3', category: 'Water & Food', title: 'Confirm 72-hour potable water reserve per bed', completed: false, completedAt: null },
    { id: 'chk-4', category: 'Egress', title: 'Clear emergency exits and inspect exit signage', completed: false, completedAt: null },
    { id: 'chk-5', category: 'Comms', title: 'Test emergency radio and satellite backup line', completed: false, completedAt: null }
  ];
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function ensureDataFile(dataFile = DEFAULT_DATA_FILE) {
  const dir = path.dirname(dataFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify(createSeedData(), null, 2), 'utf8');
  }
}

function readData(dataFile = DEFAULT_DATA_FILE) {
  ensureDataFile(dataFile);
  const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
    parsed.users = [
      {
        id: 'usr-admin',
        name: 'Shift Coordinator',
        email: 'coordinator@shelterlog.org',
        passwordHash: hashPassword('shelter123'),
        createdAt: new Date().toISOString()
      }
    ];
  }
  if (!Array.isArray(parsed.safetyChecklist) || parsed.safetyChecklist.length === 0) {
    parsed.safetyChecklist = createDefaultChecklist();
  }
  return parsed;
}

function writeData(data, dataFile = DEFAULT_DATA_FILE) {
  ensureDataFile(dataFile);
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
}

function recalculateOccupancy(data) {
  const counts = {};
  for (const r of data.residents) {
    if (!r.checkedOutAt) {
      const party = Number.isFinite(Number(r.familySize)) && Number(r.familySize) > 0
        ? Math.floor(Number(r.familySize))
        : 1;
      counts[r.shelterId] = (counts[r.shelterId] || 0) + party;
    }
  }
  for (const s of data.shelters) {
    s.occupied = counts[s.id] || 0;
    if (s.status !== 'standby') {
      s.status = s.occupied >= s.capacity ? 'full' : 'open';
    }
  }
}

function generateId(prefix) {
  return `${prefix}-${crypto.randomBytes(3).toString('hex')}`;
}

function enrichShelter(s) {
  const availableBeds = Math.max(0, s.capacity - s.occupied);
  const occupancyPercent = s.capacity > 0 ? Math.min(100, Math.round((s.occupied / s.capacity) * 100)) : 0;
  return {
    ...s,
    availableBeds,
    occupancyPercent
  };
}

function getDashboardSummary(dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  recalculateOccupancy(data);
  const shelters = data.shelters.map(enrichShelter);
  const totalCapacity = shelters.reduce((sum, s) => sum + s.capacity, 0);
  const totalOccupied = shelters.reduce((sum, s) => sum + s.occupied, 0);
  const availableSpaces = Math.max(0, totalCapacity - totalOccupied);
  const openShelters = shelters.filter((s) => s.status === 'open').length;
  const activeResidents = data.residents.filter((r) => !r.checkedOutAt).length;
  const lowStockSupplies = data.supplies.filter((item) => item.quantity <= item.minThreshold).length;

  return {
    metrics: {
      totalShelters: shelters.length,
      openShelters,
      totalCapacity,
      totalOccupied,
      checkedInPeople: totalOccupied,
      availableSpaces,
      activeResidents,
      lowStockSupplies
    },
    shelters,
    residents: data.residents,
    supplies: data.supplies
  };
}

function getAvailabilitySummary(dataFile = DEFAULT_DATA_FILE) {
  const summary = getDashboardSummary(dataFile);
  return {
    checkedInPeople: summary.metrics.checkedInPeople,
    availableSpaces: summary.metrics.availableSpaces,
    totalCapacity: summary.metrics.totalCapacity,
    shelters: summary.shelters.map((s) => ({
      id: s.id,
      name: s.name,
      status: s.status,
      checkedInPeople: s.occupied,
      availableSpaces: s.availableBeds,
      capacity: s.capacity,
      occupancyPercent: s.occupancyPercent
    }))
  };
}

function getShelterDetails(id, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  recalculateOccupancy(data);
  const shelter = data.shelters.find((s) => s.id === id);
  if (!shelter) {
    const err = new Error('Shelter not found.');
    err.statusCode = 404;
    throw err;
  }
  const activeResidents = data.residents.filter((r) => r.shelterId === id && !r.checkedOutAt);
  const supplies = data.supplies.filter((item) => item.shelterId === id);
  return {
    shelter: enrichShelter(shelter),
    activeResidents,
    supplies
  };
}

function createShelter(payload, dataFile = DEFAULT_DATA_FILE) {
  const name = String(payload.name || '').trim();
  const location = String(payload.location || '').trim();
  const capacity = Number(payload.capacity);
  if (!name || !location || !Number.isFinite(capacity) || capacity <= 0) {
    const err = new Error('Shelter name, location, and positive capacity are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  const shelter = {
    id: generateId('sh'),
    name,
    location,
    capacity: Math.floor(capacity),
    occupied: 0,
    status: payload.status === 'standby' ? 'standby' : 'open',
    contact: String(payload.contact || 'N/A').trim(),
    medicalStation: Boolean(payload.medicalStation),
    petFriendly: Boolean(payload.petFriendly),
    updatedAt: new Date().toISOString()
  };
  data.shelters.push(shelter);
  writeData(data, dataFile);
  return shelter;
}

function updateShelter(id, payload, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const shelter = data.shelters.find((s) => s.id === id);
  if (!shelter) {
    const err = new Error('Shelter not found.');
    err.statusCode = 404;
    throw err;
  }
  if (payload.status && ['open', 'full', 'standby'].includes(payload.status)) {
    shelter.status = payload.status;
  }
  shelter.updatedAt = new Date().toISOString();
  recalculateOccupancy(data);
  writeData(data, dataFile);
  return shelter;
}

function checkInResident(payload, dataFile = DEFAULT_DATA_FILE) {
  const fullName = String(payload.fullName || '').trim();
  const shelterId = String(payload.shelterId || '').trim();
  const ageGroup = ['adult', 'child', 'senior'].includes(payload.ageGroup)
    ? payload.ageGroup
    : 'adult';
  const familySize = payload.familySize === undefined ? 1 : Number(payload.familySize);
  const petCount = payload.petCount === undefined ? 0 : Number(payload.petCount);

  if (!fullName || !shelterId) {
    const err = new Error('Resident fullName and shelterId are required.');
    err.statusCode = 400;
    throw err;
  }
  if (!Number.isFinite(familySize) || familySize < 1) {
    const err = new Error('Party size must be at least 1.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  recalculateOccupancy(data);
  const shelter = data.shelters.find((s) => s.id === shelterId);
  if (!shelter) {
    const err = new Error('Target shelter not found.');
    err.statusCode = 404;
    throw err;
  }
  if (shelter.status === 'standby') {
    const err = new Error('Cannot check in to a shelter on standby.');
    err.statusCode = 409;
    throw err;
  }
  const party = Math.floor(familySize);
  if (shelter.occupied + party > shelter.capacity) {
    const err = new Error('Target shelter does not have enough available beds.');
    err.statusCode = 409;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const parsedAge = payload.age !== undefined && payload.age !== '' ? Number(payload.age) : null;
  const age = parsedAge !== null && Number.isFinite(parsedAge) && parsedAge >= 0 ? Math.floor(parsedAge) : null;
  const derivedGroup =
    payload.ageGroup && ['adult', 'child', 'senior'].includes(payload.ageGroup)
      ? payload.ageGroup
      : age !== null
        ? age < 18
          ? 'child'
          : age >= 65
            ? 'senior'
            : 'adult'
        : 'adult';

  const resident = {
    id: generateId('res'),
    fullName,
    age,
    ageGroup: derivedGroup,
    phone: String(payload.phone || 'N/A').trim() || 'N/A',
    location: String(payload.location || 'N/A').trim() || 'N/A',
    checkInDate: String(payload.checkInDate || nowIso.slice(0, 10)).trim(),
    checkInTime: String(payload.checkInTime || nowIso.slice(11, 16)).trim(),
    familySize: party,
    petCount: Number.isFinite(petCount) && petCount > 0 ? Math.floor(petCount) : 0,
    shelterId,
    specialNeeds: String(payload.specialNeeds || 'None').trim() || 'None',
    emergencyContact: String(payload.emergencyContact || payload.phone || 'N/A').trim() || 'N/A',
    checkedInAt: nowIso,
    checkedOutAt: null
  };
  data.residents.unshift(resident);
  recalculateOccupancy(data);
  writeData(data, dataFile);
  return resident;
}

function checkOutResident(id, payload = {}, dataFile = DEFAULT_DATA_FILE) {
  const opts = typeof payload === 'string' ? { dataFile: payload } : {};
  const targetFile = typeof payload === 'string' ? payload : dataFile;
  const details = typeof payload === 'object' && payload !== null ? payload : {};

  const data = readData(targetFile);
  const resident = data.residents.find((r) => r.id === id);
  if (!resident) {
    const err = new Error('Resident not found.');
    err.statusCode = 404;
    throw err;
  }
  if (!resident.checkedOutAt) {
    const nowIso = new Date().toISOString();
    resident.checkedOutAt = nowIso;
    resident.checkOutDate = String(details.checkOutDate || nowIso.slice(0, 10)).trim();
    resident.checkOutTime = String(details.checkOutTime || nowIso.slice(11, 16)).trim();
    resident.destination = String(details.destination || 'Returned home').trim() || 'Returned home';
    resident.checkOutNotes = String(details.notes || '').trim();
    recalculateOccupancy(data);
    writeData(data, targetFile);
  }
  return resident;
}

function updateResident(id, payload = {}, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  recalculateOccupancy(data);
  const resident = data.residents.find((r) => r.id === id);
  if (!resident) {
    const err = new Error('Resident not found.');
    err.statusCode = 404;
    throw err;
  }

  const nextName = payload.fullName !== undefined ? String(payload.fullName).trim() : resident.fullName;
  if (!nextName) {
    const err = new Error('Resident fullName cannot be empty.');
    err.statusCode = 400;
    throw err;
  }

  const nextShelterId = payload.shelterId !== undefined ? String(payload.shelterId).trim() : resident.shelterId;
  const nextFamilySize =
    payload.familySize !== undefined ? Number(payload.familySize) : Number(resident.familySize || 1);
  if (!Number.isFinite(nextFamilySize) || nextFamilySize < 1) {
    const err = new Error('Party size must be at least 1.');
    err.statusCode = 400;
    throw err;
  }
  const party = Math.floor(nextFamilySize);

  if (!resident.checkedOutAt) {
    const targetShelter = data.shelters.find((s) => s.id === nextShelterId);
    if (!targetShelter) {
      const err = new Error('Target shelter not found.');
      err.statusCode = 404;
      throw err;
    }
    if (targetShelter.status === 'standby') {
      const err = new Error('Cannot assign resident to a shelter on standby.');
      err.statusCode = 409;
      throw err;
    }
    const currentParty = resident.shelterId === nextShelterId ? Number(resident.familySize || 1) : 0;
    if (targetShelter.occupied - currentParty + party > targetShelter.capacity) {
      const err = new Error('Target shelter does not have enough available beds.');
      err.statusCode = 409;
      throw err;
    }
  }

  resident.fullName = nextName;
  resident.shelterId = nextShelterId;
  resident.familySize = party;

  if (payload.age !== undefined) {
    const parsedAge = payload.age !== '' && payload.age !== null ? Number(payload.age) : null;
    resident.age = parsedAge !== null && Number.isFinite(parsedAge) && parsedAge >= 0 ? Math.floor(parsedAge) : null;
    if (resident.age !== null) {
      resident.ageGroup = resident.age < 18 ? 'child' : resident.age >= 65 ? 'senior' : 'adult';
    }
  }
  if (payload.phone !== undefined) resident.phone = String(payload.phone).trim() || 'N/A';
  if (payload.location !== undefined) resident.location = String(payload.location).trim() || 'N/A';
  if (payload.checkInDate !== undefined) resident.checkInDate = String(payload.checkInDate).trim();
  if (payload.checkInTime !== undefined) resident.checkInTime = String(payload.checkInTime).trim();
  if (payload.petCount !== undefined) {
    const pets = Number(payload.petCount);
    resident.petCount = Number.isFinite(pets) && pets > 0 ? Math.floor(pets) : 0;
  }
  if (payload.specialNeeds !== undefined) resident.specialNeeds = String(payload.specialNeeds).trim() || 'None';
  if (payload.emergencyContact !== undefined) {
    resident.emergencyContact = String(payload.emergencyContact).trim() || 'N/A';
  }
  if (payload.destination !== undefined && resident.checkedOutAt) {
    resident.destination = String(payload.destination).trim() || 'Returned home';
  }
  resident.updatedAt = new Date().toISOString();

  recalculateOccupancy(data);
  writeData(data, dataFile);
  return resident;
}

function upsertSupply(payload, dataFile = DEFAULT_DATA_FILE) {
  const shelterId = String(payload.shelterId || '').trim();
  const item = String(payload.item || '').trim();
  const quantity = Number(payload.quantity);
  const minThreshold = Number(payload.minThreshold ?? 10);

  if (!shelterId || !item || !Number.isFinite(quantity) || quantity < 0) {
    const err = new Error('shelterId, item, and non-negative quantity are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  if (!data.shelters.some((s) => s.id === shelterId)) {
    const err = new Error('Target shelter not found.');
    err.statusCode = 404;
    throw err;
  }

  const now = new Date().toISOString();
  const existing = data.supplies.find(
    (s) => s.shelterId === shelterId && s.item.toLowerCase() === item.toLowerCase()
  );

  if (existing) {
    existing.quantity = Math.floor(quantity);
    if (Number.isFinite(minThreshold) && minThreshold >= 0) {
      existing.minThreshold = Math.floor(minThreshold);
    }
    existing.updatedAt = now;
    writeData(data, dataFile);
    return existing;
  }

  const supply = {
    id: generateId('sup'),
    shelterId,
    item,
    category: String(payload.category || 'food').trim(),
    quantity: Math.floor(quantity),
    unit: String(payload.unit || 'units').trim(),
    minThreshold: Number.isFinite(minThreshold) && minThreshold >= 0 ? Math.floor(minThreshold) : 10,
    updatedAt: now
  };
  data.supplies.unshift(supply);
  writeData(data, dataFile);
  return supply;
}

function registerUser(payload, dataFile = DEFAULT_DATA_FILE) {
  const name = String(payload.name || '').trim() || 'Coordinator';
  const email = String(payload.email || '').trim().toLowerCase();
  const password = String(payload.password || '');

  if (!email || !email.includes('@') || password.length < 6) {
    const err = new Error('Valid email and password (at least 6 characters) are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  if (data.users.some((u) => u.email === email)) {
    const err = new Error('An account with this email already exists.');
    err.statusCode = 409;
    throw err;
  }

  const user = {
    id: generateId('usr'),
    name,
    email,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString()
  };
  data.users.push(user);
  writeData(data, dataFile);
  return { id: user.id, name: user.name, email: user.email };
}

function authenticateUser(payload, dataFile = DEFAULT_DATA_FILE) {
  const email = String(payload.email || '').trim().toLowerCase();
  const password = String(payload.password || '');

  if (!email || !password) {
    const err = new Error('Email and password are required.');
    err.statusCode = 400;
    throw err;
  }

  const data = readData(dataFile);
  const user = data.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    const err = new Error('Invalid email or password.');
    err.statusCode = 401;
    throw err;
  }
  return { id: user.id, name: user.name, email: user.email };
}

function getCheckInHistory(filters = {}, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const shelterMap = Object.fromEntries(data.shelters.map((s) => [s.id, s.name]));
  const statusFilter = filters.status || 'all';
  const dateFilter = String(filters.date || '').trim();
  const q = String(filters.q || '').trim().toLowerCase();

  return data.residents
    .map((r) => ({
      ...r,
      shelterName: shelterMap[r.shelterId] || r.shelterId,
      status: r.checkedOutAt ? 'checked-out' : 'active'
    }))
    .filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (filters.shelterId && r.shelterId !== filters.shelterId) return false;
      if (dateFilter) {
        const recordDate = String(r.checkInDate || (r.checkedInAt || '').slice(0, 10));
        if (recordDate !== dateFilter) return false;
      }
      if (q) {
        const hay = [r.fullName, r.id, r.location, r.shelterName, r.shelterId]
          .map((v) => String(v || '').toLowerCase())
          .join(' ');
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.checkedInAt || '').localeCompare(String(a.checkedInAt || '')));
}

function searchShelters(query = '', dataFile = DEFAULT_DATA_FILE) {
  const shelters = getDashboardSummary(dataFile).shelters;
  const q = String(query || '').trim().toLowerCase();
  if (!q) return shelters;
  return shelters.filter(
    (s) =>
      s.name.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.location.toLowerCase().includes(q)
  );
}

function deleteResident(id, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const idx = data.residents.findIndex((r) => r.id === id);
  if (idx === -1) {
    const err = new Error('Resident not found.');
    err.statusCode = 404;
    throw err;
  }
  data.residents.splice(idx, 1);
  recalculateOccupancy(data);
  writeData(data, dataFile);
  return { deleted: true, id };
}

function getStatusSummary(dataFile = DEFAULT_DATA_FILE) {
  const summary = getDashboardSummary(dataFile);
  const allRecords = getCheckInHistory({ status: 'all' }, dataFile);
  const activeCount = allRecords.filter((r) => r.status === 'active').length;
  const checkedOutCount = allRecords.filter((r) => r.status === 'checked-out').length;

  const byAgeGroup = { adult: 0, child: 0, senior: 0 };
  for (const r of allRecords) {
    const grp = byAgeGroup[r.ageGroup] !== undefined ? r.ageGroup : 'adult';
    byAgeGroup[grp] += 1;
  }

  return {
    generatedAt: new Date().toISOString(),
    records: {
      totalRecords: allRecords.length,
      activeCount,
      checkedOutCount,
      totalBedsOccupied: summary.metrics.checkedInPeople,
      totalSpacesAvailable: summary.metrics.availableSpaces,
      byAgeGroup
    },
    shelters: {
      total: summary.shelters.length,
      open: summary.shelters.filter((s) => s.status === 'open').length,
      full: summary.shelters.filter((s) => s.status === 'full').length,
      standby: summary.shelters.filter((s) => s.status === 'standby').length
    },
    supplies: {
      total: summary.supplies.length,
      lowStock: summary.metrics.lowStockSupplies,
      adequate: summary.supplies.length - summary.metrics.lowStockSupplies
    },
    allRecords
  };
}

function getSafetyGuidelines(hazardFilter = '') {
  const hazards = [
    {
      id: 'flood',
      name: 'Flood Safety',
      alertLevel: 'high',
      summary: 'Move to higher ground immediately and avoid all floodwaters.',
      steps: [
        'Before: Store drinking water, charge phones, and pack waterproof document bags.',
        'During: Never walk, swim, or drive through moving floodwater ("Turn Around, Don\'t Drown").',
        'After: Stay away from downed power lines and boil tap water until declared safe.'
      ]
    },
    {
      id: 'cyclone',
      name: 'Cyclone Safety',
      alertLevel: 'critical',
      summary: 'Shelter in a reinforced interior room away from windows.',
      steps: [
        'Before: Secure loose outdoor items, board windows, and move to an open shelter early.',
        'During: Stay indoors away from glass; do not go outside during the calm eye of the storm.',
        'After: Watch for structural damage, flooding, and fallen trees before exiting shelter.'
      ]
    },
    {
      id: 'earthquake',
      name: 'Earthquake Safety',
      alertLevel: 'high',
      summary: 'Drop, Cover, and Hold On until shaking stops.',
      steps: [
        'Before: Identify sturdy tables or interior walls and keep emergency footwear near beds.',
        'During: Drop to hands and knees, cover your head/neck under sturdy shelter, and hold on.',
        'After: Expect aftershocks, evacuate damaged buildings calmly, and avoid elevators.'
      ]
    }
  ];

  const filterKey = String(hazardFilter || '').trim().toLowerCase();
  const filteredHazards = filterKey && filterKey !== 'all'
    ? hazards.filter((h) => h.id === filterKey)
    : hazards;

  return {
    title: 'Emergency Safety Guidelines',
    emergencyContacts: [
      { label: 'Emergency Services', number: '911' },
      { label: 'Disaster Helpline', number: '555-0100' },
      { label: 'Medical Dispatch', number: '555-0115' }
    ],
    hazards: filteredHazards,
    sections: [
      {
        id: 'sg-arrival',
        category: 'Before & Upon Arrival',
        tips: [
          'Check shelter availability in ShelterLog before traveling.',
          'Bring essential IDs, medications, water, and warm clothing.',
          'Register every family member and pet at the shelter check-in desk.'
        ]
      },
      {
        id: 'sg-health',
        category: 'Health & Medical Safety',
        tips: [
          'Report allergies, mobility needs, or chronic conditions during check-in.',
          'Keep walkways and emergency exits clear of luggage and cots.',
          'Wash or sanitize hands regularly and report any illness to the medical station.'
        ]
      },
      {
        id: 'sg-fire-power',
        category: 'Fire, Power & Departure',
        tips: [
          'Never use open flames, candles, or camp stoves inside shelter buildings.',
          'Keep backup generators outdoors and away from windows or vents.',
          'Complete the Shelter Check-Out form when leaving so beds are freed for others.'
        ]
      }
    ]
  };
}

function formatChecklist(items) {
  const completedCount = items.filter((i) => i.completed).length;
  const totalCount = items.length;
  const completionPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  return { items, completedCount, totalCount, completionPercent };
}

function getSafetyChecklist(dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  return formatChecklist(data.safetyChecklist);
}

function toggleSafetyChecklistItem(id, payload = {}, dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const item = data.safetyChecklist.find((i) => i.id === id);
  if (!item) {
    const err = new Error('Checklist item not found.');
    err.statusCode = 404;
    throw err;
  }
  const nextState = payload.completed !== undefined ? Boolean(payload.completed) : !item.completed;
  item.completed = nextState;
  item.completedAt = nextState ? new Date().toISOString() : null;
  writeData(data, dataFile);
  return formatChecklist(data.safetyChecklist);
}

function getEmergencyKitItems(categoryFilter = '', dataFile = DEFAULT_DATA_FILE) {
  const data = readData(dataFile);
  const items = [
    {
      id: 'kit-food',
      category: 'food',
      title: 'Food & Non-Perishable Rations',
      recommended: '3-day supply of ready-to-eat meals, canned goods, infant formula',
      shelterStock: data.supplies.filter((s) => s.category === 'food')
    },
    {
      id: 'kit-water',
      category: 'water',
      title: 'Clean Drinking Water',
      recommended: '4 liters (1 gallon) per person per day for at least 3 days',
      shelterStock: data.supplies.filter((s) => s.category === 'water')
    },
    {
      id: 'kit-medicines',
      category: 'medicines',
      title: 'Medicines & First Aid',
      recommended: '7-day prescription meds, inhalers, insulin, bandages, antiseptics',
      shelterStock: data.supplies.filter((s) => s.category === 'medical')
    },
    {
      id: 'kit-documents',
      category: 'documents',
      title: 'Essential Documents',
      recommended: 'Photo ID, medical cards, insurance papers, emergency contacts in waterproof pouch',
      shelterStock: []
    }
  ];

  const key = String(categoryFilter || '').trim().toLowerCase();
  const filtered = key && key !== 'all' ? items.filter((i) => i.category === key) : items;
  return { categories: ['food', 'water', 'medicines', 'documents'], items: filtered };
}

module.exports = {
  DEFAULT_DATA_FILE,
  getDashboardSummary,
  createShelter,
  updateShelter,
  checkInResident,
  checkOutResident,
  upsertSupply,
  registerUser,
  authenticateUser,
  getShelterDetails,
  getCheckInHistory,
  updateResident,
  deleteResident,
  searchShelters,
  getAvailabilitySummary,
  getStatusSummary,
  getSafetyGuidelines,
  getSafetyChecklist,
  toggleSafetyChecklistItem,
  getEmergencyKitItems
};
