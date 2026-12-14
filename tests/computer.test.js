const test=require('node:test'),assert=require('node:assert/strict');
const {allowed}=require('../computer.cjs');
test('live worker restricts destinations',()=>{
 for(const url of ['https://www.linkedin.com/jobs','https://stripe.com.example.org','http://stripe.com','https://stripe.com:444','https://user@stripe.com','file:///tmp/form','http://127.0.0.1:4174'])assert.equal(allowed(url),false);
 for(const host of ['job-boards.greenhouse.io','boards.greenhouse.io','stripe.com','careers.toasttab.com'])assert.equal(allowed('https://'+host+'/jobs'),true)
});
