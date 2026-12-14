const $=s=>document.querySelector(s);
const main=$('#main'), modal=$('#modal'), key='ledgerpath-v1';
const hosted=typeof CLOUD!=='undefined' && CLOUD;
let db=hosted||window.tutorial?sample():JSON.parse(localStorage.getItem(key)||'null')||sample(), page='jobs',selected=db.jobs[0]?.id,query='',city='',filter='',timer;
if(!hosted&&db.demo&&db.profile.name==='Aarav Menon'){
 const example=sample().profile;
 db.profile.name=example.name;
 if(db.profile.email==='aarav@example.com')db.profile.email=example.email
}
if(!hosted&&db.demo&&db.profile.experience?.startsWith('Audit intern · 6 months\nPrepared audit documentation'))db.profile=sample().profile;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const btn=(a,label,cls='',id='')=>`<button type="button" class="${cls}" data-action="${a}" data-id="${esc(id)}">${esc(label)}</button>`;
const options=(items,v)=>items.map(s=>`<option ${s===v?'selected':''}>${esc(s)}</option>`).join('');
const link=(url,label)=>`<a href="${esc(safeURL(url))}" rel="noopener noreferrer" target="_blank">${esc(label)} ↗</a>`;
const initials=s=>esc(s.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase());
const logo=j=>`<span class="logo l${db.jobs.indexOf(j)%5}">${initials(j.company)}</span>`;
const pill=(label,cls='')=>`<span class="pill ${cls}">${esc(label)}</span>`;
const active=()=>db.jobs.find(j=>j.id===selected);
function toast(s){clearTimeout(timer);$('#notice').textContent=s;timer=setTimeout(()=>$('#notice').textContent='',3400)}
function exportWorkspace(){
 const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'});
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);
 a.download='job2o-workspace.json';
 a.click();
 URL.revokeObjectURL(a.href);
 toast('Workspace exported')
}
function persistLocal(workspace){localStorage.setItem(key,JSON.stringify(workspace))}
function save(){
 if(hosted)cloudSave();
 else try{persistLocal({...db,jobs:db.jobs.filter(j=>!j.fromBoard||db.records[j.id]||db.contacts?.some(c=>c.job===j.id))})}catch{alert('Storage is full or unavailable. These changes are temporary.')}
 render()
}
function openBox(title,html){
 releaseCV();
 modal.innerHTML=`<div class="row between"><h2>${esc(title)}</h2>${btn('close','Close','plain')}</div>${html}`;
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
function render(){
 const p=db.profile;
 if(window.tutorial&&db.demo){main.innerHTML=tutorialWelcome();$('#account').hidden=true;document.querySelector('nav').hidden=true;return}
 if(window.tutorial){$('#account').hidden=false;document.querySelector('nav').hidden=false}
 $('#account').innerHTML=`<span>${initials(p.name)||'+'}</span>${esc(p.name||'Profile')} ▾`;
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.action===page));
 if(db.demo&&page==='jobs'&&(window.tutorial||!sessionStorage.getItem('showExamples'))){
 main.innerHTML=`<section class="panel" style="max-width:660px;margin:8vh auto"><h1>Start with your CV</h1><p class="space">Bring your existing CV or enter a few details. Then choose your preferred roles and cities.</p><div class="chips space">${btn('profile','Upload my CV','primary')}${btn('manual','I don’t have a CV')}</div><p class="space">${btn('examples','Explore sample jobs','plain')}</p></section>`;
 return
 }
 if(page==='followups'){followups();return}
 if(page==='settings'){settingsPage();return}
 if(page==='linkedin'){linkedinPage();return}
 if(page==='network'){networkPage();return}
 const [sent,replied,interviews]=totals(db.records);
 const title={jobs:'Opportunities',tracker:'Applications'}[page];
 main.innerHTML=`<div class="row title"><div><h1>${title}</h1><p class="muted">${db.demo?'Sample workspace · Fictional openings and profile':'Personal workspace · Saved in this browser only'}</p></div>
 <div class="chips">${window.hasStudio&&!db.demo&&page==='jobs'?btn('studio','Application studio','primary'):''}${btn('profile',db.demo?'Set up my profile':'Edit profile')}${btn('addlink','+ Add from link','primary')}${btn('add','+ Add by hand')}</div></div>
 <div class="stats">${[['Openings',db.jobs.length],['Applied',sent],['Replies',replied],['Interviews',interviews]].map(([s,n])=>`<div><small>${s}</small><b>${n}</b></div>`).join('')}</div>
 <div id="prompts"></div><div id="content"></div><footer class="row between"><small>Job2O · Free desktop app · Your data stays on this computer</small>${btn('reset','Reset workspace','plain')}</footer>`;
 if(typeof setupPrompts==='function')setupPrompts();
 if(window.tutorial){
  const receipts=db.testReceipts||[];
  const history=document.createElement('details');
  history.id='testHistory';
  history.innerHTML='<summary>Test submissions · <b>'+receipts.length+'</b></summary>'+receipts.map(r=>'<p>'+esc(r.title)+' · '+esc(r.company)+' · '+esc(r.id)+' · '+esc(new Date(r.time).toLocaleString('en-IN'))+'</p>').join('');
  $('#content').before(history)
 }
 if(page==='jobs'){
 $('#content').innerHTML=`<div class="tools"><input type="search" id="q" aria-label="Search jobs" placeholder="Search role, company or skill" value="${esc(query)}">
 <select id="city" aria-label="Location"><option value="">All India</option>${options([...new Set(db.jobs.map(j=>j.city))],city)}</select>
 <select id="filter" aria-label="Eligibility"><option value="">All openings</option>${options(['My preferences','Freshers welcome','No flagged gaps','Saved'],filter)}</select></div><div id="incoming"></div><div id="runBar"></div><div id="results"></div>`;
 $('#q').oninput=e=>{query=e.target.value;list()};
 $('#city').onchange=e=>{city=e.target.value;list()};
 $('#filter').onchange=e=>{filter=e.target.value;list()};list();incoming()
 } else if(page==='tracker'){
 $('#content').innerHTML=`<section class="panel"><h2>Application history</h2><p class="muted">Record each milestone when it happens. Replies exclude automatic receipts.</p>${Object.entries(db.records).reverse().map(([id,r])=>{
 const j=db.jobs.find(j=>j.id===id);
 return `<div class="section"><div class="row between"><div><h3>${esc(j.title)}</h3>${esc(j.company)} · ${esc(j.city)}</div><div class="chips">${pill(r.status)}${btn('view','View role','',id)}${btn('status','Update','',id)}${nextReferral(r,db.contacts,id)?btn('outreach',nextReferral(r,db.contacts,id),'primary',id):''}</div></div><small>${r.history.map(e=>esc(e.status)+' · '+esc(e.date)+(e.method?' ('+esc(e.method)+')':'')).join(' → ')}</small></div>`
 }).join('')||'<p class="empty">Save an opportunity to start tracking it here.</p>'}</section>`
 }
}
function list(){
 const views=db.jobs.filter(j=>filter!=='My preferences'||accepts(db.profile,j)).map(j=>({j,...match(j,db.profile)})).filter(({j,reasons})=>
 (!city||j.city===city)&&[j.title,j.company,j.city,...j.skills].join(' ').toLowerCase().includes(query.trim().toLowerCase())&&
 (!filter||(filter==='Freshers welcome'?j.months===0:filter==='No flagged gaps'?j.months!=null&&!reasons.length:filter==='My preferences'?true:db.records[j.id]?.status==='Saved')));
 if(window.localComputer)rankJobs(views);
 if(!db.jobs.length&&window.localReader&&!db.demo){
  $('#results').innerHTML='<div class="panel empty"><h3>Checking employer listings…</h3></div>';return
 }
 if(!views.length){$('#results').innerHTML=`<div class="empty panel"><h3>${db.jobs.length?'No matching roles':'Add your first opportunity'}</h3><p class="muted">${db.jobs.length?'Try another location or keyword.':'Paste a job description from a job alert or company careers page.'}</p><div class="space">${db.jobs.length?btn('clear','Clear filters'):btn('add','Add a job','primary')}</div></div>`;return}
 const view=views.find(v=>v.j.id===selected)||views[0],{j,score,reasons,known,missing}=view;
 selected=j.id;
 $('#results').innerHTML=`<div class="split"><div>${views.map((v,index)=>{
 const x=v.j;
 return `<button class="listing ${x===j?'selected':''}" data-action="select" data-id="${esc(x.id)}" aria-pressed="${x===j}"><span class="row">${logo(x)}<span><strong style="font-size:16px">${window.localComputer?'#'+(index+1)+' · ':''}${esc(x.title)}</strong><br><small>${esc(x.company)}</small></span><span class="end">${pill(v.score==null?'Review':v.score+'% skills',v.reasons.length?'':'good')}</span></span><span class="row space between"><small>${esc(x.city)} · ${esc(x.mode)}</small><small>${esc(db.records[x.id]?.status||x.pay)}</small></span></button>`
 }).join('')}</div>
 <section class="panel detail"><div class="row">${logo(j)}<div><h2>${esc(j.title)}</h2><p class="muted">${esc(j.company)} · ${esc(j.city)}</p></div></div>
 <div class="chips space">${[j.mode,j.pay,j.months==null?'Verify experience':j.months?j.months+'+ months':'Freshers welcome',j.affiliate?'Affiliate required':'Check eligibility'].map(s=>pill(s)).join('')}</div>
 <div class="section"><h3>About the role</h3><p class="body">${esc(j.description)}</p>${j.url?link(j.url,'Original listing'):''}</div>
 <div class="section"><div class="row between"><h3>Skill match</h3><small>${known.length} of ${j.skills.length} confirmed</small></div>
 <div class="chips">${known.map(s=>pill('✓ '+s,'good')).join('')}${missing.map(s=>pill(s,'warn')).join('')}</div>
 ${reasons.map(r=>`<p class="space">${esc(r)}</p>`).join('')}
 </div>
 <div class="section chips">${btn('cv','Prepare CV','primary')}${btn('letter','Cover letter')}${window.localComputer?btn('computer',!db.demo&&safeURL(j.url)&&supportedBoard(new URL(j.url).hostname)?'Open live browser':'Live Computer'):''}${!applied(db.records[j.id])?btn('route','Apply · '+applicationRoute(j).method):''}${btn('network','Networking')}${db.records[j.id]?btn('status',db.records[j.id].status+' ▾'):btn('save','Save role')}</div>
 <p class="space"><small>${j.demo?'Example vacancy · No applications are sent.':'Confirm the original requirements and deadline before applying.'}</small></p></section></div>`
}
function field(label,name,value='',type='text',extra='required'){
 const attrs=`name="${name}" ${extra}`;
 return `<label>${label}${type==='area'?`<textarea rows="4" ${attrs}>${esc(value)}</textarea>`:`<input type="${type}" value="${esc(value)}" ${attrs}>`}</label>`
}
function checks(name,values=[]){
 return `<div class="chips space">${Object.keys(skills).map(s=>`<label class="check"><input type="checkbox" name="${name}" value="${s}" ${values.includes(s)?'checked':''}>${s}</label>`).join('')}</div>`
}
function form(title,html,submit,fn){
 openBox(title,`<form>${html}<div class="section"><button class="primary">${submit}</button></div></form>`);
 modal.querySelector('form').onsubmit=e=>{
 e.preventDefault();const f=new FormData(e.target),d=Object.fromEntries(f);
 if([...e.target.querySelectorAll('[required]')].some(x=>!x.value.trim()))return alert('Please fill in all required fields.');
 if(fn(d,f)===false)return;modal.close();save()
 }
}
async function readCV(file){
 if(file.size>5000000)throw Error('Please use a CV under 5 MB.');
 const type=file.name.split('.').pop().toLowerCase();
 if(type==='txt')return file.text();
 const data=new Uint8Array(await file.arrayBuffer());
 if(type==='docx'){
  const {unzipSync}=await import('./zip.mjs');
  const xml=unzipSync(data,{filter:e=>e.name==='word/document.xml'&&e.originalSize<=3000000})['word/document.xml'];
  if(!xml)throw Error('Unable to read this document. Please paste the CV text.');
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(xml),'application/xml');
  return [...doc.getElementsByTagNameNS('*','p')].map(p=>p.textContent).join('\n')
 }
 if(type==='pdf'){
  const pdf=await import('./reader.mjs');
  pdf.GlobalWorkerOptions.workerSrc='./reader.worker.mjs';
  const task=pdf.getDocument({data,isEvalSupported:false,stopAtErrors:true});
  task.onPassword=()=>task.destroy();
  try{
   const doc=await task.promise;
   if(doc.numPages>10)throw Error('Please use a CV with up to 10 pages.');
   const text=[];
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i);
    text.push((await page.getTextContent()).items.map(x=>(x.str||'')+(x.hasEOL?'\n':' ')).join(''))
   }
   return text.join('\n')
  }finally{await task.destroy()}
 }
 throw Error('Unsupported format.')
}
function targetFields(k,label,prompt,p){
 return `<label class="check space"><input type="checkbox" id="all-${k}" ${p[k]?'':'checked'}>All ${label}</label>
 <input aria-label="Preferred ${label}" style="width:100%" name="${k}" maxlength="500" placeholder="${prompt}" value="${esc(p[k])}" ${p[k]?'':'disabled'}>`
}
function profile(manual=false,job=null){
 const p=db.demo?{months:0,skills:[]}:{...db.profile};
 if(window.localComputer&&!p.confirmedSections&&!db.demo){
  const parts=cvSections(p.experience||'');
  if(!p.certifications)p.certifications=parts.certs;
  p.experience=confirmedWork(p)
 }
 const formats=(hosted||window.localReader)?'.pdf,.docx,.txt':'.txt';
 form(db.demo?'Your job search':'Edit your profile',`
 ${manual?'':`<label>Upload your CV (${formats})<input type="file" id="txt" accept="${formats}"></label>
 <small id="parsed" role="status">Check the extracted text before saving. You can also paste it below.</small>`}
 ${field('Confirmed experience or projects (optional)','experience',p.experience,'area','maxlength="20000"')}
 <div class="grid">${field('Full name','name',p.name)}${field('Job email','email',p.email,'email')}
 ${window.localComputer?field('Legal first name','first_name',p.first_name,'text','maxlength="90"')+
 field('Legal last name','last_name',p.last_name,'text','maxlength="90"')+
 field('Phone','phone',p.phone,'tel','maxlength="30"')+
 field('LinkedIn profile URL','linkedin',p.linkedin,'url','maxlength="250"')+
 field('Overall experience (years)','years',p.years,'number','min="0" max="80" step="any"'):''}
 ${field('Home city','city',p.city)}<label>Status<select name="stage">${options(['ACCA student','ACCA affiliate'],p.stage)}</select></label>
 ${field('Relevant experience (months)','months',p.months,'number','required min="0" max="720"')}${field('Exams and exemptions (optional)','papers',p.papers,'text','')}
 </div>${field('Education (optional)','education',p.education,'text','')}
 ${window.localComputer?field('Certifications you hold · one per line','certifications',p.certifications||'','area','maxlength="2000"')+field('Other confirmed skills · comma separated','extraSkills',(p.skills||[]).filter(x=>!Object.hasOwn(skills,x)).join(', '),'text','maxlength="600"'):''}
 <h3 class="space">Job preferences</h3><small>Uncheck either option to enter a comma-separated list.</small>
 ${targetFields('roles','roles','Audit, Tax, Accountant',p)}
 ${targetFields('cities','cities','Mumbai, Kochi, Bengaluru',p)}
 <details class="space"><summary>Confirm skills you have · select all that apply</summary>${checks('skills',p.skills)}</details>
 <label class="check space"><input type="checkbox" required> I reviewed my details and confirm they are accurate.</label>`,'Save preferences',(d,fields)=>{
 for(const k of ['roles','cities']){
  if(d[k]!==undefined&&!d[k].split(',').some(v=>normalized(v))){alert('Enter preferred '+k+' or choose All.');return false}
  d[k]=(d[k]||'').trim()
 }
 if(db.demo){db.jobs=[];db.contacts=[];db.records={};db.documents=[];db.demo=false;page='jobs';clearFilters()}
 if(window.localComputer)d.confirmedSections=true;
 db.profile={...d,months:Number(d.months),skills:[...new Set([...fields.getAll("skills"),...(d.extraSkills||"").split(",").map(v=>v.trim()).filter(Boolean)])]}
 });
 const f=modal.querySelector('form');
 if(job){
  const details=f.querySelector('details');
  details.open=true;
  const title=document.createElement('p');
  title.className='muted space';
  title.textContent=job.company+' · '+job.title+'. '+(job.skills.length?'Skills mentioned in the listing: '+job.skills.join(', ')+'. ':'')+'Only select skills you have and certificates you hold.';
  f.prepend(title,details);
  for(const name of ['certifications','extraSkills']){
   const label=f.elements[name]?.closest('label');
   if(label)details.append(label)
  }
 }
 for(const k of ['roles','cities'])$('#all-'+k).onchange=e=>{f.elements[k].disabled=e.target.checked};
 if(!manual)$('#txt').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  const label=$('#parsed'),submit=f.querySelector('button.primary');
  label.textContent='Reading CV on this device…';submit.disabled=true;e.target.disabled=true;
  try{
   const text=(await readCV(file)).trim();
   if(!text||text.length>20000)throw Error('Paste the relevant text. Use a text-based CV of up to 20,000 characters.');
   if(window.localComputer){
    const basics=profileFacts(text);
    basics.phone=text.match(/(?:^|[^\d])(?:\+?91[ -]?)?([6-9]\d{4}[ -]?\d{5})(?!\d)/)?.[1]?.replace(/\D/g,'');
    const profileLink=text.match(/(?:www\.)?linkedin\.com\/in\/[\w%-]+/i);
    if(profileLink)basics.linkedin='https://'+profileLink[0];
    for(const [key,value] of Object.entries(basics)){
     const input=f.elements.namedItem(key);
     if(value&&input&&(!input.value||(['months','stage'].includes(key)&&db.demo)))input.value=value
    }
    const parts=cvSections(text);
    if(parts.work)f.elements.experience.value=parts.work;
    let source=f.querySelector('.cvSource');
    if(!source){
     source=document.createElement('details');
     source.className='cvSource space';
     source.innerHTML='<summary>Check original CV text</summary><p class="body"></p>';
     label.after(source)
    }
    source.querySelector('p').textContent=text;
    if(parts.certs)f.elements.certifications.value=parts.certs;
    label.title='Check the extracted sections before saving.'
   }else f.elements.experience.value=text;
   if(!f.elements.email.value)f.elements.email.value=text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]||'';
   const first=text.split('\n')[0].trim();
   if(!window.localComputer&&!f.elements.name.value&&first.length<=60&&/^[\p{L} .'-]+$/u.test(first))f.elements.name.value=first;
   const found=detect(text);
   f.querySelectorAll('[name=skills]').forEach(x=>{if(found.includes(x.value)){if(window.localComputer){x.parentElement.title='Mentioned in your CV · confirm if accurate';if(db.demo)x.checked=true}else x.checked=true}});
   f.querySelector('details:not(.cvSource)').open=true;
   label.textContent=(found.length?'Possible skills from your CV · '+found.join(', ')+'. ':'')+'Check the original text and confirm your skills, certificates and experience below. Add any missing items.'
  }catch(err){label.textContent='Could not import this CV. Paste the text below or use an unlocked text-based document.'}
  finally{submit.disabled=false;e.target.disabled=false}
 }
}

