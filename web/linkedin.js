// LinkedIn: setup card after onboarding, connection page, people search and sending.
window.liStatus=null;
async function refreshLinkedIn(){
 try{window.liStatus=await api('/api/linkedin/status')}catch{window.liStatus=null}
 return window.liStatus
}
function setupPrompts(){
 const box=$('#prompts');
 if(!box||db.demo)return;
 const parts=[];
 if(!window.cvAI&&!localStorage.getItem('job2o-hide-key'))parts.push(`<section class="panel"><div class="row between"><div><h3>Turn on AI features</h3><p class="muted">Add your own OpenAI API key to tailor CVs, write cover letters and polish messages. Everything else works without it.</p></div><div class="chips">${btn('settings','Add OpenAI key','primary')}<button class="plain" data-hide="job2o-hide-key">Not now</button></div></div></section>`);
 const li=window.liStatus;
 if(li&&!li.connected&&!localStorage.getItem('job2o-hide-li'))parts.push(`<section class="panel"><div class="row between"><div><h3>Set up LinkedIn</h3><p class="muted">Connect LinkedIn to find people at each company and send referral notes. You sign in on LinkedIn itself. Job2O never sees your password.</p></div><div class="chips"><button class="primary" data-li="setup">Set up LinkedIn</button><button class="plain" data-hide="job2o-hide-li">Not now</button></div></div></section>`);
 box.innerHTML=parts.join('');
 box.querySelectorAll('[data-hide]').forEach(b=>b.onclick=()=>{localStorage.setItem(b.dataset.hide,'1');setupPrompts()})
}
async function linkedinSetup(button){
 if(button){button.disabled=true;button.textContent='Waiting for sign-in…'}
 try{
  await api('/api/linkedin/setup',{});
  toast('A LinkedIn window opened. Sign in there.');
  for(let i=0;i<300;i++){
   await new Promise(r=>setTimeout(r,2000));
   const s=await refreshLinkedIn();
   if(s?.connected){toast('LinkedIn connected');break}
   if(s&&!s.busy)break
  }
 }catch(err){alert(err.message)}
 render()
}
async function linkedinPage(){
 main.innerHTML='<div class="title"><h1>LinkedIn</h1><p class="muted">Loading…</p></div>';
 const s=await refreshLinkedIn();
 if(!s){main.innerHTML='<div class="panel"><p>Cannot reach the local server.</p></div>';return}
 const when=t=>new Date(t*1000).toLocaleString('en-IN');
 main.innerHTML=`<div class="title"><h1>LinkedIn</h1><p class="muted">${s.connected?'Connected'+(s.since?' since '+esc(s.since):''):'Not connected'} · Mode: ${s.mode==='auto'?'Auto-send':'Assist (you press Send)'}</p></div>
 <section class="panel"><h2>${s.connected?'Your LinkedIn session':'Connect your account'}</h2>
 <p class="muted space">${s.connected?'Your login is saved in a private browser profile on this computer. Delete it at any time.':'Press the button, sign in on the LinkedIn window that opens (including any security check), and come back here. Your password goes only to LinkedIn.'}</p>
 <div class="chips space">${s.connected?'<button data-li="setup">Sign in again</button><button class="plain" data-li="disconnect">Disconnect and delete session</button>':'<button class="primary" data-li="setup">Set up LinkedIn</button>'}${btn('settings','LinkedIn settings')}</div>
 ${s.note?'<p class="space" role="status">'+esc(s.note)+'</p>':''}</section>
 <section class="panel"><h2>How referral messages work</h2><ol class="space">
 <li>Open <b>Networking</b> and choose a job.</li><li>Use <b>Find people on LinkedIn</b> and add the right contacts.</li>
 <li>Open a contact's note, review it, then press <b>Send on LinkedIn</b>.</li></ol>
 <p class="muted space">Today: ${s.today.invites}/${s.limits.invites} auto invites · ${s.today.messages}/${s.limits.messages} auto messages.</p></section>
 ${s.recent.length?`<section class="panel"><h2>Recent activity</h2><ul>${s.recent.map(r=>`<li><small>${esc(when(r.ts))} · ${esc(r.kind)} · ${esc(r.mode)} · ${esc(r.result)}</small> ${link(r.profile,'Profile')}</li>`).join('')}</ul></section>`:''}`
}
function liFindPanel(j){
 const box=$('#liFind');
 if(!box||j.demo)return;
 const s=window.liStatus;
 if(!s?.connected){box.innerHTML='<p class="space"><button data-li="setup">Set up LinkedIn</button> <small class="muted">to search people here instead of opening each search yourself.</small></p>';return}
 box.innerHTML=`<div class="row space"><label style="flex:1">Search keywords<input id="liKeywords" value="ACCA" maxlength="120"></label></div>
 <div class="chips"><button class="primary" id="liSearch">Find people on LinkedIn</button></div><div id="liResults" class="space"></div>`;
 $('#liSearch').onclick=async e=>{
  const b=e.target,out=$('#liResults');b.disabled=true;b.textContent='Searching…';out.textContent='';
  try{
   const {people}=await api('/api/linkedin/find',{company:j.company,keywords:$('#liKeywords').value});
   out.innerHTML=people.length?people.map((p,i)=>`<section class="section row between"><div><b>${esc(p.name)}</b><br><small>${esc(p.headline)}</small> ${link(p.url,'Profile')}</div><button data-add="${i}">Add contact</button></section>`).join(''):'<p class="muted">No people found. Try other keywords.</p>';
   out.querySelectorAll('[data-add]').forEach(btnEl=>btnEl.onclick=()=>{
    const p=people[Number(btnEl.dataset.add)],url=profileURL(p.url);
    if(db.contacts.some(x=>x.job===j.id&&x.url===url)){toast('Already added');return}
    const time=Date.now();
    db.contacts.push({id:crypto.randomUUID(),job:j.id,name:p.name,url,kind:/acca|fcca/i.test(p.headline)?'ACCA professional':'Company employee',status:'Shortlisted',updated:time,history:[{status:'Shortlisted',time}]});
    if(!db.records[j.id])log('Saved');
    save();toast('Added '+p.name)
   })
  }catch(err){out.textContent=err.message}
  finally{b.disabled=false;b.textContent='Find people on LinkedIn'}
 }
}
async function linkedinSend(button,id){
 const c=db.contacts.find(x=>x.id===id),text=$('#draft')?.value.trim();
 if(!c||!c.url||!text)return;
 const kind=steps.indexOf(c.status)<1?'connect':'message';
 if(kind==='connect'&&text.length>300)return alert('Connection notes must be under 300 characters. Shorten the note first.');
 const auto=window.liStatus?.mode==='auto';
 if(!confirm((auto?'Send this '+(kind==='connect'?'invitation':'message')+' to ':'Open LinkedIn and prepare this '+(kind==='connect'?'invitation':'message')+' for ')+c.name+'?'+(auto?'\n\nIt will be sent automatically.':'\n\nYou press Send in the LinkedIn window.')))return;
 button.disabled=true;button.textContent=auto?'Sending…':'Opening LinkedIn…';
 try{
  const r=await api('/api/linkedin/send',{url:c.url,text,kind});
  if(r.mode==='auto'&&kind==='connect'&&c.status==='Shortlisted'){c.status='Invitation sent';c.updated=Date.now();c.history.push({status:c.status,time:c.updated});save()}
  button.textContent=r.mode==='auto'?'Sending in background':'Press Send in the LinkedIn window';
  setTimeout(async()=>{const s=await refreshLinkedIn();if(s?.note)toast(s.note)},8000)
 }catch(err){button.disabled=false;button.textContent='Retry';alert(err.message)}
}
document.addEventListener('click',e=>{
 const li=e.target.closest('[data-li]');
 if(li){
  e.stopPropagation();
  if(li.dataset.li==='setup')linkedinSetup(li);
  if(li.dataset.li==='disconnect'&&confirm('Disconnect LinkedIn and delete the saved session from this computer?'))api('/api/linkedin/disconnect',{}).then(()=>{refreshLinkedIn().then(render)}).catch(err=>alert(err.message));
  return
 }
 const send=e.target.closest('[data-action=lisend]');
 if(send){e.stopPropagation();linkedinSend(send,send.dataset.id)}
},true);
refreshLinkedIn().then(()=>{if(typeof render==='function'&&['jobs','network'].includes(page))render()});
