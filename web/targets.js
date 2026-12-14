function normalized(s){
 return String(s||'').toLowerCase().replace(/\bbangalore\b/g,'bengaluru').replace(/\bgurgaon\b/g,'gurugram').replace(/\bcochin\b/g,'kochi').replace(/\bcalicut\b/g,'kozhikode').replace(/\btrivandrum\b/g,'thiruvananthapuram').replace(/[^a-z0-9]+/g,' ').trim()
}
function accepts(preferences,job){
 function any(csv,value){
  const text=' '+normalized(value)+' ';
  return !csv || csv.split(',').map(normalized).some(term=>term && text.includes(' '+term+' '))
 }
 return any(preferences.roles,job.title)&&any(preferences.cities,job.city)
}
function applied(record){
 return Boolean(record?.history?.some(item=>item.status==='Applied'))
}
function nextReferral(record,contacts,jobId,clock=Date.now()){
 if(!applied(record)||['Rejected','Closed','Offer'].includes(record.status))return '';
 const people=(contacts||[]).filter(c=>c.job===jobId);
 if(!people.length)return 'Find a referral';
 if(people.some(c=>c.status==='Referred'))return 'Referred';
 if(people.some(c=>c.history?.at(-1)?.status==='Response received'))return 'Review response';
 if(people.some(c=>['Referral requested','CV shared'].includes(c.status)&&!c.followed&&clock-c.updated>=48*3600000))return 'Follow-up due';
 if(people.some(c=>c.status==='Connected'))return 'Request referral';
 if(people.some(c=>c.status==='CV requested'))return 'Share CV';
 if(people.some(c=>c.status==='Shortlisted'))return 'Connection note';
 return people.some(c=>!['Declined','Closed'].includes(c.status))?'Awaiting reply':'Outreach closed'
}
function applicationNote(c,j,p){
 const first=c.name.trim().split(/\s+/)[0];
 const evidence=match(j,p).known.slice(0,2);
 return 'Hi '+first+', thanks for connecting. I’ve applied for the '+j.title+' role at '+j.company+'. I’m an '+p.stage+(evidence.length?' with a background in '+evidence.join(' and '):'')+'.\n\nDoes your team accept referrals after submission? If so, would you be open to reviewing my CV and considering a referral? I understand if that’s not possible.'+(j.url?'\n\n'+j.url:'')+'\n\nThank you,\n'+p.name
}
if(typeof module!=='undefined')module.exports={accepts,applied,nextReferral};
