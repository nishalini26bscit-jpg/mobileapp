const http = require('http');
const fs = require('fs');
const path = require('path');
const store = require('./src/store');

const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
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
  } else if (reqPath === '/app') {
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
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;

    try {
      if (pathname === '/api/health' && req.method === 'GET') {
        return sendJson(res, 200, { ok: true, service: 'shelterlog-mobile' });
      }
      if (pathname === '/api/dashboard' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile));
      }
      if (pathname === '/api/shelters' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).shelters);
      }
      if (pathname === '/api/shelters' && req.method === 'POST') {
        return sendJson(res, 201, store.createShelter(await readBody(req), dataFile));
      }
      const shelterMatch = pathname.match(/^\/api\/shelters\/([^/]+)$/);
      if (shelterMatch && req.method === 'PATCH') {
        return sendJson(res, 200, store.updateShelter(shelterMatch[1], await readBody(req), dataFile));
      }
      if (pathname === '/api/residents' && req.method === 'GET') {
        return sendJson(res, 200, store.getDashboardSummary(dataFile).residents);
      }
      if (pathname === '/api/residents' && req.method === 'POST') {
        return sendJson(res, 201, store.checkInResident(await readBody(req), dataFile));
      }
      const checkoutMatch = pathname.match(/^\/api\/residents\/([^/]+)\/checkout$/);
      if (checkoutMatch && req.method === 'POST') {
        return sendJson(res, 200, store.checkOutResident(checkoutMatch[1], dataFile));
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
