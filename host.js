const fs=require('node:fs');

const read=name=>fs.readFileSync('src/'+name,'utf8');
const out=process.argv.includes('--emulate')?'preview':'public';
fs.mkdirSync(out,{recursive:true});
const html=read('index.html')
 .replace("script-src 'unsafe-inline'", "script-src 'self'; connect-src 'self' https://*.googleapis.com"+(process.argv.includes('--emulate')?" http://127.0.0.1:9099 http://127.0.0.1:8080":""))
 .replace('<header>', '<div class="wrap row between" id="session" hidden></div><header hidden>')
 .replace('<main class="wrap" id="main"></main>','<div class="wrap recovery" id="recovery" hidden></div><main class="wrap" id="main" tabindex="-1"></main>')
 .replace('<script>/*JS*/</script>','<script type="module" src="/bundle.js"></script>')
 .replace('/*CSS*/',()=>read('style.css')+' [hidden]{display:none!important}#session{padding:10px 0;flex-wrap:wrap}.auth{margin:10vh auto;max-width:440px}');
fs.writeFileSync(out+'/index.html',html);
const code=['application','targets','domain','network','app'].map(n=>read(n+'.js').replace(/^if\(typeof module.*$/gm,'')).join('\n')
 .replaceAll('Saved in this browser only','Private Firebase workspace')
 .replaceAll('Local preview','Firebase')
 .replaceAll('Delete this local profile','Reset your cloud profile')
 .replaceAll('Sample workspace · Fictional openings and profile','Sample data · Changes sync to your account');
for(const [path,file] of Object.entries({'pdfjs-dist/build/pdf.min.mjs':'reader.mjs','pdfjs-dist/build/pdf.worker.min.mjs':'reader.worker.mjs','fflate/esm/browser.js':'zip.mjs'})){
 fs.copyFileSync('node_modules/'+path,out+'/'+file);
}
const version=require('firebase/package.json').version;
const cloud=read('cloud.js');
const imports=[...cloud.matchAll(/^import .+$/gm)].map(m=>m[0]).join('\n');
const body=cloud.replace(/^import .+$/gm,'').trim();
const helper=read('workspace.js').replace(/^if\(typeof module.*$/gm,'');
let source=imports+'\n'+helper+'\n'+body+'\n'+code;
for(const name of ['app','auth','firestore']){
 const filename='firebase-'+name+'.js';
 const sdk=fs.readFileSync('node_modules/firebase/'+filename,'utf8')
   .replaceAll('https://www.gstatic.com/firebasejs/'+version+'/', './');
 fs.writeFileSync(out+'/'+filename,sdk);
 source=source.replaceAll("'firebase/"+name+"'","'./"+filename+"'");
}
fs.writeFileSync(out+'/bundle.js','const CLOUD=true, EMULATE='+process.argv.includes('--emulate')+';\n'+source);
