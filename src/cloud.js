import {initializeApp} from 'firebase/app';
import {initializeAuth,browserSessionPersistence,connectAuthEmulator,signOut,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,sendEmailVerification,sendPasswordResetEmail,deleteUser,reload} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,collection,getDocFromServer,getDocsFromServer,runTransaction,writeBatch} from 'firebase/firestore';

let auth,store,uid='',revision=0,pending=0,blocked=false,chain=Promise.resolve(),loaded={jobs:[],applications:[],contacts:[],documents:[]};
const userRef=(...parts)=>doc(store,'users',uid,...parts);
const inviteRef=email=>doc(store,'invites',emailId(email));
function setSync(text){if($('#sync'))$('#sync').textContent=text}
function recoveryBar(message){
 const bar=$('#recovery');
 if(!bar)return;
 bar.hidden=false;
 bar.innerHTML=`<p>${esc(message)}</p><div class="chips">${btn('retry','Retry save','primary')}${btn('export','Export workspace')}${btn('reload','Reload')}</div>`;
}
function clearRecovery(){const bar=$('#recovery');if(bar){bar.hidden=true;bar.innerHTML=''}}
function sessionScreen(mode='login'){
 $('#session').hidden=true;
 $('header').hidden=true;
 if(mode==='verify'){
  main.innerHTML=`<section class="auth panel"><h2>Verify your email</h2><p class="muted">Open the verification message sent to ${esc(auth.currentUser?.email||'your email')}, then continue.</p><div class="chips space"><button class="primary" id="verified">I have verified</button><button id="resend">Resend email</button><button id="exit">Sign out</button></div><p class="space" role="alert"></p><p class="space"><button class="plain" data-action="privacy">Privacy notice</button></p></section>`;
  $('#verified').onclick=async()=>{await reload(auth.currentUser);await auth.currentUser.getIdToken(true);if(auth.currentUser?.emailVerified)location.reload();else main.querySelector('[role=alert]').textContent='Email is not verified yet.'};
  $('#resend').onclick=async()=>{try{await sendEmailVerification(auth.currentUser);main.querySelector('[role=alert]').textContent='Verification email sent.'}catch{main.querySelector('[role=alert]').textContent='Could not send the verification email. Try again later.'}};
  $('#exit').onclick=()=>signOut(auth);
  return
 }
 if(mode==='invite'){
  main.innerHTML=`<section class="auth panel"><h2>Invite required</h2><p class="muted">This pilot is invitation-only. Ask the owner to add your email to the access list, then sign in again.</p><div class="chips space"><button class="primary" id="exit">Sign out</button></div><p class="space"><button class="plain" data-action="privacy">Privacy notice</button></p></section>`;
  $('#exit').onclick=()=>signOut(auth);
  return
 }
 main.innerHTML=`<section class="auth panel"><div class="brandLockup"><svg class="brandMark" width="42" height="42" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#087eb9"/><path d="M17 18h15" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path d="M27.5 18v19.4c0 7.3-5.3 12.3-12.6 12.3" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><circle cx="45" cy="40" r="9" fill="none" stroke="#fff" stroke-width="5.5"/></svg><strong>Job2O</strong></div><p class="muted">Invitation-only workspace</p><form id="login"><label>Email<input type="email" name="email" autocomplete="username" required></label><label>Password<input name="password" type="password" required minlength="8" autocomplete="current-password"></label><div class="chips space"><button class="primary">Sign in</button><button value="register">Create invited account</button></div><p class="space"><button class="plain" type="button" id="reset">Forgot password</button> · <button class="plain" type="button" data-action="privacy">Privacy notice</button></p><p class="space" role="alert"></p></form></section>`;
 $('#reset').onclick=async()=>{
  const email=$('#login [name=email]').value.trim();
  if(!email){$('#login [role=alert]').textContent='Enter your email first.';return}
  try{await sendPasswordResetEmail(auth,email)}catch{}
  $('#login [role=alert]').textContent='If that invited email has an account, a reset message was sent.';
 };
 $('#login').onsubmit=async e=>{
  e.preventDefault();
  const f=e.target, data=new FormData(f);
  const fn=e.submitter?.value==='register'?createUserWithEmailAndPassword:signInWithEmailAndPassword;
  f.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   const cred=await fn(auth,data.get('email'),data.get('password'));
   if(e.submitter?.value==='register')await sendEmailVerification(cred.user);
  }catch(error){
   f.querySelector('[role=alert]').textContent='Unable to continue. Check your credentials, invite and connection. '+(error.code||'');
   f.querySelectorAll('button').forEach(b=>b.disabled=false)
  }
 }
}
async function readInvite(user){
 if(!user?.email)return false;
 const snap=await getDocFromServer(inviteRef(user.email));
 return snap.exists()&&snap.data()?.active===true
}
async function readCollection(name){
 const snap=await getDocsFromServer(collection(store,'users',uid,name));
 const rows={};
 snap.forEach(item=>rows[item.id]=item.data());
 return rows
}
async function loadWorkspace(){
 const meta=await getDocFromServer(userRef('meta','state'));
 if(meta.exists()){
  const parts={
   meta:meta.data(),
   profile:(await getDocFromServer(userRef('profiles','current'))).data()||{},
   jobs:await readCollection('jobs'),
   applications:await readCollection('applications'),
   contacts:await readCollection('contacts'),
   documents:await readCollection('documents')
  };
  revision=meta.data().revision||0;
  loaded={jobs:Object.keys(parts.jobs),applications:Object.keys(parts.applications),contacts:Object.keys(parts.contacts),documents:Object.keys(parts.documents)};
  return assembleWorkspace(parts)
 }
 const legacy=await getDocFromServer(doc(store,'workspaces',uid));
 if(legacy.exists()){
  const migrated=migrateLegacyPayload(legacy.data().payload);
  db=migrated.workspace;
  revision=0;
  try{await persistWorkspace(migrated.workspace,0)}
  catch{recoveryBar('Legacy workspace loaded. Save the split copy or export before adding more data.')}
  return migrated.workspace
 }
 revision=0;
 loaded={jobs:[],applications:[],contacts:[],documents:[]};
 return sample()
}
async function persistWorkspace(workspace,expected){
 const clean=validateWorkspace(workspace);
 const next=expected+1;
 const parts=splitWorkspace(clean,next);
 await runTransaction(store,async t=>{
  const metaSnap=await t.get(userRef('meta','state'));
  if((metaSnap.data()?.revision??0)!==expected)throw Error('Changed in another window');
  t.set(userRef('profiles','current'),parts.profile);
  const keep={jobs:Object.keys(parts.jobs),applications:Object.keys(parts.applications),contacts:Object.keys(parts.contacts),documents:Object.keys(parts.documents)};
  for(const [id,row] of Object.entries(parts.jobs))t.set(userRef('jobs',id),row);
  for(const [id,row] of Object.entries(parts.applications))t.set(userRef('applications',id),row);
  for(const [id,row] of Object.entries(parts.contacts))t.set(userRef('contacts',id),row);
  for(const [id,row] of Object.entries(parts.documents))t.set(userRef('documents',id),row);
  for(const id of loaded.jobs) if(!keep.jobs.includes(id)) t.delete(userRef('jobs',id));
  for(const id of loaded.applications) if(!keep.applications.includes(id)) t.delete(userRef('applications',id));
  for(const id of loaded.contacts) if(!keep.contacts.includes(id)) t.delete(userRef('contacts',id));
  for(const id of loaded.documents) if(!keep.documents.includes(id)) t.delete(userRef('documents',id));
  t.set(userRef('meta','state'),parts.meta);
 });
 revision=next;
 loaded={jobs:Object.keys(parts.jobs),applications:Object.keys(parts.applications),contacts:Object.keys(parts.contacts),documents:Object.keys(parts.documents)};
}
function cloudSave(){
 if(!uid)return;
 const snapshot=JSON.parse(JSON.stringify(db)), expected=revision;
 pending++;
 blocked=false;
 setSync('Saving…');
 chain=chain.then(async()=>{
  await persistWorkspace(snapshot,expected);
 }).then(()=>{
  clearRecovery();
  if($('#sync'))$('#sync').textContent='Saved'
 }).catch(error=>{
   blocked=true;
  setSync('Save failed');
  recoveryBar(error.message==='Changed in another window'||String(error.message||'').includes('revision')?'This workspace changed in another window. Export unsaved text, then reload.':(error.message||'Save failed. Your on-screen changes are still here. Retry, export, or reload.'));
 }).finally(()=>{pending--;if(!pending&&!blocked)setSync('Saved')})
}
function cloudExport(){
 const blob=new Blob([JSON.stringify(normalizeWorkspace(db),null,2)],{type:'application/json'});
 const a=document.createElement('a');
 a.href=URL.createObjectURL(blob);
 a.download='ledgerpath-workspace.json';
 a.click();
 URL.revokeObjectURL(a.href);
 toast('Workspace exported')
}
async function cloudDeleteAccount(){
 if(!confirm('Delete this account and its workspace data? Export first if you need a copy.'))return;
 if(pending)return toast('Wait for saving to finish');
 const batch=writeBatch(store);
 for(const name of ['jobs','applications','contacts','documents']) for(const id of loaded[name]||[]) batch.delete(userRef(name,id));
 batch.delete(userRef('profiles','current'));
 batch.delete(userRef('meta','state'));
 batch.delete(doc(store,'workspaces',uid));
 await batch.commit();
 try{await deleteUser(auth.currentUser);location.reload()}
 catch{recoveryBar('Account deletion needs a fresh sign-in. Sign out, sign in, then delete again.')}
}
function privacyNotice(){
 openBox('Privacy notice','<p class="space">Job2O is an invitation-only pilot for ACCA students and affiliates in India. It stores the profile, jobs, contacts and application notes you enter so you can prepare drafts. Sample data is fictional.</p><p class="space">The service does not promise jobs or interviews. It does not send applications or LinkedIn messages. Export your workspace before deleting the account. Do not enter another person’s CV or contact details.</p><p class="space">Access requires a verified invited email. Uninvited accounts cannot read or write workspace data.</p>')
}
async function startCloud(){
 try{
  const config=EMULATE?{projectId:'demo-ledgerpath',apiKey:'demo-key',appId:'1:123:web:demo'}:await (await fetch('/__/firebase/init.json')).json();
  const app=initializeApp(config);
  auth=initializeAuth(app,{persistence:browserSessionPersistence});
  store=getFirestore(app);
  if(EMULATE){
   connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
   connectFirestoreEmulator(store,'127.0.0.1',8080)
  }
  onAuthStateChanged(auth,async user=>{
   if(!user){
    if(uid){location.reload();return}
    sessionScreen();return
   }
   if(!user.emailVerified){sessionScreen('verify');return}
   main.textContent='Checking your invitation…';
   try{
    await user.getIdToken(true);
    if(!await readInvite(user)){sessionScreen('invite');return}
    uid=user.uid;
    main.textContent='Loading your workspace…';
    db=await loadWorkspace();
    selected=db.jobs[0]?.id;
    $('#session').innerHTML='<small id="identity"></small><small id="sync" role="status">Ready</small><button class="plain" data-action="export">Export</button><button class="plain" data-action="privacy">Privacy</button><button class="plain" data-action="delete-account">Delete account</button><button id="logout">Sign out</button>';
    $('#identity').textContent=(EMULATE?'Local emulator · ':'')+user.email;
    $('#session').hidden=false;
    $('#logout').onclick=async()=>{if(pending)return toast('Wait for saving to finish');if(blocked&&!confirm('Discard unsaved changes?'))return;await signOut(auth);location.reload()};
    $('header').hidden=false;render()
   }catch{
    main.innerHTML='<p>Could not load your data. Check Firebase access and reload.</p><button id="retry-load">Retry</button> <button id="exit">Sign out</button>';
    $('#retry-load').onclick=()=>location.reload();
    $('#exit').onclick=()=>signOut(auth)
   }
  });
  window.addEventListener('beforeunload',e=>{if(pending||blocked){e.preventDefault();e.returnValue=true}})
 }catch{main.textContent='Firebase configuration unavailable. Check the Hosting project and reload.'}
}
