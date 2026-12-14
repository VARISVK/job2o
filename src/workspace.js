'use strict';
const SCHEMA=2;
const LIMITS={name:120,email:254,city:80,papers:2000,education:2000,experience:20000,title:160,company:160,jobCity:120,mode:40,pay:80,url:500,description:18000,skill:60,skills:30,contact:120,kind:40,status:40,history:80,document:40000,jobs:40,contacts:80,applications:40,documents:12};
const now=()=>new Date().toISOString();
const emailId=value=>String(value||'').trim().toLowerCase();
function clip(value,max){return String(value??'').slice(0,max)}
function uniqueList(value,maxItems,maxLen){return [...new Set((Array.isArray(value)?value:[]).map(v=>clip(v,maxLen)).filter(Boolean))].slice(0,maxItems)}
function checksum(value){
 const text=typeof value==='string'?value:JSON.stringify(value);
 let hash=2166136261;
 for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619)}
 return (hash>>>0).toString(16).padStart(8,'0')
}
function cleanProfile(profile={}){
 return {
  name:clip(profile.name,LIMITS.name),
  roles:clip(profile.roles,500),cities:clip(profile.cities,500),
  email:clip(profile.email,LIMITS.email),
  city:clip(profile.city,LIMITS.city),
  stage:['ACCA student','ACCA affiliate'].includes(profile.stage)?profile.stage:'ACCA student',
  months:Math.max(0,Math.min(720,Math.trunc(Number(profile.months)||0))),
  papers:clip(profile.papers,LIMITS.papers),
  education:clip(profile.education,LIMITS.education),
  experience:clip(profile.experience,LIMITS.experience),
  skills:uniqueList(profile.skills,LIMITS.skills,LIMITS.skill)
 }
}
function cleanJob(job={}){
 const required=uniqueList(job.required,LIMITS.skills,LIMITS.skill);
 const skills=[...new Set([...uniqueList(job.skills,LIMITS.skills,LIMITS.skill),...required])].slice(0,LIMITS.skills);
 return {
  id:clip(job.id,80),
  title:clip(job.title,LIMITS.title),
  company:clip(job.company,LIMITS.company),
  city:clip(job.city,LIMITS.jobCity),
  mode:clip(job.mode||'Unspecified',LIMITS.mode),
  months:Math.max(0,Math.min(720,Math.trunc(Number(job.months)||0))),
  pay:clip(job.pay||'Undisclosed',LIMITS.pay),
  url:clip(job.url,LIMITS.url),
  description:clip(job.description,LIMITS.description),
  skills,
  required:required.filter(s=>skills.includes(s)),
  affiliate:!!job.affiliate,
  demo:!!job.demo
 }
}
function cleanRecord(record={}){
 const history=(Array.isArray(record.history)?record.history:[]).slice(-LIMITS.history).map(item=>({status:clip(item.status,LIMITS.status),date:clip(item.date,40),...(item.method?{method:clip(item.method,40),receipt:clip(item.receipt,120)}:{})}));
 return {status:clip(record.status||history.at(-1)?.status||'Saved',LIMITS.status),history}
}
function cleanContact(contact={}){
 const history=(Array.isArray(contact.history)?contact.history:[]).slice(-LIMITS.history).map(item=>({status:clip(item.status,LIMITS.status),time:Math.trunc(Number(item.time)||0),...(item.response?{response:clip(item.response,500)}:{})}));
 return {
  id:clip(contact.id,80),
  job:clip(contact.job,80),
  name:clip(contact.name,LIMITS.contact),
  url:clip(contact.url,LIMITS.url),
  kind:clip(contact.kind,LIMITS.kind),
  status:clip(contact.status,LIMITS.status),
  updated:Math.trunc(Number(contact.updated)||0),
  followed:!!contact.followed,
  history
 }
}
function cleanDocument(doc={}){
 return {
  id:clip(doc.id,80),
  jobId:clip(doc.jobId,80),
  title:clip(doc.title,LIMITS.title),
  company:clip(doc.company,LIMITS.company),
  text:clip(doc.text,LIMITS.document),
  createdAt:clip(doc.createdAt||now(),40)
 }
}
function normalizeWorkspace(db={}){
 const jobs=(Array.isArray(db.jobs)?db.jobs:[]).slice(0,LIMITS.jobs).map(cleanJob).filter(j=>j.id&&j.title&&j.company);
 const ids=new Set(jobs.map(j=>j.id));
 const records={};
 for(const [id,record] of Object.entries(db.records||{})) if(ids.has(id)) records[id]=cleanRecord(record);
 return {
  profile:cleanProfile(db.profile),
  jobs,
  records,
  contacts:(Array.isArray(db.contacts)?db.contacts:[]).slice(0,LIMITS.contacts).map(cleanContact).filter(c=>c.id&&c.job&&c.name),
  documents:(Array.isArray(db.documents)?db.documents:[]).slice(0,LIMITS.documents).map(cleanDocument).filter(d=>d.id&&d.text),
  demo:!!db.demo
 }
}
function splitWorkspace(db,revision){
 const clean=normalizeWorkspace(db);
 return {
  meta:{schemaVersion:SCHEMA,revision,demo:clean.demo,updatedAt:now(),checksum:checksum(clean),counts:{jobs:clean.jobs.length,applications:Object.keys(clean.records).length,contacts:clean.contacts.length,documents:clean.documents.length}},
  profile:{...clean.profile,schemaVersion:SCHEMA,updatedAt:now()},
  jobs:Object.fromEntries(clean.jobs.map(job=>[job.id,{...job,schemaVersion:SCHEMA,updatedAt:now()}])),
  applications:Object.fromEntries(Object.entries(clean.records).map(([id,record])=>[id,{jobId:id,...record,schemaVersion:SCHEMA,updatedAt:now()}])),
  contacts:Object.fromEntries(clean.contacts.map(contact=>[contact.id,{...contact,schemaVersion:SCHEMA}])),
  documents:Object.fromEntries(clean.documents.map(doc=>[doc.id,{...doc,schemaVersion:SCHEMA}]))
 }
}
function assembleWorkspace(parts){
 const jobs=Object.values(parts.jobs||{}).map(cleanJob);
 const records={};
 for(const row of Object.values(parts.applications||{})) if(row?.jobId) records[row.jobId]=cleanRecord(row);
 return normalizeWorkspace({
  profile:parts.profile||{},
  jobs,
  records,
  contacts:Object.values(parts.contacts||{}),
  documents:Object.values(parts.documents||{}),
  demo:!!parts.meta?.demo
 })
}
function migrateLegacyPayload(payload){
 const parsed=typeof payload==='string'?JSON.parse(payload):payload;
 const clean=normalizeWorkspace(parsed);
 return {workspace:clean,counts:{jobs:clean.jobs.length,applications:Object.keys(clean.records).length,contacts:clean.contacts.length,documents:clean.documents.length},checksum:checksum(clean),schemaVersion:SCHEMA}
}
function validateWorkspace(db){
 const profile=db.profile||{};
 if(String(profile.name||'').length>LIMITS.name) throw Error('Profile name is too long');
 if(String(profile.experience||'').length>LIMITS.experience) throw Error('Experience text is too long');
 if(String(profile.papers||'').length>LIMITS.papers||String(profile.education||'').length>LIMITS.education) throw Error('Profile text is too long');
 if((db.jobs||[]).length>LIMITS.jobs) throw Error('Too many jobs for this pilot workspace');
 if((db.contacts||[]).length>LIMITS.contacts) throw Error('Too many contacts for this pilot workspace');
 if(Object.keys(db.records||{}).length>LIMITS.applications) throw Error('Too many applications for this pilot workspace');
 if((db.documents||[]).length>LIMITS.documents) throw Error('Too many saved CV versions');
 for(const job of db.jobs||[]){
  if(String(job.description||'').length>LIMITS.description) throw Error('A job description is too long');
  if(String(job.title||'').length>LIMITS.title||String(job.company||'').length>LIMITS.company) throw Error('A job title or employer is too long');
 }
 for(const doc of db.documents||[]) if(String(doc.text||'').length>LIMITS.document) throw Error('A saved CV is too long');
 const clean=normalizeWorkspace(db);
 if(!clean.demo&&!clean.profile.name) throw Error('Profile name is required');
 if(JSON.stringify(clean).length>220000) throw Error('Workspace exceeds the pilot size limit');
 return clean
}
if(typeof module!=='undefined')module.exports={SCHEMA,LIMITS,emailId,checksum,normalizeWorkspace,splitWorkspace,assembleWorkspace,migrateLegacyPayload,validateWorkspace};
