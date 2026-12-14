// Cover letters: template by default, tailored with OpenAI when a key is saved.
// The edited text is kept per job and used whenever a form asks for a cover letter.
function letterParts(p,j){
 const saved=db.letters?.[j.id];
 return Array.isArray(saved)&&saved.length?saved:coverLetter(p,j)
}
function letterPanel(){
 const j=active(),p=db.profile;
 if(!j)return;
 openBox('Cover letter',`<p class="muted">${esc(j.title+' · '+j.company)}</p>
 <label>Edit before using. Paragraphs are separated by a blank line.<textarea id="letterText" rows="18">${esc(letterParts(p,j).join('\n\n'))}</textarea></label>
 <div class="chips space">${window.cvAI?'<button class="primary" id="letterAI">Write with OpenAI</button>':btn('settings','Add your OpenAI key to write a tailored letter','primary')}
 <button id="letterSave">Save</button><button id="letterPDF">Download PDF</button><button id="letterReset" class="plain">Back to template</button></div>
 <p id="letterState" role="status" class="muted space">${window.cvAI?'Writing with OpenAI uses your API credits and only your confirmed profile facts.':'This is the free template letter.'}</p>`);
 const area=$('#letterText'),state=$('#letterState');
 const parts=()=>area.value.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);
 const keep=()=>{db.letters??={};db.letters[j.id]=parts();save()};
 $('#letterSave').onclick=()=>{keep();state.textContent='Saved. This letter is used when an application asks for one.'};
 $('#letterReset').onclick=()=>{if(db.letters)delete db.letters[j.id];save();area.value=coverLetter(p,j).join('\n\n');state.textContent='Template restored.'};
 $('#letterPDF').onclick=async()=>{
  keep();
  try{const letter=await prepareLetter(p,j);const a=document.createElement('a');a.href=URL.createObjectURL(letter.blob);
   a.download=(p.name+' - '+j.company+' - Cover letter.pdf').replace(/[\\/:*?"<>|]/g,'-');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
  catch{state.textContent='Could not create the PDF.'}
 };
 if($('#letterAI'))$('#letterAI').onclick=async e=>{
  const b=e.target;
  if(!confirm('Send your confirmed profile facts and this job description to OpenAI to draft a letter? This uses API credits.'))return;
  b.disabled=true;b.textContent='Writing…';
  try{
   const profile={stage:p.stage,papers:p.papers,education:p.education,experience:p.experience,skills:p.skills,certifications:p.certifications,months:p.months,city:p.city};
   const res=await fetch('/cover-letter',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({profile,job:{title:j.title,company:j.company,city:j.city,description:(j.description||'').slice(0,15000)}})});
   const data=await res.json();
   if(!res.ok)throw Error(data.error||'OpenAI request failed');
   const t=coverLetter(p,j);
   area.value=[t[0],t[1],t[2],'Dear Hiring Team,',...data.paragraphs,'Kind regards,\n'+p.name].filter(Boolean).join('\n\n');
   keep();state.textContent='Draft saved. Read it carefully and correct anything that is not true.';b.textContent='Write again'
  }catch(err){state.textContent=err.message;b.textContent='Retry'}
  finally{b.disabled=false}
 }
}
