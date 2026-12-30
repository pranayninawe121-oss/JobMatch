// Pure rules shared by the page and the tests
(function (root) {
  const blocked = j => (j.reqs || []).some(q => q.blocker && q.got === 'no');
  function pct(j) {
    if (!j.reqs || !j.reqs.length) return null;
    let a = 0, b = 0;
    for (const q of j.reqs) { const w = q.need === 'must' ? 3 : 1; b += w; a += w * (q.got === 'yes' ? 1 : q.got === 'part' ? .5 : 0); }
    const p = Math.round(100 * a / b);
    return blocked(j) ? Math.min(p, 50) : p;
  }
  const cnt = (j, g) => (j.reqs || []).filter(q => q.got === g).length;
  const word = p => p >= 75 ? 'Strong match' : p >= 50 ? 'Possible match' : 'Weak match';
  // The same job is often listed on several sites, so compare title, company and city as well as the id
  const norm = s => String(s || '').toLowerCase().replace(/\(?\b[mwfdx](\s*[\/|]\s*[mwfdx])+\b\)?/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const sig = j => [norm(j.title), norm(j.company), norm(String(j.location).split(',')[0])].join('|');
  function fresh(found, known) {
    const seen = new Set(known), out = [];
    for (const j of found) { const s = sig(j); if (seen.has(j.id) || seen.has(s)) continue; seen.add(j.id); seen.add(s); out.push(j); }
    return out;
  }
  const chunk = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
  // "2 days ago" from a yyyy-mm-dd date; other text passes through
  function ago(d, now = new Date()) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); if (!m) return d || '';
    const n = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(+m[1], m[2] - 1, +m[3])) / 864e5);
    return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 14 ? n + ' days ago' : n < 60 ? Math.round(n / 7) + ' weeks ago' : Math.round(n / 30) + ' months ago';
  }
  const api = { ago, blocked, pct, cnt, word, sig, fresh, chunk };
  if (typeof module === 'object') module.exports = api; else root.Logic = api;
})(this);
