// Use the local CLI installation and the Windows user's normal Firebase session.
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const project='ledgerpath-9d4f4';
process.chdir(__dirname);
const run=(args,params={})=>execFileSync(process.execPath,args,{encoding:'utf8',stdio:'inherit',...params});
function cli(...args){
 console.log('Firebase:',args[0]);
 let raw;
 try{
   raw=run(['node_modules/firebase-tools/lib/bin/firebase.js',...args,'--project',project,'--non-interactive','--json'],{stdio:['ignore','pipe','inherit']});
 }catch(e){
   let message;
   try{message=JSON.parse(e.stdout).error}catch{}
   throw Error(message || args[0]+' failed. Check Firebase CLI permissions and connectivity.');
 }
 return JSON.parse(raw).result;
}
async function deploy(){
 if(JSON.parse(fs.readFileSync('.firebaserc')).projects.default!==project)throw Error('Unexpected project');
 run(['build.js']);run(['host.js']);
 if(!fs.readFileSync('public/bundle.js','utf8').startsWith('const CLOUD=true, EMULATE=false;')) throw Error('Invalid build');
 const apps=cli('apps:list','WEB');
 if(apps.length>1)throw Error('Multiple web apps found. Select one before continuing.');
 if(!apps.length)cli('apps:create','WEB','LedgerPath');
 const databases=cli('firestore:databases:list');
 if(!databases.length)cli('firestore:databases:create','(default)','--location','asia-south1');
 else if(databases.length!==1||!databases[0].name.endsWith('/(default)')||databases[0].type!=='FIRESTORE_NATIVE')throw Error('Unexpected database configuration');
 const {sites}=cli('hosting:sites:list');
 if(!sites.length)cli('hosting:sites:create',project);
 else if(sites.length!==1||!sites[0].name.endsWith('/'+project))throw Error('Unexpected Hosting configuration');
 cli('deploy','--only','firestore:rules');
 cli('deploy','--only','hosting');
 const origin='https://'+project+'.web.app';
 const config=await (await fetch(origin+'/__/firebase/init.json')).json();
 const page=await fetch(origin+'/bundle.js');
 if(config.projectId!==project||!page.ok||!(await page.text()).startsWith('const CLOUD=true, EMULATE=false;'))throw Error('Hosting verification failed. Check the Firebase console.');
 console.log('Verified Hosting at '+origin);
}
deploy().catch(e=>{console.error(e.message);process.exitCode=1});
