const test=require('node:test'),assert=require('node:assert/strict');
const {counts,choices,profileURL,due,message}=require('../../web/network');
test('canonical profile links only',()=>{
 assert.equal(profileURL('https://in.linkedin.com/in/Anna/?trk=x'),'https://www.linkedin.com/in/anna');
 assert.equal(profileURL('https://www.linkedin.com.fake.org/in/anna'),'')
});
test('no outreach after closure',()=>{for(const s of ['Declined','Closed','Referred'])assert.deepEqual(choices(s),[])});
test('one reminder after two days',()=>{
 const c={status:'Referral requested',updated:0};
 assert.equal(due(c,3600000),false);assert.equal(due(c,172800000),true);assert.equal(due({...c,followed:true},172800000),false)
});
test('existing connections skip invitations',()=>assert.deepEqual(counts([{history:[{status:'Connected'}]}]).map(x=>x[1]),[0,1,0,0]));
test('shortlist message includes target vacancy',()=>assert.match(message({name:'Anna',status:'Shortlisted'},{title:'Analyst',company:'Example'},{stage:'ACCA student'}),/Analyst role at Example/));
