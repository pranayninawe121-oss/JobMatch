{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const {pct,blocked,cnt,word,sig,fresh,chunk}=Logic,PLACES=[['Berlin','de'],['Mumbai','in'],['Bengaluru','in'],['Pune','in'],['Hyderabad','in'],['remote','in'],['remote','de']];
const pname=([c,k])=>c==='remote'?'Remote, '+[...$('country').options].find(o=>o.value===k)?.text:c;
const R=(r,need,got,why,fix,topic,blocker)=>({r,need,got,why,fix,topic,blocker});
const EX=[
 {id:'ex1',title:'Endpoint engineer (example)',company:'Made-up Logistics',location:'Berlin',sum:'Close fit on device management; Azure is the main hole.',full:true,cv:['Number of devices managed','Patch compliance results'],reqs:[R('3+ years running an MDM platform','must','yes','Several years as MDM lead'),R('Windows and iOS support','must','yes','Listed in current role'),R('Service desk process','must','yes','Built the ticket system'),R('Microsoft Entra ID','must','part','Has Microsoft 365 admin, no Entra ID named','Set up a free test tenant and practise conditional access','Entra ID'),R('PowerShell scripting','nice','no','Not in the résumé','Automate one weekly task and add it to the résumé','PowerShell')]},
 {id:'ex2',title:'Workplace IT lead (example)',company:'Sample Studio',location:'Remote, Germany',sum:'Experience fits, but the ad asks for fluent German.',full:true,cv:[],reqs:[R('Lead office IT for 150+ people','must','yes','Runs IT for a similar size'),R('Vendor management','must','yes','Manages hardware suppliers'),R('German at C1','must','no','No German level given','State your level; if below C1, ask whether English is enough','German level',true),R('PowerShell scripting','nice','no','Not in the résumé','Automate one weekly task and add it to the résumé','PowerShell')]}];
const BLANK=()=>({cv:'',file:'',prof:null,jobs:[],gone:[],places:[['Berlin','de']],stale:false,open:'ex1',form:{}});
let S=BLANK(),ctl=null,limit=40,left=null;
const FORM=['titles','date','jtype','pages','depth','cvtext','ad','show','sort','q'];
/* everything is kept in this browser only */
const db=new Promise(ok=>{try{const r=indexedDB.open('jobmatch',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)}catch{ok(null)}});
const load=async()=>{const d=await db;return d&&new Promise(ok=>{const q=d.transaction('kv').objectStore('kv').get('state');q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)})};
let kt=0;async function flush(){clearTimeout(kt);kt=0;const d=await db;try{d?.transaction('kv','readwrite').objectStore('kv').put(JSON.parse(JSON.stringify(S)),'state')}catch{}}
function keep(){for(const f of FORM)S.form[f]=$(f).value;clearTimeout(kt);kt=setTimeout(flush,300)}
addEventListener('pagehide',()=>kt&&flush());
const say=(t)=>{$('msg').textContent=t};
const real=()=>S.jobs.length>0;

