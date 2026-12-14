'use strict';
const skills = {
  'Excel': /\bexcel\b/i, 'Tally': /\btally(?:prime)?\b/i, 'IFRS': /\bifrs\b/i,
  'Audit documentation': /audit (documentation|working papers|workpapers)/i,
  'Reconciliation': /reconcil/i, 'Financial reporting': /financial (reporting|statements)/i,
  'Xero': /\bxero\b/i, 'QuickBooks': /quickbooks/i, 'GST': /\bgst\b/i,
  'Power BI': /power\s?bi/i, 'UK VAT': /\bvat\b/i, 'US tax': /US tax/i,
  'TDS': /\btds\b/i, 'SAP': /\bsap\b/i, 'Bookkeeping': /bookkeep/i
};
const detect = value => Object.keys(skills).filter(s => skills[s].test(value));
function match(job,p) {
  const missing=job.skills.filter(s=>!p.skills.includes(s));
  const required=missing.filter(s=>job.required.includes(s));
  const reasons=[];
  if(job.months>p.months) reasons.push(job.months+' months of experience requested');
  if(job.affiliate && p.stage!=='ACCA affiliate') reasons.push('Affiliate status requested');
  if(required.length) reasons.push('Required skills to confirm: '+required.join(', '));
  const known=job.skills.filter(s=>!missing.includes(s));
  return {missing,known,reasons,score:job.skills.length?Math.round(100*known.length/job.skills.length):null};
}
function referral(j,p,recipient) {
  const known=match(j,p).known;
  return 'Hi '+(recipient.trim()||'there')+',\n\nI’m '+p.name+', an '+p.stage+', interested in the '+j.title+' opening at '+j.company+' ('+j.city+').'+
    (known.length?' The work caught my attention because my background includes '+known.slice(0,2).join(' and ')+'.':'')+
    '\n\nWould you be open to reviewing my CV and, if you think I’m a good fit, referring me for this role? I’d also appreciate any guidance on the application process.'+
    (j.url?'\n\n'+j.url:'')+'\n\nThank you,\n'+p.name;
}
const stages=['Saved','Referral requested','Referred','Applied','Recruiter replied','Interview','Offer','Rejected','Closed'];
function updateRecord(prev,status,date){
  return {...prev,status,history:[...(prev?.history||[]),{status,date}]};
}
function totals(records){
  const rows=Object.values(records);
  return ['Applied','Recruiter replied','Interview'].map(s=>rows.filter(r=>r.history.some(e=>e.status===s)).length);
}
function safeURL(s){
  try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}
}
function sample(){
 const jobs=[
 ['Audit Associate','Northstar Advisory','Bengaluru','Hybrid',0,'Excel,IFRS,Audit documentation,Financial reporting,Xero','Excel,IFRS','Support the UK assurance team with year-end audits. Prepare working papers, test balances and document findings for review.','₹4–6 LPA'],
 ['Finance Analyst','Oakline Finance','Mumbai','On-site',6,'Excel,Financial reporting,Reconciliation,Power BI','Excel','Prepare monthly management reports, reconcile ledgers and explain variances to the finance lead.','₹4–5 LPA'],
 ['US Tax Intern','Meridian Tax','Hyderabad','On-site',0,'Excel,US tax','Excel','Organise tax documents and prepare individual returns under supervision. Three-month internship with rotating shifts.','₹30k / month'],
 ['Junior Accountant','Cedar & Co.','Kochi','On-site',0,'Excel,Tally,GST,TDS','Excel,Tally','Post journal entries, maintain client books and support GST and TDS filings.','₹3–4 LPA'],
 ['Reporting Associate','Bellmont Group','Gurugram','Hybrid',12,'IFRS,Financial reporting,SAP','IFRS','Review intercompany transactions and prepare consolidation schedules for group reporting.','₹5–7 LPA'],
 ['Bookkeeping Trainee','Finbrook','Remote · India','Remote',0,'Bookkeeping,QuickBooks,Reconciliation','QuickBooks','Maintain accounts for small businesses, match payments and investigate discrepancies.','Undisclosed']
 ].map(([title,company,city,mode,months,list,req,description,pay],i)=>({id:'demo'+i,title,company,city,mode,months,skills:list.split(','),required:req.split(','),description,pay,affiliate:i===4,url:'',demo:true}));
 return {jobs,records:{},profile:{name:'Sample Candidate',email:'candidate@example.com',city:'Kochi',stage:'ACCA affiliate',months:0,papers:'',skills:[],experience:'',education:''},demo:true};
}
if(typeof module!=='undefined')module.exports={match,referral,updateRecord,totals,safeURL,sample,detect};
function cvSections(text){
 const work=[],certs=[];
 let list=null;
 for(const line of text.split(/\r?\n/)){
  const value=line.trim();
  if(!value)continue;
  if(/^(?:(?:professional|work|relevant|internship|employment|project|practical) )?(?:experience|projects?|employment history|internships?|work history|experience and projects)\s*:?$/i.test(value)){list=work;continue}
  if(/^(?:professional )?(?:certifications?|certificates?|licenses and certifications)\s*:?$/i.test(value)){list=certs;continue}
  if(/^(?:(?:technical|core|key|soft|additional) )?(?:education|summary|profile|objective|skills|languages|achievements|hobbies|interests|awards|references|qualifications|personal details|contact|declaration)\s*:?$/i.test(value)){list=null;continue}
  if(list)list.push(value)
 }
 return {work:work.join('\n'),certs:certs.join('\n')}
}
function confirmedWork(p){
 const text=(p.experience||'').trim();
 if(p.confirmedSections)return text;
 if((p.email&&text.includes(p.email))||/^(work experience|professional experience|education|certifications|skills)\s*:?\s*$/im.test(text))return cvSections(text).work;
 return text
}
function certList(p){return [...new Set((p.certifications||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean))]}
function buildDraft(p,j,ranking={}){
 const relevant=match(j,p).known;
 const certs=certList(p);
 const jobWords=new Set((j.title+' '+(j.description||'')+' '+j.skills.join(' ')).toLowerCase().match(/[a-z0-9+#]+/g)||[]);
 const relevance=s=>(s.toLowerCase().match(/[a-z0-9+#]+/g)||[]).filter(word=>word.length>2&&jobWords.has(word)).length;
 const pick=(list,ids)=>Array.isArray(ids)?ids.filter(i=>Number.isInteger(i)&&i>=0&&i<list.length).map(i=>list[i]):[];
 const highlights=[...new Set([...pick(p.skills,ranking.skills),...relevant,...p.skills.filter(skill=>relevance(skill)>0)])];
 const skills=[...new Set([...highlights,...p.skills])];
 const certifications=[...new Set([...pick(certs,ranking.certifications),...certs.slice().sort((a,b)=>relevance(b)-relevance(a))])];
 const summary=p.stage+' seeking the '+j.title+' role at '+j.company+'.'+(highlights.length?' Relevant skills include '+highlights.slice(0,4).join(', ')+'.':'');
 return {summary,skills,certifications,experience:confirmedWork(p)}
}
if(typeof module!=='undefined')Object.assign(module.exports,{buildDraft,confirmedWork,cvSections});
// Use the same ranked profile facts for both documents. Job text only selects a task.
function coverLetter(p,j,ranking={}){
 const draft=buildDraft(p,j,ranking);
 const tasks=[
  [/\bpayroll\b/i,'checking payroll figures against source records and investigating discrepancies before filing'],
  [/\baudit\w*|assurance/i,'tracing balances back to supporting documents and preparing workpapers that reviewers can follow'],
  [/\btax\w*|\bgst\b/i,'reconciling tax figures with the ledger and documenting the basis for each filing'],
  [/accounts payable|\bpayables\b/i,'matching invoices to purchase orders and resolving exceptions before payment'],
  [/accounts receivable|\breceivables\b/i,'matching receipts to open invoices and following up on outstanding balances'],
  [/financial analy|planning|fp&a|forecast/i,'comparing actuals with forecasts and identifying what drove the differences'],
  [/account|reconcil|ledger|reporting|bookkeep/i,'reconciling accounts, investigating differences and preparing accurate month-end reports']
 ];
 const payrollTax=/\btax\w*/i.test(j.title)&&/\bpayroll\b/i.test(j.description||'');
 const task=payrollTax?tasks[0]:tasks.find(([pattern])=>pattern.test(j.title))||tasks.find(([pattern])=>pattern.test(j.description||''));
 const skills=draft.skills.filter(s=>s.trim()&&s.length<=55).slice(0,3);
 const certificate=draft.certifications.find(c=>c.length<=100);
 const focus=task?'I am particularly interested in '+task[1]+'.':'I would welcome the chance to learn how your team approaches its day-to-day work and where I could contribute.';
 const detail=skills.length?'I would bring '+(skills.length===1?'my knowledge of ':'skills in ')+new Intl.ListFormat('en-IN').format(skills)+' to this role.':'';
 const example=skills.some(s=>/^(ms |microsoft )?excel$/i.test(s))?
  'For example, I would use Excel to compare records, flag differences and document how each item was resolved.':'';
 const credential=certificate?'My certifications include '+certificate.replace(/\.$/,'')+'.':'';
 return [
  p.name,[p.email,p.phone,p.city].filter(Boolean).join(' · '),
  'Application for '+j.title+' at '+j.company,
  'Dear Hiring Team,',
  'I am an '+p.stage+' applying for the '+j.title+' position at '+j.company+'. '+focus,
  [detail,example,credential].filter(Boolean).join(' '),
  'Thank you for reviewing my application. I would be glad to discuss how my ACCA training could support your team at '+j.company+'.',
  'Kind regards,\n'+p.name
 ].filter(Boolean)
}
if(typeof module!=='undefined')module.exports.coverLetter=coverLetter;
function profileFacts(text){
 const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const cityLine=lines.find(s=>/^(?:current )?(?:city|location)\s*[:–-]/i.test(s));
 const cities=['Bengaluru','Bangalore','Mumbai','Pune','Delhi','Noida','Gurugram','Gurgaon','Chennai','Hyderabad','Kochi','Cochin','Kolkata','Ahmedabad','Calicut','Kozhikode','Thiruvananthapuram','Trivandrum','Thrissur','Kannur','Malappuram','Mysuru','Coimbatore'];
 const city=cityLine?cityLine.replace(/^[^:–-]+[:–-]\s*/,'').split(/[,|]/)[0].trim():
 cities.find(c=>new RegExp('\\b'+c+'\\b','i').test(lines.slice(0,5).join(' ')));
 const name=(lines[0]||'').replace(/^name\s*:\s*/i,'').split(/[|•]/)[0].trim();
 const education=lines.find(s=>/\b(?:b\.?\s?com|m\.?\s?com|bba|mba|bachelor|master of)\b/i.test(s));
 const duration=text.match(/\b(\d{1,2})\s*(years?|months?)(?:\s+of)?\s+(?:(?:relevant|professional|work)\s+)?experience\b/i);
 const papers=lines.find(s=>/\b(?:\d{1,2}\s*(?:of|\/)\s*13|exams? (?:passed|completed)|papers? (?:passed|completed)|exemptions?\s*:)/i.test(s));
 return {
  name:/^[\p{L} .'-]{2,60}$/u.test(name)&&!/^(?:resume|curriculum vitae|cv|profile)$/i.test(name)?name:'',
  email:text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]||'',
  months:duration?Number(duration[1])*(/^year/i.test(duration[2])?12:1):'',city:city||'',education:education||'',papers:papers||'',
  stage:/\bACCA\s+affiliate\b/i.test(text)?'ACCA affiliate':/\bACCA\s+student\b/i.test(text)?'ACCA student':''
 }
}
if(typeof module!=='undefined')Object.assign(module.exports,{profileFacts});
function experienceMonths(text=''){
 const found=text.match(/\b(\d{1,2})(?:\s*(?:-|–|—|to)\s*\d{1,2})?\s*\+?\s*(years?|months?)\b(?:\s+of)?(?:\s+[\w\/-]+){0,6}\s+experience\b/i);
 return found?Number(found[1])*(/^year/i.test(found[2])?12:1):null
}
function studentRole(title){
 return !/\b(?:engineering|manager|director|head|senior|lead|principal|vice president)\b/i.test(title)
}
if(typeof module!=='undefined')Object.assign(module.exports,{experienceMonths,studentRole});
