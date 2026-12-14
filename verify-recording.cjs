const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const site=process.argv[2];
assert.match(site,/^http:\/\/127\.0\.0\.1:\d+$/);
(async()=>{
 assert.match(process.argv[3]||'',/^[0-9a-f]{32}$/);
 assert.equal(await (await fetch(site+'/fixture-id')).text(),process.argv[3]);
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1450,height:950}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.message().startsWith('Authorize one real')||d.message().startsWith('Send one actual')?d.accept():d.dismiss());
 page.setDefaultTimeout(18000);
 const idle=async()=>page.waitForFunction(()=>!document.querySelector('#studio').classList.contains('stBusy'));
 try{
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||!['/','/leads','/studio'].includes(u.pathname))return r.abort();
   return r.continue()
  });
  await page.goto(site);
  await page.evaluate(()=>{
   db.demo=false;db.records={};db.jobs=[{...db.jobs[0],demo:false,title:'Audit Assistant',company:'Sample company',url:'https://www.linkedin.com/jobs/view/1000000001/'}];
   db.profile.name='Test Student';db.profile.email='test@example.org';db.profile.skills=['Excel'];save()
  });
  await page.click('[data-action=studio]');
  await page.waitForSelector('#stReady:enabled');
  await page.click('#stAdvanced summary');await page.check('#stOnce');await page.click('#stReady');
  await idle();
  for(const kind of ['easy','note']){
   await page.click('[data-step='+kind+']');
   if(kind==='easy'){
    await page.click('#stPrepare');await idle()
   }else{
    await page.fill('#stPerson','Sample Person');await page.fill('#stProfile','https://www.linkedin.com/in/studio-test/');
    await page.fill('#stText','Hello, Sample. Could we connect?');
   }
   await page.click('#stInspect');await idle();
   assert.ok(await page.isVisible('#stProceed'),await page.innerText('#stStatus'));
   await page.click('#stProceed');await idle();
   console.log(await page.innerText('#stEvents'));
   assert.match(await page.innerText('#stStatus'),/clicked once/);
   assert.equal(await page.isVisible('#stProceed'),false);
   assert.equal(await page.evaluate(()=>Object.keys(db.records).length),0)
  }
  await page.click('[data-step=easy]');
  assert.equal(await page.isVisible('#stManual'),true);
  assert.equal(await page.isVisible('#stControls'),false);
  const stopped=page.waitForResponse(r=>r.url()===site+'/studio'&&r.request().postDataJSON().op==='stop');
  await page.click('#stStop');assert.ok((await stopped).ok());
  assert.deepEqual(errors,[])
 }finally{
  console.log(errors,await page.locator('#stStatus').allInnerTexts());
  await browser.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1})