/* view */
function draw(){
 const all=real()?S.jobs:EX,q=$('q').value.trim().toLowerCase(),sh=$('show').value,so=$('sort').value;
 let L=all.filter(j=>{const p=pct(j);if(sh==='saved'||sh==='applied'){if(!j[sh])return false}else if(sh==='un'){if(p!==null)return false}else if(p===null&&S.jobs.some(x=>x.reqs))return false;else if(sh!=='scored'&&!(p>=+sh))return false;return !q||JSON.stringify([j.title,j.company,j.location,(j.reqs||[]).map(x=>x.r)]).toLowerCase().includes(q)});
 const miss=j=>cnt(j,'no')+cnt(j,'part');
 L=L.map((j,i)=>[j,i]).sort(([a,i],[b,k])=>{const pa=pct(a),pb=pct(b);if((pa===null)!==(pb===null))return pa===null?1:-1;if(pa===null&&so!=='new')return(b.fit??-1)-(a.fit??-1);return so==='new'?k-i:so==='gaps'?miss(a)-miss(b):(pb??0)-(pa??0)}).map(x=>x[0]);
 $('further').hidden=L.length<=limit;$('list').innerHTML=L.slice(0,limit).map(job).join('')||'<p>No jobs match this filter.</p>';
 const sc=all.filter(j=>pct(j)!==null),best=sc.reduce((m,j)=>!m||pct(j)>pct(m)?j:m,null),G={};
 for(const j of sc){const seen=new Set;for(const x of j.reqs)if(x.got!=='yes'){const t=(x.topic||x.r).trim(),k=t.toLowerCase();if(!seen.has(k)){seen.add(k);(G[k]??={t,n:0}).n++}}}
 const gs=Object.values(G).sort((a,b)=>b.n-a.n).slice(0,6);
 $('sum').innerHTML=best?`<div><p>${real()?'Best match':'Best match (example)'}</p><p class="big">${pct(best)}%</p><p style="margin-top:8px"><b>${esc(best.title)}</b><br>${esc(best.company)}</p></div><div><h2>${gs.length?'Gaps that come up most':'No gaps found'}</h2>${gs.map(g=>`<div class="g"><span>${esc(g.t)}</span><i style="width:${100*g.n/sc.length}%"></i><span>${g.n} of ${sc.length} ${sc.length===1?'job':'jobs'}</span></div>`).join('')}</div>`:'<p>Jobs found, none scored yet.</p>';
 const un=S.jobs.filter(j=>!j.reqs).length;$('more').hidden=!un;$('more').textContent=`Score ${Math.min(9,un)} more`;$('show').querySelector('[value=un]').textContent=`Not scored (${un})`;
 $('rescore').hidden=!(S.stale&&S.jobs.some(j=>j.reqs));$('clear').hidden=!real()&&!S.cv;
 $('prof').hidden=!S.prof;if(S.prof){$('head').textContent=S.prof.headline||'';$('skills').textContent=(S.prof.skills||[]).join(', ')}
 if(S.file){$('fname').textContent=S.file;$('fmeta').textContent=S.cv.split(/\s+/).length+' words read. Choose another file to replace it.'}
 const b=!!ctl;for(const i of['usetext','scoread','more','rescore','clear','file'])$(i).disabled=b;$('stop').hidden=!b;cost()
}
const titles=()=>[...new Set($('titles').value.split(',').map(s=>s.trim()).filter(Boolean))].slice(0,5);
function cost(){const t=titles().length,p=S.places.length,n=t*p*$('pages').value,over=n>60;
 $('cost').textContent=!t?'Add a job title, or upload your résumé to fill these in.':!p?'Choose at least one place.':`${t} ${t===1?'title':'titles'} in ${p} ${p===1?'place':'places'}: up to ${n*10} jobs, using up to ${n} JSearch ${n===1?'request':'requests'}.${left!==null?` You have ${left} left.`:' The free plan has 100 a month.'}${over?' That is over the limit of 60 per search, so choose fewer.':''}`;
 $('search').disabled=!!ctl||!t||!p||over;
 $('places').innerHTML=[...PLACES,...S.places.filter(x=>!PLACES.some(y=>y+''===x+''))].map(x=>`<button type="button" data-p="${esc(x.join('|'))}" aria-pressed="${S.places.some(y=>y+''===x+'')}">${esc(pname(x))}</button>`).join('')}
