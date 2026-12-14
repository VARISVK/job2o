const test=require('node:test'),assert=require('node:assert/strict');
const {buildDraft,confirmedWork,cvSections}=require('../../web/domain');
const job={title:'Accountant',company:'Example',skills:['Excel','IFRS'],required:['IFRS']};
const p={stage:'ACCA student',skills:['Tally','Excel'],experience:'Prepared payroll schedules.',certifications:'Bookkeeping\nExcel Specialist'};
test('ranking cannot inject skills, experience or certificates',()=>{
 const cv=buildDraft(p,job,{summary:'CFO',experience:'Ten years',certifications:[1,1,'Auditor',50,-1],skills:['IFRS',1,99]});
 assert.equal(cv.experience,p.experience);
 assert.deepEqual(cv.certifications,['Excel Specialist','Bookkeeping']);
 assert.deepEqual(cv.skills,['Excel','Tally']);
 assert.ok(!cv.summary.includes('CFO')&&!cv.summary.includes('IFRS'))
});
test('no invented projects for a fresher',()=>{
 assert.equal(buildDraft({...p,experience:''},job,{experience:'Intern'}).experience,'');
 assert.equal(confirmedWork({...p,experience:'Skills\nExcel\nEducation\nBCom'}),'');
});
test('section headings separate employment and certificates',()=>{
 assert.deepEqual(cvSections('Name\nWork experience\nIntern\nCertifications\nExcel Specialist\nEducation\nDegree'),{work:'Intern',certs:'Excel Specialist'})
});
const {experienceMonths,studentRole,profileFacts}=require('../../web/domain');
test('job experience ranges use their lower bound and unknown remains unknown',()=>{
 assert.equal(experienceMonths('Minimum 3–6 years of relevant accounting experience'),36);
 assert.equal(experienceMonths('1 to 6 years experience'),12);
 assert.equal(experienceMonths('7+ years of relevant public accounting and/or industry experience'),84);
 assert.equal(experienceMonths('Age 5 years, revenue growth.'),null);
 assert.equal(studentRole('Engineering Manager, Accounting Products'),false)
});
test('basic data from one CV',()=>{
 const basic=profileFacts('Anita Jose\nanita@example.org\nKochi, India\nACCA affiliate\nBCom Finance\n18 months of work experience');
 assert.equal(basic.months,18);
 assert.equal(basic.stage,'ACCA affiliate');
 assert.equal(basic.city,'Kochi');assert.equal(basic.email,'anita@example.org');
 assert.equal(basic.education,'BCom Finance');
});
