const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const errors=[];
 const page=await b.newPage({viewport:{width:1500,height:980}});
 page.setDefaultTimeout(12000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,130))});
 page.on('dialog',async d=>d.accept());
 let fixture=false;
 try{
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='http://127.0.0.1:4174')return r.abort();
   if(fixture&&u.pathname==='/firebase-auth.js')return r.fulfill({contentType:'text/javascript',body:'export const inMemoryPersistence={},initializeAuth=()=>({}),signOut=async()=>{},signInWithEmailAndPassword=async()=>({user:{emailVerified:true,uid:"fixture",email:"sample@example.org"}})'});
   if(fixture&&u.pathname==='/firebase-firestore.js')return r.fulfill({contentType:'text/javascript',body:'export const getFirestore=()=>({}),doc=()=>({}),getDocFromServer=async()=>({exists:()=>true,data:()=>({active:true})})'});
   if(u.pathname==='/tailor')return r.abort();
   if(u.pathname==='/computer'){
    const msg=r.request().postDataJSON();
    if(msg.autofill)return r.abort();
     if(msg.action==='start')assert.equal(msg.practice,false);
    if(msg.action==='interact')assert.ok(['wheel','reload','key'].includes(msg.event.op))
   }
   if(u.pathname==='/send')return r.abort();
   return r.continue()
  });
  await page.goto('http://127.0.0.1:4174/tutorial#firebase');
  await page.waitForSelector('#recordLogin');
  console.log('Firebase sign-in screen loaded');
  fixture=true;await page.reload();
  await page.fill('#recordLogin [name=email]','sample@example.org');
  await page.fill('#recordLogin [name=password]','fictional-test-input');
  await page.click('#recordLogin button');
  await page.click('main [data-action=profile]');
  await page.setInputFiles('#txt',{name:'example.txt',mimeType:'text/plain',buffer:Buffer.from('Test Student\nsample@example.org\nCity: Bengaluru\nACCA affiliate\nBCom Commerce\nExperience\nPrepared reconciliations.\nCertifications\nExcel Certificate\nSkills\nExcel')});
  await page.waitForFunction(()=>document.querySelector('[name=city]').value==='Bengaluru');
  assert.equal(await page.inputValue('[name=stage]'),'ACCA affiliate');
  assert.equal(await page.inputValue('[name=education]'),'BCom Commerce');
  assert.ok(await page.isChecked('[name=skills][value=Excel]'));
  await page.check('input[type=checkbox][required]');
  await page.click('#modal button.primary');
  await page.waitForSelector('#browseJob');
  const img=page.locator('#siteViewport img');
  for(const [filter,host,withCV] of [['Tax Operations Specialist','careers.toasttab.com',false],['Accounting Analyst','stripe.com',true]]){
   await page.fill('#q',filter);
   await page.waitForSelector('#browseJob');
   console.log(await page.locator('#runBar h3').innerText());
   assert.equal(await page.inputValue('#runMode'),'live');
   await page.uncheck('#runAutoFill');
   if(withCV){
    await page.selectOption('#runEngine','free');
    await page.click('#runStart');
    await page.waitForSelector('#viewMyCV')
   }else await page.click('#browseJob');
   await page.waitForFunction(host=>document.querySelector('#siteAddress')?.value.startsWith('https://'+host+'/')&&document.querySelector('#siteViewport img')?.naturalWidth===1280,host,{timeout:40000});
   await page.waitForFunction(filter=>document.querySelector('#siteViewport img').alt.toLowerCase().includes(filter.toLowerCase()),filter,{timeout:30000});
   console.log(await page.inputValue('#siteAddress'),await img.getAttribute('alt'));
   assert.equal(await page.locator('[data-op=attach],[data-op=fill]').count(),0);
   await page.waitForTimeout(1700);
   await page.locator('#screen').screenshot({path:'node_modules/'+host+'.png'});
   await img.hover();
   await page.mouse.wheel(0,590);
   await page.waitForFunction(()=>Number(document.querySelector('#siteViewport img').dataset.scroll)>10,null,{timeout:6500});
   console.log('Scrolled',await img.getAttribute('data-scroll'));
   await page.click('[data-op=reload]');
   await page.waitForFunction(()=>document.querySelector('#activity').textContent.includes(location.hostname==='127.0.0.1'?document.querySelector('#siteAddress').value.split('/')[2]:''));
   console.log('Reload received');
   await page.click('#stopRun');await page.waitForSelector('#retryChrome');
   if(withCV)await page.click('#exitRun');
   else await page.evaluate(()=>document.querySelector('#modal').close());
  }
  assert.equal(await page.locator('.stats b').nth(1).innerText(),'0');
  assert.deepEqual(errors,[]);
  console.log('PASS: public employer sites, real scrolling and navigation, no submission')
 }finally{
  console.log(errors,(await page.locator('body').innerText()).slice(-450));
  if(await page.locator('#stopRun').isVisible())await page.click('#stopRun').catch(()=>{});
  await b.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1})
