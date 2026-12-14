/* Runs in the current Docker tab. A scan returns a fixed status, never page text.
   Resolve again for a WebDriver element immediately before taking each action. */
function inspectRecording(plan, resolve) {
 const clean=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
 const name=clean(plan.name), company=clean(plan.company);
 const visible=e=>e.getClientRects().length && getComputedStyle(e).visibility==='visible' &&
    !e.closest('[hidden],[inert],[aria-hidden="true"]');
 const find=(root,sel)=>Array.from(root.querySelectorAll(sel)).filter(visible);
 const label=e=>clean(e.getAttribute('aria-label')||e.innerText||e.value);
 const text=e=>clean(e.innerText);
 const enabled=e=>!e.disabled && e.getAttribute('aria-disabled')!=='true';
 const result=(op,el)=>resolve ? (op===resolve?el:null) : op;
 const one=(op,items)=>items.length!==1 ? result(items.length?'ambiguous':'wait') :
    enabled(items[0]) ? result(op,items[0]) : result('wait');
 const controls=root=>find(root,'button,[role="button"],[role="menuitem"],a[href*="/custom-invite/"]');
 const button=(root,op,test)=>one(op,controls(root).filter(b=>test(label(b),text(b))));
 if(location.href!==plan.href)return result('changed');
 if(find(document,'input[type=password],input[autocomplete="one-time-code"],iframe[src*="captcha"]').length)
    return result('verification');
 const dialogs=find(document,'[role="dialog"],dialog[open],[aria-modal=true]')
   .filter(d=>!d.parentElement.closest('[role="dialog"],dialog[open],[aria-modal=true]'));
 if(dialogs.length>1)return result('ambiguous');
 const dialog=dialogs[0],main=document.querySelector('main')||document.querySelector('[role=main]');
 if(!main)return result('wait');
 const primary=find(main,'h1,[role="heading"][aria-level="1"]');
 const headings=primary.length?primary:find(main,'h2,[role="heading"]');
 const easy=plan.kind==='easy';
 const identity=headings.filter(e=>text(e)===clean(easy?plan.title:plan.name));
 if(!plan.started){
  if(dialog)return result('existing');
  if(identity.length!==1)return result(identity.length?'ambiguous':'identity');
  if(easy){
   const card=identity[0].closest('.job-details-jobs-unified-top-card,.jobs-unified-top-card,section')||main;
   const links=find(card,'a[href*="/company/"],.job-details-jobs-unified-top-card__company-name,[data-job-company]');
   if(!links.some(e=>text(e)===company))return result('identity');
   return button(card,'apply',(a,b)=>(!b||b==='easy apply')&&
     (a==='easy apply'||a==='easy apply to '+clean(plan.title)+' at '+company));
  }
  const named=controls(main).filter(b=>(!text(b)||text(b)==='connect')&&
   (label(b)==='invite '+name+' to connect'||label(b)==='connect with '+name));
  if(named.length)return one('connect',named);
  // A generic Connect button must be in the heading's section, never under recommendations.
  const section=identity[0].closest('section');
  if(!section)return result('wait');
  return button(section,'connect',(a,b)=>a==='connect'&&b==='connect');
 }
 if(!dialog)return result('wait');
 const body=text(dialog);
 if(find(dialog,'[role=alert], [aria-invalid=true]').some(e=>e.getAttribute('aria-invalid')==='true'||text(e)))
    return result('manual');
 if(!easy){
  if(!(/invitation|invite|add a note/.test(body)) ||
    (!body.includes(name) && identity.length!==1))return result('identity');
  const areas=find(dialog,'textarea');
  if(!areas.length)return button(dialog,'add',(a,b)=>a==='add a note'||b==='add a note');
  if(areas.length!==1)return result('ambiguous');
  const area=areas[0];
  if(area.maxLength>=0&&area.maxLength<plan.note.length)return result('manual');
  if(!area.value)return one('write',[area]);
  if(!plan.written||area.value!==plan.note)return result('manual');
  const send=['send','send invitation','send now'];
  return button(dialog,'invite',(a,b)=>send.includes(a)&&(!b||send.includes(b)));
 }
 const title=find(dialog,'h1,h2,h3,[role=heading]').some(e=>text(e)==='apply to '+company);
 if(!title)return result('identity');
 if(/additional questions|screening questions|voluntary disclosure|self.identification|work authorization|terms and conditions|certify that|privacy consent/.test(body))
    return result('manual');
 const fields=find(dialog,'input,textarea,select,[contenteditable=true]');
 const fill={};
 for(const el of fields){
  if(!enabled(el)||el.type==='file'||el.type==='hidden'||el.type==='submit'||el.type==='button')continue;
  const tag=clean([el.autocomplete,el.getAttribute('aria-label'),el.labels?.[0]?.innerText,el.name].filter(Boolean).join(' ')).replace(/[_-]/g,' ');
  if(el.type==='checkbox'||el.type==='radio'){
   if(el.type==='radio'&&/resume|\.pdf|\.docx/.test(tag))continue;
   if(el.type==='checkbox'&&tag.includes('follow '+company)&&!el.required){
    if(!el.checked)continue;
    if(plan.unfollowed)return result('manual');
    return one('skip_follow',[el.labels?.[0]||el]);
   }
   return result('manual');
  }
  if(el.matches('textarea,[contenteditable=true]'))return result('manual');
  let field;
  if(/\be ?mail\b/.test(tag)||el.type==='email')field='email';
  else if(/first name|given name/.test(tag))field='first_name';
  else if(/last name|family name|surname/.test(tag))field='last_name';
  else if(/full name/.test(tag))field='full_name';
  else if(/phone|mobile|country code|dial code/.test(tag)||el.type==='tel')field='phone';
  else return result('manual');
  if(el.value.trim()){
   if(el.matches(':invalid'))return result('manual');
   const value=el.tagName==='SELECT'?el.selectedOptions[0]?.textContent:el.value;
   if(field==='email'&&clean(value)!==clean(plan.facts.email))return result('manual');
   continue
  }
  if(!plan.facts[field]||el.tagName==='SELECT'||el.readOnly)return result('manual');
  (fill[field]??=[]).push(el);
 }
 for(const [k,v] of Object.entries(fill))return one(k,v);
 const files=Array.from(dialog.querySelectorAll('input[type=file]')).filter(e=>{
  const desc=clean([e.id,e.name,e.labels?.[0]?.innerText,e.getAttribute('aria-label'),e.closest('fieldset')?.querySelector('legend')?.innerText].join(' '));
  return enabled(e)&&/resume|résumé|curriculum vitae|\bcv\b/.test(desc)&&!/cover letter/.test(desc);
 });
 const filename=clean(plan.filename),hasFile=body.includes(filename);
 if(files.length>1)return result('ambiguous');
 if(files.length&&!plan.uploaded){
  if(files[0].files.length)return result('manual');
  return one('upload',files);
 }
 if(plan.uploaded&&files.length&&!hasFile&&files[0].files[0]?.name!==plan.filename)return result('wait');
 if(files.length&&plan.uploaded){
  const radio=fields.filter(e=>e.type==='radio'&&e.checked);
  if(radio.some(e=>!clean(e.labels?.[0]?.innerText).includes(filename)))return result('manual')
 }
 if(dialog.querySelector(':invalid'))return result('manual');
 const next=controls(dialog).filter(b=>['next','review','review application','submit application'].includes(text(b))||
   ['continue to next step','review your application','submit application'].includes(label(b)));
 if(next.length!==1)return result(next.length?'ambiguous':'wait');
 const b=next[0];
 if(!enabled(b))return result('wait');
 const action=text(b)||label(b);
 if(action==='submit application'){
  if(label(b)!=='submit application')return result('manual');
  if(!plan.uploaded||!hasFile||!plan.reviewed)return result('manual');
  return result('submit',b)
 }
 if(/review/.test(action)&&!label(b).includes('submit'))return plan.uploaded?result('review',b):result('manual');
 if(!['next','continue to next step'].includes(action)||/submit/.test(label(b)))return result('manual');
 return result('next',b)
}
