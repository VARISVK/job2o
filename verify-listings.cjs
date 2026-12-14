const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{
 const p=await b.newPage();
 p.on('pageerror',e=>console.log(e.message));
 p.setDefaultTimeout(4500);
 await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4174/')?r.continue():r.abort());
 await p.goto('http://127.0.0.1:4174/');
 console.log(await p.locator('#account').innerText());
 await p.evaluate(()=>{db.demo=false;db.jobs=[];db.records={};save()});
 await p.locator('.listing').first().waitFor();
 const count=await p.locator('.listing').count();
 console.log('Openings',await p.locator('.stats b').first().innerText(),'cards',count,await p.locator('.listing').first().innerText());
 assert.equal(+await p.locator('.stats b').first().innerText(),count);
 await p.fill('#q','stripe');
 console.log('Stripe search',await p.locator('.listing').count());
 await p.click('[data-action=save]');
 await p.reload();
 await p.waitForFunction(n=>document.querySelectorAll('.listing').length===n,count);
 console.log('after reload',await p.locator('.listing').count(),await p.evaluate(()=>Object.keys(db.records).length));
 await p.click('[data-action=cv]');
 console.log(await p.locator('.cv h2').innerText())
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
