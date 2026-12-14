// Settings page: OpenAI key (stored only on this computer), model and LinkedIn mode.
async function api(path,body){
 const res=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 let data={};try{data=await res.json()}catch{}
 if(!res.ok)throw Error(data.error||'Request failed ('+res.status+')');
 return data
}
async function settingsPage(){
 main.innerHTML='<div class="title"><h1>Settings</h1><p class="muted">Loading…</p></div>';
 let s;
 try{s=await api('/api/settings')}catch(err){main.innerHTML='<div class="panel"><p>'+esc(err.message)+'</p></div>';return}
 main.innerHTML=`<div class="title"><h1>Settings</h1><p class="muted">Everything here is saved on this computer in ${esc(s.data_dir)}.</p></div>
 <section class="panel"><h2>OpenAI API key</h2>
 <p class="muted space">Job2O is free. AI features (CV tailoring, cover letters, answers and message polishing) use your own OpenAI key and credits. Create one at <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">platform.openai.com/api-keys</a>. The key is never uploaded anywhere except to OpenAI.</p>
 <p class="space">${s.has_key?'Key saved '+esc(s.key_hint):'No key saved yet. Template CVs and cover letters still work without one.'}</p>
 <label>Paste a new key<input id="keyInput" type="password" autocomplete="off" placeholder="sk-..." maxlength="220"></label>
 <div class="chips space"><button class="primary" id="saveKey">Save key</button>${s.has_key?'<button id="testKey">Test key</button><button id="removeKey" class="plain">Remove key</button>':''}</div>
 <label class="space">Model<input id="model" value="${esc(s.model)}" maxlength="80"></label>
 <p id="keyStatus" role="status" class="muted space"></p></section>
 <section class="panel"><h2>LinkedIn messages</h2>
 <label class="radioRow"><input type="radio" name="limode" value="assist" ${s.linkedin_mode==='assist'?'checked':''}> <span><b>Assist (recommended)</b> · Job2O opens the profile and writes the note. You press Send.</span></label>
 <label class="radioRow"><input type="radio" name="limode" value="auto" ${s.linkedin_mode==='auto'?'checked':''}> <span><b>Auto-send</b> · Job2O presses Send for you, within the daily limits below.</span></label>
 <p class="pill warn space">LinkedIn's User Agreement does not allow automated messaging. Accounts that send many automated invites can be restricted. Use auto-send at your own risk and keep the limits low.</p>
 <div class="row"><label>Invites per day<input id="liInv" type="number" min="1" max="40" value="${s.linkedin_daily_invites}"></label>
 <label>Messages per day<input id="liMsg" type="number" min="1" max="60" value="${s.linkedin_daily_messages}"></label></div>
 <label class="check space"><input type="checkbox" id="headless" ${s.headless?'checked':''}> Run auto-send in the background (no window). Use on a VPS.</label>
 <div class="chips space"><button class="primary" id="saveLi">Save LinkedIn settings</button></div>
 <p id="liSaved" role="status" class="muted space"></p></section>
 <section class="panel"><h2>Job feeds (optional)</h2>
 <p class="muted">Greenhouse board tokens to check every hour for ACCA and finance roles in India, separated by commas. Example: a company whose jobs are at boards.greenhouse.io/<b>examplefirm</b> has the token examplefirm.</p>
 <label>Board tokens<input id="boards" value="${esc(s.greenhouse_boards.join(', '))}" maxlength="1200"></label>
 <div class="chips space"><button id="saveBoards">Save feeds</button></div><p id="boardsSaved" role="status" class="muted space"></p></section>
 <section class="panel"><h2>Run Job2O 24/7 (recommended)</h2>
 <p class="muted space">Job2O only works while this computer is on and the black window is open. For nightly job searching, automatic form filling and LinkedIn follow-ups that never stop, run it on a <b>paid VPS</b> (a small Linux server, usually about ₹400–800 a month with 2 GB RAM or more). You pay the provider directly; Job2O stays free.</p>
 <p class="space"><a href="https://github.com/VARISVK/job2o/blob/main/docs/VPS.md" target="_blank" rel="noopener noreferrer">Step-by-step VPS guide</a></p></section>
 <section class="panel"><h2>Your data</h2>
 <p class="muted">Your profile, jobs, contacts and letters are saved in this browser. Export a backup file, or import one on another computer or browser.</p>
 <div class="chips space"><button data-action="export">Export backup</button><button type="button" id="importBtn">Import backup</button><input type="file" id="importFile" accept=".json,application/json" style="display:none"></div>
 <p id="importState" role="status" class="muted space"></p></section>
 <footer><small>Job2O ${esc(window.job2oVersion||'')} · Open source · Your profile and jobs are stored in this browser on this computer.</small></footer>`;
 const status=$('#keyStatus');
 const refresh=has=>{window.cvAI=window.localDrafts=has};
 $('#saveKey').onclick=async()=>{
  const key=$('#keyInput').value.trim();
  try{
   const r=await api('/api/settings',{...(key?{openai_key:key}:{}),model:$('#model').value.trim()||'gpt-5.4-mini'});
   refresh(r.has_key);$('#keyInput').value='';status.textContent=key?'Saved. Testing…':'Saved.';
   if(key){const t=await api('/api/settings/test-key',{});status.textContent=t.ok?'Key works. AI features are on.':t.error}
   setTimeout(settingsPage,1500)
  }catch(err){status.textContent=err.message}
 };
 if($('#testKey'))$('#testKey').onclick=async()=>{status.textContent='Testing…';try{const t=await api('/api/settings/test-key',{});status.textContent=t.ok?'Key works.':t.error}catch(err){status.textContent=err.message}};
 if($('#removeKey'))$('#removeKey').onclick=async()=>{if(!confirm('Remove the saved OpenAI key from this computer?'))return;try{const r=await api('/api/settings',{openai_key:''});refresh(r.has_key);settingsPage()}catch(err){status.textContent=err.message}};
 $('#saveLi').onclick=async()=>{
  const mode=document.querySelector('[name=limode]:checked').value;
  if(mode==='auto'&&s.linkedin_mode!=='auto'&&!confirm('Turn on auto-send? LinkedIn may restrict accounts that send automated messages.'))return;
  try{await api('/api/settings',{linkedin_mode:mode,linkedin_daily_invites:Number($('#liInv').value),linkedin_daily_messages:Number($('#liMsg').value),headless:$('#headless').checked});$('#liSaved').textContent='Saved.';s.linkedin_mode=mode}
  catch(err){$('#liSaved').textContent=err.message}
 };
 $('#importBtn').onclick=()=>$('#importFile').click();
 $('#importFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
   if(file.size>8e6)throw Error('File is too large.');
   const data=JSON.parse(await file.text());
   if(!data||typeof data!=='object'||!data.profile||!Array.isArray(data.jobs)||typeof data.records!=='object')throw Error('This is not a Job2O backup file.');
   if(!confirm('Replace everything in this browser with the backup? Export first if you want to keep the current data.'))return;
   db=data;save();toast('Backup imported');page='jobs';render()
  }catch(err){$('#importState').textContent=err.message}
 };
 $('#saveBoards').onclick=async()=>{
  const boards=$('#boards').value.split(',').map(v=>v.trim()).filter(Boolean);
  try{await api('/api/settings',{greenhouse_boards:boards});$('#boardsSaved').textContent='Saved. Restart Job2O to start checking these boards.'}
  catch(err){$('#boardsSaved').textContent=err.message}
 }
}
