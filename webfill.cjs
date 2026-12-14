'use strict';
const {allowed}=require('./computer.cjs');
const names={first_name:'First name',last_name:'Last name',full_name:'Full name',email:'Email',phone:'Phone',city:'Location',linkedin:'LinkedIn profile',years:'Overall experience',resume:'Résumé',letter:'Cover letter'};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function describe(e){
 if(!e.isConnected||e.disabled||e.readOnly||e.value||e.closest('[inert]')||
    !['text','tel','email','number','url','file','textarea'].includes(e.type))return null;
 const form=e.form||e.closest('[role="form"]');
 if(!form||form.querySelector('input[type=password],input[autocomplete=one-time-code]'))return null;
 if(e.type!=='file'&&(!e.getClientRects().length||getComputedStyle(e).visibility==='hidden'))return null;
 const labelledBy=(e.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ').trim();
 const label=(e.labels?.[0]?.innerText||e.getAttribute('aria-label')||labelledBy||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,360);
 const tag=[label,e.id,e.name,e.autocomplete,e.placeholder].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[_-]/g,' ').toLowerCase();
 if(/newsletter|subscribe|referr|reference|emergency|verification|login|password|sign in|consent|i agree|signature|one time|captcha|confirm email/.test(tag))return null;
 let kind='';
 if(/\bcover\s*letter\b/.test(tag)){
  // An optional letter or a combined CV/letter field must never receive a second upload.
  if(/\b(resume|curriculum vitae|cv)\b/.test(tag)||!['file','textarea'].includes(e.type))return null;
  const required=e.required||e.getAttribute('aria-required')==='true'||
   (!/\b(optional|not required)\b/i.test(label)&&/\*|\brequired\b/i.test(label));
  if(!required)return null;
  kind='letter'
 }else if(e.type==='file'){
  if(/\b(resume|curriculum vitae|cv)\b/.test(tag))kind='resume';
  else return null
 }else if(/\blinkedin\b/.test(tag)&&/profile|url|link here/.test(tag))kind='linkedin';
 else if(/years of (?:work )?experience do you have overall|total years of (?:work )?experience\b/.test(tag))kind='years';
 else if(/\?/.test(label))kind='question';
 else if(/\b(first ?name|given name)\b/.test(tag))kind='first_name';
 else if(/\b(last ?name|family name|surname)\b/.test(tag))kind='last_name';
 else if(/\bfull ?name\b/.test(tag)||e.autocomplete==='name')kind='full_name';
 else if(e.type==='email'||/\be ?mail\b/.test(tag))kind='email';
 else if(e.type==='tel'||/\b(phone|mobile)\b/.test(tag))kind='phone';
 else if(!/preferred|desired|relocat|work location/.test(tag)&&/\bcity\b|^location\b/.test(tag))kind='city';
 else kind='question';
 if(kind==='question'&&!label)return null;
 return {kind,label,file:e.type==='file',application:!!form.querySelector('input[type=file]'),group:Array.from(document.querySelectorAll('form,[role="form"]')).indexOf(form)}
}

async function scan(frame){
 const groups=new Map();
 const elements=await frame.locator('form input,form textarea,[role=form] input,[role=form] textarea').elementHandles();
 for(const el of elements.slice(0,160)){
  const meta=await el.evaluate(describe);
  if(!meta)continue;
  if(!groups.has(meta.group))groups.set(meta.group,[]);
  groups.get(meta.group).push({...meta,el})
 }
 const candidates=[...groups.values()].filter(rows=>rows.some(r=>r.application||['first_name','last_name','resume','letter','full_name'].includes(r.kind)));
 if(candidates.length!==1)return [];
 const list=candidates[0];
 return list.filter(r=>list.filter(t=>t.kind===r.kind&&(r.kind!=='question'||t.label===r.label)).length===1)
}

async function scroll(el){
 await el.evaluate(e=>{
  const target=e.getClientRects().length?e:(e.labels?.[0]||e.parentElement);
  target?.scrollIntoView({block:'center',behavior:'smooth'})
 });
 await wait(580)
}

