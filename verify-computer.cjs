const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 const p=await b.newPage();await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:4174/')?r.continue():r.abort());
 p.on('pageerror',e=>console.log(e.message));
 p.setDefaultTimeout(15000);
 const click=s=>p.locator(s).first().click();
 const wait=async s=>{await p.waitForFunction(s);console.log(await p.locator('#activity').innerText())};
 try{
  await p.goto('http://127.0.0.1:4174/');
  await click('[data-action=examples]');
  await click('[data-action=cv]');
  await click('[data-action=makepdf]');
  await click('#cvComputer');
  await click('#practice');
  await wait(()=>!document.querySelector('#hold').hidden);
  await click('#hold');
  await wait(()=>document.querySelector('#hold').textContent==='Resume');
  await click('#hold');
  await wait(()=>document.querySelector('#activity').textContent.includes('Nothing submitted'));
  assert.match(await p.locator('#activity').innerText(),/3 fields filled · PDF attached/);
  assert.ok(await p.locator('#screen img').evaluate(e=>e.naturalWidth>500));
  assert.ok(await p.locator('#screen img').evaluate(e=>e.naturalWidth===1280));
  await click('#expandView');
  await p.waitForFunction(()=>document.fullscreenElement?.id==='screen');
  await p.evaluate(()=>document.exitFullscreen());
  console.log('Fullscreen verified');
  await click('#take');
  await wait(()=>document.querySelector('#activity').textContent.includes('Control transferred'));
  await click('#stopRun');
  await wait(()=>!document.querySelector('#launch').hidden);
  assert.equal(await p.evaluate(()=>Object.keys(db.records).length),0)
 }finally{if(await p.locator('#stopRun').isVisible())await click('#stopRun');console.log(await p.locator('body').innerText().then(x=>x.slice(-420)));await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

