function recordRun(job,method,receipt=''){
 if(applied(db.records[job.id]))return;
 const record=updateRecord(db.records[job.id],'Applied',new Date().toLocaleDateString('en-IN'));
 Object.assign(record.history.at(-1),{method,receipt});
 db.records[job.id]=record
}
function rankJobs(views){
 const bar=$('#runBar'),engine=$('#runEngine')?.value,auto=$('#runAutoFill')?.checked??true;
 bar.innerHTML='';
 const eligible=v=>!applied(db.records[v.j.id])&&!['Closed','Rejected','Offer'].includes(db.records[v.j.id]?.status);
 const gap=v=>Math.max(0,(v.j.months||0)-db.profile.months);
 views.sort((a,b)=>Number(eligible(b))-Number(eligible(a))||a.reasons.length-b.reasons.length||
  (db.profile.months<36?Number(studentRole(b.j.title))-Number(studentRole(a.j.title)):0)||gap(a)-gap(b)||
  (b.score??-1)-(a.score??-1)||b.known.length-a.known.length);
 if(!views.length||!eligible(views[0]))return;
 const chosen=(window.tutorial&&views.find(v=>v.j.id===selected&&eligible(v)))||views[0];
 const rank=views.indexOf(chosen)+1;

 const j=chosen.j,sampleMode=db.demo||j.demo;
 const canRank=window.cvAI&&(db.profile.skills.length||certList(db.profile).length);
 bar.innerHTML=`<section class="launchRow"><div><small>Ranked by eligibility flags and skill match</small><h3>#${rank} · ${esc(j.title)} · ${esc(j.company)}</h3></div>
 <div class="chips"><select id="runMode" aria-label="Automation mode">${sampleMode?'':'<option value="live">Live employer site</option>'}<option value="practice">Practice only</option></select>
 <select id="runEngine" aria-label="CV engine">${canRank?'<option value="ai">OpenAI · paid</option>':''}<option value="free">Template · free</option></select>
 ${sampleMode?'':'<button id="confirmFacts">Skills &amp; certificates</button>'}
 ${!sampleMode&&safeURL(j.url)&&supportedBoard(new URL(j.url).hostname)?'<button id="browseJob">Open live browser</button>':''}
 ${!sampleMode&&safeURL(j.url)&&supportedBoard(new URL(j.url).hostname)?'<label class="check"><input id="runAutoFill" type="checkbox" checked> Autofill &amp; attach required documents</label>':''}
 <button id="runStart"  class="primary">Start automation</button></div></section>`;
 if($('#runAutoFill'))$('#runAutoFill').checked=auto;
 if(window.tutorial){
  if(chosen.reasons.length){
   const warning=document.createElement('p');
   warning.className='pill warn';
   warning.textContent=chosen.reasons.join(' · ');bar.querySelector('h3').after(warning)
  }
  const mode=$('#runMode');
  mode.value=sampleMode?'practice':'live';
  if(engine==='free')$('#runEngine').value='free';
  mode.querySelector('[value=practice]').textContent='Local test submission';
  const pick=document.createElement('button');
  pick.textContent='Random match';
  pick.id='randomJob';mode.before(pick);
  mode.onchange=()=>{pick.textContent=mode.value==='practice'?'Random test job':'Random match'};
  mode.onchange();
  pick.onclick=()=>{
   const matches=views.filter(v=>eligible(v)&&accepts(db.profile,v.j)&&studentRole(v.j.title)&&!v.j.demo&&v.j.url);
   const qualified=matches.filter(v=>!v.reasons.length);
   const pool=qualified.length||mode.value==='live'?qualified:matches;
   const rest=pool.length>1?pool.filter(v=>v!==chosen):pool;
   if(!rest.length){toast('No matching job without flagged gaps. Check your preferences.');return}
   selected=rest[Math.floor(Math.random()*rest.length)].j.id;
   list()
  };
 }
 if($('#browseJob'))$('#browseJob').onclick=()=>{selected=j.id;computerPanel()};
 if($('#confirmFacts'))$('#confirmFacts').onclick=()=>profile(false,chosen.j);
 $('#runStart').onclick=()=>runApplication(j,$('#runMode').value==='practice',$('#runEngine').value==='ai',rank)
}
async function runApplication(job,practice,ai,rank=1){
 if($('#runPane')||applied(db.records[job.id]))return;
 const route=applicationRoute(job),p=db.profile;
 const site=route.url?new URL(route.url).hostname:'';
 const browser=practice||(route.method==='Website'&&supportedBoard(site));
 const sendMail=!practice&&route.method==='Email'&&window.gmailEnabled&&route.email;
 const notices=[];
 const autofill=!practice&&browser&&$('#runAutoFill')?.checked!==false;
 if(autofill){
  notices.push(autofillNotice(p,site))
 }
 if(!practice&&match(job,p).reasons.length)notices.push('Review eligibility before continuing. '+match(job,p).reasons.join('. '));
 if(ai)notices.push('Share ACCA stage, confirmed skills, certificates and job details with OpenAI for one paid ranking.');
 if(notices.length&&!confirm(job.title+' at '+job.company+'\n\n'+notices.join('\n\n')+'\n\nContinue?'))return;
 selected=job.id;list();
 const detail=$('.detail');
 detail.id='runPane';
 const locked=[...document.querySelectorAll('header, #main .title, #main .tools, #main footer, .listing')];
 locked.forEach(el=>el.inert=true);
 $('#runBar').hidden=true;
 detail.innerHTML=`<div class="row between"><small>${practice?'LOCAL PRACTICE':'LIVE APPLICATION'} · RANK #${rank}</small><button id="exitRun">Cancel</button></div>
 <h2>${esc(job.title)}</h2><p>${esc(job.company)} · ${esc(job.city)}</p>
 <div class="row between space"><strong id="runLabel" role="status">Preparing your CV</strong><b id="runPct">0%</b></div>
 <div class="meter"><div></div></div>
 <ol class="runSteps"><li>Check profile and job details</li><li>${ai?'Create tailored CV with OpenAI':'Prepare role-specific template'}</li><li>Build PDF</li><li>${practice?'Fill practice application':'Prepare application'}</li><li>${practice?(window.tutorial?'Verify test receipt':'Practice review'):'Confirm submission'}</li></ol>
 <div id="runOutput" class="chips"></div><div id="runScreen"></div><div id="runFinish" class="space" role="status"></div>`;
 detail.scrollIntoView({block:'nearest'});
 const label=$('#runLabel'),pct=$('#runPct'),meter=$('.meter div'),output=$('#runOutput'),screen=$('#runScreen'),finish=$('#runFinish'),exit=$('#exitRun');
 const steps=[...detail.querySelectorAll('li')];
 const controller=new AbortController();
 let cleanup,url;
 function progress(n,percent,title){
  label.textContent=title;
  pct.textContent=percent+'%';meter.style.width=percent+'%';
  steps.forEach((li,i)=>li.className=i<n?'done':i===n?'working':'')
 }
 function leave(){
  controller.abort();cleanup?.();
  if(url)URL.revokeObjectURL(url);
  locked.forEach(el=>el.inert=false);
  $('#runBar').hidden=false;
  render()
 }
 exit.onclick=leave;
 const paint=()=>new Promise(resolve=>setTimeout(resolve,450));
 try{
  progress(0,0,'Checking your profile');
  if(!p.name||!p.email)throw Error('Complete your profile before starting.');
  await paint();if(!detail.isConnected)return;
  progress(1,20,'Creating your tailored CV…');
  let ranking={};
  if(ai){
   const res=await fetch('/tailor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(tailorInput(p,job)),signal:controller.signal});
   if(!res.ok)throw Error(({401:'Check your OpenAI key.',429:'Check your API credits or wait before retrying.'})[res.status]||'OpenAI could not create this draft. Try the free template.');
   ranking=await res.json();
  }
  if(!detail.isConnected)return;
  const article=applicationArticle(p,job,ranking);
  await paint();if(!detail.isConnected)return;
  progress(2,75,'Formatting your A4 PDF…');
  const blob=await renderPDF(article);
  if(!detail.isConnected)return;
  if(await blob.slice(0,5).text()!=='%PDF-')throw Error('PDF generation failed.');
  if(!detail.isConnected)return;
  url=URL.createObjectURL(blob);
  const file=document.createElement('a');
  file.href=url;file.download=p.name+' - '+job.company+' CV.pdf';file.className='btn';file.textContent='Download CV';
  const preview=document.createElement('button');
  preview.id='viewMyCV';preview.textContent='View my CV';
  preview.onclick=()=>showPDF(blob,file);
  output.append(preview,file);
  progress(3,100,'CV ready · '+(practice?'Practice form':route.method));
  exit.textContent='End run';
  await paint();if(!detail.isConnected)return;
  if(browser){
   cleanup=computerPanel({target:screen,job,blob,ranking,practice,autofill,onState(mode,note){
    if(!detail.isConnected)return;
    if(mode==='starting'){
     progress(3,100,'CV ready · Opening browser');
     finish.textContent=''
    }
    if(mode==='tested'&&window.tutorial&&practice&&/^TEST-[A-F0-9]{8}$/.test(note)){
     if(!db.testReceipts?.some(item=>item.id===note)){
      db.testReceipts=[{id:note,title:job.title,company:job.company,time:Date.now()},...(db.testReceipts||[])].slice(0,30);
      progress(5,100,'Test application received');
      finish.textContent='Test receipt '+note+' · No employer submission.';
      exit.textContent='Back to opportunities';
      $('#testHistory b').textContent=db.testReceipts.length;
      persistLocal({...db,jobs:db.jobs.filter(j=>!j.fromBoard||db.records[j.id])})
     }
    }
    if(mode==='browsing'){
     const ready=note.includes('Review before submitting');
     progress(ready?4:3,100,ready?'Review application':'CV ready · '+note);
     finish.textContent='Review the employer form. Only confirm submission after receiving acknowledgement.'
    }
    if(mode==='review'||mode==='manual'){
     progress(4,100,'CV ready · '+(practice?'Practice review':'Awaiting submission'));
     if(practice)finish.textContent='Practice only. No application was sent.'
    }
    if(mode==='stopped'&&window.tutorial&&finish.textContent.startsWith('Test receipt'))return;
    if(mode==='stopped'){
     progress(3,100,'CV ready · Browser stopped');
     steps[3].className='';
     if(!practice)finish.textContent='If pop-ups are blocked, open the original listing.';
     if(!practice&&route.url)finish.append(document.createElement('br'),Object.assign(document.createElement('a'),{href:route.url,target:'_blank',rel:'noopener noreferrer',textContent:'Original listing'}))
    }
   }})
  }else{
   progress(4,100,'CV ready · Complete application');
   if(route.method==='Email'){
    const subject='Application for '+job.title+' at '+job.company;
    const body='Dear Hiring Team,\n\nPlease consider my application for '+job.title+'. My CV is attached.\n\nThank you,\n'+p.name;
    const email=document.createElement('a');
    email.href='mailto:'+route.email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
    email.textContent='Open email draft · Attach your downloaded PDF';
    screen.append(email);
    if(sendMail){
     const send=document.createElement('button');
     send.className='primary space';
     send.textContent='Send PDF via Gmail to '+route.email;
     screen.append(document.createElement('br'),send);
     send.onclick=async()=>{
      if(!confirm('Have you reviewed this CV and verified '+route.email+'? Send the application with the PDF now?\n\n'+subject+'\n'+body))return;
      const controls=detail.querySelectorAll('button');
      controls.forEach(el=>el.disabled=true);email.hidden=true;
      progress(4,100,'CV ready · Sending via Gmail');
      try{
       const base64=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob)
       });
       const response=await fetch('/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipient:route.email,subject,body,base64,job:job.url||[job.company,job.title,job.city].join('|')})});
       const result=await response.json();
       if(!response.ok||!result.id)throw Error();
       recordRun(job,'Gmail',result.id);
       leave();save();toast('Gmail accepted the application · See Follow-ups')
      }catch{
       controls.forEach(el=>el.disabled=false);send.disabled=true;
       label.textContent='Delivery unconfirmed';
       finish.textContent='Check Gmail Sent before taking any further action. Application count unchanged.'
      }
     }
    }
   }else screen.innerHTML=route.url?link(route.url,route.linkedin?'Open LinkedIn · Check Easy Apply':'Open employer website'):'Check the original vacancy for submission instructions.'
  }
  if(!practice){
   const done=document.createElement('button');
   done.textContent='Confirm I submitted';
   done.onclick=()=>{
    if(!confirm('Did you submit the application to '+job.company+'? This only records your confirmation.'))return;
    recordRun(job,route.method);
    leave();save();toast('Application recorded · See Follow-ups')
   };
   output.append(done)
  }
 }catch(error){
  if(!detail.isConnected)return;
  label.textContent='Automation paused';finish.textContent=error.message||'Could not prepare your application.';
  steps.forEach(li=>li.classList.remove('working'));
  exit.textContent='Back to jobs'
 }
}
async function showPDF(blob,file,title='My CV'){
 if(!blob||document.querySelector('#pdfViewer'))return;
 const dialog=document.createElement('dialog');
 dialog.id='pdfViewer';
 dialog.setAttribute('aria-labelledby','viewerTitle');
 dialog.innerHTML='<div class="row between viewTop"><h2 id="viewerTitle">My CV</h2><div class="chips"><a class="btn">Download PDF</a><button type="button" autofocus>Close</button></div></div><div class="pdfBody"><p role="status">Opening your PDF…</p><div class="pdfPages"></div></div>';
 dialog.querySelector('#viewerTitle').textContent=title;
 const status=dialog.querySelector('[role=status]'),pages=dialog.querySelector('.pdfPages'),link=dialog.querySelector('a');
 link.href=file.href;link.download=file.download;
 dialog.querySelector('button').onclick=()=>dialog.close();
 let task;
 dialog.addEventListener('close',()=>{
  dialog.remove();
  if(task)task.destroy().catch(()=>{})
 },{once:true});
 document.body.append(dialog);dialog.showModal();
 try{
  const pdf=await import('./reader.mjs');
  pdf.GlobalWorkerOptions.workerSrc='./reader.worker.mjs';
  const data=await blob.arrayBuffer();
  if(!dialog.open)return;
  task=pdf.getDocument({data,isEvalSupported:false});
  const doc=await task.promise;
  status.textContent=doc.numPages+' page'+(doc.numPages===1?'':'s')+' · '+file.download;
  for(let i=1;i<=doc.numPages&&dialog.open;i++){
   const page=await doc.getPage(i);
   const viewport=page.getViewport({scale:1.75});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   canvas.setAttribute('aria-label',title+' page '+i);
   pages.append(canvas);
   await page.render({viewport,canvasContext:canvas.getContext('2d')}).promise;
   const content=await page.getTextContent();
   canvas.textContent=content.items.map(item=>item.str).join(' ');
   page.cleanup()
  }
 }catch{
  if(dialog.open)status.textContent='Preview unavailable. Download the PDF to view it.'
 }
}

function applicationArticle(p,job,ranking){
  const draft=buildDraft(p,job,ranking);
  const article=document.createElement('article');
  for(const [heading,text] of [[p.name,p.email+' · '+p.city],['Professional profile',draft.summary],['Qualifications',[p.stage,p.papers,p.education].filter(Boolean).join('\n')],['Skills',draft.skills.join(' · ')],['Certifications',draft.certifications.join('\n')],['Experience and projects',draft.experience]]){
   if(!text)continue;
   const head=document.createElement(article.children.length?'h3':'h2'),body=document.createElement('p');
   head.textContent=heading;body.textContent=text;article.append(head,body)
  }
  return article
}