function job(j){
 const p=pct(j),o=S.open===j.id&&j.reqs,ex=!real(),link=/^https:\/\//.test(j.url||'');
 const seg=['yes','part','no'].map((g,i)=>{const n=cnt(j,g);return n?`<i class="${['met','part','no'][i]}" style="flex:${n}"></i>`:''}).join('');
 return `<article class="job"><div class="h"><div class="pct">${p===null?'–':p+'%'}<small>${p===null?(j.fit==null?'Not scored':'Skimmed '+j.fit+'/10'):word(p)}</small></div>
 <div><h3>${link?`<a href="${esc(j.url)}" target="_blank" rel="noopener">${esc(j.title)}</a>`:esc(j.title)}</h3><p class="sm dim">${[j.company,j.location,j.salary,j.posted,j.via&&'via '+j.via].filter(Boolean).map(esc).join(' · ')}</p>
 ${p===null?(j.note?`<p class="sm" style="margin-top:4px">${esc(j.note)}</p>`:''):`<div class="seg">${seg}</div><p class="sm" style="margin-top:5px">${cnt(j,'yes')} met, ${cnt(j,'part')} partly, ${cnt(j,'no')} missing${j.applied?' · Applied':j.saved?' · Saved':''}</p>`}</div>
 ${j.reqs?`<button data-a="open" data-id="${esc(j.id)}" aria-expanded="${!!o}">${o?'Hide gaps':'See gaps'}</button>`:`<button data-a="score" data-id="${esc(j.id)}" ${ctl?'disabled':''}>Score</button>`}</div>${o?body(j,ex,link):''}</article>`}
function body(j,ex,link){
 const li=(x,gap)=>`<li><b>${esc(x.r)}</b> ${x.need==='must'?'<span class="tag">Must-have</span>':'<span class="tag" style="border-style:dashed">Nice to have</span>'}${x.blocker&&x.got==='no'?' <span class="tag" style="background:var(--pink)">Likely deal-breaker</span>':''}<div class="sm dim">${esc(x.why)}</div>${gap&&x.fix?`<div class="sm" style="margin-top:4px"><b>To close it:</b> ${esc(x.fix)}</div>`:''}</li>`;
 const by=g=>j.reqs.filter(x=>x.got===g).sort((a,b)=>(b.need==='must')-(a.need==='must'));
 const sec=(t,l,c,g)=>l.length?`<div style="--c:${c}"><h4>${t}</h4><ul>${l.map(x=>li(x,g)).join('')}</ul></div>`:'';
 const gaps=sec('Missing',by('no'),'var(--miss)',1)+sec('Partly met',by('part'),'light-dark(#ff9db4,#c25b78)',1);
 return `<div class="body"><p style="max-width:70ch">${esc(j.sum)}</p>${ex||j.text.length>700?'':'<p class="warn sm">The listing had very little text. Treat this match as rough and check the full ad.</p>'}
 <div class="reqs"><div style="display:grid;gap:22px">${gaps||'<p>No gaps found in this ad.</p>'}</div>${sec('Met',by('yes'),'var(--green)',0)}</div>
 ${j.cv?.length?`<p style="max-width:75ch"><b>Worth adding to your résumé, if true:</b> ${j.cv.map(esc).join('; ')}</p>`:''}
 ${ex?'':`<div class="row">${link?`<a href="${esc(j.url)}" target="_blank" rel="noopener"><b>${j.direct?'Apply on company site':'Open job ad'}</b></a>`:''}<button data-a="saved" data-id="${esc(j.id)}" aria-pressed="${!!j.saved}">${j.saved?'Saved':'Save'}</button><button data-a="applied" data-id="${esc(j.id)}" aria-pressed="${!!j.applied}">${j.applied?'Applied':'Mark applied'}</button><button data-a="copy" data-id="${esc(j.id)}">Copy gaps</button><button data-a="del" data-id="${esc(j.id)}">Remove</button></div>`}</div>`}

