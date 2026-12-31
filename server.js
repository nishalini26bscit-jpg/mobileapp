const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./src/store');

const PUBLIC_DIR = path.join(__dirname, 'public');
const SESSION_COOKIE = 'shelterlog_session';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      cookies[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return cookies;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  let safePath = reqPath;
  if (reqPath === '/' || reqPath === '/welcome') {
    safePath = '/welcome.html';
  } else if (reqPath === '/login') {
    safePath = '/login.html';
  } else if (reqPath === '/register') {
    safePath = '/register.html';
  } else if (reqPath === '/status') {
    safePath = '/status.html';
  } else if (reqPath === '/safety') {
    safePath = '/safety.html';
  } else if (reqPath === '/app' || reqPath === '/checkin' || reqPath === '/checkout' || reqPath === '/history') {
    safePath = '/index.html';
  }
  const resolved = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!resolved.startsWith(PUBLIC_DIR)) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }
  fs.readFile(resolved, (err, content) => {
    if (err) {
      return sendJson(res, 404, { error: 'Not found' });
    }
    const ext = path.extname(resolved);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

function createServer(dataFile = store.DEFAULT_DATA_FILE) {
  const sessions = new Map();

  function getSessionUser(req) {
    const token = parseCookies(req)[SESSION_COOKIE];
    return token ? sessions.get(token) || null : null;
  }

  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    try {
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, service: 'shelterlog-mobile' });
      }
      if (pathname === '/api/auth/me' && req.method === 'GET') {
        const user = getSessionUser(req);
        if (!user) return sendJson(res, 401, { error: 'Not authenticated' });
        return sendJson(res, 200, { user });
      }
      if (pathname === '/api/auth/login' && req.method === 'POST') {
        const user = store.authenticateUser(await readBody(req), dataFile);
        const token = crypto.randomBytes(24).toString('hex');
        sessions.set(token, user);
        return sendJson(
          res,
          200,
          { user },
          { 'Set-Cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax` }
        );
      }
      if (pathname === '/api/auth/register' && req.method === 'POST') {
        const user = store.registerUser(await readBody(req), dataFile);
        const token = crypto.randomBytes(24).toString('hex');
        sessions.set(token, user);
        return sendJson(
          res,
          201,
          { user },
          { 'Set-Cookie': `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax` }
        );
      }
      if (pathname === '/api/auth/logout' && req.method === 'POST') {
        const token = parseCookies(req)[SESSION_COOKIE];
        if (token) sessions.delete(token);
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax` }
        );
      }
      if (pathname === '/api/dashboard' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile));
      }
      if (pathname === '/api/availability' && req.method === 'GET') {
        return sendJson(res, 200, store.getAvailabilitySummary(dataFile));
      }
      if (pathname === '/api/status' && req.method === 'GET') {
        return sendJson(res, 200, store.getStatusSummary(dataFile));
      }
      if (pathname === '/api/safety' && req.method === 'GET') {
        const hazard = reqUrl.searchParams.get('hazard') || '';
        return sendJson(res, 200, store.getSafetyGuidelines(hazard));
      }
      if (pathname === '/api/safety/checklist' && req.method === 'GET') {
        return sendJson(res, 200, store.getSafetyChecklist(dataFile));
      }
      if (pathname === '/api/emergency-items' && req.method === 'GET') {
        const category = reqUrl.searchParams.get('category') || '';
        return sendJson(res, 200, store.getEmergencyKitItems(category, dataFile));
      }
      const checklistMatch = pathname.match(/^\/api\/safety\/checklist\/([^/]+)$/);
      if (checklistMatch && req.method === 'PATCH') {
        return sendJson(
          res,
          200,
          store.toggleSafetyChecklistItem(checklistMatch[1], await readBody(req), dataFile)
        );
      }
      if (pathname === '/api/shelters' && req.method === 'GET') {
        const q = reqUrl.searchParams.get('q') || '';
        return sendJson(res, 200, store.searchShelters(q, dataFile));
      }
      if (pathname === '/api/shelters' && req.method === 'POST') {
        return sendJson(res, 201, store.createShelter(await readBody(req), dataFile));
      }
      const shelterMatch = pathname.match(/^\/api\/shelters\/([^/]+)$/);
      if (shelterMatch && req.method === 'GET') {
        return sendJson(res, 200, store.getShelterDetails(shelterMatch[1], dataFile));
      }
      if (shelterMatch && req.method === 'PATCH') {
        return sendJson(res, 200, store.updateShelter(shelterMatch[1], await readBody(req), dataFile));
      }
      if (pathname === '/api/residents' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).residents);
      }
      if (pathname === '/api/history' && req.method === 'GET') {
        const filters = {
          status: reqUrl.searchParams.get('status') || 'all',
          shelterId: reqUrl.searchParams.get('shelterId') || '',
          date: reqUrl.searchParams.get('date') || '',
          q: reqUrl.searchParams.get('q') || ''
        };
        return sendJson(res, 200, store.getCheckInHistory(filters, dataFile));
      }
      if (pathname === '/api/residents' && req.method === 'POST') {
        return sendJson(res, 201, store.checkInResident(await readBody(req), dataFile));
      }
      const residentMatch = pathname.match(/^\/api\/residents\/([^/]+)$/);
      if (residentMatch && req.method === 'PATCH') {
        return sendJson(res, 200, store.updateResident(residentMatch[1], await readBody(req), dataFile));
      }
      if (residentMatch && req.method === 'DELETE') {
        return sendJson(res, 200, store.deleteResident(residentMatch[1], dataFile));
      }
      const checkoutMatch = pathname.match(/^\/api\/residents\/([^/]+)\/checkout$/);
      if (checkoutMatch && req.method === 'POST') {
        const body = await readBody(req);
        return sendJson(res, 200, store.checkOutResident(checkoutMatch[1], body, dataFile));
      }
      if (pathname === '/api/supplies' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).supplies);
      }
      if (pathname === '/api/supplies' && req.method === 'POST') {
        return sendJson(res, 201, store.upsertSupply(await readBody(req), dataFile));
      }
      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { error: 'API endpoint not found' });
      }
      serveStatic(pathname, res);
    } catch (err) {
      sendJson(res, err.statusCode || 500, { error: err.message || 'Internal server error' });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3090;
  createServer().listen(port, () => {
    console.log(`ShelterLog Mobile running at http://localhost:${port}`);
  });
}

module.exports = { createServer };
