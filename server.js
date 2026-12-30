'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const jobs = require('./jobs'), ai = require('./ai');
const PUB = path.join(__dirname, 'public'), MOD = path.join(__dirname, 'node_modules');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// Fixed list of files, so no request can reach anything else on disk
const files = { '/': [PUB, 'index.html'], '/app.js': [PUB, 'app.js'], '/logic.js': [PUB, 'logic.js'], '/icon.svg': [PUB, 'icon.svg'], '/icon-180.png': [PUB, 'icon-180.png'], '/icon-512.png': [PUB, 'icon-512.png'], '/manifest.webmanifest': [PUB, 'manifest.webmanifest'],
  '/vendor/pdf.min.mjs': [MOD, 'pdfjs-dist/legacy/build/pdf.min.mjs'], '/vendor/pdf.worker.min.mjs': [MOD, 'pdfjs-dist/legacy/build/pdf.worker.min.mjs'], '/vendor/mammoth.min.js': [MOD, 'mammoth/mammoth.browser.min.js'] };
const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex', 'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'none'; script-src 'self'; worker-src 'self' blob:; connect-src 'self'; img-src 'self' data:; manifest-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" };
const cache = new Map();
function load(url) { if (!cache.has(url)) cache.set(url, zlib.gzipSync(fs.readFileSync(path.join(...files[url])))); return cache.get(url); }
const json = (res, code, x, more) => { res.writeHead(code, { ...HEAD, 'content-type': 'application/json', 'cache-control': 'no-store', ...more }); res.end(JSON.stringify(x)); };

// Sign-in: one password, kept as a signed cookie for 30 days. Changing the password signs everyone out.
const pass = () => process.env.APP_PASSWORD || '';
const NEED = ['ANTHROPIC_API_KEY', 'JSEARCH_API_KEY'];
const hash = v => crypto.createHash('sha256').update(v).digest(), same = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
const sign = exp => crypto.createHmac('sha256', 'jobmatch:' + pass()).update(String(exp)).digest('hex');
const make = () => { const e = Date.now() + 30 * 864e5; return e + '.' + sign(e); };
function signedIn(req) {
  const m = /(?:^|;\s*)jm=(\d+)\.([0-9a-f]{64})/.exec(req.headers.cookie || '');
  return pass().length >= 10 && !!m && +m[1] > Date.now() && same(m[2], sign(m[1]));
}
const cookie = (req, v, age) => `jm=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}` + (/^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host || '') ? '' : '; Secure');

const tries = new Map(); let allTries = 0;
setInterval(() => { tries.clear(); allTries = 0; }, 15 * 60000).unref();
const who = req => req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress;

function body(req) {
  return new Promise((ok, no) => { const c = []; let n = 0;
    req.on('data', d => { n += d.length; if (n > 400000) { no(jobs.fail('That is too much text at once.', 413)); req.destroy(); } else c.push(d); });
    req.on('end', () => { try { const x = JSON.parse(Buffer.concat(c).toString('utf8')); if (!x || typeof x !== 'object') throw 0; ok(x); } catch { no(jobs.fail('Bad request.', 400)); } }); req.on('error', no); });
}
const CV = b => { const t = String(b.cv || '').slice(0, 30000); if (t.length < 200) throw jobs.fail('Add your résumé first.', 400); return t; };
const LIST = (b, max) => { const l = Array.isArray(b.jobs) ? b.jobs.slice(0, max) : []; if (!l.length) throw jobs.fail('No jobs to compare.', 400);
  return l.map(j => ({ id: String(j.id).slice(0, 400), title: String(j.title || '').slice(0, 200), company: String(j.company || '').slice(0, 200), location: String(j.location || '').slice(0, 200), text: String(j.text || '').slice(0, 12000) })); };
const API = {
  '/api/profile': b => ai.profile(CV(b), jobs.tidy(process.env.ANTHROPIC_API_KEY)),
  '/api/search': b => jobs.search(b, process.env.JSEARCH_API_KEY),
  '/api/skim': async b => ({ jobs: await ai.skim(CV(b), LIST(b, 20), jobs.tidy(process.env.ANTHROPIC_API_KEY)) }),
  '/api/score': async b => ({ jobs: await ai.score(CV(b), LIST(b, 3), (Array.isArray(b.topics) ? b.topics : []).slice(0, 40).map(t => String(t).slice(0, 60)), jobs.tidy(process.env.ANTHROPIC_API_KEY)) }),
};

const server = http.createServer(async (req, res) => {
  try {
    const url = req.url.split('?')[0];
    if (url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
    if (url === '/api/me' && req.method === 'GET') {
      const inn = signedIn(req);
      return json(res, 200, { in: inn, setup: pass().length < 10 ? ['APP_PASSWORD'] : [], missing: inn ? NEED.filter(k => !process.env[k]) : [] });
    }
    if (url.startsWith('/api/')) {
      if (req.method !== 'POST') return json(res, 405, { error: 'Not allowed.' });
      if (!/^application\/json/.test(req.headers['content-type'] || '') || !['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) return json(res, 403, { error: 'Not allowed.' });
      if (url === '/api/login') {
        if (pass().length < 10) return json(res, 503, { error: 'Set APP_PASSWORD in Render first, with at least 10 characters.' });
        const ip = who(req), n = (tries.get(ip) || 0) + 1; tries.set(ip, n);
        if (n > 10 || ++allTries > 60) return json(res, 429, { error: 'Too many tries. Wait 15 minutes.' });
        if (!same(String((await body(req)).password || ''), pass())) return json(res, 401, { error: 'That password is not right.' });
        tries.delete(ip); return json(res, 200, { ok: true }, { 'set-cookie': cookie(req, make(), 30 * 86400) });
      }
      if (url === '/api/logout') return json(res, 200, { ok: true }, { 'set-cookie': cookie(req, '', 0) });
      if (!signedIn(req)) return json(res, 401, { error: 'Please sign in again.', login: true });
      if (!Object.hasOwn(API, url)) return json(res, 404, { error: 'Not found.' });
      const key = url === '/api/search' ? 'JSEARCH_API_KEY' : 'ANTHROPIC_API_KEY';
      if (!process.env[key]) return json(res, 503, { error: `Add ${key} in Render first.` });
      return json(res, 200, await API[url](await body(req)));
    }
    if (!Object.hasOwn(files, url)) { res.writeHead(404, HEAD); return res.end('Not found'); }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, HEAD); return res.end(); }
    const f = load(url);
    res.writeHead(200, { ...HEAD, 'content-type': TYPES[path.extname(files[url][1])], 'content-length': f.length, 'content-encoding': 'gzip', 'cache-control': url.startsWith('/vendor/') ? 'public, max-age=604800' : 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : f);
  } catch (e) {
    if (!e.public) console.error('Error:', e.message);   // never logs résumé or job text
    if (!res.headersSent) json(res, e.public ? e.status : 500, { error: e.public ? e.message : 'Something went wrong on the server.' }); else res.end();
  }
});
if (require.main === module) server.listen(process.env.PORT || 3000, () => console.log('JobMatch is running'));
module.exports = server;