async function clickToastApply(page,report,stopped){
 if(stopped()||new URL(page.url()).hostname!=='careers.toasttab.com')return false;
 const apply=page.locator('a[href="#applynow"]').filter({hasText:/^\s*apply now\s*$/i,visible:true});
 if(!await apply.count())return false;
 report('Clicking Apply now…');
 await apply.first().scrollIntoViewIfNeeded();
 await apply.first().click({timeout:3500});
 await page.waitForSelector('#applynow,form input[type=file]',{state:'attached',timeout:8000}).catch(()=>{});
 await wait(2000+Math.floor(Math.random()*1001));
 report('Apply now clicked');
 return true
}

// Only Toast's cookie dialog. Never match generic consent or application controls.
async function acceptToastCookies(page,report,stopped,timeout=3500){
 const onToast=()=>!stopped()&&new URL(page.url()).origin==='https://careers.toasttab.com';
 if(!onToast())return true;
 const modal=page.locator('.modal-content').filter({hasText:/\bcookies\b/i});
 const button=modal.locator('button#consent_agree[type="button"][data-action="init--explicit-consent-modal#acceptCookies"]')
  .filter({hasText:/^\s*I accept\s*$/i});
 try{
  if(!await button.isVisible()&&timeout){
   await button.waitFor({state:'visible',timeout}).catch(err=>{if(err.name!=='TimeoutError')throw err});
  }
  if(!onToast())return false;
  if(!await button.isVisible())return true;
  report('Accepting cookies on Toast Careers…');
  await button.click({timeout:3500});
  await modal.waitFor({state:'hidden',timeout:4000});
  report('Toast cookies accepted');
  return true
 }catch{
  report('Could not close the Toast cookie dialog. Check the banner, then retry.');
  return false
 }
}

