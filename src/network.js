const kinds=['Existing connection','Fellow alumnus','ACCA professional','Team member','Hiring manager','Recruiter'];
const steps=['Shortlisted','Invitation sent','Connected','Referral requested','CV requested','CV shared','Referred'];
const ended=['Referred','Declined','Closed'];
function profileURL(value){
 try{
 const u=new URL(value);
 if(u.protocol!=='https:'||!/^([a-z]{2,3}\.)?linkedin\.com$/i.test(u.hostname)||u.username||u.password||u.port||!/^\/in\/[^/]+\/?$/i.test(u.pathname))return '';
 return 'https://www.linkedin.com'+u.pathname.replace(/\/$/,'').toLowerCase()
 }catch{return ''}
}
function choices(status){
 if(ended.includes(status))return [];
 const next=steps[steps.indexOf(status)+1];
 return [...new Set([next,...(status==='Shortlisted'?['Connected']:[]),...(['Referral requested','CV requested'].includes(status)?['CV shared','Referred']:[]),'Declined','Closed'])]
}
function message(c,j,p,follow=false){
 const first=c.name.trim().split(/\s+/)[0], hi='Hi '+first+', ';
 if(follow)return hi+'just following up on the '+j.title+' opening at '+j.company+'. If you have any guidance on the next step, I’d appreciate it. Thanks for your time!';
 if(['Shortlisted','Invitation sent'].includes(c.status)){
 const intro=c.kind==='ACCA professional'?'I’d love to connect with a fellow ACCA professional':'I’d appreciate the chance to connect';
 return hi+'I’m an '+p.stage+' exploring the '+j.title+' role at '+j.company+'. '+intro+' and hear about your experience there.'
 }
 if(['CV requested','CV shared'].includes(c.status))return hi+'thank you for considering my profile. I’ve attached my CV for the '+j.title+' position at '+j.company+'.'+(j.url?'\n\n'+j.url:'')+'\n\nBest,\n'+p.name;
 return referral(j,p,first)
}
function counts(cs){
 return [['Invites sent','Invitation sent'],['Connected','Connected'],['Requests','Referral requested'],['Referred','Referred']].map(([title,step])=>[title,cs.filter(c=>c.history.some(h=>h.status===step)).length])
}
function due(c,now=Date.now()){
 return ['Referral requested','CV shared'].includes(c.status)&&!c.followed&&now-c.updated>=48*3600000
}
if(typeof module!=='undefined')module.exports={counts,choices,profileURL,due,message};

