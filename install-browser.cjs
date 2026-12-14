const path=require('node:path');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(__dirname,'node_modules','.ledger-browsers');
if(!fs.existsSync(require('playwright-core').webkit.executablePath())){
 const cli=path.join(__dirname,'node_modules','playwright-core','cli.js');
 const result=spawnSync(process.execPath,[cli,'install','webkit'],{stdio:'inherit'});
 process.exitCode=result.status??1
}
