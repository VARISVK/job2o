const {chromium}=require('playwright-core');
const {randomUUID}=require('node:crypto');
const readline=require('node:readline');
const hosts=['boards.greenhouse.io','job-boards.greenhouse.io','stripe.com','careers.toasttab.com'];
function allowed(url){
 try{
  const u=new URL(url);
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&hosts.includes(u.hostname)
 }catch{return false}
}
const practiceForm='<!doctype html><meta charset="utf-8"><style>body{font:16px Arial;color:#152a41;background:#f4f8fb}main{margin:28px auto;padding:26px 42px;max-width:655px;background:white;border-radius:14px}small{color:#087eb9;font-weight:bold;letter-spacing:2px}h1{margin:14px 0 6px}label{display:block;margin-top:19px}input{display:block;border:1px solid #bccddd;border-radius:6px;width:100%;padding:10px;margin-top:5px;font:inherit;box-sizing:border-box}input:focus{outline:2px solid #0a93d3}</style><main><small>LOCAL PRACTICE FORM</small><h1></h1><div></div><label>Full name<input id="full_name"></label><label>Email<input type="email"></label><label>City<input id="city"></label><label>Resume (PDF)<input type="file" accept=".pdf" id="resume"></label><p>This form stays on this computer. No submission.</p></main>';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function worker(){
 let browser,page,mode='starting',paused=false,stop=false,approved=false,started=false;
 const emit=data=>process.stdout.write(JSON.stringify(data)+'\n');
 function state(next,note){
  if((mode==='manual'&&next!=='manual')||(paused&&next==='running'))return;
  mode=next;emit({mode,note})}
 async function finish(){
  if(stop)return;
  stop=true;
  setTimeout(()=>process.exit(),3000).unref();
  await browser?.close().catch(()=>{});
  process.exit()
 }
 const input=readline.createInterface({input:process.stdin});
 input.on('close',finish);
 input.on('line',line=>{
  const data=JSON.parse(line);
  if(data.action==='stop')return finish();
  if(data.action==='start'&&!started){
   started=true;
   run(data).catch(async()=>{if(!stop&&mode!=='manual'){state('error','Could not continue. Check Chrome or open the listing manually.');await finish()}});
  }
  if(data.action==='pause'&&mode==='running'){paused=true;state('paused','Paused')}
  if(data.action==='resume'&&mode==='paused'){paused=false;state('running','Resuming')}
  if(data.action==='attach'&&mode==='approval'){approved=true;state('running','Attaching approved CV')}
  if(data.action==='take'&&page&&!stop){
   state('manual','Control transferred to the Chrome window. Live preview stopped.');
   page.bringToFront().catch(()=>{})
  }
 });
 async function gate(){
  while(paused&&!stop&&mode!=='manual')await sleep(80);
  if(stop||mode==='manual')throw Error();
 }
 async function frames(){
  while(!stop&&mode!=='manual'){
   try{
    const image=await page.screenshot({type:'jpeg',quality:76,timeout:2500});
    if(!stop&&mode!=='manual')emit({frame:image.toString('base64')})
   }catch{}
   await sleep(230)
  }
 }
 async function point(field){
  await gate();
  await field.scrollIntoViewIfNeeded();
  const box=await field.boundingBox();
  if(!box)return;
  await gate();
  await page.mouse.move(box.x+Math.min(55,box.width/2),box.y+box.height/2,{steps:16});
  await sleep(370);
  await gate()
 }
 async function run(data){
  const practice=data.practice===true;
  const tutorial=practice&&data.testSubmit===true;
  if(!practice&&!allowed(data.url))throw Error();
  if(tutorial)setTimeout(finish,180000).unref();
  const pdf=data.pdf?Buffer.from(data.pdf,'base64'):null;
  if(pdf&&(pdf.length>5000000||pdf.subarray(0,5).toString()!=='%PDF-'))throw Error();
  browser=await chromium.launch({
   channel:'chrome',headless:tutorial,chromiumSandbox:!practice,timeout:12000,
   args:['--window-size=1320,900']
  });
  browser.on('disconnected',()=>{
   if(!page&&!stop&&mode!=='error')state('error','Chrome closed before the page loaded. No form data was entered.');
   finish()
  });
  const context=await browser.newContext({viewport:{width:1280,height:780},acceptDownloads:false,serviceWorkers:'block'});
  page=await context.newPage();
  page.setDefaultTimeout(3000);
  page.on('close',finish);
  await context.route('**/*',route=>{
   const req=route.request();
   if(practice|| (req.isNavigationRequest()&&!allowed(req.url())))return route.abort();
   return route.continue()
  });
  let surface=page;
  if(practice){
   await context.setOffline(true);
   if(tutorial){
    await page.route('https://practice.invalid/',route=>route.fulfill({contentType:'text/html',body:'<style>body{margin:0}iframe{width:100vw;height:100vh;border:0;display:block}</style><iframe title="Isolated local application" sandbox="allow-forms allow-scripts"></iframe>'}));
    await page.goto('https://practice.invalid/');
    await page.locator('iframe').evaluate((el,html)=>{el.srcdoc=html},practiceForm);
    await page.frameLocator('iframe').locator('main').waitFor({timeout:5000});
    surface=page.frames()[1];
    if(await surface.evaluate(()=>self.origin)!=='null')throw Error('Test frame must be isolated')
   }else await page.setContent(practiceForm);
   if(tutorial){
    await page.exposeFunction('receiveLocal',entry=>{
     if(!pdf||entry.pdf!==data.pdf||entry.name!==data.name||entry.email!==data.email||entry.city!==data.city)throw Error('Form verification failed');
     return 'TEST-'+randomUUID().slice(0,8).toUpperCase()
    });
    await surface.evaluate(()=>{
     const form=document.createElement('form'),main=document.querySelector('main');
     main.querySelector('small').textContent='LOCAL APPLICATION TEST · NO EMPLOYER DELIVERY';
     const submit=document.createElement('button');
     submit.id='submitTest';submit.textContent='Submit test application';
     submit.style.cssText='background:#087eb9;color:white;border:0;border-radius:7px;padding:12px 18px;font:600 16px Arial;cursor:pointer';
     main.querySelector('p').remove();
     form.append(...main.querySelectorAll('label'),submit);
     main.append(form);
     form.onsubmit=async event=>{
      event.preventDefault();submit.disabled=true;
      const read=new FileReader();
      read.onload=async()=>{
       const receipt=await window.receiveLocal({
        name:form.querySelector('#full_name').value,email:form.querySelector('[type=email]').value,
        city:form.querySelector('#city').value,pdf:read.result.split(',')[1]
       });
       form.innerHTML='<h2 style="color:#107350">Test application received</h2><p>PDF verified locally. No information was sent to the employer.</p><strong id="receipt"></strong>';
       form.querySelector('#receipt').textContent=receipt
      };
      read.readAsDataURL(form.querySelector('#resume').files[0])
     }
    })
   }
   await surface.evaluate(([title,company])=>{
    document.querySelector('h1').textContent=title;
    document.querySelector('main div').textContent=company
   },[data.title,data.company])
  }else{
   await page.goto(data.url,{waitUntil:'domcontentloaded',timeout:25000});
   if(!allowed(page.url()))throw Error()
  }
  await gate();
  await surface.evaluate(()=>{
   const marker=document.createElement('div');
   marker.style.cssText='position:fixed;z-index:2147483647;width:19px;height:24px;background:#007ec1;clip-path:polygon(0 0,100% 65%,56% 65%,78% 96%,59% 100%,38% 70%,0 100%);pointer-events:none;left:0;top:0';
   document.body.append(marker);
   document.addEventListener('mousemove',e=>{marker.style.left=e.clientX+'px';marker.style.top=e.clientY+'px'},true)
  });
  state('running','Reading application fields');
  frames();
  await sleep(900);
  let count=0;
  const fields=[
   ['Full name','input#full_name,input[name="full_name"],input[autocomplete="name"]',data.name],
   ['Email','input[type="email"],input#email',data.email],
   ['City','input#city,input[name="city"]',data.city]
  ];
  for(const [label,selector,value] of fields){
   await gate();
   if(!value)continue;
   const field=surface.locator(selector).filter({visible:true});
   if(await field.count()!==1||!await field.isEditable()||await field.inputValue())continue;
   if(!['text','email'].includes(await field.evaluate(el=>el.type)))continue;
   await gate();
   state('running','Filling '+label.toLowerCase());
   await point(field);
   await field.fill(value);
   count++;
   await sleep(760)
  }
  await gate();
  const target=page.url();
  const upload=surface.locator('input[type=file]').filter({visible:true});
  let attached=false;
  if(pdf&&await upload.count()===1&&await upload.evaluate(el=>!el.files.length&&/resume|curriculum vitae|\bcv\b/i.test([el.name,el.id,el.labels?.[0]?.textContent].join(' ')))){
   await point(upload);
   if(!practice){
    state('approval','Attach this PDF? The employer may receive it immediately.');
    while(!approved){await gate();await sleep(120)}
   }
   await gate();
   if(!practice&&page.url()!==target)throw Error();
   state('running','Attaching CV.pdf');
   await upload.setInputFiles({name:'CV.pdf',mimeType:'application/pdf',buffer:pdf});
   attached=true;await sleep(850)
  }
  await gate();
  if(tutorial){
   if(count!==3||!attached)throw Error('Incomplete test form');
   const submit=surface.locator('#submitTest');
   state('running','Submitting to the local test form');
   await point(submit);await submit.click();
   const receipt=await surface.locator('#receipt').innerText();
   await gate();
   state('tested',receipt);
   return
  }
  state('review',count+' fields filled · '+(attached?'PDF attached':'No PDF attached')+' · '+(practice?'Practice only':'Review in Chrome')+' · Nothing submitted')
 }
}
if(require.main===module)worker();
module.exports={allowed};

