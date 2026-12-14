function recordingStudio(){
 const token=crypto.randomUUID(),p=db.profile,jobs=db.jobs.filter(j=>!j.demo);
 const external=jobs.filter(j=>safeURL(j.url)&&supportedBoard(new URL(j.url).hostname));
 const linked=jobs.filter(j=>applicationRoute(j).linkedin);
 const ai=!!window.cvAI;
 openBox('Application studio',`
 <section id="studio">
 <div class="stSteps">
 <button data-step="setup" class="current">1 &nbsp; Account setup</button>
 <button data-step="web" disabled>2 &nbsp; Employer site</button>
 <button data-step="easy" disabled>3 &nbsp; Easy Apply</button>
 <button data-step="note" disabled>4 &nbsp; Connection note</button></div>
 <div class="stLayout"><aside>
 <section id="stSetup">
 <h3>Sign in privately</h3>
 <p>Assisted mode uses LinkedIn in your regular browser. Finish sign-in off camera. Do not paste passwords or verification codes into Job2O.</p>
 <a href="https://www.linkedin.com/login" rel="noopener noreferrer" target="_blank">Sign in on LinkedIn ↗</a>
 <p>Wait for the Docker viewer, then enter the noVNC password when prompted. Keep personal accounts off shared desktops.</p>
 <details id="stAdvanced"><summary>One-time recording controls</summary>
 <p>LinkedIn prohibits third-party automation and may restrict your account even for one run. Use assisted mode for normal activity.</p>
 <label class="check"><input type="checkbox" id="stOnce"> Enable one-time inspection</label>
 <p id="stSetupHint" hidden>Only on a trusted, private Docker desktop, open linkedin.com yourself in the viewer and finish sign-in off camera. Local programs and other viewers may control this browser. Job2O will not handle your password. Each live action needs your approval.</p>
 </details>
 <button id="stReady" class="primary" disabled>Setup complete</button></section>
 <section id="stRole" hidden>
 <label>Choose the role<select id="stJob"></select></label>
 <details id="stAdd" hidden><summary>Add a LinkedIn vacancy</summary>
 <label>LinkedIn job link<input id="stURL" placeholder="https://www.linkedin.com/jobs/view/…"></label>
 <label>Role<input id="stRoleName" maxlength="130"></label>
 <label>Company<input id="stCompany" maxlength="130"></label>
 <label>City<input id="stCity" maxlength="80"></label>
 <label>Job description<textarea id="stJD" maxlength="18000" rows="4"></textarea></label>
 <button id="stAddJob">Save vacancy</button></details>
 <p id="stHint"></p>
 <div id="stCV">
 <label>CV and form planning<select id="stModel"><option value="local">Local template · free</option>${ai?'<option value="ai">OpenAI · paid</option>':''}</select></label>
 <button id="stPrepare" class="primary">Prepare CV and open job</button>
 <div id="stFiles" class="chips" hidden><button id="stView">View CV</button><a id="stDownload" download>Download PDF</a></div>
 <div id="stWeb" hidden>
 <p>Review the vacancy. Toast cookies are accepted automatically. Open the form manually if needed.</p>
 <details id="stSplit"><summary>Check first and last name</summary>
 <label>First name<input id="stFirst" autocomplete="off" maxlength="120"></label>
 <label>Last name<input id="stLast" autocomplete="off" maxlength="120"></label>
 <small>Confirm the split for separate name fields. Blank fields stay manual.</small></details>
 <div class="chips"><button id="stReveal">Find application</button><button id="stScan">Plan autofill</button></div>
 <div id="stReview" hidden><p id="stFields" class="body"></p><button id="stFill" class="primary">Approve and fill</button></div>
 <button id="stSubmit" hidden>Review final submission</button></div>
 <div id="stEasy" hidden>
 <p id="stEasyHint">On LinkedIn, choose Easy Apply if offered. Attach your downloaded CV, review and submit yourself.</p>
 <label>Optional application question<textarea id="stQuestion" rows="2" maxlength="900"></textarea></label>
 <button id="stAnswer" ${ai?'':'disabled'}>Draft answer with OpenAI</button>
 <textarea id="stAnswerText" aria-label="Suggested answer" rows="4" hidden></textarea></div>
 <button id="stApplied" hidden>Record confirmed submission</button></div>
 <section id="stContact" hidden><p id="stNoteHint"></p>
 <label>Employee’s name<input id="stPerson" maxlength="90"></label>
 <label>LinkedIn profile (optional)<input id="stProfile" type="url" placeholder="https://www.linkedin.com/in/…"></label>
 <button id="stDraft">Prepare connection note</button>
 <textarea aria-label="Connection note" rows="6" id="stText"></textarea>
 <div class="chips"><button id="stPolish" ${ai?'':'disabled'}>Refine with OpenAI</button><button id="stCopy">Copy note</button></div>
 <button id="stLog">Record invitation sent</button>
 </section>
 <section id="stControls" hidden>
 <h3>One-time recording</h3><p id="stModeHint"></p>
 <button id="stInspect">Open and inspect controls</button>
 <p id="stTarget" class="body"></p>
 <button id="stProceed" hidden>Review one action</button>
 </section><p id="stHints" role="status"></p></section>
 <p class="muted">${ai?'OpenAI calls require approval and use credits.':'No OpenAI key detected. Local tools are available.'}</p>
 </aside>
 <section class="stDesk">
 <div class="row between"><strong id="stTitle">Docker · Chromium</strong><div class="chips"><button id="stHalt" hidden>Stop recording run</button><button id="stPause" hidden>Pause after this field</button><button id="stFull">Full screen</button><button id="stStop">End session</button></div></div>
 <div id="stFrame"><p>Starting a fresh browser…</p></div>
 <div id="stManual" hidden><h2>Manual LinkedIn step</h2><p id="stManualText"></p><div id="stLink" class="chips"></div></div>
 <div id="stStatus" role="status">Connecting to Selenium…</div>
 <details open><summary>Activity</summary><ol id="stEvents"></ol></details>
 </section></div></section>`);
 const root=$('#studio'),get=id=>root.querySelector('#st'+id);
 let live=false,closed=false,busy=false,step='setup',job,blob,fileURL,heartbeat,paused=false;
 const facts={full_name:p.name,email:p.email,city:p.city};
 const parts=p.name.trim().split(/\s+/);
 const inferred=candidateFacts(p);
 if(p.first_name||p.last_name){get('First').value=p.first_name||'';get('Last').value=p.last_name||''}
 else if(parts.length>1){get('First').value=inferred.first_name||'';get('Last').value=inferred.last_name||''}
 else get('Split').open=true;
 if(!get('First').value||!get('Last').value)get('Split').open=true;
 for(const key of ['First','Last'])get(key).oninput=()=>show('Review',false);
 const names={full_name:'Name',first_name:'First name',last_name:'Last name',email:'Email',city:'City',phone:'Phone',years:'Overall experience',linkedin:'LinkedIn profile',resume:'CV',letter:'Cover letter'};
 let letter,letterURL;
 const show=(id,visible)=>get(id).hidden=!visible;
 function log(text){
  if(closed)return;
  get('Status').textContent=text;
  const li=document.createElement('li');
  li.textContent=new Date().toLocaleTimeString()+' · '+text;get('Events').prepend(li)
 }
 function check(){if(closed||!root.isConnected)throw Error('Session closed.')}
 async function request(path,data){
  const res=await fetch(path,{method:'POST',keepalive:data.op==='stop',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const result=await res.json();
  if(!res.ok)throw Error(result.error||(res.status===429?'Rate limit or insufficient credits. Wait and check your balance.':'Request failed. Check your key or use the local option.'));
  return result
 }
 const invoke=(op,data={})=>request('/studio',{token,op,...data});
 async function run(task){
  if(busy||closed)return;
  busy=true;root.classList.add('stBusy');
  const controls=[root.querySelector('aside'),root.querySelector('.stSteps')];
  controls.forEach(el=>el.inert=true);
  try{await task()}catch(e){log(e.message||'Action failed. Please check the browser.')}
  finally{busy=false;root.classList.remove('stBusy');controls.forEach(el=>el.inert=false)}
 }
 const action=(name,task)=>get(name).onclick=()=>run(task);
 function release(){
  if(fileURL)URL.revokeObjectURL(fileURL);
  if(letterURL)URL.revokeObjectURL(letterURL);
  fileURL=blob=letter=letterURL=null;
  get('ViewLetter')?.remove();
  for(const id of ['Files','Web','Easy','Review','Applied','Submit','AnswerText'])show(id,false)
 }
 function cleanup(){
  if(closed)return;
  closed=true;paused=true;clearInterval(heartbeat);release();
  if(live)invoke('stop').catch(()=>{});
  window.removeEventListener('pagehide',cleanup);
  modal.removeEventListener('close',cleanup);
  root.remove();render()
 }
 modal.addEventListener('close',cleanup);
 window.addEventListener('pagehide',cleanup);
 get('Stop').onclick=()=>modal.close();
 get('Full').onclick=()=>get('Frame').requestFullscreen().catch(()=>log('Use the noVNC full-screen control.'));
 function saveHere(){
  persistLocal({...db,jobs:db.jobs.filter(j=>!j.fromBoard||db.records[j.id]||db.contacts?.some(c=>c.job===j.id))})
 }
 function refresh(){
  release();root.querySelector('aside').scrollTop=0;
  job=jobs.find(j=>j.id===get('Job').value);
  show('CV',!!job&&step!=='note');show('Contact',!!job&&step==='note');
  get('Link').replaceChildren();
  for(const id of ['Text','Person','Profile','Question','AnswerText'])get(id).value='';
  displayMode();
  if(!job){
   get('Hint').textContent=step==='easy'?'Add a job offering Easy Apply. Paste the job link and description above.':'Add a supported role in Opportunities.';
   return
  }
  const done=applied(db.records[job.id]);
  get('Hint').textContent=job.city+' · '+(done?'Already recorded as applied':match(job,p).reasons.join(' · ')||'Check eligibility against the listing.');
  get('Prepare').disabled=done;
  get('Prepare').textContent=step==='easy'?'Prepare Easy Apply CV':'Prepare CV and open job';
  if(step==='note')get('Link').innerHTML=searches(job,schoolHint(p.education)).slice(0,3).map(([label,url])=>link(url,label)).join('');
  if(step==='easy')get('Link').innerHTML=link(job.url,'Open LinkedIn job')
 }
 function select(next){
  step=next;
  root.querySelectorAll('[data-step]').forEach(b=>b.classList.toggle('current',b.dataset.step===step));

  show('Setup',step==='setup');show('Role',step!=='setup');

  get('ManualText').textContent=step==='easy'?'Use your signed-in browser to review the job, attach your PDF and submit.':'Find a relevant colleague, review your draft and send it yourself. Only record an invitation after sending.';
  show('Add',step==='easy');get('Add').open=step==='easy'&&!linked.length;
  const list=step==='web'?external:step==='easy'?linked:jobs;
  get('Job').innerHTML=list.map(j=>'<option value="'+esc(j.id)+'">'+esc(j.title+' · '+j.company)+'</option>').join('');
  const preferred=job?.id||selected;
  if(list.some(j=>j.id===preferred))get('Job').value=preferred;
  refresh()
 }
 action('AddJob',async()=>{
  const url=safeURL(get('URL').value.trim());
  const id=url&&new URL(url).pathname.match(/^\/jobs\/view\/(?:[a-z0-9-]+-)?(\d+)\/?$/i)?.[1];
  if(!id||!applicationRoute({url}).linkedin||new URL(url).port)throw Error('Use the full LinkedIn /jobs/view/ link from the listing.');
  const old=linked.find(j=>new URL(j.url).pathname.replace(/\/$/,'').match(/(\d+)$/)?.[1]===id);
  if(old){job=old;select('easy');get('Add').open=false;log('Selected the existing vacancy.');return}
  const [title,company,city,description]=['RoleName','Company','City','JD'].map(id=>get(id).value.trim());
  if(!title||!company||!city||!description)throw Error('Complete the vacancy details first.');
  job={title,company,city,description,id:crypto.randomUUID(),url:'https://www.linkedin.com/jobs/view/'+id+'/',mode:'Unspecified',pay:'Undisclosed',months:experienceMonths(description),skills:detect(description),required:[],affiliate:false};
  db.jobs.unshift(job);jobs.unshift(job);linked.unshift(job);saveHere();select('easy');get('Add').open=false;log('LinkedIn vacancy saved. Verify Easy Apply on the listing.')
 });
 get('Job').onchange=refresh;
 root.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>select(b.dataset.step));
 action('Ready',async()=>{
  const result=await invoke('ready');check();
  available=get('Once').checked?await invoke('record_status'):{};check();
  root.querySelectorAll('[data-step]').forEach(b=>b.disabled=false);log(result.note);select('web')
 });

 action('Prepare',async()=>{
  const paid=get('Model').value==='ai';
  if(paid&&!confirm('Send the job details, ACCA stage, skills and certifications to OpenAI for one paid CV ranking?'))return;
  release();displayMode();log(paid?'OpenAI is ranking confirmed CV facts…':'Matching confirmed CV facts…');
  const ranking=paid?await request('/tailor',tailorInput(p,job)):{};check();
  const article=applicationArticle(p,job,ranking);
  log('Building the tailored PDF…');blob=await renderPDF(article);check();
  if(await blob.slice(0,5).text()!=='%PDF-')throw Error('Could not build PDF.');
  fileURL=URL.createObjectURL(blob);get('Download').href=fileURL;get('Download').download=p.name+' - '+job.company+' CV.pdf';
  if(step==='web'){
   log('Building the cover letter…');
   letter=await prepareLetter(p,job,ranking);check();
   letterURL=URL.createObjectURL(letter.blob);
   const viewLetter=document.createElement('button');
   viewLetter.type='button';viewLetter.id='stViewLetter';viewLetter.textContent='View cover letter';
   viewLetter.onclick=()=>showPDF(letter.blob,{href:letterURL,download:(p.name+' - '+job.company+' - Cover letter.pdf').replace(/[\\/:*?"<>|]/g,'-')},'Cover letter');
   get('Files').append(viewLetter)
  }
  show('Files',true);
  if(step==='web'){
   log('PDF ready. Opening '+job.company+' in Chromium…');
   const result=await invoke('open',{url:job.url});check();log(result.note);
   log((await invoke('reveal')).note);check();show('Web',true)
  }else{show('Easy',true);displayMode();log(available.easy?'CV ready. Inspect the job before starting.':'CV ready. Continue in your own LinkedIn window.')}
  show('Applied',true)
 });
 get('View').onclick=()=>showPDF(blob,get('Download'));
 action('Reveal',async()=>{show('Review',false);show('Submit',false);log((await invoke('reveal')).note)});
 get('Model').onchange=()=>show('Review',false);
 action('Scan',async()=>{
  show('Review',false);show('Submit',false);
  const ai=get('Model').value==='ai';
  if(ai&&!confirm('Use one paid OpenAI request to order the detected field categories? No field values, CV, screenshots or sign-in details are included.'))return;
  facts.first_name=get('First').value.trim()||inferred.first_name;facts.last_name=get('Last').value.trim()||inferred.last_name;
  facts.phone=String(inferred.phone||'');facts.linkedin=String(inferred.linkedin||'');facts.years=String(inferred.years||'');
  log('Checking the open form for supported empty fields…');
  const reader=new FileReader();
  const pdf=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob)});
  check();
  if(!letter){letter=await prepareLetter(p,job,{});check()}
  const result=await invoke('plan',{ai,pdf,facts,letterPdf:letter.letterPdf,letterText:letter.letterText});check();
  get('Fields').textContent='Send to '+result.host+'\n'+result.fields.map(k=>names[k]+': '+(k==='resume'?get('Download').download:k==='letter'?'Cover letter':facts[k])).join('\n')+'\nEach field waits 2 or 3 seconds. The site may save fields and attachments immediately.';
  show('Review',true);get('Fields').scrollIntoView({block:'nearest'});log(result.note)
 });
 get('Pause').onclick=()=>{paused=true;log('Pausing after current field…')};
 action('Fill',async()=>{
  paused=false;show('Review',false);show('Pause',true);
  try{
   for(let i=0;i<12;i++){
    check();
    if(paused){log((await invoke('cancel')).note);return}
    log('Waiting 2 or 3 seconds before the next field…');
    const result=await invoke('next');
    log(names[result.kind]+(result.kind==='resume'||result.kind==='letter'?' attached':' entered'));
    if(!result.more)break
   }
   show('Submit',true);log('Review all fields. Finish required questions before submitting. Nothing has been recorded yet.')
  }finally{show('Pause',false)}
 });
 action('Submit',async()=>{
  const review=await invoke('review_submit');check();
  if(!confirm('Submit your actual application for '+job.title+' at '+job.company+' on '+review.host+' now? Confirm only after checking the CV, answers and permissions.'))return;
  show('Submit',false);show('Web',false);get('Prepare').disabled=true;
  log('Requesting a single submission. Check the employer confirmation…');
  log((await invoke('submit',{confirm:true})).note)
 });
 action('Applied',async()=>{
  if(!blob||applied(db.records[job.id])||!confirm('Did '+job.company+' confirm receipt of your submission? This only updates your history.'))return;
  recordRun(job,step==='easy'?(recordedJob===job.id?'LinkedIn · user confirmed':'LinkedIn · manual'):'Website · confirmed');displayMode();saveHere();get('Prepare').disabled=true;show('Applied',false);show('Web',false);log('Application recorded for '+job.company+'.')
 });
 action('Answer',async()=>{
  const q=get('Question').value.trim();
  if(!q)throw Error('Paste the question first.');
  if(!confirm('Share this question and your ACCA stage, skills and experience duration with OpenAI for a paid draft? Remove private details first.'))return;
  const text=JSON.stringify({question:q,stage:p.stage,skills:p.skills,months:p.months});
  get('AnswerText').value=(await request('/writing',{task:'answer',text})).text;show('AnswerText',true);log('Review the answer before using it.')
 });
 function person(){
  const name=get('Person').value.trim(),url=profileURL(get('Profile').value.trim());
  if(!name||(!url&&get('Profile').value.trim()))throw Error('Enter a name and check the optional LinkedIn profile URL.');
  return {name,url,kind:'Team member',status:'Shortlisted',job:job.id}
 }
 action('Draft',async()=>{
  invalidate();const c=person();get('Text').value=message(c,job,p);
  if(c.url)get('Link').innerHTML=link(c.url,'Open LinkedIn profile');
  log('Draft created from the role and your profile. Nothing sent.')
 });
 action('Polish',async()=>{
  const text=get('Text').value.trim();if(!text)throw Error('Prepare a note first.');
  if(!confirm('Send this draft to OpenAI for a paid rewrite? Remove any information you do not want to share.'))return;
  invalidate();get('Text').value=(await request('/writing',{task:'message',text})).text;
  log('Draft refined. Review the text and length before sending.')
 });
 action('Copy',async()=>{if(!get('Text').value.trim())return;await navigator.clipboard.writeText(get('Text').value);log('Copied. Send it manually on LinkedIn.')});
 action('Log',async()=>{
  const c=person();
  if(!confirm('Have you already sent this invitation on LinkedIn?'))return;
  db.contacts??=[];
  let row=db.contacts.find(x=>x.job===job.id&&(c.url&&x.url?x.url===c.url:x.name.toLowerCase()===c.name.toLowerCase()));
  const time=Date.now();
  if(row&&row.status!=='Shortlisted')throw Error('Already tracked. Check Networking.');
  if(!row){row={...c,id:crypto.randomUUID(),history:[]};db.contacts.push(row)}
  invalidate();row.status='Invitation sent';row.updated=time;row.history.push({status:row.status,time});saveHere();log('Invitation recorded in Networking.')
 });
 // Recording is off unless the user enables it during setup. Use the regular
 // LinkedIn handoff when an action is unavailable or has already been attempted.
 let available={},proof='',inspected='',stopping=false;
 let recordedJob=null;
 function invalidate(){
  proof=inspected='';
  show('Proceed',false);
  get('Target').textContent=''
 }
 function displayMode(){
  invalidate();
  const guided=step==='easy'||step==='note';
  const recording=guided&&get('Once').checked&&!!available[step];
  const manual=guided&&!recording;
  get('Profile').closest('label').firstChild.textContent=recording?'LinkedIn profile URL':'LinkedIn profile (optional)';
  show('Frame',!manual);show('Full',!manual);show('Manual',manual);
  show('Controls',recording&&!!job);
  show('Inspect',recording&&!!job&&(step==='note'||(!!blob&&!applied(db.records[job.id]))));
  get('ModeHint').textContent=step==='note'?'Enter the full profile name, profile URL and final note.':'Prepare and check the PDF before inspecting the job.';
  get('Title').textContent=manual?'LinkedIn · Guided steps':recording?'Docker · One-time recording':'Docker · Chromium';
  get('EasyHint').textContent=recording?'Check the PDF, then inspect the selected job. The run uses your saved contact information.':'On LinkedIn, choose Easy Apply if offered. Attach your downloaded CV, review and submit yourself.';
  get('NoteHint').textContent=recording?'Use the exact visible name. The invitation will include your approved note.':'Draft and copy a note. Send it manually on LinkedIn.';
  get('Hints').textContent=guided&&available[step]===false?'The one-time click for this task has been used. Assisted mode is active.':'';
 }
 get('Once').onchange=()=>{
  invalidate();available={};
  get('SetupHint').hidden=!get('Once').checked;
  get('Setup').querySelector('a').hidden=get('Once').checked;
  root.querySelectorAll('[data-step]:not([data-step=setup])').forEach(b=>b.disabled=true)
 };
 for(const id of ['Person','Profile','Text'])get(id).addEventListener('input',invalidate);
 function target(){
  if(step==='easy'){
   if(!job||!blob||applied(db.records[job.id]))throw Error('Prepare a CV for an unapplied job first.');
   return {kind:'easy',url:job.url,company:job.company,title:job.title}
  }
  const c=person(),note=get('Text').value.trim();
  if(!c.url)throw Error('Add the exact LinkedIn profile URL.');
  if(!note||note.length>200||/[\r\n]/.test(note))throw Error('Use a single line of 1–200 characters for the invitation.');
  if(db.contacts?.some(x=>x.url===c.url&&x.status!=='Shortlisted'))throw Error('You already have a conversation or invitation for that profile.');
  return {kind:'note',url:c.url,name:c.name,note}
 }
 action('Inspect',async()=>{
  invalidate();
  const current=target(),{note,...details}=current;
  log('Opening the exact target and checking visible controls…');
  const report=await invoke('record_inspect',details);check();
  proof=report.proof;inspected=JSON.stringify(current);
  get('Target').textContent=step==='easy'?
   job.title+' · '+job.company+'\n'+get('Download').download+'\n'+p.email+'\nCheck the contact details saved in LinkedIn.':
   current.name+'\n'+current.url+'\n“'+note+'”';
  get('Proceed').textContent=step==='easy'?'Approve one application':'Approve one invitation';
  show('Proceed',true);get('Proceed').scrollIntoView({block:'nearest'});log(report.note)
 });
 get('Halt').onclick=()=>{stopping=true;log('Stopping after the current browser action…')};
 action('Proceed',async()=>{
  const current=target();
  if(!proof||inspected!==JSON.stringify(current))throw Error('The target or draft changed. Inspect it again.');
  const prompt=step==='easy'?
   'Authorize one real Easy Apply submission for '+job.title+' at '+job.company+'? LinkedIn may save the CV immediately and use its prefilled contact fields. An optional follow box will be cleared if recognized.':
   'Send one actual invitation to '+current.name+' with this exact note?\n\n'+current.note;
  if(!confirm(prompt+'\n\nThis can restrict your LinkedIn account. Once started there is no further prompt for the final click.'))return;
  const kind=step,runProof=proof;
  invalidate();show('Halt',true);stopping=false;
  let complete=false;
  try{
   const args=kind==='note'?{note:current.note}:{facts};
   if(kind==='easy'){
    const reader=new FileReader();
    args.pdf=await new Promise((ok,fail)=>{reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(blob)})
   }
   for(let i=0;i<18;i++){
    check();
    if(stopping){log('Stopped. Check the current page before continuing.');return}
    const report=await invoke(i?'record_step':'record_run',i?{proof:runProof}:{...args,proof:runProof,confirm:true});
    check();log(report.note);
    if(report.done){complete=true;if(kind==='easy')recordedJob=job.id;break}
    await new Promise(resolve=>setTimeout(resolve,950))
   }
  }finally{
   show('Halt',false);
   if(!closed){
    if(!complete)await invoke('record_cancel').catch(()=>{});
    try{available=await invoke('record_status')}catch{available[kind]=false}
    if(complete||available[kind]===false){
     show('Controls',false);get('Title').textContent='Verify the result · Assisted mode restored';
     get('Hints').textContent='Check the confirmation in Docker. Record the result only if it succeeded. No automatic retry.';
     if(kind==='easy')get('Prepare').disabled=true
    }
   }
  }
 });

 run(async()=>{
  try{
   const res=await invoke('start');live=true;
   if(closed){await invoke('stop');return}
   const frame=document.createElement('iframe');frame.title='Docker Chromium desktop';frame.referrerPolicy='no-referrer';
   frame.src='http://127.0.0.1:7900/?autoconnect=1&resize=scale';
   get('Frame').replaceChildren(frame);
   get('Ready').disabled=false;log(res.note);
   heartbeat=setInterval(async()=>{if(!busy&&!closed)try{await invoke('ping')}catch{clearInterval(heartbeat);log('Browser unavailable. Close and reopen the studio.')}},45000)
  }catch(error){
   log(error.message);get('Frame').textContent='Check the ledger-browser container. Close and reopen this panel to reconnect.'
  }
 })
}
