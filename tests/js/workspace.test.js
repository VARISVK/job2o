const test=require('node:test'),assert=require('node:assert/strict');
const {sample}=require('../../web/domain');
const {splitWorkspace,assembleWorkspace,migrateLegacyPayload,validateWorkspace,emailId,checksum}=require('../../web/workspace');

test('invite ids are lowercase emails',()=>assert.equal(emailId('  Pilot.A@Example.ORG '),'pilot.a@example.org'));
test('split and assemble keep sample facts',()=>{
 const original=sample();
 const parts=splitWorkspace(original,1);
 const restored=assembleWorkspace(parts);
 assert.equal(restored.profile.name,original.profile.name);
 assert.equal(restored.jobs.length,original.jobs.length);
 assert.equal(restored.jobs[0].title,original.jobs[0].title);
 assert.equal(parts.meta.revision,1);
 assert.equal(parts.meta.schemaVersion,2);
 assert.equal(checksum(restored),parts.meta.checksum)
});
test('legacy payload migrates with counts',()=>{
 const migrated=migrateLegacyPayload(JSON.stringify(sample()));
 assert.equal(migrated.counts.jobs,6);
 assert.equal(migrated.schemaVersion,2);
 assert.equal(validateWorkspace(migrated.workspace).jobs.length,6)
});
test('oversize job text is rejected',()=>{
 const db=sample();
 db.jobs[0].description='x'.repeat(18001);
 assert.throws(()=>validateWorkspace(db),/too long/)
});