/* reading files */
const lib=()=>new Promise((ok,no)=>{if(window.mammoth)return ok();const s=document.createElement('script');s.src='/vendor/mammoth.min.js';s.onload=ok;s.onerror=()=>no({msg:'The file reader could not load. Paste the text instead.'});document.head.append(s)});
async function read(f){
 if(f.size>1e7)throw{msg:'That file is over 10 MB. Try a smaller one or paste the text.'};
 const n=f.name.toLowerCase();
 if(n.endsWith('.pdf')){const pdfjsLib=await import('/vendor/pdf.min.mjs').catch(()=>{throw{msg:'The file reader could not load. Paste the text instead.'}});pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.mjs';
  const d=await pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;let t='';
  for(let i=1;i<=Math.min(d.numPages,15);i++){const c=await(await d.getPage(i)).getTextContent();t+=c.items.map(x=>x.str+(x.hasEOL?'\n':'')).join('')+'\n'}return t}
 if(n.endsWith('.docx')){await lib();return(await mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()})).value}
 if(/\.(txt|md)$/.test(n))return f.text();
 throw{msg:'Use a PDF, .docx or text file. Older .doc files need saving as .docx or PDF first.'}}

/* server */
async function api(path,b){
 let r;try{r=await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b),signal:ctl?.signal})}catch(e){throw e.name==='AbortError'?{code:'cancelled'}:{msg:'The server could not be reached. Check your connection and try again.'}}
 const x=await r.json().catch(()=>({error:'The server did not answer properly. Try again in a minute.'}));
 if(r.ok)return x;if(x.login)gate('Your sign-in ran out. Your jobs are still here.');throw{msg:x.error||'Something went wrong.',status:r.status}}
async function each(list,n,f){const q=[...list];let err=null;await Promise.all(Array.from({length:n},async()=>{while(q.length&&!err&&!ctl.signal.aborted)try{await f(q.shift())}catch(e){err??=e}}));if(ctl.signal.aborted)throw{code:'cancelled'};return err}
const slim=(j,n)=>({id:j.id,title:j.title,company:j.company,location:j.location,text:j.text.slice(0,n)});
async function profile(){
 say('Reading your résumé…');S.prof=await api('profile',{cv:S.cv});
 if(S.prof.titles.length)$('titles').value=S.prof.titles.join(', ');
 say('Résumé read. Check the job titles and places, then search.')}
async function setCV(t,file){
 t=t.replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();
 if(t.length<200)throw{msg:'Hardly any text was found. If the file is a scan or a picture, paste the text instead.'};
 if(S.cv&&t!==S.cv&&S.jobs.some(j=>j.reqs))S.stale=true;
 S.cv=t;S.file=file;$('cvtext').value=t;draw();await profile()}
async function score(list){
 const topics=[...new Set(S.jobs.flatMap(j=>(j.reqs||[]).map(x=>x.topic).filter(Boolean)))].slice(0,40);
 const {jobs}=await api('score',{cv:S.cv,topics,jobs:list.map(j=>slim(j,12000))});let n=0;
 for(const o of jobs){const j=list.find(x=>x.id===o.id);if(!j)continue;n++;Object.assign(j,{reqs:o.reqs,sum:o.sum,cv:o.cv});for(const k of['title','company','location'])if(!j[k])j[k]=o[k]||(k==='title'?'Untitled job':'')}
 return n}
async function scoreJobs(js){
 let done=0;const t=()=>say(`Comparing jobs with your résumé: ${done} of ${js.length} done…`);t();
 const err=await each(chunk(js,3),2,async c=>{const k=await score(c);done+=k;const b=S.jobs.filter(j=>j.reqs).sort((a,b)=>pct(b)-pct(a))[0];if(b&&!S.jobs.some(j=>j.id===S.open))S.open=b.id;keep();draw();t()});
 if(err)throw{msg:`${err.msg||'Something went wrong.'} ${done} of ${js.length} jobs were scored.`};return done}
