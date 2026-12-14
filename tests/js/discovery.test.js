const test=require('node:test'), assert=require('node:assert/strict');
const {schoolHint,searches,parseConnections,connectionsFor}=require('../../web/network');
test('school and qualification searches',()=>{
 const school=schoolHint('BCom · Delhi University');
 assert.equal(school,'Delhi University');
 assert.equal(schoolHint('BCom'),'');
 const links=searches({company:'A & B',title:'Associate'},school);
 assert.equal(new URL(links[2][1]).searchParams.get('keywords'),'A & B Delhi University AND (ACCA OR FCCA)')
});
test('match only exact employers and deduplicate LinkedIn URLs',()=>{
 const csv='Notes:\n\nFirst Name,Last Name,URL,Email Address,Company,Position\nSam,One,https://www.linkedin.com/in/sam,private@example.org,ABC,Other\nRia,Two,https://in.linkedin.com/in/r,,ABC,"Audit, ACCA"\nRia,Two,https://www.linkedin.com/in/r/?id=2,,ABC,Audit\nTom,Three,,,ABC UK,ACCA';
 const entries=parseConnections(csv);
 assert.ok(!JSON.stringify(entries).includes('private@example.org'));
 const result=connectionsFor(entries,'abc','');
 assert.deepEqual(result.map(p=>p.name),['Ria Two','Sam One']);
 assert.deepEqual(result[0].tags,['ACCA mention','Finance']);
 assert.throws(()=>parseConnections('wrong file'))
})
