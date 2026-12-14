const fs=require('node:fs');
const read=f=>{
 const source=fs.readFileSync(__dirname+'/src/'+f,'utf8');
 if(!source.trim())throw Error('Refusing to build an empty asset: '+f);
 return source;
};
fs.writeFileSync(__dirname+'/LedgerPath.html',read('index.html').replace('/*CSS*/',()=>read('style.css')).replace('/*JS*/',()=>read('application.js')+'\n'+read('targets.js')+'\n'+read('domain.js').replace("name:'Sample Candidate'","name:'Abdul Varis VK'")+'\n'+read('network.js')+'\n'+read('tutorial.js')+'\n'+read('automation.js')+'\n'+read('studio.js')+'\n'+read('computer.js')+'\n'+read('app.js')));
const pdfScripts=['pdfmake.min.js','vfs_fonts.js'].map(file=>{
 const js=read('../node_modules/pdfmake/build/'+file).replace(/<\/script/gi,'<\\/script');
 return '<script>'+js+'</script>'
}).join('');
fs.writeFileSync(__dirname+'/LedgerPath.html',read('../LedgerPath.html').replace('</body>',()=>pdfScripts+'</body>'));
