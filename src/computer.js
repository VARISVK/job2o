function supportedBoard(host){
 return ['boards.greenhouse.io','job-boards.greenhouse.io','stripe.com','careers.toasttab.com'].includes(host)
}
function candidateFacts(p){
 const parts=p.name.trim().split(/\s+/);
 const infer=!p.first_name&&!p.last_name&&parts.length>1;
 return {first_name:infer?parts.slice(0,-1).join(' '):p.first_name,last_name:infer?parts.at(-1):p.last_name,
  phone:p.phone,linkedin:p.linkedin,years:p.years}
}
function encodeDocument(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result.split(',')[1]);
  reader.onerror=()=>reject(Error('Could not read PDF'));
  reader.readAsDataURL(blob)
 })
}
async function prepareLetter(p,job,ranking){
 const parts=coverLetter(p,job,ranking);
 const article=document.createElement('article');
 parts.forEach((part,i)=>{
  const node=document.createElement(i===0?'h2':i===2?'h3':'p');
  node.textContent=part;
  article.append(node)
 });
 const blob=await renderPDF(article,{letter:true});
 if(await blob.slice(0,5).text()!=='%PDF-')throw Error('Invalid letter PDF');
 return {blob,letterText:parts.join('\n\n'),letterPdf:await encodeDocument(blob)}
}
function autofillNotice(p,site){
 const f=candidateFacts(p);
 return 'Automatically fill your details, attach your CV and include a cover letter where required on '+site+'? The employer may receive these immediately. Review before submitting.'+
   '\nLegal first name: '+(f.first_name||'—')+'\nLegal last name: '+(f.last_name||'—')+
   '\n'+[p.email,p.city,f.phone,f.linkedin,f.years?f.years+' years overall':''].filter(Boolean).join(' · ')+
   '\nCancel to correct details in Edit profile.'
}
function computerPanel(inline=null){
 if(!window.localComputer)return;
 const j=inline?.job||active(),p=db.profile,r=applicationRoute(j),blob=inline?.blob||(modal.open&&$('#cvFile')?.cvBlob);
 const ranking=inline?.ranking||$('#cvFile')?.cvRanking||{};
 const host=r.url?new URL(r.url).hostname:'';
 const live=!db.demo&&!j.demo&&supportedBoard(host);
 // Every live entry point uses the same approved job, profile and PDF.
 const automatic=live&&r.method==='Website'&&$('#runAutoFill')?.checked!==false;
 if(!inline&&automatic&&!blob&&!modal.open&&$('.detail')&&!applied(db.records[j.id])){
  const rank=[...document.querySelectorAll('.listing')].findIndex(el=>el.dataset.id===j.id)+1;
  return runApplication(j,false,$('#runEngine')?.value==='ai',rank||1)
 }
 const autofill=inline?inline.autofill:automatic&&!!blob;
 if(!inline&&autofill&&!confirm(j.title+' at '+j.company+'\n\n'+autofillNotice(p,host)))return;
 const token=crypto.randomUUID();
 const markup=`<div id="computer">
 <p><strong>${esc(j.title)}</strong> · ${esc(j.company)}</p>
 <p class="muted space">${live?'Browse the employer site directly. Filling and uploading require your approval.':r.linkedin?'Use LinkedIn directly for Easy Apply and messaging.':'Practice uses a local form with no submission.'} ${blob?'Current PDF ready. Save a copy before leaving.':'To include a PDF, open Live Computer from the finished CV.'}</p>
 <div class="chips space" id="launch"><button id="practice" class="primary">Start practice</button>
 ${live?'<button id="liveSite">Open '+esc(host)+'</button>':''}
 ${!db.demo&&!j.demo&&r.url?link(r.url,r.linkedin?'Open LinkedIn':'Open listing'):''}
 ${btn('cv','Prepare CV')}${btn('network','Networking')}
 ${!applied(db.records[j.id])?btn('route','Application options'):''}</div>
 <div id="screen">
 <div id="siteControls" hidden>
 <div class="siteNav"><button data-op="back" aria-label="Back">←</button><button data-op="forward" aria-label="Forward">→</button><button data-op="reload" aria-label="Reload">↻</button><input readonly aria-label="Current employer page" id="siteAddress" placeholder="Loading employer page"></div>
 <div class="chips"><small>Live WebKit</small></div>
 </div><div id="siteViewport"><img hidden alt="Live browser"><span>Ready to open a page</span></div></div>
 <div id="reconnect" class="chips space" hidden><button type="button" id="retryChrome">Retry browser</button></div>
 <p id="activity"  role="status" class="space">Ready · No application will be submitted automatically.</p>
 <div id="jobAnswers" hidden></div><div class="chips space" id="transport" hidden>
 <button type="button" id="expandView" hidden>Full screen</button><button id="hold">Pause</button><button id="take">Take control</button>
 <button id="stopRun">Stop</button></div>
 <details class="space"><summary>Activity log</summary><ol id="events"></ol></details>
 <small>Closing this panel closes the separate Chrome window. Take control stops the preview. Finish any manual work before closing.</small></div>`;
 if(inline)inline.target.innerHTML=markup;else openBox('Live Computer',markup);
 const root=$('#computer'),img=$('#screen img'),hint=$('#screen span'),launch=$('#launch'),bar=$('#transport'),status=$('#activity'),log=$('#events');
 const hold=$('#hold'),take=$('#take'),stop=$('#stopRun');

 const expand=$('#expandView'),screenBox=$('#screen');
 async function enlarge(){
  try{
   if(document.fullscreenElement===screenBox)await document.exitFullscreen();
   else await screenBox.requestFullscreen()
  }catch{status.textContent='Use your browser zoom controls to enlarge the preview.'}
 }
 expand.onclick=enlarge;
 img.onclick=()=>{if(isPractice)enlarge()};
 const viewer=interactiveView(root,img,call);
 let letter,letterURL;
 const reconnect=$('#reconnect');
 let running=false,timer,version=0,mode='',isPractice=true;
 const external=document.createElement('a');
 if(live){
  external.href=r.url;
  external.className='btn';
  external.target='_blank';
  external.rel='noopener noreferrer';
  external.textContent='Open job in new window';
  external.onclick=event=>{
   if(event.ctrlKey||event.metaKey||event.shiftKey)return;
   event.preventDefault();
   window.open(r.url,'_blank','popup=yes,noopener,noreferrer,width=1320,height=900,resizable=yes,scrollbars=yes')
  };
  reconnect.prepend(external)
 }
 $('#retryChrome').onclick=()=>{

  start(isPractice)
 };
 async function call(action,body={}){
  const res=await fetch('/computer',{method:'POST',keepalive:action==='stop',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token,...body})});
  if(!res.ok)throw Error(res.status===409?'Another session is active. Stop it first.':'Cannot reach Live Computer. Check the local server.');
  return res.json()
 }
 const box=$('#jobAnswers');
 let signature='';
 function review(result){
  const labels=result.questions||[];
  const next=JSON.stringify([result.address,labels]);
  if(next===signature)return;
  signature=next;box.replaceChildren();box.hidden=!labels.length;
  if(!labels.length)return;
  const intro=document.createElement('p');
  intro.textContent='Answer these for this job only. Leave unknowns blank. Your answers go directly into the employer form.';
  box.append(intro);
  const inputs=labels.slice(0,12).map(label=>{
   const wrap=document.createElement('label'),input=document.createElement('input');
   wrap.textContent=label;input.maxLength=200;input.autocomplete='off';
   wrap.append(input);box.append(wrap);return input
  });
  const apply=document.createElement('button');
  apply.type='button';apply.className='primary space';apply.textContent='Fill confirmed answers';
  apply.onclick=async()=>{
   const values=inputs.map((input,i)=>({label:labels[i],value:input.value.trim()})).filter(a=>a.value);
   if(!values.length)return;
   const answers=values;
   try{await call('interact',{event:{op:'answers',address:result.address,answers}})}
   catch(err){status.textContent=err.message}
  };
  box.append(apply)
 }
 function reset(note){
  box.hidden=true;signature='';
  inline?.onState('stopped',note);
  running=false;clearTimeout(timer);version++;
  launch.hidden=false;bar.hidden=true;status.textContent=note;
  if(document.fullscreenElement===screenBox)document.exitFullscreen().catch(()=>{});
  img.removeAttribute('src');img.hidden=true;hint.hidden=true;
  $('#screen').hidden=true;
  reconnect.hidden=false;
  external.hidden=isPractice;
  if(!isPractice&&live)status.textContent=note+' You can reopen the live site or use a separate window.'
 }
 async function update(action='poll',body={}){
  const seq=++version;clearTimeout(timer);
  try{
   const result=await call(action,body);
   if(seq!==version||!root.isConnected)return;
   mode=result.mode;viewer.update(result);review(result);
   if(mode==='error'||mode==='stopped'){reset(result.note||'Stopped');return}
   status.textContent=mode==='tested'?'Local receipt · '+result.note:result.note;
   inline?.onState(mode,result.note);
   if(result.frame&&mode!=='manual'){
    img.src='data:image/jpeg;base64,'+result.frame;img.hidden=false;hint.hidden=true;expand.hidden=!document.fullscreenEnabled
   }
   if(mode==='manual'){expand.hidden=true;img.hidden=true;hint.hidden=false;hint.textContent='Continue in the Chrome window'}
   log.innerHTML=result.history.map(item=>'<li>'+esc(item)+'</li>').join('');
   hold.hidden=!['running','paused'].includes(mode);hold.textContent=mode==='paused'?'Resume':'Pause';
   take.hidden=!isPractice||['manual','starting','tested'].includes(mode)||!!(window.tutorial&&inline?.practice);
   timer=setTimeout(()=>update(),mode==='manual'?2000:340)
  }catch(err){
   if(seq===version){if(action!=='start')call('stop').catch(()=>{});reset(err.message)}
  }
 }
 async function start(practice){
  if(running||(!practice&&!live))return;

  expand.hidden=true;isPractice=practice;viewer.set(!practice);reconnect.hidden=true;$('#screen').hidden=false;
  hint.hidden=false;
  mode='starting';inline?.onState(mode,'Opening browser');
  if(!practice)root.querySelector(':scope > small').textContent='Live session · Click inside the page to type and scroll. Do not enter passwords. Close this session when finished.';
  running=true;launch.hidden=true;bar.hidden=false;hold.hidden=take.hidden=true;
  hint.textContent=practice?'Launching practice…':'Loading '+host+'…';status.textContent=practice?'Local practice · No submission':'Opening '+host;
  let pdf='',documents={};
  try{
   if(blob)pdf=await encodeDocument(blob);
   if(!practice&&autofill){
    if(!letter){
     status.textContent=hint.textContent='Preparing your cover letter…';
     letter=await prepareLetter(p,j,ranking);
     if(!running||!root.isConnected||(!inline&&!modal.open))return;
     letterURL=URL.createObjectURL(letter.blob);
     const preview=document.createElement('button');
     preview.type='button';preview.id='viewCoverLetter';preview.textContent='View cover letter';
     const file={href:letterURL,download:(p.name+' - '+j.company+' - Cover letter.pdf').replace(/[\\/:*?"<>|]/g,'-')};
     preview.onclick=()=>showPDF(letter.blob,file,'Cover letter');
     if(inline)$('#runOutput').append(preview);
     else root.querySelector('#screen').before(preview)
    }
    documents={letterPdf:letter.letterPdf,letterText:letter.letterText};
    status.textContent=hint.textContent='Opening '+host
   }
  }catch{
   reset('Could not prepare application documents. Check the CV and retry.');
   return
  }
  if(running&&root.isConnected)update('start',{practice,testSubmit:!!(window.tutorial&&inline&&practice),url:practice?'':r.url,title:j.title,company:j.company,name:p.name,email:p.email,city:p.city,pdf,...documents,...(practice?{}:{facts:autofill?candidateFacts(p):{...candidateFacts(p),first_name:p.first_name,last_name:p.last_name},autofill:!!autofill})})
 }
 $('#practice').onclick=()=>start(true);
 if(live)$('#liveSite').onclick=()=>start(false);
 hold.onclick=()=>update(mode==='paused'?'resume':'pause');
 take.onclick=()=>update('take');
 stop.onclick=()=>update('stop');
 root.querySelector('[data-action=network]').onclick=()=>modal.close();
 function cleanup(){
  if(letterURL)URL.revokeObjectURL(letterURL);
  if(running){clearTimeout(timer);running=false;version++;call('stop').catch(()=>{})}
  if(!inline&&!modal.open)root.remove();
  modal.removeEventListener('close',cleanup);
  window.removeEventListener('pagehide',cleanup)
 }
 if(!inline)modal.addEventListener('close',cleanup);
 window.addEventListener('pagehide',cleanup);
 const observer=new MutationObserver(()=>{if(!root.isConnected){observer.disconnect();cleanup()}});
 observer.observe(inline?main:modal,{childList:true,subtree:!!inline});
 if(inline){
  launch.remove();
  root.querySelectorAll(':scope > p:not(#activity)').forEach(el=>el.remove());
  if(window.tutorial&&inline.practice)root.querySelector(':scope > small').textContent='Offline test session · Only the local form receives the CV.';
  start(inline.practice);
  return cleanup
 }
 if(live)start(false)
}
function questionPanel(){
 const j=active(),p=db.profile;
 const facts=['Target role: '+j.title+' at '+j.company,'Candidate: '+p.stage,p.papers,p.education,'Skills: '+p.skills.join(', '),p.months+' months of experience'].filter(Boolean).join('\n');
 openBox('Application question',`<label>Paste the question<textarea id="promptQuestion" maxlength="1500"></textarea></label>
 <label>Facts to share with OpenAI<textarea id="facts" rows="5" maxlength="4500">${esc(facts.slice(0,4500))}</textarea></label>
 <p>Remove private details. Confirm every answer before using it.</p>
 <div class="chips space">${btn('gptanswer','Draft with OpenAI','primary')}${btn('route','Back to application')}</div>
 <label>Editable answer<textarea id="draft" rows="6"></textarea></label>${btn('copy','Copy answer')}`)
}
async function writeWithGPT(button,task){
 const box=$('#draft'),before=box.value;
 if(task==='answer'&&!$('#promptQuestion').value.trim())return alert('Enter a question first.');
 const text=task==='message'?before:'Question: '+$('#promptQuestion').value+'\n'+$('#facts').value;
 if(!confirm('Send the visible '+(task==='message'?'draft':'question and facts')+' to OpenAI? This uses API credits. Nothing is sent to an employer or LinkedIn.'))return;
 button.disabled=true;button.textContent='Writing…';
 try{
  const res=await fetch('/writing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({task,text})});
  if(!res.ok)throw Error();
  const result=await res.json();
  if(box.isConnected&&box.value===before){box.value=result.text;button.textContent='Draft again'}else button.textContent='Kept your edits'
 }catch{button.textContent='Unavailable · Retry'}finally{button.disabled=false}
}
function interactiveView(root,img,call){
 const $el=selector=>root.querySelector(selector);
 const address=$el('#siteAddress'),screen=$el('#screen'),frame=$el('#siteViewport'),toolbar=$el('#siteControls');
 let live=false,last='',wheel=0,schedule,loading=false;
 const status=$el('#activity');
 let pending=Promise.resolve();
 function send(event){
  if(!live||!last)return;
  const address=last;
  pending=pending.then(()=>live&&img.isConnected&&address===last&&call('interact',{event:{...event,address}})).catch(()=>{status.textContent='Browser connection interrupted.'})
 }
 function position(event){
  const r=img.getBoundingClientRect();
  return {x:(event.clientX-r.left)/r.width,y:(event.clientY-r.top)/r.height}
 }
 img.addEventListener('click',e=>{
  if(!live)return;
  img.focus({preventScroll:true});send({op:'click',...position(e)})
 });
 img.addEventListener('wheel',e=>{
  if(!live)return;
  e.preventDefault();
  wheel+=e.deltaY*(e.deltaMode===1?35:1);
  const pos=position(e);
  if(!schedule)schedule=setTimeout(()=>{send({op:'wheel',dy:wheel,...pos});wheel=0;schedule=null},65)
 },{passive:false});
 img.addEventListener('keydown',e=>{
  if(!live)return;
  if(e.ctrlKey||e.metaKey){
   if(e.key.toLowerCase()==='a'){e.preventDefault();send({op:'key',key:'Control+a'})}
   return
  }
  if(e.altKey||e.isComposing)return;
  if(e.key.length===1){e.preventDefault();send({op:'type',text:e.key})}
  else if(['Enter','Backspace','Delete','Tab','Escape','ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','PageDown','PageUp'].includes(e.key)){
   e.preventDefault();send({op:'key',key:e.shiftKey&&e.key==='Tab'?'Shift+Tab':e.key})
  }
 });
 img.addEventListener('paste',e=>{
  if(!live)return;
  e.preventDefault();send({op:'type',text:e.clipboardData.getData('text/plain').slice(0,2000)})
 });
 let touch=null;
 img.addEventListener('touchstart',e=>{touch=e.touches[0].clientY},{passive:true});
 img.addEventListener('touchmove',e=>{
  if(!live||touch===null||e.touches.length!==1)return;
  e.preventDefault();
  const finger=e.touches[0],dy=touch-finger.clientY;
  if(Math.abs(dy)>16){send({op:'wheel',dy:dy*img.naturalWidth/img.clientWidth,...position(finger)});touch=finger.clientY}
 },{passive:false});
 toolbar.onclick=e=>{
  const op=e.target.closest('button')?.dataset.op;
  if(!op||!live||!last)return;
  send({op});img.focus({preventScroll:true})
 };
 return {
  set(enabled){
   live=enabled;last='';loading=enabled;
   toolbar.hidden=!enabled;
   screen.classList.toggle('liveSite',enabled);
   frame.classList.toggle('interactive',enabled);
   img.tabIndex=enabled?0:-1;
   img.draggable=false;
   address.value='';
   toolbar.querySelectorAll('button').forEach(b=>b.disabled=true);
  },
  update(result){
   if(!live||!result.address)return;
   if(last!==result.address||loading){
    address.value=result.address;address.title=result.address;last=result.address;
    if(result.frame){loading=false;toolbar.querySelectorAll('button').forEach(b=>b.disabled=false)}
   }
   if(result.title)img.alt=result.title;
   img.dataset.scroll=result.scrollY??0;
  }
 }
}
