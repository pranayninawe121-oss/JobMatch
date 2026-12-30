'use strict';
// Job listings from JSearch (OpenWeb Ninja), which reads Google for Jobs.
// The same API is sold in two places, and each has its own keys, address and header.
const DIRECT = { name: 'openwebninja.com', url: 'https://api.openwebninja.com/jsearch/search-v2', head: k => ({ 'x-api-key': k }) };
const RAPID = { name: 'RapidAPI', url: 'https://jsearch.p.rapidapi.com/search-v2', head: k => ({ 'x-rapidapi-key': k, 'x-rapidapi-host': 'jsearch.p.rapidapi.com' }) };
const tidy = k => String(k || '').trim().replace(/^["']|["']$/g, '').trim();
const seller = k => (/msh[0-9a-z]+jsn/i.test(k) ? RAPID : DIRECT);   // RapidAPI keys carry these markers
const fail = (msg, status = 502) => Object.assign(new Error(msg), { public: true, status });
const str = (v, n = 200) => (v == null ? '' : String(v)).trim().slice(0, n);
const https = u => (/^https:\/\//.test(u || '') ? String(u).slice(0, 2000) : '');

function clean(j) {
  const direct = (j.apply_options || []).find(o => o && o.is_direct && https(o.apply_link));
  const place = str(j.job_location) || [j.job_city, j.job_state, j.job_country].filter(Boolean).join(', ');
  const pay = str(j.job_salary_string, 80) || (j.job_min_salary ? [j.job_min_salary, j.job_max_salary].filter(Boolean).join('–') + (j.job_salary_period ? ' per ' + String(j.job_salary_period).toLowerCase() : '') : '');
  let text = str(j.job_description, 12000);
  const q = j.job_highlights && j.job_highlights.Qualifications;
  if (Array.isArray(q) && text.length < 1500) text += '\nQualifications:\n' + q.join('\n').slice(0, 4000);
  return { id: str(j.job_id, 400), title: str(j.job_title) || 'Untitled job', company: str(j.employer_name), location: str(place) || (j.job_is_remote ? 'Remote' : ''),
    salary: pay, posted: str(j.job_posted_at_datetime_utc, 10) || str(j.job_posted_at, 40), via: str(j.job_publisher, 80),
    url: (direct && https(direct.apply_link)) || https(j.job_apply_link), direct: !!direct, text };
}

function params(q) {
  const remote = /^remote$/i.test(q.city.trim());
  const p = new URLSearchParams({ query: remote ? q.title + ' remote' : `${q.title} in ${q.city}`, country: q.country, num_pages: String(q.pages) });
  if (remote) p.set('work_from_home', 'true');
  if (q.date && q.date !== 'all') p.set('date_posted', q.date);
  if (q.type) p.set('employment_types', q.type);
  return p;
}

function check(b) {
  const q = { title: str(b.title, 100), city: str(b.city, 80), country: str(b.country, 2).toLowerCase(), pages: Math.min(10, Math.max(1, parseInt(b.pages, 10) || 1)), date: str(b.date, 10), type: str(b.type, 12) };
  if (!q.title || !q.city || !/^[a-z]{2}$/.test(q.country)) throw fail('Add a job title, a city and a country.', 400);
  if (!['', 'all', 'today', '3days', 'week', 'month'].includes(q.date) || !['', 'FULLTIME', 'CONTRACTOR', 'PARTTIME', 'INTERN'].includes(q.type)) throw fail('Unknown filter.', 400);
  return q;
}

async function search(body, key) {
  key = tidy(key);
  const at = seller(key), url = at.url + '?' + params(check(body));
  for (let k = 0; ; k++) {
    let r;
    try { r = await fetch(url, { headers: { ...at.head(key), accept: 'application/json' }, signal: AbortSignal.timeout(80000) }); }
    catch { throw fail('JSearch took too long to answer. Try again, or search fewer pages.', 504); }
    if (r.status === 503 && k < 1) { await new Promise(s => setTimeout(s, 2000)); continue; }
    if (r.status === 401) throw fail(`JSearch did not recognise the key (read as a key from ${at.name}). Copy JSEARCH_API_KEY into Render again.`);
    if (r.status === 403) throw fail(`The JSearch key has no active plan. On ${at.name}, open JSearch and subscribe to the free plan, then try again.`);
    if (r.status === 429 || r.status === 402) throw fail('Your JSearch requests for this month are used up, or searches came too fast.', 429);
    if (!r.ok) throw fail(`JSearch answered with error ${r.status}. Try again later.`);
    const x = await r.json().catch(() => null), list = Array.isArray(x?.data) ? x.data : x?.data?.jobs;
    if (!Array.isArray(list)) throw fail('JSearch sent an answer in an unexpected format.');
    const left = r.headers.get('x-ratelimit-requests-remaining');
    return { jobs: list.map(clean).filter(j => j.id), left: left && /^\d+$/.test(left) ? +left : null };
  }
}
module.exports = { tidy, seller, search, clean, params, check, fail };
