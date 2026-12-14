'use strict';
const assert=require('node:assert/strict');
process.env.PLAYWRIGHT_BROWSERS_PATH=require('node:path').join(__dirname,'node_modules','.ledger-browsers');
const {autofill,acceptToastCookies}=require('./webfill.cjs');
(async()=>{
 const browser=await require('playwright-core').webkit.launch();
 try{
  const page=await browser.newPage({viewport:{width:780,height:450}});
  const url='https://careers.toasttab.com/jobs?gh_jid=123';
  const question='How many years of experience do you have in US Payroll taxes?';
  const fixture=`<style>label{display:block;margin:120px 0}</style>
  <div class="modal-content" hidden style="position:fixed;top:0;background:white">We use cookies.
   <button type="button" id="consent_reject" onclick="window.wrong=true">I do not accept</button>
   <button type="button" id="consent_agree" data-action="init--explicit-consent-modal#acceptCookies"
    onclick="window.acceptedAt=scrollY;this.parentElement.remove()"><span>I accept</span></button>
  </div>
  <script>setTimeout(()=>document.querySelector('.modal-content').hidden=false,250)</script>
  <button type="button" onclick="window.wrong=true">I accept</button>
  <a href="#applynow">Apply now</a><div id="applynow" style="margin-top:600px"></div>
  <form><input placeholder="Search"></form>
  <form onsubmit="window.submitted=true;return false">
  <label>Legal First Name<input></label><label>Legal Last Name<input></label>
  <label>Email<input type=email value="existing@example.org"></label>
  <label>Phone (required)<input type=tel></label>
  <label>Location (required)<input placeholder="City, State"></label>
  <label>Resume (required)<input type=file></label>
  <label>Cover Letter<input type=file></label>
  <label>How many years of experience do you have overall? (required)<input></label>
  <label>${question}<input></label>
  <label>Please share your LinkedIn Profile link here.<input></label>
  <label>Consent<input type=checkbox></label><button>Submit</button></form>`;
  await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:fixture}));
  await page.goto(url);
  await page.evaluate(()=>{window.applied=0;document.querySelector('a[href="#applynow"]').addEventListener('click',()=>window.applied++)});
  const job={url,letterPdf:Buffer.from('%PDF-letter').toString('base64'),letterText:'Dear Hiring Team,\n\nTest',ai:true,city:'Chennai',email:'new@example.org',facts:{first_name:'Test',last_name:'Candidate',phone:'9000000000',years:'0',linkedin:'https://www.linkedin.com/in/test'},pdf:Buffer.from('%PDF-test').toString('base64')};
  let missing;
  const opts={stopped:()=>false,report:console.log,plan:()=>assert.fail('Do not wait for a model to fill known details'),questions:q=>{missing=q}};
  await autofill(page,job,opts);
  assert.equal(await page.evaluate(()=>window.acceptedAt),0);
  assert.equal(await page.evaluate(()=>window.applied),1);
  assert.equal(await page.evaluate(()=>!!window.wrong),false);
  assert.deepEqual(missing,[question]);
  const values=()=>page.locator('input').evaluateAll(inputs=>inputs.map(i=>i.type==='file'?i.files[0]?.name:i.type==='checkbox'?i.checked:i.value));
  assert.deepEqual(await values(),['','Test','Candidate','existing@example.org','9000000000','Chennai','CV.pdf',undefined,'0','',job.facts.linkedin,false]);
  assert.ok(await page.evaluate(()=>scrollY>0));
  job.answers=[{label:question,value:'0'}];
  await autofill(page,job,opts);
  assert.equal((await values())[9],'0');
  assert.deepEqual(missing,[]);
  assert.equal(await page.evaluate(()=>!!window.submitted),false);
  await page.goto('https://stripe.com/jobs');
  await page.waitForSelector('#consent_agree');
  await acceptToastCookies(page,console.log,()=>false);
  assert.ok(await page.locator('#consent_agree').isVisible());
  job.url=page.url();
  const load=async content=>page.setContent('<form>'+content+'</form>');
  await load('<label>Resume<input type=file></label><label>Cover Letter *<input type=file></label>');
  await autofill(page,job,opts);
  assert.deepEqual(await values(),['CV.pdf','Cover-letter.pdf']);
  assert.deepEqual(await page.locator('input').evaluateAll(els=>Promise.all(els.map(e=>e.files[0].text()))),['%PDF-test','%PDF-letter']);
  await load('<span id="cl">Cover letter</span><textarea aria-labelledby="cl" aria-required="true"></textarea>');
  await autofill(page,job,opts);
  assert.equal(await page.inputValue('textarea'),job.letterText);
  await load('<label>Cover letter (required)<textarea maxlength="5"></textarea></label>');
  await autofill(page,job,opts);
  assert.equal(await page.inputValue('textarea'),'');
  await load('<label>Cover Letter<input type=file required accept=".docx"></label>');
  await autofill(page,job,opts);
  assert.deepEqual(await values(),[undefined]);
  await load('<label>Resume or cover letter<input type=file required></label><label>Cover letter (not required)<textarea></textarea></label>');
  assert.deepEqual(await require('./webfill.cjs').scan(page),[]);
  console.log('Offline WebKit test passed')
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
