const test=require('node:test'),assert=require('node:assert/strict');
const {accepts,applied,nextReferral}=require('../../web/targets');
const {totals}=require('../../web/domain');
const {splitWorkspace,assembleWorkspace}=require('../../web/workspace');
const role={title:'Audit Associate',city:'Bengaluru, Karnataka'};
test('roles and cities independently support all',()=>{
 assert.ok(accepts({},role));assert.ok(accepts({cities:'Mumbai, Bangalore'},role));
 assert.ok(accepts({roles:'Tax, Audit'},role));assert.ok(!accepts({roles:'Tax'},role));
 assert.ok(!accepts({cities:'Mumbai',roles:'Audit'},role));
});
test('preferences persist',()=>{
 const db={profile:{name:'Test',roles:'Tax',cities:'Pune'}};
 const profile=assembleWorkspace(splitWorkspace(db,1)).profile;
 assert.equal(profile.roles,'Tax');assert.equal(profile.cities,'Pune')
});
test('only confirmed application history counts and creates referral task',()=>{
 const r={status:'Saved',history:[{status:'Saved'}]};
 assert.equal(nextReferral(r,[],'job'),'');assert.equal(applied(r),false);
 r.history.push({status:'Applied'},{status:'Applied'});r.status='Applied';
 assert.equal(totals({job:r})[0],1);assert.equal(nextReferral(r,[],'job'),'Find a referral');
 const c={job:'job',status:'Referral requested',updated:0};
 assert.equal(nextReferral(r,[c],'job',172800000),'Follow-up due');
 c.followed=true;assert.equal(nextReferral(r,[c],'job'),'Awaiting reply');
 c.status='Referred';assert.equal(nextReferral(r,[c],'job'),'Referred');
 r.status='Rejected';assert.equal(nextReferral(r,[c],'job'),'')
});
