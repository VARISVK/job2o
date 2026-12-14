const test=require('node:test'),assert=require('node:assert/strict');
const {applicationRoute,recordReply}=require('../../web/application');
const {due}=require('../../web/network');
const {splitWorkspace,assembleWorkspace}=require('../../web/workspace');
const {sample}=require('../../web/domain');
test('route by instructions, not footer address',()=>{
 assert.equal(applicationRoute({description:'Send your CV to jobs@example.org.'}).email,'jobs@example.org');
 assert.equal(applicationRoute({description:'Apply by email to hr@example.org'}).method,'Email');
 assert.equal(applicationRoute({description:'For accessibility: help@example.org'}).method,'Review');
 assert.equal(applicationRoute({url:'https://in.linkedin.com/jobs/view/123'}).method,'LinkedIn');
 assert.equal(applicationRoute({url:'https://company.example/jobs'}).method,'Website');
 assert.equal(applicationRoute({url:'javascript:alert(1)'}).method,'Review');
});
test('reply pauses follow-up and survives storage',()=>{
 const data=sample(),c={name:'Test',job:'demo0',id:'test1',kind:'Recruiter',status:'Referral requested',history:[],updated:0};
 data.contacts=[c];
 assert.ok(due(c,180000000));recordReply(c,'Thank you',1);assert.ok(!due(c,180000000));
 data.records.demo0={status:'Applied',history:[{status:'Applied',method:'Gmail',receipt:'test',date:'today'}]};
 assert.equal(require('../../web/targets').nextReferral(data.records.demo0,[{...c,status:'Connected'}],'demo0'),'Review response');
 const stored=assembleWorkspace(splitWorkspace(data,1));
 assert.equal(stored.contacts[0].history[0].response,'Thank you');
 assert.equal(stored.records.demo0.history[0].receipt,'test')
})
