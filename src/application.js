// Routing uses the listing as a hint. An address in the footer is not a submission instruction.
function applicationRoute(job){
 let url;
 try {url=new URL(job.url)}catch{}
 const valid=url?.protocol==='https:'&&!url.username&&!url.password;
 const linkedin=valid&&/(^|\.)linkedin\.com$/.test(url.hostname);
 const email=String(job.description||'').match(/\b(?:apply (?:by email |via email )?(?:to |at )?|(?:send|email|submit|forward|share)\b[^\n.!?]{0,65}?\b(?:cv|resume|application)\b[^\n.!?@]{0,20}?|(?:application email|apply via email|email applications|email your resume)\s*)[:\s-]*(?<![\w.+-])([\w.+-]+@[\w.-]+\.[a-z]{2,})\b/i)?.[1];
 return {method:email?'Email':linkedin?'LinkedIn':valid?'Website':'Review',email:email||'',url:valid?url.href:'',linkedin}
}
function referralQueue(data){
 return data.jobs.filter(j=>applied(data.records[j.id])).map(j=>{
  const record=data.records[j.id];
  const people=(data.contacts||[]).filter(c=>c.job===j.id);
  return {j,record,people,action:nextReferral(record,people,j.id)}
 })
}
function recordReply(c,response,time){
 c.history.push({status:'Response received',time,response:response.trim().slice(0,500)});
 c.followed=true;
 c.updated=time
}
if(typeof module!=='undefined')module.exports={applicationRoute,recordReply};

function routeDialog(){
 const j=active(),r=applicationRoute(j);
 const isDemo=db.demo||j.demo;
 if(applied(db.records[j.id]))return;
 openBox('Apply to '+j.company,`<p class="space">${esc(j.title)} · ${esc(j.city)}</p>
 <p class="muted">Check the employer’s instructions and final CV before submission.</p>
 <label>Application method<select id="route">${options(['Review','Website','LinkedIn','Email'],r.method)}</select></label>
 <div id="destination" class="section"></div>
 <div class="section chips">${btn('cv','Review CV')}${window.localComputer&&window.cvAI?btn('question','Draft an answer'):''}${btn('applied','Confirm I applied','primary')}</div>
 <small>Opening a link or drafting a message does not count as applying.</small>`);
 const show=()=>{
  const box=$('#destination');
  const method=$('#route').value;
  if(method==='Email'){
   const body='Dear Hiring Team,\n\nI’m applying for the '+j.title+' role at '+j.company+'. I’m an '+db.profile.stage+'. Please find my CV attached for your consideration.\n\nThank you,\n'+db.profile.name;
   box.innerHTML=`<p class="muted">Check the recipient against the original advertisement. Use only a verified application address.</p>
   ${field('Recipient','recipient',r.email,'email')}${field('Subject','subject','Application for '+j.title+' — '+db.profile.name)}
   ${field('Message','body',body,'area')}
   ${!isDemo&&window.gmailEnabled?'<label>Final CV (PDF)<input id="attachment" type="file" accept="application/pdf"></label>':''}
   <div class="chips space">${isDemo?'Sample role · delivery disabled':btn('compose','Open email draft')+(window.gmailEnabled?btn('deliver','Send via Gmail','primary'):'')}</div>
   <p class="muted" id="mailState" role="status">When using your email app, attach the PDF manually.</p>`;
  } else if(method==='Review'){
   box.innerHTML='<p>No clear application channel. Check the original advertisement and select the method above.</p>'
  } else{
   const li=method==='LinkedIn';
   box.innerHTML=`<p>${li?'Use Easy Apply if available. If LinkedIn redirects to an employer form, complete the application there.':'Open the original site, verify the employer and submit the form there.'}</p>
   <p class="space">${!isDemo&&r.url&&li===r.linkedin?link(r.url,li?'Open LinkedIn listing':'Open '+new URL(r.url).hostname):'No matching link provided. Check the original listing.'}</p>`
  }
 };
 $('#route').onchange=show;show()
}
function confirmApplied(method,receipt=''){
 if(applied(db.records[selected]))return;
 const record=updateRecord(db.records[selected],'Applied',new Date().toLocaleDateString('en-IN'));
 Object.assign(record.history.at(-1),{method,receipt});
 db.records[selected]=record;
 modal.close();page='tracker';save();toast('Application recorded · See Follow-ups')
}
async function emailAction(send,button){
 const j=active();
 if(db.demo||!j||j.demo||applied(db.records[j.id]))return;
 const get=name=>modal.querySelector('[name='+name+']').value.trim();
 const recipient=get('recipient'),subject=get('subject'),body=get('body');
 if(!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(recipient)||!body||!subject)return alert('Check the recipient, subject and message.');
 if(!send){location.href='mailto:'+recipient+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);return}
 const file=$('#attachment')?.files[0];
 if(!file||file.size>5000000||await file.slice(0,5).text()!=='%PDF-')return alert('Attach your final PDF under 5 MB.');
 if(!confirm('Send '+file.name+' to '+recipient+' for '+j.title+' at '+j.company+' now?'))return;
 const status=$('#mailState');
 const controls=[...modal.querySelectorAll('button,select,input,textarea')];
 controls.forEach(el=>el.disabled=true);
 modal.oncancel=e=>e.preventDefault();
 status.textContent='Waiting for Gmail confirmation…';
 try{
  const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)});
  const res=await fetch('/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipient,subject,body,base64,job:j.url||[j.company,j.title,j.city].join('|')})});
  const result=await res.json();
  if(!res.ok||!result.id)throw Error();
  confirmApplied('Gmail',result.id)
 }catch{
  status.textContent='Delivery unconfirmed. Check Gmail Sent before taking any further action. The count has not changed.'
 }finally{
  modal.oncancel=null;
  controls.forEach(el=>el.disabled=false);button.disabled=true
 }
}
function followups(){
 const rows=referralQueue(db);
 const contacts=rows.flatMap(r=>r.people);
 const replies=contacts.filter(c=>c.history.some(e=>e.status==='Response received'));
 const stats=[['Applied',rows.length],['Connected',contacts.filter(c=>c.history.some(h=>h.status==='Connected')).length],['Contact replies',replies.length],['Referrals',rows.filter(r=>r.people.some(c=>c.status==='Referred')).length]];
 main.innerHTML=`<div class="title"><h1>Follow-ups</h1><p class="muted">After applying, record connection updates and replies here. LinkedIn actions are manual.</p></div>
 <div class="stats">${stats.map(([label,value])=>`<div><small>${label}</small><b>${value}</b></div>`).join('')}</div>
 ${rows.map(({j,record,people,action})=>`<section class="panel space"><div class="row between"><div><h2>${esc(j.company)}</h2><p>${esc(j.title)} · ${esc(j.city)}</p></div>${action?btn('outreach',action,'primary',j.id):pill(record.status)}</div>
 ${people.map(c=>`<div class="section"><div class="row between"><strong>${esc(c.name)}</strong>${pill(c.status)}
 ${action&&!ended.includes(c.status)?`<div class="chips">${btn('advance','Update','',c.id)}${btn('reply','Log response','',c.id)}${due(c)?btn('follow','Follow-up draft','',c.id):''}</div>`:''}</div>
 ${c.history.filter(h=>h.response).map(h=>`<p class="body space"><small>${esc(new Date(h.time).toLocaleDateString('en-IN'))}</small> · ${esc(h.response)}</p>`).join('')}</div>`).join('')}</section>`).join('')||'<div class="panel empty">Your confirmed applications will appear here.</div>'}`
}
