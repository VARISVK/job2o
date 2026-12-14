'use strict';
// Run with the local dashboard on port 4174. All employer requests stay in an offline WebKit context.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
process.env.PLAYWRIGHT_BROWSERS_PATH=require('node:path').join(__dirname,'node_modules','.ledger-browsers');
const {chromium,webkit}=require('playwright-core');
const url='https://careers.toasttab.com/jobs?gh_jid=123';
if(process.argv[2]==='worker'){
 const launch=webkit.launch.bind(webkit);
 webkit.launch=async options=>{
  const browser=await launch(options);
  const create=browser.newContext.bind(browser);
  browser.newContext=async options=>{
   const context=await create({...options,offline:true});
   const newPage=context.newPage.bind(context);
   context.newPage=async()=>{
    const page=await newPage();
    await page.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:`
      <div class="modal-content">We use cookies. <button id="consent_agree" type="button" data-action="init--explicit-consent-modal#acceptCookies"
       onclick="this.parentNode.remove();setTimeout(()=>document.querySelector('main').innerHTML=document.querySelector('template').innerHTML,600)">I Accept</button></div>
      <a href="#applynow">Apply now</a><main></main>
      <template><div id="applynow" style="margin-top:900px">Apply now</div>
       <form><input placeholder="Legal First Name"><input placeholder="Legal Last Name"><input type=email>
       <label>Phone<input type=tel></label><input placeholder="City, State"><label>Resume<input type=file></label><label>Cover letter<input type=file required accept=".pdf"></label></form></template>`}):r.abort());
    return page
   };
   return context
  };
  return browser
 };
 require('./embedded.cjs')
}else (async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const entry of ['#runStart','#cvComputer','#browseJob','preview']){
   const page=await browser.newPage();
   page.setDefaultTimeout(22000);
   let worker,started,dialogs=0,state={mode:'starting',history:[]};
   const errors=[];
   page.on('dialog',d=>{dialogs++;return d.accept()});
   page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.route('**/*',async r=>{
     const u=new URL(r.request().url());
     if(u.origin!=='http://127.0.0.1:4174')return r.abort();
     if(u.pathname==='/leads')return r.fulfill({json:{}});
     if(u.pathname==='/tailor')return r.fulfill({json:{skills:[0],certifications:[]}});
     if(u.pathname!=='/computer')return r.request().method()==='GET'?r.continue():r.abort();
     const msg=r.request().postDataJSON();
     if(msg.action==='start'){
      started=msg;
      if(entry!=='preview'){
       worker=spawn(process.execPath,[__filename,'worker'],{stdio:['pipe','pipe','inherit']});
       createInterface({input:worker.stdout}).on('line',line=>{
        const ev=JSON.parse(line);
        if(ev.note)state.history.push(ev.note);
        Object.assign(state,ev)
       });
       worker.stdin.write(JSON.stringify(msg)+'\n')
      }
     }else if(msg.action==='interact')errors.push('Unexpected manual input');
     return r.fulfill({json:state})
    });
    await page.goto('http://127.0.0.1:4174/');
    await page.evaluate(url=>{
     db=sample();db.demo=false;
     db.jobs=[{...db.jobs[0],url,demo:false,company:'Fixture'}];
     Object.assign(db.profile,{name:'Test Candidate',phone:'9000000000',skills:['Excel'],confirmedSections:true});
     save()
    },url);
    if(entry==='#cvComputer'){
     await page.click('.detail [data-action=cv]');
     await page.click('#modal [data-action=makepdf]')
    }
    if(entry==='preview')await page.uncheck('#runAutoFill');
    await page.click(entry==='preview'?'#browseJob':entry);
    if(entry==='preview'){
     await page.waitForTimeout(800);
     assert.equal(started?.autofill,false);
     assert.equal(started?.letterPdf,undefined)
    }else{
     await page.waitForFunction(()=>document.querySelector('#activity')?.textContent.includes('PDF attached'));
     assert.equal(started.autofill,true);
     assert.equal(dialogs,1);
     assert.match(state.note,/5 fields filled · PDF attached · Cover letter attached/);
     assert.equal(await page.locator('[data-op=attach],[data-op=fill]').count(),0);
     assert.notEqual(started.letterPdf,started.pdf);
     assert.equal(Buffer.from(started.letterPdf,'base64').subarray(0,5).toString(),'%PDF-');
     await page.click('#viewCoverLetter');
     await page.waitForFunction(()=>document.querySelector('#pdfViewer canvas')?.textContent.replace(/\s+/g,' ').includes('Dear Hiring Team'));
     assert.match(await page.locator('#pdfViewer canvas').first().textContent(),/Fixture/);
     await page.click('#pdfViewer button');
     assert.equal(await page.evaluate(()=>Object.keys(db.records).length),0)
    }
    assert.deepEqual(errors,[]);
    console.log(entry,'passed',state.note||'preview only')
   }catch(err){console.error(entry,state.history,errors);throw err}
   finally{if(worker)worker.stdin.end('{"action":"stop"}\n');await page.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
