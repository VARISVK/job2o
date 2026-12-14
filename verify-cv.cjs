const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const errors=[];
 try{
  const p=await b.newPage({viewport:{width:1520,height:980}});
  p.setDefaultTimeout(9000);
  p.on('pageerror',err=>errors.push(err.message));
  p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='http://127.0.0.1:4174')return r.abort();
   if(u.pathname==='/tailor'){
    const data=r.request().postDataJSON();
    assert.equal(data.experience,undefined);
    return r.fulfill({json:{skills:[0,9],certifications:[0,-1],experience:'Fake internship',summary:'Invented summary'}})
   }
   if(u.pathname==='/computer')return r.fulfill({json:{mode:'error',note:'Chrome closed before the page loaded.'}});
   if(u.pathname==='/leads')return r.fulfill({json:{}});
   return r.request().method()==='GET'?r.continue():r.abort()
  });
  await p.goto('http://127.0.0.1:4174/');
  await p.click('[data-action=profile]');
  await p.setInputFiles('#txt',{name:'CV.txt',mimeType:'text/plain',buffer:Buffer.from('Test Candidate\ntest@example.org\nExperience\nReconciled cash receipts.\nCertifications\nExcel Certificate\nSkills\nExcel')});
  await p.waitForFunction(()=>document.querySelector('[name=certifications]').value==='Excel Certificate');
  assert.equal(await p.inputValue('[name=experience]'),'Reconciled cash receipts.');
  await p.fill('[name=city]','Mumbai');
  await p.check('[name=skills][value=Excel]');
  await p.check('input[type=checkbox][required]');
  await p.click('#modal button.primary');
  await p.evaluate(()=>{
   db.jobs=[{...sample().jobs[0],company:'Example',url:'https://stripe.com/jobs/test',demo:false}];
   save()
  });
  await p.click('#confirmFacts');
  assert.equal(await p.inputValue('[name=certifications]'),'Excel Certificate');
  assert.ok(await p.isChecked('[name=skills][value=Excel]'));
  await p.click('#modal [data-action=close]');
  await p.click('#runStart');
  await p.waitForSelector('#reconnect a');
  console.log('Fallback',await p.locator('#reconnect').innerText());
  assert.equal(await p.locator('#screen').isVisible(),false);
  assert.equal(await p.getAttribute('#reconnect a','href'),'https://stripe.com/jobs/test');
  async function preview(selector){
   await p.click(selector);
   await p.waitForFunction(()=>document.querySelector('#pdfViewer canvas')?.textContent?.includes('Excel'));
   const value=(await p.locator('#pdfViewer canvas').first().textContent()).replace(/\s+/g,'');
   for(const fact of ['ExcelCertificate','Reconciledcashreceipts.','TestCandidate'])assert.ok(value.includes(fact),value);
   for(const fact of ['Fakeinternship','Inventedsummary','Auditintern','IFRS'])assert.ok(!value.includes(fact),value);
   console.log(selector, 'render verified',await p.locator('#pdfViewer canvas').first().boundingBox());
   await p.click('#pdfViewer button');
   await p.waitForSelector('#pdfViewer',{state:'detached'})
  }
  await preview('#viewMyCV');
  await p.click('#exitRun');
  await p.click('[data-action=cv]');
  await p.click('[data-action=tailor]');
  await preview('#cvPreviewFile');
  await p.click('#modal [data-action=close]');
  assert.deepEqual(errors,[]);
  console.log('Passed both PDF viewers')
 }finally{console.log(errors);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
