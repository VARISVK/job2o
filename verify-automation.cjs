const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await b.newPage({viewport:{width:1440,height:950}});
 p.on('pageerror',e=>console.log('ERROR',e.message));
 await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4174/')?r.continue():r.abort());
 await p.goto('http://127.0.0.1:4174/');
 await p.evaluate(()=>{db.demo=false;db.jobs=[];db.records={};save()});
 await p.waitForSelector('#runStart');
 const first=await p.locator('.listing').first().getAttribute('data-id');
 console.log(await p.locator('#runBar').innerText());
 await p.selectOption('#runEngine','free');
 await p.selectOption('#runMode','practice');
 await p.click('#runStart');
 assert.equal(await p.evaluate(()=>selected),first);
 await p.waitForTimeout(2500);
 console.log(await p.locator('#runPane').innerText());
 await p.waitForFunction(()=>document.querySelector('#activity')?.innerText.includes('Nothing submitted'),null,{timeout:15000});
 console.log(await p.locator('#activity').innerText());
 assert.equal(await p.locator('#runPct').innerText(),'100%');
 assert.equal(await p.evaluate(()=>Object.keys(db.records).length),0);
 await p.click('#exitRun');
 await p.waitForSelector('#runStart');
 console.log('Restored list',await p.locator('.listing').count())
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