function networkPage(){
 db.contacts??=[];
 const j=active()||db.jobs[0];
 if(!j){main.innerHTML=`<div class="panel empty space"><h2>Add a role to start networking</h2><p class="muted">Each referral conversation belongs to a specific vacancy.</p><div class="space">${btn('add','Add a job','primary')}</div></div>`;return}
 selected=j.id;
 const contacts=db.contacts.filter(c=>c.job===j.id).sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind));
 const ordered=[...db.jobs].sort((a,b)=>Number(applied(db.records[b.id]))-Number(applied(db.records[a.id])));
 main.innerHTML=`<div class="title"><h1>Networking</h1><p class="muted">Find people at the company you applied to.</p></div>
 <div class="tools"><select id="vacancy" aria-label="Choose vacancy" style="min-width:0;max-width:100%">${ordered.map(x=>`<option value="${esc(x.id)}" ${x===j?'selected':''}>${applied(db.records[x.id])?'Applied · ':''}${esc(x.company+' · '+x.title+' · '+x.city)}</option>`).join('')}</select>${btn('view','View role','',j.id)}</div>
 <section class="panel">
 <h2>Find people at ${esc(j.company)}</h2>
 <p class="muted space">${j.demo?'Sample company · Select a real vacancy to open LinkedIn searches.':'On LinkedIn, use All filters → Current company and School to verify matches. Keywords can also match past employers.'}</p>
 <label>College or university for alumni searches<input id="schoolSearch" maxlength="120" placeholder="Enter your college name"></label>
 <div class="chips space" id="peopleLinks"></div>
 <div class="section"><h3>Your existing connections</h3>
 <p class="muted">Match your LinkedIn Connections.csv across jobs in this tab. Only contacts you track are saved.</p>
 <label>Choose connections export<input type="file" id="directory" accept=".csv" ${j.demo?'disabled':''}></label>
 <div id="matches" class="space"></div></div></section>
 <div class="stats">${counts(db.contacts).map(([s,n])=>`<div><small>${s}</small><b>${n}</b></div>`).join('')}</div>
 <div class="panel"><div class="chips">${btn('contact','Add manually')}${btn('cv','Prepare CV')}</div>
 <div class="section row between"><h3>Contacts for this role (${contacts.length})</h3><small>Existing connections and alumni appear first</small></div>
 ${contacts.map(c=>`<section class="section"><div class="row between"><div><h3>${esc(c.name)}</h3><small>${esc(c.kind)} ${c.url?' · '+link(c.url,'Profile'):''}</small></div>${pill(c.status,ended.includes(c.status)&&c.status!=='Referred'?'':'good')}</div>
 <p class="space"><small>${c.history.map(h=>esc(h.status)+' · '+new Date(h.time).toLocaleDateString('en-IN')).join(' → ')}</small></p>
 ${due(c)?'<p class="space">48 hours have passed. Consider one polite follow-up.</p>':''}
 <div class="chips space">${ended.includes(c.status)?'':btn('advance','Update status','primary',c.id)+btn('note',steps.indexOf(c.status)<2?'Connection note':steps.indexOf(c.status)<4?'Referral draft':'CV message','',c.id)}
 ${due(c)?btn('follow','Follow-up draft','',c.id)+btn('followed','Mark follow-up sent','',c.id):''}
 ${btn('forget','Remove','plain',c.id)}</div></section>`).join('')||`<div class="empty"><h3>No contacts yet</h3><p class="muted">Start with an existing connection, an alumnus or a fellow ACCA professional.</p></div>`}</div>
 <footer><small>Totals count milestones across all role conversations. Reminders appear here when you open Networking.</small></footer>`;
 discovery(j,contacts);
 $('#vacancy').onchange=e=>{selected=e.target.value;render()}
}
function networkAction(a,id){
 const j=active(),c=db.contacts?.find(x=>x.id===id);
 if(a==='contact'){
 form('Add contact',`<p class="muted">${esc(j.company+' · '+j.title)}</p>${field('Full name','name')}${field('LinkedIn profile URL (optional)','url','','url','')}<label>Relationship<select name="kind">${options(kinds,'ACCA professional')}</select></label><p class="space muted">Select Existing connection only if already connected.</p>`,'Save contact',d=>{
 const url=profileURL(d.url.trim()),name=d.name.trim();
 if(d.url&&!url){alert('Enter a LinkedIn /in/ profile URL.');return false}
 if(db.contacts.some(x=>x.job===j.id&&(url&&x.url?url===x.url:x.name.toLowerCase()===name.toLowerCase()))){alert('Contact already tracked for this role.');return false}
 const status=d.kind===kinds[0]?'Connected':'Shortlisted',time=Date.now();
 db.contacts.push({id:crypto.randomUUID(),job:j.id,name,url,kind:d.kind,status,updated:time,history:[{status,time}]});
 if(!db.records[j.id])log('Saved')
 })
 }else if(c&&c.job===j.id){
 if(a==='advance')form('Update '+c.name,`<label>What happened?<select name="status">${options(choices(c.status))}</select></label><p class="space muted">Confirm only completed actions. Nothing is sent from this page.</p>`,'Record milestone',d=>{
 if(!choices(c.status).includes(d.status))return false;
 c.status=d.status;c.updated=Date.now();c.history.push({status:d.status,time:c.updated});
 const current=db.records[j.id]?.status;
 if(['Referral requested','Referred'].includes(d.status)&&['Saved','Referral requested'].includes(current)&&current!==d.status)log(d.status)
 });
 if(a==='note'||a==='follow')openBox('Message for '+c.name,`<label>Review before sending<textarea id="draft" rows="9">${esc(a==='note' && ['Connected','Referral requested'].includes(c.status) && applied(db.records[j.id]) ? applicationNote(c,j,db.profile) : message(c,j,db.profile,a==='follow'))}</textarea></label><div class="chips space">${btn('copy','Copy message','primary')}${window.localComputer&&window.cvAI?btn('gptnote','Refine with OpenAI'):''}${window.localDrafts?btn('rewrite','Refine with DeepSeek'):''}${c.url?link(c.url,'Open LinkedIn'):''}${c.status.startsWith('CV')?btn('cv','Prepare CV'):''}</div><p class="muted space">Attach your PDF yourself when sharing a CV. Copying a message does not update the status.</p>`);
 if(a==='followed'&&due(c)){c.followed=true;c.history.push({status:'Follow-up sent',time:Date.now()});save()}
 if(a==='forget'&&confirm('Delete this contact and conversation? Application milestones will remain.')){db.contacts=db.contacts.filter(x=>x!==c);save()}
 }
}
const directories=new WeakMap();
function schoolHint(text=''){
 return text.split(/[\n;|·]/).map(x=>x.trim()).find(x=>x.length<110&&/\b(university|college|institute|school|academy)\b/i.test(x))||''
}
function searches(j,school){
 const terms=[['Company employees',''],['ACCA / FCCA','(ACCA OR FCCA)'],['Same role',j.title],['Recruiters','("talent acquisition" OR recruiter)']];
 if(school)terms.splice(1,0,['Alumni',school],['Alumni with ACCA',school+' AND (ACCA OR FCCA)']);
 return terms.map(([label,term])=>[label,'https://www.linkedin.com/search/results/people/?keywords='+encodeURIComponent([j.company,term].filter(Boolean).join(' '))])
}
function parseConnections(text){
 const start=text.search(/^(?:\uFEFF)?"?First Name"?,"?Last Name"?/im);
 if(start<0)throw Error('Missing LinkedIn CSV header');
 const entries=[];
 let row=[],quoted=false,value='',header;
 for(let i=start;i<=text.length;i++){
  const ch=text[i]??'\n';
  if(ch==='"'){
   if(quoted&&text[i+1]==='"'){value+='"';i++}else quoted=!quoted
  }else if(!quoted&&(ch===','||ch==='\n')){
   row.push(value.trim());value='';
   if(ch===',')continue;
   if(!header){
    header=row.map(x=>x.toLowerCase());
    if(!header.includes('company'))throw Error('Missing company')
   }else{
    const get=k=>row[header.indexOf(k)]||'';
    const name=[get('first name'),get('last name')].filter(Boolean).join(' ');
    const url=profileURL(get('url'));
    if(name&&name.length<=120&&get('company'))entries.push({name,url,company:get('company'),position:get('position')})
   }
   row=[]
  }else value+=ch
 }
 if(quoted)throw Error('Malformed CSV');
 return entries
}
function connectionsFor(entries,company,school){
 const key=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const seen=new Set(),results=[];
 for(const person of entries){
  if(!key(company)||key(person.company)!==key(company))continue;
  const id=person.url||key(person.name+' '+person.position);
  if(seen.has(id))continue;
  seen.add(id);
  const info=person.name+' '+person.position,tags=[];
  if(/\bF?ACCA\b/i.test(info))tags.push('ACCA mention');
  if(key(school)&&(' '+key(info)+' ').includes(' '+key(school)+' '))tags.push('School mention');
  if(/\b(audit|tax|finance|accounting|accountant|assurance)\b/i.test(info))tags.push('Finance');
  results.push({...person,tags})
 }
 return results.sort((a,b)=>b.tags.length-a.tags.length)
}
if(typeof module!=='undefined')Object.assign(module.exports,{searches,schoolHint,parseConnections,connectionsFor});
function discovery(j,contacts){
 const state=directories.get(db)||{school:schoolHint(db.profile.education),entries:null};
 directories.set(db,state);
 const input=$('#schoolSearch'),list=$('#matches'),links=$('#peopleLinks');
 input.value=state.school;
 let found=[],limit=10;
 function refresh(){
  links.innerHTML=searches(j,state.school).map(([label,url],i)=>j.demo?'<button disabled>'+label+'</button>':'<a class="'+(i?'':'btn')+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>').join('');
  if(!state.entries){list.innerHTML='';return}
  found=connectionsFor(state.entries,j.company,state.school);
  list.innerHTML='<div class="row between"><h3>Company matches ('+found.length+')</h3><button id="clearDirectory">Clear list</button></div>'+
   found.slice(0,limit).map((person,i)=>{
    const tracked=contacts.some(c=>c.url&&person.url?c.url===person.url:c.name.toLowerCase()===person.name.toLowerCase());
    return '<div class="section row between"><div><strong>'+esc(person.name)+'</strong><p>'+esc(person.position)+'</p><small>'+esc(person.tags.join(' · '))+'</small></div><div class="chips">'+(person.url?link(person.url,'Profile'):'')+(tracked?'Tracked':'<button data-track="'+i+'">Track connection</button>')+'</div></div>'
   }).join('')+(found.length>limit?'<button id="morePeople">Show more</button>':'')+
   '<small>Exact company names from your export. Verify employment and qualifications on LinkedIn.</small>'
 }
 input.oninput=()=>{state.school=input.value.trim();refresh()};
 $('#directory').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
   if(file.size>8000000)throw Error();
   state.entries=parseConnections(await file.text());limit=10;refresh()
  }catch{alert('Choose a LinkedIn Connections.csv file under 8 MB.')}
  e.target.value=''
 };
 list.onclick=e=>{
  if(e.target.id==='clearDirectory'){state.entries=null;refresh();return}
  if(e.target.id==='morePeople'){limit+=10;refresh();return}
  const person=found[e.target.dataset.track];
  if(!person||!list.isConnected)return;
  if(db.contacts.length>=80)return alert('The pilot supports up to 80 contacts.');
  const time=Date.now(),status='Connected';
  db.contacts.push({id:crypto.randomUUID(),job:j.id,name:person.name,url:person.url,kind:'Existing connection',status,updated:time,history:[{status,time}]});
  if(!db.records[j.id])log('Saved');
  save()
 };
 refresh()
}