async function find(){
 const co=titles().flatMap(t=>S.places.map(([city,country])=>({title:t,city,country,pages:+$('pages').value,date:$('date').value,type:$('jtype').value}))),found=[];let n=0;
 const t=()=>say(`Searching job sites: ${n} of ${co.length} searches done, ${found.length} jobs so far…`);t();
 const err=await each(co,3,async q=>{const r=await api('search',q);if(r.left!==null)left=r.left;found.push(...r.jobs);n++;t()});
 if(err&&!found.length)throw err;
 const got=fresh(found,[...S.gone,...S.jobs.flatMap(j=>[j.id,sig(j)])]);
 if(!got.length){say(found.length?'No new jobs. Everything found is already in your list.':'No jobs found. Try broader titles, more places or an older posting date.');return}
 const depth=+$('depth').value;S.jobs.push(...got);keep();draw();let warn=err?` Some searches failed: ${err.msg}`:'';
 let best=got;
 if(got.length>depth){let k=0;const u=()=>say(`Skimming ${got.length} new jobs: ${k} done…`);u();
  const e=await each(chunk(got,20),3,async c=>{const {jobs}=await api('skim',{cv:S.cv,jobs:c.map(j=>slim(j,3500))});for(const o of jobs){const j=c.find(x=>x.id===o.id);if(j){j.fit=o.fit;j.note=o.note}}k+=c.length;u();keep()});
  if(e)warn+=` Not every job was skimmed: ${e.msg}`;
  best=got.filter(j=>j.fit>=4).sort((a,b)=>b.fit-a.fit).slice(0,depth);
  if(!best.length){$('show').value='un';say(`${got.length} new jobs found, but none looked like a good fit. They are listed under Not scored.`+warn);return}}
 const d=await scoreJobs(best);say(`${got.length} new ${got.length===1?'job':'jobs'} found, best ${d} scored in full.${got.length>d?' The rest are under Show: Not scored.':''}${warn}`)}
async function run(f){if(ctl)return;ctl=new AbortController;draw();try{await f()}catch(e){say(e?.code==='cancelled'?'Stopped. Anything already scored is kept.':e?.msg||'Something went wrong. Try again.')}finally{ctl=null;keep();draw()}}
const needCV=()=>{if(!S.cv)throw{msg:'Add your résumé first.'}};

/* events */
const take=f=>f&&run(async()=>{say('Opening '+f.name+'…');let t;try{t=await read(f)}catch(e){throw e.msg?e:{msg:'That file could not be read. It may be damaged or password-protected. Paste the text instead.'}}await setCV(t,f.name)});
$('file').onchange=e=>{take(e.target.files[0]);e.target.value=''};
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');take(e.dataTransfer.files[0])};
$('usetext').onclick=()=>run(()=>setCV($('cvtext').value,'Pasted résumé'));
$('search').onclick=()=>run(async()=>{needCV();await find()});
$('stop').onclick=()=>ctl?.abort();
$('scoread').onclick=()=>run(async()=>{needCV();const t=$('ad').value.trim();if(t.length<150)throw{msg:'Paste the full job ad, including its requirements.'};
 const j={id:'ad'+Date.now(),title:'',company:'',location:'',text:t};say('Comparing the ad with your résumé…');if(!await score([j]))throw{msg:'No requirements were found in that text. Paste the full ad.'};$('show').value='scored';S.jobs.push(j);S.open=j.id;$('ad').value='';say(`${j.title}: ${pct(j)}% match.`)});
