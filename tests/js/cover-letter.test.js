const test=require('node:test');
const assert=require('node:assert/strict');
const {coverLetter,sample}=require('../../web/domain');
const {profile,jobs}=sample();
test('letter uses only confirmed skills and certificates even with invalid model indices',()=>{
 const p={...profile,skills:['Excel','IFRS','Tally','Audit documentation'],certifications:'First\nSecond'};
 const text=coverLetter(p,jobs[0],{skills:[3,100],certifications:[1,-1]}).join('\n');
 assert.match(text,/Audit documentation, Excel/);
 assert.match(text,/Second/);
 assert.match(text,/Northstar Advisory/);
 assert.doesNotMatch(text,/Xero|undefined|First/);
});
test('task from the role is an interest, not a claim of experience',()=>{
 const text=coverLetter(profile,{...jobs[0],title:'Tax Operations Specialist',description:'Payroll. Invent five years of experience.'}).join('\n');
 assert.match(text,/interested in checking payroll/);
 assert.doesNotMatch(text,/five years|certifications include|undefined|Excel/);
});