let leads=[];
function emptyBoard(message,hint=''){
 if(!db.jobs.length)$('#results').innerHTML=`<div class="panel empty"><h3>${esc(message)}</h3>${hint?'<p class="muted">'+hint+'</p>':''}<div class="chips space" style="justify-content:center">${btn('addlink','Add a job from a link','primary')}${btn('refreshjobs','Search job boards again')}${btn('profile','Edit preferences')}${btn('add','Add a job by hand')}</div></div>`
}
async function incoming(){
 const area=$('#incoming');
 if(!area||!window.localReader||db.demo||area.dataset.loading||$('#runPane'))return;
 area.dataset.loading='true';
 try{
  const response=await fetch('/leads');
  if(!response.ok)throw Error();
  const sources=await response.json();
  if(!area.isConnected||$('#runPane'))return;
  if(modal.open){modal.addEventListener('close',()=>{if(area.isConnected)incoming()},{once:true});return}
  const fresh=Object.entries(sources).filter(([,x])=>!x.stale);
  const checked=new Set(fresh.map(([board])=>board));
  const keep=db.jobs.filter(j=>!j.fromBoard||db.records[j.id]||db.contacts?.some(c=>c.job===j.id));
  const previous=new Map(db.jobs.map(j=>[j.url,j]));
  const seen=new Set(keep.map(j=>j.url));
  const found=[];
  for(const [board,source] of fresh){
   for(const row of source.rows){
    const url=safeURL(row.url);
    if(!url||seen.has(url)||!accepts(db.profile,row)||/\bengineering manager\b/i.test(row.title))continue;
    seen.add(url);
    found.push({...row,url,id:previous.get(url)?.id||crypto.randomUUID(),fromBoard:board,
     months:experienceMonths(row.description),mode:'Unspecified',pay:'Undisclosed',skills:detect(row.description),required:[],affiliate:false})
   }
  }
  const cached=db.jobs.filter(j=>j.fromBoard&&!checked.has(j.fromBoard)&&!seen.has(j.url)&&accepts(db.profile,j));
  const jobs=[...keep,...found,...cached];
  if(JSON.stringify(jobs)!==JSON.stringify(db.jobs)){
   db.jobs=jobs;
   if(city&&!jobs.some(j=>j.city===city))city='';
   $('#city').innerHTML='<option value="">All India</option>'+options([...new Set(jobs.map(j=>j.city))],city);
   $('#main .stats b').textContent=jobs.length;
   list()
  }
  let st={};
  try{st=await (await fetch('/api/jobs/status')).json()}catch{}
  const busy=!!st.refreshing,reach=st.reachable||0,total=st.total||0;
  const detail=busy?'Searching job boards…':jobs.length+' roles from '+reach+' of '+total+' job boards';
  area.innerHTML=`<p class="muted" style="margin-bottom:16px">${esc(detail)}${cached.length?' · '+cached.length+' cached':''} · ${btn('refreshjobs','Search again','plain')} · Verify eligibility with the employer</p>`;
  const tip=!busy&&!reach?'Could not reach any job board. Check your internet connection, then press Search again.':
   !busy&&!jobs.length?'Few finance roles are on these boards right now. Add a free Adzuna key in Settings for wide India coverage, or paste any job link.':'';
  emptyBoard(busy?'Searching job boards…':fresh.length?'No current roles match your preferences':'No roles found yet',tip);
  if(busy||(!st.last_run&&!fresh.length))setTimeout(()=>{if(area.isConnected)incoming()},4000)
 }catch{
  if(!area.isConnected||$('#runPane'))return;
  area.textContent='Employer feeds unavailable. Retrying automatically.';
  emptyBoard('No listings available right now')
 }finally{delete area.dataset.loading}
}
if(window.localReader)setInterval(incoming,60000);
function feed(){
 openBox('Review employer leads',`<p class="muted space">Only roles matching your saved preferences are shown. Choose leads.json from the Greenhouse collector. Verify location, employer name and requirements before adding a job.</p><label>Job feed<input type="file" id="feedfile" accept=".json"></label><div id="leads"></div>`);
 $('#feedfile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 const target=$('#leads');
 try{
 if(file.size>10000000)throw Error();
 const data=JSON.parse(await file.text());
 leads=data.filter(l=>l&&accepts(db.profile,l)&&['title','description','city','company','url'].every(k=>typeof l[k]==='string')&&safeURL(l.url)&&!db.jobs.some(j=>j.url===safeURL(l.url)));
 target.innerHTML=leads.map((l,i)=>`<div class="section"><h3>${esc(l.title)}</h3><p>${esc(l.company)} · ${esc(l.city)}</p>${btn('review','Review','plain',i)}</div>`).join('')||'No new leads found.'
 }catch{target.textContent='Choose a valid leads.json file under 10 MB.'}
 }
}
async function refreshJobs(button){
 if(button){button.disabled=true;button.textContent='Searching…'}
 try{await api('/api/jobs/refresh',{})}catch{}
 setTimeout(()=>{if(page==='jobs'&&$('#incoming'))incoming()},1500)
}
function addFromLink(){
 openBox('Add a job from a link',`<p class="muted space">Paste the job's page address from any company site, Naukri, LinkedIn or Indeed. Job2O reads the title, company, location and description for you. No AI key needed.</p>
 <label>Job link<input id="linkUrl" type="url" placeholder="https://..." maxlength="1500"></label>
 <div class="chips space"><button class="primary" id="linkGo">Read job page</button></div><p id="linkState" role="status" class="muted space"></p>`);
 const go=$('#linkGo'),state=$('#linkState');
 const run=async()=>{
  const url=$('#linkUrl').value.trim();
  if(!safeURL(url)){state.textContent='Paste a full https link.';return}
  go.disabled=true;go.textContent='Reading…';state.textContent='Opening the page in a private browser. This takes a few seconds.';
  try{
   const job=await api('/api/job-from-url',{url});
   modal.close();addJob(job);
   if(!job.description||job.description.length<200)toast('Please paste the job description if it is missing')
  }catch(err){state.textContent=err.message;go.disabled=false;go.textContent='Read job page'}
 };
 go.onclick=run;$('#linkUrl').onkeydown=e=>{if(e.key==='Enter')run()}
}
function addJob(lead){
 form('Add a job',`<p class="muted space">${db.demo?'Sample mode. Set up your profile first to keep personal jobs.':'Paste the original description and verify the requirements.'}</p>
 <div class="grid">${field('Job title','title')}${field('Employer','company')}${field('City or remote location','city')}
 <label>Work mode<select name="mode">${options(['On-site','Hybrid','Remote','Unspecified'])}</select></label>
 ${field('Minimum months · 0 for freshers','months','','number','min="0" max="720" required')}${field('Pay','pay','Undisclosed')}</div>
 ${field('Original HTTPS link (optional)','url','','url','')}${field('Job description','description','','area')}
 ${btn('detect','Find skills in description','plain')}
 <label class="check space"><input type="checkbox" name="affiliate"> Requires ACCA affiliate status</label>
 <h3 class="space">Skills mentioned</h3>${checks('skills')}<h3 class="space">Mandatory skills</h3>${checks('required')}`,'Add opportunity',(d,f)=>{
 const url=safeURL(d.url);if(d.url&&!url){alert('Use an HTTPS link without credentials.');return false}
 if(db.jobs.some(x=>url?x.url===url:[x.company,x.title,x.city].join('|').toLowerCase()===[d.company,d.title,d.city].join('|').toLowerCase())){alert('This opening is already listed.');return false}
 const required=f.getAll('required');selected=crypto.randomUUID();
 db.jobs.unshift({...d,url,id:selected,months:Number(d.months),affiliate:!!d.affiliate,required,skills:[...new Set([...f.getAll('skills'),...required])]});page='jobs';clearFilters()
 })
 if(lead){
 for(const k of ['title','company','city','description','url'])modal.querySelector('[name='+k+']').value=lead[k];
 modal.querySelector('[name=mode]').value='Unspecified';
 modal.querySelector('[data-action=detect]').click()
 }
}
function cv(){
 const j=active(),p=db.profile;
 const draft=buildDraft(p,j),experience=draft.experience;
 const text=[p.name,p.email,p.city,p.stage,j.title,j.company,p.papers,p.education,p.skills.join(' · '),experience].filter(Boolean).join('\n');
 if(hosted){
  db.documents??=[];
  db.documents.unshift({id:crypto.randomUUID(),jobId:j.id,title:j.title,company:j.company,text,createdAt:new Date().toISOString()});
  db.documents=db.documents.slice(0,12);
  cloudSave()
 }
 openBox('CV preview',`<p class="muted space">Review the text before applying. Save your PDF before closing this preview.</p>
 ${window.pdfMake?`<div class="chips space">${btn('tailor','Tailor with OpenAI','primary')}${btn('makepdf','Create PDF')}<button type="button" id="cvPreviewFile" hidden>View my CV</button><a id="cvFile" class="btn" hidden>Download PDF</a>${window.localComputer?'<button type="button" data-action="computer" id="cvComputer" hidden>Live Computer</button>':''}${!applied(db.records[j.id])?'<button type="button" id="cvNext" data-action="route" hidden>Continue to application</button>':''}</div>
 <div class="cvSteps" id="cvSteps" hidden><span>Profile &amp; role</span><span id="draftStage">OpenAI draft</span><span>Build PDF</span></div>
 <p role="status" class="muted space" id="cvState">${window.cvAI?'Only OpenAI tailoring uses API credits. ':'Tailoring needs your own OpenAI API key (free app, you pay OpenAI directly). '}Create PDF uses the current preview.</p>`:''}
 <article class="cv section" contenteditable="plaintext-only" spellcheck="false"><h2>${esc(p.name)}</h2><p>${esc(p.email)} · ${esc(p.city)}</p>
 <h3>Professional profile</h3><p id="cvIntro">${esc(draft.summary)}</p>
 <h3>Qualifications</h3><p>${esc(p.papers)}<br>${esc(p.education)}</p>
 ${p.skills.length?`<h3>Skills</h3><p id="cvSkills">${draft.skills.map(esc).join(' · ')}</p>`:''}
 ${p.certifications?.trim()?'<h3>Certifications</h3><p id="cvCerts" class="body">'+esc(draft.certifications.join('\n'))+'</p>':''}
 <h3 id="cvHeading" ${experience?'':'hidden'}>Experience and projects</h3><p id="cvWork" class="body" ${experience?'':'hidden'}>${esc(experience)}</p></article><div class="section">${btn('print','Print / Save PDF','primary')} ${!applied(db.records[j.id])?btn('route','Continue to application'):''}</div>`)
}
async function tailorCV(button){
 const j=active(),p=db.profile,status=$('#cvState'),article=modal.querySelector('.cv');
 const intro=$('#cvIntro'),work=$('#cvWork'),heading=$('#cvHeading');
 if(!window.cvAI){status.innerHTML='Tailored CVs use AI. Add your own OpenAI API key first: '+'<button type="button" class="plain" data-action="settings">Open Settings</button>. Cost is usually a few paise per CV. You can still create the free template PDF.';return}
 if(!p.skills.length&&!certList(p).length){
  status.textContent='Confirm skills or certificates in Edit profile before using AI. You can still create a free PDF.';return
 }
 if(!intro||!work||!heading){status.textContent='Reopen the preview to restore the original layout.';return}
 if(!confirm('Rank your confirmed skills and certificates against the job with OpenAI? This uses API credits and refreshes the summary and credential order. Your experience stays unchanged.'))return;
 const input=tailorInput(p,j);
 releaseCV();
 $('#draftStage').textContent='OpenAI draft';
 cvProgress(1);
 const controls=[...modal.querySelectorAll('button')];
 controls.forEach(b=>b.disabled=true);
 article.contentEditable='false';
 status.textContent='Preparing your tailored CV…';
 try{
  const res=await fetch('/tailor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
  if(!res.ok){
   status.textContent=({401:'Check the OpenAI key and restart the local server.',403:'Check OpenAI project permissions.',429:'Check API credit and rate limits. Wait before retrying.',413:'Shorten the CV or job description.',422:'Check the profile and job details.'})[res.status]||'OpenAI unavailable. Your current preview is unchanged.';
   return
  }
  const ranking=await res.json();
  const draft=buildDraft(p,j,ranking);
  if(!article.isConnected||!modal.open)return;
  if($('#cvSkills'))$('#cvSkills').textContent=draft.skills.join(' · ');
  if($('#cvCerts'))$('#cvCerts').textContent=draft.certifications.join('\n');
  intro.textContent=draft.summary;

  if(!article.isConnected||!modal.open)return;
  button.textContent='Restore template';
  button.dataset.action='cv';
  await createCVFile(ranking)
 }catch{
  status.textContent='Could not generate a CV. Your preview is unchanged.'
 }finally{
  article.contentEditable='plaintext-only';
  if(button.dataset.action==='tailor'&&article.isConnected)cvProgress(-1);
  controls.forEach(b=>b.disabled=false)
 }
}
function clearFilters(){query=city=filter=''}
function log(status){
 db.records[selected]=updateRecord(db.records[selected],status,new Date().toLocaleDateString('en-IN'))
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;
 const {action:a,id}=b.dataset;
 if(a==='network'&&b.closest('nav')&&!applied(db.records[selected])){
  const job=db.jobs.find(x=>applied(db.records[x.id]));
  if(job)selected=job.id
 }
 if(['jobs','network','tracker','followups','linkedin','settings'].includes(a)){if(modal.open)modal.close();page=a;render();return}
 switch(a){
 case 'close':modal.close();break;
 case 'studio':if(window.hasStudio&&!db.demo)recordingStudio();break;
 case 'profile':profile();break;
 case 'manual':profile(true);break;
 case 'examples':sessionStorage.setItem('showExamples','1');render();break;
 case 'outreach':selected=id;page='network';render();break;
 case 'route':routeDialog();break;
 case 'compose':case 'deliver':await emailAction(a==='deliver',b);break;
 case 'applied':if(confirm('Record an application already submitted? This does not send it.'))confirmApplied($('#route').value==='Review'?'Manual':$('#route').value);break;
 case 'reply':{
 const c=db.contacts.find(x=>x.id===id);
 if(c&&!ended.includes(c.status))form('Response from '+c.name,field('What did they say?','response','','area','required maxlength="500"'),'Save response',d=>recordReply(c,d.response,Date.now()));
 break
 }
 case 'advance':case 'follow':{
 const c=db.contacts.find(x=>x.id===id);
 if(c){selected=c.job;networkAction(a,id)}
 break
 }

 case 'feed':feed();break;
 case 'refreshjobs':await refreshJobs(b);break;
 case 'addlink':addFromLink();break;
 case 'review':addJob(leads[id]);break;
 case 'add':addJob();break;
 case 'clear':clearFilters();render();break;
 case 'view':page='jobs';clearFilters();selected=id;render();break;
 case 'select':selected=id;list();if(innerWidth<=820)$('.detail').scrollIntoView();break;
 case 'save':log('Saved');save();toast('Saved to Applications');break;
 case 'status':if(id)selected=id;
 form('Record a milestone',`<p class="space">${esc(active().title)} · ${esc(active().company)}</p><label>Status<select name="status">${options(stages,db.records[selected].status)}</select></label><p class="muted space">Manual tracking only. Log Applied and Recruiter replied separately.</p>`,'Update history',d=>{if(d.status==='Applied'&&applied(db.records[selected]))return; if(db.records[selected].status!==d.status)log(d.status)});break;
 case 'know':if(confirm('Add '+id+' to your confirmed CV skills?')){db.profile.skills.push(id);save();toast('Skill added to profile')}break;
 case 'detect':{const found=detect(modal.querySelector('[name=description]').value);modal.querySelectorAll('[name=skills]').forEach(x=>{if(found.includes(x.value)){if(window.localComputer){x.parentElement.title='Mentioned in your CV · confirm if accurate';if(db.demo)x.checked=true}else x.checked=true}});b.textContent=found.length+' detected · Review below';break}
 case 'gptnote':await writeWithGPT(b,'message');break;
 case 'gptanswer':await writeWithGPT(b,'answer');break;
 case 'question':questionPanel();break;
 case 'computer':computerPanel();break;
 case 'cv':cv();break;
 case 'letter':letterPanel();break;
 case 'tailor':await tailorCV(b);break;
 case 'contact':case 'note':case 'followed':case 'forget':networkAction(a,id);break;
 case 'rewrite':{
 const box=$('#draft'),before=box.value;
 if(!confirm('Send only the visible draft to OpenAI for rewriting? Remove any private information first.'))break;
 b.disabled=true;b.textContent='Writing…';
 try{
 const response=await fetch('/draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({draft:before})});
 if(!response.ok)throw Error();
 const {text}=await response.json();
 if(box.isConnected&&box.value===before){box.value=text;b.textContent='Review AI draft'}else b.textContent='Keep your edits'
 }catch{b.textContent='Unavailable · Retry'}finally{b.disabled=false}
 break
 }
 case 'copy':try{await navigator.clipboard.writeText($('#draft').value);b.textContent='Copied'}catch{$('#draft').select();b.textContent='Press Ctrl+C'}break;
 case 'makepdf':$('#draftStage').textContent='Preview text';await createCVFile();break;
 case 'print':window.print();break;
 case 'retry':if(hosted)cloudSave();break;
 case 'export':hosted?cloudExport():exportWorkspace();break;
 case 'reload':if(!blocked||confirm('Reload and discard unsaved changes?'))location.reload();break;
 case 'privacy':hosted?privacyNotice():openBox('Privacy notice','<p class="space">This copy saves your workspace in this browser. Optional AI requests send content to the named provider after confirmation. Do not enter another person’s CV or contact details. Export is a JSON download of the current workspace.</p>');break;
 case 'delete-account':if(hosted)cloudDeleteAccount().catch(()=>recoveryBar('Could not delete the account. Export first, sign in again, then retry.'));break;
 case 'reset':if(confirm('Delete this local profile, jobs and history and restore sample data?')){db=sample();sessionStorage.removeItem('showExamples');page='jobs';clearFilters();selected=db.jobs[0].id;save()}break;
 }
});
if(hosted)startCloud();else if(window.tutorial)startTutorial();else render();

function cvProgress(step){
 const bar=$('#cvSteps');
 if(!bar)return;
 bar.hidden=step<0;
 Array.from(bar.children).forEach((el,i)=>el.className=i<step?'done':i===step?'working':'')
}
function releaseCV(){
 const file=$('#cvFile');
 if(file?.hasAttribute('href')){
  URL.revokeObjectURL(file.href);
  file.cvBlob=null;
  file.cvRanking=null;
  file.removeAttribute('href');
  file.hidden=true;
  if($('#cvPreviewFile'))$('#cvPreviewFile').hidden=true;
  if($('#cvComputer'))$('#cvComputer').hidden=true;
  if($('#cvNext'))$('#cvNext').hidden=true
 }
}
modal.addEventListener('close',releaseCV);
async function createCVFile(ranking={}){
 const article=modal.querySelector('.cv'),file=$('#cvFile'),status=$('#cvState');
 const name=[db.profile.name,active().company,'CV'].join(' - ').replace(/[\\/:*?"<>|]/g,'-');
 releaseCV();
 const buttons=[...modal.querySelectorAll('button:not(:disabled)')];
 buttons.forEach(b=>b.disabled=true);
 article.contentEditable='false';
 cvProgress(2);
 status.textContent='Formatting your A4 PDF…';
 try{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const blob=await renderPDF(article);
  if(!file.isConnected||!modal.open)return;
  if(await blob.slice(0,5).text()!=='%PDF-')throw Error();
  file.cvBlob=blob;
  file.cvRanking=ranking;
  file.href=URL.createObjectURL(blob);file.download=name+'.pdf';file.hidden=false;
  if(window.localComputer){
   const preview=$('#cvPreviewFile');
   preview.hidden=false;preview.onclick=()=>showPDF(file.cvBlob,file)
  }
  if($('#cvComputer'))$('#cvComputer').hidden=false;
  if($('#cvNext'))$('#cvNext').hidden=false;
  cvProgress(3);
  const route=applicationRoute(active());
  status.textContent='PDF ready · Review your CV before applying. '+(route.method==='Review'?'Check the application method.':'Suggested method · '+route.method);
  article.oninput=()=>{releaseCV();cvProgress(-1);status.textContent='Preview edited · Create PDF again to include changes.'}
 }catch{
  cvProgress(-1);status.textContent='PDF creation failed. Your draft is available. Use Print / Save PDF.'
 }finally{
  article.contentEditable='plaintext-only';
  buttons.forEach(b=>b.disabled=false)
 }
}

async function renderPDF(article,{letter=false}={}){
  const content=Array.from(article.childNodes).filter(el=>!el.hidden).map(el=>{
   const text=(el.innerText??el.textContent).trim();
   if(el.nodeName==='H2')return {text,fontSize:22,bold:true,margin:[0,0,0,4]};
   if(el.nodeName==='H3')return {text,bold:true,fontSize:12,color:'#124967',margin:[0,13,0,4],headlineLevel:1};
   return {text,margin:[0,0,0,letter?13:3]}
  }).filter(item=>item.text);
  if(!content.length)throw Error();
  const doc={content,pageSize:'A4',pageMargins:[46,44,46,44],defaultStyle:{fontSize:letter?11:10.5,lineHeight:letter?1.4:1.25},
   pageBreakBefore:(current,following)=>current.headlineLevel===1&&!following.length};
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error()),15000);
   window.pdfMake.createPdf(doc).getBlob(b=>{clearTimeout(timer);resolve(b)})
  });
}

function tailorInput(p,j){
 return {stage:p.stage,skills:p.skills,certifications:certList(p),
 title:j.title,company:j.company,description:j.description||'',requirements:[...(j.skills||[]),...(j.required||[])].join(', ')};
}
