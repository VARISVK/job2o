/* Chrome + real local Docker desktop. No real CV, network submission, AI charge or LinkedIn visit. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1512,height:980}});
 const errors=[];
 page.on('console',e=>{if(e.type()==='error') console.log('UI error',e.text().slice(0,145))});
 const site='http://127.0.0.1:4174';
 const endpoint='/studio';
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.dismiss());
 page.setDefaultTimeout(30000);
 try{
  page.on('requestfailed',r=>console.log('failed',r.url().split('?')[0].slice(0,100),r.failure()?.errorText));
  page.on('websocket',ws=>console.log('viewer socket opened'));
  await page.route(site+'/**',r=>{
   const u=new URL(r.request().url());
   if(u.origin==='http://127.0.0.1:7900')return r.continue();
   if(u.origin!==site||['/tailor','/writing','/send'].includes(u.pathname))return r.abort();
   if(u.pathname===endpoint){
    const data=r.request().postDataJSON();
    if(!['start','ready','open','reveal','plan','ping','stop'].includes(data.op)||data.ai)return r.abort()
   }
   return r.continue()
  });
  await page.goto(site);
  await page.evaluate(()=>{
   db.demo=false;db.records={};db.jobs=[{...db.jobs[0],demo:false,title:'Junior accountant',company:'Sample company',url:'https://www.linkedin.com/jobs/view/1000000000/'}];
   db.profile.name='Test Student';db.profile.email='example@example.org';db.profile.skills=['Excel'];save()
  });
  await page.waitForFunction(()=>db.jobs.some(j=>j.company==='Toast'));
  await page.click('[data-action=studio]');
  await page.waitForSelector('#stReady:enabled');
  assert.equal(await page.isChecked('#stOnce'),false);
  const iframe=page.frameLocator('#stFrame iframe');
  await iframe.locator('body').waitFor();
  assert.equal(await page.locator('[data-step=web]').isDisabled(),true);
  const pass=iframe.locator('#noVNC_password_input');
  await pass.or(iframe.locator('canvas:visible')).first().waitFor({timeout:85000});
  if(await pass.isVisible()){
   await pass.fill(process.env.SE_VNC_PASSWORD||'secret');await iframe.locator('#noVNC_credentials_button').click()
  }
  await page.waitForTimeout(2800);
  console.log('frame text',(await iframe.locator('body').innerText()).slice(0,230),await iframe.locator('canvas').count());
  await page.locator('#studio').screenshot({path:'node_modules/studio-start.png'});
  await iframe.locator('canvas:visible').first().waitFor({timeout:7000});
  await page.click('#stReady');
  await page.waitForSelector('#stJob');
  const toastId=await page.evaluate(()=>db.jobs.find(j=>j.company==='Toast'&&j.title.includes('Tax Operations'))?.id||db.jobs.find(j=>j.company==='Toast').id);
  await page.selectOption('#stJob',toastId);
  await page.click('#stPrepare');await page.waitForSelector('#stScan');
  await page.waitForTimeout(3800);
  await page.click('#stScan');
  await page.waitForFunction(()=>!document.querySelector('#studio').classList.contains('stBusy'));
  console.log('Plan',await page.innerText('#stStatus'));
  assert.equal(await page.locator('#stReview').isVisible(),true);
  await page.locator('#studio').screenshot({path:'node_modules/studio-test.png'});
  await page.click('#stView');
  await page.waitForSelector('#pdfViewer canvas');
  await page.click('#pdfViewer button');
  await page.click('[data-step=easy]');
  assert.equal(await page.isVisible('#stManual'),true);
  assert.equal(await page.isVisible('#stControls'),false);
  await page.click('#stAdd summary');
  await page.fill('#stURL','https://www.linkedin.com/jobs/view/1000000001/');
  await page.fill('#stRoleName','Audit Assistant');
  await page.fill('#stCompany','Sample company');
  await page.fill('#stCity','Kochi');
  await page.fill('#stJD','Test vacancy. Excel experience.');
  await page.click('#stAddJob');
  assert.match(await page.locator('#stLink a').getAttribute('href'),/1000000001/);
  await page.click('#stPrepare');
  await page.waitForSelector('#stEasy');
  assert.match(await page.getAttribute('#stDownload','download'),/Sample company/);
  assert.match(await page.locator('#stLink a').getAttribute('href'),/linkedin.com\/jobs/);
  await page.click('[data-step=note]');
  await page.fill('#stPerson','Sample Person');await page.click('#stDraft');
  assert.match(await page.inputValue('#stText'),/Hi Sample/);
  assert.equal(await page.evaluate(()=>Object.keys(db.records).length),0);
  const stop=page.waitForResponse(r=>r.url()===site+endpoint&&r.request().postDataJSON().op==='stop');
  await page.click('#stStop');assert.ok((await stop).ok());
  assert.deepEqual(errors,[]);
  console.log('PASS desktop, manual setup, live inspection, PDF, Easy Apply handoff, connection draft, no submission, session cleanup')
 }finally{
  console.log(errors,(await page.locator('#stStatus').allInnerTexts()).join(' '));
  if(await page.locator('#stStop').isVisible()){await page.click('#stStop');await page.waitForTimeout(1100)}
  await browser.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1})