async function autofill(page,job,opts){
 const {report,stopped,questions}=opts;
 const source=new URL(job.url);
 if(source.hostname==='careers.toasttab.com'){
  report('Checking for the Toast cookie banner…');
  await page.waitForSelector('a[href="#applynow"],input[type=file]',{state:'attached',timeout:12000}).catch(()=>{});
  if(stopped()||!await acceptToastCookies(page,report,stopped,job.answers?0:3500))return;
  report('Locating the Apply section…');
  // Cookie acceptance can reload the document before the lazy form anchor exists.
  await page.waitForSelector('#applynow,form input[type=file]',{state:'attached',timeout:10000}).catch(()=>{});
  if(stopped())return;
  if(new URL(page.url()).hostname===source.hostname){
   await clickToastApply(page,report,stopped).catch(()=>report('Could not click Apply now. Check the listing and retry.'));
   if(stopped())return;
   await page.evaluate(()=>{
    if(document.getElementById('applynow'))
     document.getElementById('applynow').scrollIntoView({behavior:'smooth',block:'start'})
   }).catch(()=>{});
  }
 }
 const address=page.url(),url=new URL(address);
 const jid=source.searchParams.get('gh_jid');
 if(!allowed(address)||url.hostname!==source.hostname||
    (jid?url.searchParams.get('gh_jid')!==jid:url.pathname!==source.pathname||url.search!==source.search))
  return report('Listing changed. Reopen the selected job before filling.');
 const active=()=>!stopped()&&page.url().split('#')[0]===address.split('#')[0];
 const facts={full_name:job.name,email:job.email,city:job.city,...job.facts};
 const files={};
 for(const [kind,name,encoded] of [['resume','CV.pdf',job.pdf],['letter','Cover-letter.pdf',job.letterPdf]]){
  if(typeof encoded!=='string')continue;
  const buffer=Buffer.from(encoded,'base64');
  if(buffer.length<=5000000&&buffer.subarray(0,5).toString()==='%PDF-')files[kind]={name,mimeType:'application/pdf',buffer}
 }
 const letterText=typeof job.letterText==='string'?job.letterText.trim():'';
 report('Finding the employer application form…');
 let rows=[];
 for(let tries=0;tries<30&&active();tries++){
  rows=await scan(page).catch(()=>[]);
  if(rows.length){
   // Wait for the site to finish replacing initial controls with the working form.
   await wait(280);
   if(await rows[0].el.evaluate(e=>e.isConnected).catch(()=>false))break;
   rows=[];
  }
  await wait(350)
 }
 if(!active())return report('Page changed. Restart the run on the selected listing.');
 if(!rows.length)return report('No unique application form found. Check the listing and restart the run.');
 if(source.hostname==='careers.toasttab.com'&&!await acceptToastCookies(page,report,stopped,0))return;
 // Profile fields already have deterministic matches. Start in form order immediately.
 const answers=new Map((job.answers||[]).map(a=>[a.label,a.value]));
 const missing=[],skipped=[];
 let count=0,attached=false,letterStatus='';
 for(const row of rows){
  if(!active())return;
  const {kind,label}=row;
  let el=row.el;
  const value=row.file?files[kind]:kind==='letter'?letterText:facts[kind]||answers.get(label);
  if(!value){
   if(kind!=='resume'&&kind!=='letter'&&label)missing.push(row);
   else skipped.push(names[kind]);
   continue
  }
  try{
   report(row.file?'Attaching '+value.name+'…':'Filling '+(names[kind]||'confirmed answer')+'…');
   for(let attempt=0;attempt<2;attempt++){
    if(!active())return report('Page changed. Restart the run on the selected listing.');
    await scroll(el).catch(()=>{});
    const current=await el.evaluate(describe).catch(()=>null);
    if(current?.kind===kind&&current.file===row.file&&current.label===label&&current.group===row.group)break;
    if(attempt)throw Error();
    const matches=(await scan(page)).filter(r=>r.kind===kind&&r.file===row.file&&r.label===label&&r.group===row.group);
    if(matches.length!==1)throw Error();
    el=matches[0].el
   }
   if(!active())return report('Page changed. Restart the run on the selected listing.');
   if(row.file){
    const supportsPDF=await el.evaluate(e=>!e.accept||e.accept.toLowerCase().split(',').some(t=>['.pdf','application/pdf','application/*','*/*'].includes(t.trim())));
    if(!supportsPDF)throw Error();
    await el.setInputFiles(value);
    if(!await el.evaluate((e,name)=>e.files?.[0]?.name===name,value.name))throw Error();
    if(kind==='resume')attached=true;
    else letterStatus='Cover letter attached'
   }else{
    if(kind==='letter'&&!await el.evaluate((e,n)=>e.maxLength<0||n<=e.maxLength,value.length))throw Error();
    await el.fill(String(value),{timeout:2500});
    await el.evaluate(e=>e.blur());
    if(!await el.evaluate(e=>!!e.value&&e.validity.valid))throw Error();
    if(kind==='letter')letterStatus='Cover letter filled';
    count++
   }
   await wait(300)
  }catch{
   const field=names[kind]||'Confirmed answer';
   skipped.push(field);
   report(field+' could not be verified. Check the employer form.')
  }
 }
 if(!active())return;
 if(missing.length)await scroll(missing[0].el).catch(()=>{});
 else await rows[0].el.evaluate(e=>{
  const form=e.form||e.closest('[role=form]');
  (form?.querySelector('select:invalid,input:invalid,textarea:invalid')||form?.querySelector('button[type=submit],input[type=submit]'))?.scrollIntoView({block:'center',behavior:'smooth'})
 }).catch(()=>{});
 questions(missing.map(r=>r.label));
 report([count+' fields filled',attached?'PDF attached':'',letterStatus,missing.length?missing.length+' questions need your answers':'',skipped.length?'Check '+skipped.join(', '):'','Review before submitting'].filter(Boolean).join(' · '))
}
module.exports={autofill,scan,acceptToastCookies,clickToastApply};
