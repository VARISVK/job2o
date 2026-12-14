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
   if(u.pathname==='/tailor')return r.fulfill({json:{skills:[0],certifications:[0]}});
   if(u.pathname==='/computer')assert.equal(r.request().postDataJSON().practice!==false,true);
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
  await page.click('#randomJob');
  console.log('Job selected',await page.locator('#runBar h3').innerText());
  assert.equal(await page.inputValue('#runMode'),'live');
  await page.selectOption('#runMode','practice');
  await page.click('#runStart');
  await page.waitForFunction(()=>document.querySelector('#testHistory b')?.textContent==='1',null,{timeout:23000});
  console.log(await page.locator('#runFinish').innerText());
  await page.waitForTimeout(750);
  await page.click('#viewMyCV');
  await page.waitForFunction(()=>document.querySelector('#pdfViewer canvas')?.textContent?.includes('Excel'));
  await page.click('#pdfViewer button');
  await page.click('#exitRun');
  assert.equal(await page.locator('.stats b').nth(1).innerText(),'0');
  assert.equal(await page.locator('#testHistory b').innerText(),'1');
  assert.deepEqual(errors,[]);
  console.log('PASS: CV, test receipt, dashboard')
 }finally{console.log(errors);console.log((await page.locator('body').innerText()).slice(-360));await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