$('more').onclick=()=>run(async()=>{needCV();const n=await scoreJobs(S.jobs.filter(j=>!j.reqs).sort((a,b)=>(b.fit??-1)-(a.fit??-1)).slice(0,9));say(n+' more scored.')});
$('rescore').onclick=()=>run(async()=>{const js=S.jobs.filter(j=>j.reqs);let n=0;for(let i=0;i<js.length;i+=3){say(`Rescoring ${n} of ${js.length}…`);n+=await score(js.slice(i,i+3));draw()}S.stale=false;say(n+' jobs rescored with your new résumé.')});
let sure=0;$('clear').onclick=()=>{if(!sure){sure=setTimeout(()=>{sure=0;$('clear').textContent='Clear'},4000);$('clear').textContent='Clear résumé and all jobs?';return}clearTimeout(sure);sure=0;$('clear').textContent='Clear';S=BLANK();for(const i of['titles','cvtext','ad','q'])$(i).value='';$('show').value='scored';$('fname').textContent='Choose or drop a file';$('fmeta').textContent='PDF, Word (.docx) or text, up to 10 MB';keep();draw();say('Cleared.')};
$('list').onclick=async e=>{const b=e.target.closest('button[data-a]');if(!b)return;const{a,id}=b.dataset,j=S.jobs.find(x=>x.id===id);
 if(a==='open')S.open=S.open===id?'':id;else if(!j)return;
 else if(a==='score')return run(async()=>{needCV();await scoreJobs([j]);S.open=id;say(pct(j)===null?'That job could not be scored.':`${j.title}: ${pct(j)}% match.`)});
 else if(a==='del'){S.jobs=S.jobs.filter(x=>x!==j);S.gone.push(j.id,sig(j))}
 else if(a==='copy'){const t=`${j.title}, ${j.company}: ${pct(j)}% match\n${j.url||''}\n\n`+j.reqs.filter(x=>x.got!=='yes').map(x=>`- ${x.r} (${x.got==='no'?'missing':'partly met'}, ${x.need==='must'?'must-have':'nice to have'}): ${x.fix}`).join('\n');try{await navigator.clipboard.writeText(t);b.textContent='Copied'}catch{b.textContent='Copy was blocked'}return}
 else j[a]=!j[a];
 keep();draw();document.querySelector(`#list button[data-a="${a}"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true})};
for(const i of['q','show','sort'])$(i).oninput=()=>{limit=40;keep();draw()};
$('further').onclick=()=>{limit+=40;draw()};
for(const i of['titles','date','jtype','pages','depth','cvtext','ad'])$(i).addEventListener('input',()=>{keep();cost()});
$('places').onclick=e=>{const v=e.target.dataset?.p;if(!v)return;const p=v.split('|'),i=S.places.findIndex(x=>x+''===p+'');i<0?S.places.push(p):S.places.splice(i,1);keep();cost();$('places').querySelector(`[data-p="${CSS.escape(v)}"]`)?.focus()};
$('addplace').onclick=()=>{let c=$('place').value.replace(/[|,]/g,' ').trim();if(!c)return $('place').focus();if(/^remote$/i.test(c))c='remote';const p=[c,$('country').value];if(!S.places.some(x=>x+''===p+''))S.places.push(p);$('place').value='';keep();cost()};
$('place').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('addplace').click()}};
/* sign in */
function gate(m,can=true){$('app').hidden=true;$('gate').hidden=false;$('gatemsg').textContent=m;for(const x of $('gate').querySelectorAll('label,button'))x.hidden=!can;if(can)$('pw').focus()}
$('gate').onsubmit=async e=>{e.preventDefault();try{await api('login',{password:$('pw').value});$('pw').value='';await enter()}catch(x){$('gatemsg').textContent=x.msg}};
$('out').onclick=async()=>{await flush();await api('logout',{}).catch(()=>{});gate('You are signed out. Your résumé and jobs are still saved in this browser.')};
async function enter(){
 let me;try{me=await(await fetch('/api/me')).json()}catch{return gate('The server could not be reached. Reload the page in a minute.',false)}
 if(me.setup.length)return gate('Almost ready. In Render, open this service, go to Environment, and add APP_PASSWORD with at least 10 characters.',false);
 if(!me.in)return gate('Enter the password you set in Render.');
 $('gate').hidden=true;$('app').hidden=false;
 if(!loaded){loaded=true;const o=await load();if(o&&Array.isArray(o.jobs)){S={...BLANK(),...o};for(const f of FORM)if(S.form?.[f]!=null)$(f).value=S.form[f];if(!$('show').value)$('show').value='scored'}
  if(S.cv)say(S.jobs.length?'Welcome back. Your résumé and jobs are still here.':'Your résumé is still here. Check the titles and places, then search.')}
 if(me.missing.length)say('Almost ready. In Render, open Environment and add: '+me.missing.join(' and ')+'.');
 draw()}
let loaded=false;enter();
}
