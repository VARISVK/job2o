'use strict';
// One ephemeral browser per session. Messages from the UI are limited to the actions below.
const path=require('node:path');
process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(__dirname,'node_modules','.ledger-browsers');
const {webkit}=require('playwright-core');
const {allowed}=require('./computer.cjs');
const readline=require('node:readline');
const width=1280,height=820;
let browser,page,job,frameTimer,lastFrame='',stopping=false,queue=Promise.resolve();
const emit=event=>{if(!stopping)process.stdout.write(JSON.stringify(event)+'\n')};
const report=note=>emit({mode:'browsing',note});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function stop(){
 if(stopping)return;
 stopping=true;clearTimeout(frameTimer);
 setTimeout(()=>process.exit(),2500).unref();
 await browser?.close().catch(()=>{});
 process.exit()
}
async function frames(){
 if(stopping)return;
 try{
  const url=page.url();
  if(allowed(url)){
   const info=await page.evaluate(()=>({title:document.title.slice(0,140),scrollY:window.scrollY,ready:!!document.body?.innerText.trim()}));
   if(info.ready&&url===page.url()){
    const shot=await page.screenshot({type:'jpeg',quality:82,timeout:3500});
    const frame=shot.toString('base64');
    if(frame!==lastFrame&&url===page.url()){
     emit({frame,address:url,...info,width,height});
     lastFrame=frame
    }
   }
  }
 }catch{}
 if(!stopping)frameTimer=setTimeout(frames,190)
}
async function open(data){
 if(!allowed(data.url))throw Error('address');
 job=data;
 emit({mode:'starting',note:'Opening '+new URL(data.url).hostname});
 browser=await webkit.launch({headless:true,timeout:16000});
 browser.on('disconnected',()=>{if(!stopping){emit({mode:'error',note:'Browser closed. Retry the live page.'});stop()}});
 const context=await browser.newContext({viewport:{width,height},acceptDownloads:false,serviceWorkers:'block',permissions:[]});
 page=await context.newPage();
 page.setDefaultTimeout(4000);
 page.setDefaultNavigationTimeout(25000);
 await context.route('**/*',route=>{
  const req=route.request();
  let url;
  try{url=new URL(req.url())}catch{return route.abort()}
  if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||
    /(?:^|\.)localhost$|\.local$|\.internal$|\.\d+$/.test(url.hostname))return route.abort();
  if(req.isNavigationRequest()&&!allowed(url.href))return route.abort();
  return route.continue()
 });
 page.on('popup',async tab=>{
  const url=tab.url();await tab.close().catch(()=>{});
  if(allowed(url))page.goto(url,{waitUntil:'domcontentloaded'}).catch(()=>report('Use the original listing for this link.'));
  else report('This link opens outside the supported job sites. Use the original listing.')
 });
 page.on('dialog',dialog=>dialog.dismiss().catch(()=>{}));
 page.on('filechooser',()=>report('Automatic uploads run on supported application fields. Check the upload status below.'));
 page.on('framenavigated',frame=>{
  if(frame===page.mainFrame())lastFrame=''
 });
 const res=await page.goto(data.url,{waitUntil:'domcontentloaded'});
 if(!allowed(page.url()))throw Error('redirect');
 if(res?.status()===202)emit({mode:'starting',note:'Waiting for the employer site to finish loading…'});
 await page.waitForFunction(()=>document.body?.innerText.trim(),undefined,{timeout:30000});
 if(!allowed(page.url()))throw Error('redirect');
 report(res&&res.status()>=400?'Site returned HTTP '+res.status():'Live page · Click, scroll or type directly in the browser.');
 frames();
 if(data.autofill!==true&&new URL(data.url).hostname==='careers.toasttab.com'){
  await acceptToastCookies(page,report,()=>stopping);
 }
 if(data.autofill===true)await fill().catch(()=>report('Unable to finish. Review the form and restart the run.'))
}
const {autofill,acceptToastCookies}=require('./webfill.cjs');
async function fill(){
 return autofill(page,job,{
  report,stopped:()=>stopping,
  questions:questions=>emit({questions})
 })
}
async function action(event){
 if(!page||stopping||!allowed(page.url()))return;
 const {op,x,y,key}=event;
 if(event.address!==page.url())return;
 if(['click','wheel'].includes(op)){
  if(![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return;
  const px=Math.min(width-1,x*width),py=Math.min(height-1,y*height);
  await page.mouse.move(px,py);
  if(op==='click')await page.mouse.click(px,py);
  else if(Number.isFinite(event.dy))await page.mouse.wheel(0,Math.max(-1800,Math.min(1800,event.dy)))
 }else if(op==='type'&&typeof event.text==='string'&&event.text.length<=2000){
  await page.keyboard.insertText(event.text)
 }else if(op==='key'&&['Enter','Backspace','Delete','Tab','Shift+Tab','Escape','ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','PageDown','PageUp','Control+a'].includes(key)){
  await page.keyboard.press(key)
 }else if(op==='answers'&&job.autofill===true&&Array.isArray(event.answers)){
  job.answers=event.answers;
  await fill()
 }else if(['back','forward','reload'].includes(op)){
  const fn={back:'goBack',forward:'goForward',reload:'reload'}[op];
  await page[fn]({waitUntil:'domcontentloaded'});
  report('Live page · '+new URL(page.url()).hostname)
 }
}
const input=readline.createInterface({input:process.stdin});
input.on('close',stop);
input.on('line',line=>{
 let data;
 try{data=JSON.parse(line)}catch{return}
 if(data.action==='stop')return stop();
 if(data.action==='start'&&!job){
  queue=open(data).catch(async()=>{
   if(!stopping)emit({mode:'error',note:'Unable to load the live site. Check the browser installation or open the original listing.'});
   await stop()
  })
 }else if(data.action==='interact'&&data.event){
  queue=queue.then(()=>action(data.event)).catch(()=>report('Could not complete that action. Check the current page.'))
 }
});
