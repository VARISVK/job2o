const fs=require('fs');
let code=fs.readFileSync('embedded.cjs','utf8');
code=code.replace('const res=await page.goto',`
 page.on('requestfailed',r=>console.log('fail',r.resourceType(),new URL(r.url()).host,r.failure()?.errorText.slice(0,70)));
 page.on('response',r=>{if(r.request().resourceType()==='document')console.log('doc',r.url(),r.status())});
 page.on('pageerror',e=>console.log('error',e.message.slice(0,100)));
 const res=await page.goto`).replace(' frames()\n}',`
 console.log('body', (await res.body()).length,'url',page.url(),await page.title());
 for(let i=0;i<3;i++){
 await delay(1200);
 console.log(await page.evaluate(()=>[document.documentElement.outerHTML.slice(0,110),document.title,document.body.innerText.slice(0,55),document.body.scrollHeight,scrollY]));
 await page.mouse.move(610,410);await page.mouse.wheel(0,590).catch(e=>console.log(e.message));
 }
 await stop()
}`).split('const input=readline')[0];
code+="open({url:'https://careers.toasttab.com/jobs?gh_jid=8348999'}).catch(e=>{console.error(e);process.exit(1)})";
if(process.argv[2]==='noroute')code=code.replace("await context.route","if(false)await context.route");
eval(code)
