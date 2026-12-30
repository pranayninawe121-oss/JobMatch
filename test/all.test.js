'use strict';
const test = require('node:test'), assert = require('node:assert');
process.env.APP_PASSWORD = 'correct horse'; process.env.ANTHROPIC_API_KEY = 'a'; process.env.JSEARCH_API_KEY = 'j'; process.env.DAILY_CALLS = '40';
const L = require('../public/logic'), jobs = require('../jobs'), ai = require('../ai'), server = require('../server');
const real = globalThis.fetch, q = (need, got, blocker) => ({ r: 'x', need, got, blocker });
const reply = (x, status = 200, h = {}) => new Response(JSON.stringify(x), { status, headers: h });
const claude = x => reply({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: typeof x === 'string' ? x : JSON.stringify(x) }] });
let base; test.before(() => new Promise(ok => server.listen(0, () => { base = 'http://localhost:' + server.address().port; ok(); }))); test.after(() => server.close());
test.afterEach(() => { globalThis.fetch = real; });
const post = (p, b, cookie) => real(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: JSON.stringify(b) });
const login = async () => (await post('/api/login', { password: 'correct horse' })).headers.get('set-cookie').split(';')[0];

test('match: must-haves weigh three times, partly counts half, blockers cap at 50', () => {
  assert.equal(L.pct({ reqs: [q('must', 'yes'), q('nice', 'no')] }), 75);
  assert.equal(L.pct({ reqs: [q('must', 'part'), q('nice', 'yes')] }), 63);
  assert.equal(L.pct({ reqs: [q('must', 'yes'), q('must', 'yes'), q('nice', 'no', true)] }), 50);
  assert.equal(L.pct({}), null);
});
test('the same job on two sites is listed once', () => {
  const a = { id: '1', title: 'IT Engineer (m/w/d)', company: 'Acme GmbH', location: 'Berlin, Germany' }, b = { ...a, id: '2', title: 'IT engineer', location: 'Berlin' }, c = { ...a, id: '3', location: 'Pune' };
  assert.deepEqual(L.fresh([a, b, c], []).map(j => j.id), ['1', '3']);
  assert.equal(L.fresh([b], [a.id, L.sig(a)]).length, 0);
});
test('ad dates read naturally', () => {
  const n = new Date(2026, 11, 30, 10);
  assert.deepEqual(['2026-12-30', '2026-12-29', '2026-12-25', '2026-12-02', '3 days ago', ''].map(d => L.ago(d, n)), ['Today', 'Yesterday', '5 days ago', '4 weeks ago', '3 days ago', '']);
});
test('search request and cleaned listing', () => {
  const p = jobs.params(jobs.check({ title: 'MDM', city: 'remote', country: 'IN', pages: 99, date: 'week' }));
  assert.equal(p.get('work_from_home'), 'true'); assert.equal(p.get('num_pages'), '10'); assert.equal(p.get('country'), 'in');
  assert.throws(() => jobs.check({ title: 'x', city: 'y', country: '../' }));
  const j = jobs.clean({ job_id: 'a', job_title: 'T', job_apply_link: 'javascript:alert(1)', apply_options: [{ is_direct: true, apply_link: 'https://acme.example/1' }] });
  assert.equal(j.url, 'https://acme.example/1'); assert.equal(jobs.clean({ job_apply_link: 'javascript:1' }).url, '');
});
test('nothing works without signing in, and a changed cookie is refused', async () => {
  for (const p of ['/api/search', '/api/score', '/api/skim', '/api/profile']) assert.equal((await post(p, {})).status, 401);
  assert.equal((await post('/api/login', { password: 'wrong' })).status, 401);
  const c = await login(); assert.equal((await (await real(base + '/api/me', { headers: { cookie: c } })).json()).in, true);
  const bad = c.replace(/=(\d+)/, (_, n) => '=' + (+n + 1)); assert.equal((await (await real(base + '/api/me', { headers: { cookie: bad } })).json()).in, false);
  assert.equal((await real(base + '/../server.js')).status, 404); assert.equal((await real(base + '/healthz')).status, 200);
});
test('search accepts both answer shapes and explains errors', async () => {
  const c = await login(), b = { title: 'MDM', city: 'Berlin', country: 'de', pages: 1 };
  globalThis.fetch = async () => reply({ data: { jobs: [{ job_id: '1', job_title: 'A' }], cursor: null } }, 200, { 'x-ratelimit-requests-remaining': '97' });
  let r = await (await post('/api/search', b, c)).json(); assert.equal(r.jobs.length, 1); assert.equal(r.left, 97);
  globalThis.fetch = async () => reply({ data: [{ job_id: '1' }] }); assert.equal((await (await post('/api/search', b, c)).json()).jobs.length, 1);
  globalThis.fetch = async () => reply({}, 429); r = await post('/api/search', b, c); assert.equal(r.status, 429); assert.match((await r.json()).error, /used up/);
});
test('both kinds of JSearch key work, stray spaces are ignored, and refusals say why', async () => {
  const b = { title: 'MDM', city: 'Berlin', country: 'de', pages: 1 }; let seen;
  globalThis.fetch = async (u, o) => { seen = [new URL(u).host, o.headers]; return reply({ data: { jobs: [] } }); };
  await jobs.search(b, ' "ak_123"\n'); assert.equal(seen[0], 'api.openwebninja.com'); assert.equal(seen[1]['x-api-key'], 'ak_123');
  const k = 'a1b2c3d4e5msh0123456789abcdep1a2b3jsn0123456789ab';
  await jobs.search(b, k); assert.equal(seen[0], 'jsearch.p.rapidapi.com'); assert.equal(seen[1]['x-rapidapi-key'], k); assert.ok(!seen[1]['x-api-key']);
  globalThis.fetch = async () => reply({}, 401); await assert.rejects(() => jobs.search(b, 'x'), /did not recognise/);
  globalThis.fetch = async () => reply({}, 403); await assert.rejects(() => jobs.search(b, 'x'), /no active plan/);
});
test('Claude answers are checked, and a refused format is retried without it', async () => {
  let n = 0; const seen = [];
  globalThis.fetch = async (u, o) => { seen.push(JSON.parse(o.body)); return n++ ? claude('Here: {"jobs":[{"n":1,"sum":"ok","reqs":[{"r":"SOTI","need":"odd","got":"maybe"}]},{"n":9,"reqs":[]}]}') : reply({ error: { message: 'output_config: not supported' } }, 400); };
  const o = await ai.score('cv', [{ id: 'x', title: 'T', text: 'ad' }], [], 'k');
  assert.equal(o.length, 1); assert.deepEqual([o[0].id, o[0].reqs[0].need, o[0].reqs[0].got], ['x', 'nice', 'no']);
  assert.ok(seen[0].output_config && !seen[1].output_config);
});
test('the daily Claude limit stops further calls', async () => {
  globalThis.fetch = async () => claude({ jobs: [] });
  await assert.rejects(async () => { for (let i = 0; i < 60; i++) await ai.skim('cv', [{ id: '1', text: '' }], 'k'); }, /daily limit/);
});
