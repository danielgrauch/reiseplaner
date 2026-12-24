'use strict';
// Strictly local-only development adapter. This module is NOT loaded by Azure Functions.
const http = require('node:http');
const { localStore } = require('./storage');
const { handleRequest } = require('./router');
const db = localStore();
const identities = {
  daniel: { provider: 'local-test', subject: 'daniel-local', name: 'Daniel Demo' },
  rainer: { provider: 'local-test', subject: 'rainer-local', name: 'Rainer Demo' }
};
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/dev-mode') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ enabled: true, users: Object.keys(identities) }));
      return;
    }
    if (!url.pathname.startsWith('/api/')) { res.writeHead(404).end(); return; }
    const chunks = []; let length = 0;
    for await (const chunk of req) { length += chunk.length; if (length > 25000) { res.writeHead(413).end(); return; } chunks.push(chunk); }
    let body = null;
    if (chunks.length) { try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { res.writeHead(400).end('Invalid JSON'); return; } }
    const user = (req.headers['x-dev-user'] || 'daniel').toString();
    const result = await handleRequest({ method: req.method, pathname: url.pathname, body,
      headers: req.headers, db, identity: identities[user] });
    res.writeHead(result.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(result.jsonBody));
  } catch (error) { console.error(error); res.writeHead(500).end(JSON.stringify({ error: 'Serverfehler' })); }
}).listen(7071, '127.0.0.1', () => console.log('Reiseplaner lokale API: http://127.0.0.1:7071'));
