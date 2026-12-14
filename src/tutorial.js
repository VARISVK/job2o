let tutorialKey='';
function persistLocal(workspace){
 if(window.tutorial){
  if(!tutorialKey)throw Error('Sign in first');
  sessionStorage.setItem(tutorialKey,JSON.stringify(workspace))
 }else localStorage.setItem(key,JSON.stringify(workspace))
}
const brandLockup='<div class="brandLockup"><svg class="brandMark" width="42" height="42" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#087eb9"/><path d="M17 18h15" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><path d="M27.5 18v19.4c0 7.3-5.3 12.3-12.6 12.3" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><circle cx="45" cy="40" r="9" fill="none" stroke="#fff" stroke-width="5.5"/></svg><strong>Job2O</strong></div>';
function tutorialWelcome(){
 return '<section class="panel tutorialIntro">'+brandLockup+'<h1>Start with your CV</h1><p>Upload one CV, check the extracted details and choose your preferred roles and cities.</p><div class="chips space">'+btn('profile','Upload my CV','primary')+btn('manual','Enter manually')+'</div><p class="muted space">Review your details, then open Application studio from Opportunities. Your workspace stays in this tab.</p></section>'
}
async function startTutorial(){
 const header=document.querySelector('header');
 header.hidden=true;
 main.innerHTML='<section class="panel tutorialIntro">'+brandLockup+'<p>Connecting to Firebase…</p></section>';
 try{
  const local=window.localLogin&&location.hash!=='#firebase';
  let firebase;
  if(!local){
  const [core,accounts,fire,config]=await Promise.all([
   import('/firebase-app.js'),import('/firebase-auth.js'),import('/firebase-firestore.js'),fetch('/tutorial-config').then(r=>r.json())
  ]);
  if(config.projectId!=='ledgerpath-9d4f4')throw Error();
  const app=core.initializeApp(config);
  const auth=accounts.initializeAuth(app,{persistence:accounts.inMemoryPersistence});
  const store=fire.getFirestore(app);
  firebase={auth,store,accounts,fire}
  }
  main.innerHTML='<section class="panel tutorialIntro">'+brandLockup+'<h1>Sign in to Job2O</h1><p class="muted">Use your invited Firebase account for this private pilot.</p><form id="recordLogin"><label>Email<input type="email" name="email" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button class="primary space">Sign in</button><p class="space muted" role="status"></p></form></section>';
  if(window.localLogin){
   const intro=main.querySelector('.tutorialIntro');
   if(local)intro.querySelector('p').textContent='Use your local Job2O recording account.';
   const switcher=document.createElement('button');
   switcher.className='plain space';switcher.textContent=local?'Use invited Firebase account':'Use local recording account';
   switcher.onclick=()=>{location.hash=local?'firebase':'';location.reload()};
   intro.append(switcher)
  }
  const f=$('#recordLogin'),button=f.querySelector('button'),status=f.querySelector('[role=status]');
  f.onsubmit=async event=>{
   event.preventDefault();button.disabled=true;
   status.textContent=local?'Signing in…':'Checking your invitation…';
   try{
    if(local){
     const response=await fetch('/tutorial-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:f.elements.email.value,password:f.elements.password.value})});
     f.elements.password.value='';
     if(!response.ok){
      status.textContent=response.status===429?'Too many attempts. Wait one minute.':'Check your local email and password.';
      return
     }
     tutorialKey='local-recording-'+(await response.json()).uid;
    }else{
    const {auth,store,accounts,fire}=firebase;
    const {user}=await accounts.signInWithEmailAndPassword(auth,f.elements.email.value.trim(),f.elements.password.value);
    f.elements.password.value='';
    if(!user.emailVerified){status.textContent='Verify your email before signing in.';await accounts.signOut(auth);return}
    const invite=await fire.getDocFromServer(fire.doc(store,'invites',user.email.trim().toLowerCase()));
    if(!invite.exists()||invite.data()?.active!==true){
     status.textContent='This email needs an active Job2O invitation.';await accounts.signOut(auth);return
    }
    tutorialKey='recording-v1-'+user.uid;
    }
    db=JSON.parse(sessionStorage.getItem(tutorialKey)||'null')||sample();
    selected=db.jobs[0]?.id;
    const logout=document.createElement('button');
    logout.className='plain';logout.textContent='Sign out';
    logout.onclick=async()=>{
     sessionStorage.removeItem(tutorialKey);
     if(firebase)await firebase.accounts.signOut(firebase.auth);
     location.reload()
    };
    header.querySelector('.bar').append(logout);header.hidden=false;render()
   }catch(err){
    status.textContent=err.code==='permission-denied'?'Check your pilot invitation.':'Sign-in failed. Check the account and network connection.'
   }finally{button.disabled=false}
  }
 }catch{
  main.innerHTML='<section class="panel tutorialIntro"><h1>Unable to connect</h1><p>Check Firebase connectivity, then reload. <a href="/">Open the local workspace</a></p></section>'
 }
}
