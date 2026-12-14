import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const host='http://127.0.0.1:5000';
const auth='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const store='http://127.0.0.1:8080/v1/projects/demo-ledgerpath/databases/(default)/documents';
const page=await fetch(host);
assert.equal(page.status,200);
assert.match(await page.text(),/bundle.js/);
const bundle=await (await fetch(host+'/bundle.js')).text();
assert.match(bundle,/EMULATE=true/);
assert.match(bundle,/Invite required/);
assert.match(bundle,/users/);

async function post(path,body){
 const response=await fetch(auth+path+'?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const json=await response.json();
 assert.equal(response.status,200,path+' '+JSON.stringify(json));
 return json
}
async function account(){
 const email=randomUUID()+'@example.org', password=randomUUID();
 const created=await post('/accounts:signUp',{email,password,returnSecureToken:true});
 return {...created,email,password}
}
async function verify(user){
 await post('/accounts:sendOobCode',{requestType:'VERIFY_EMAIL',idToken:user.idToken});
 const codes=await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-ledgerpath/oobCodes')).json();
 const row=(codes.oobCodes||[]).filter(item=>item.email===user.email&&item.requestType==='VERIFY_EMAIL').at(-1);
 assert.ok(row?.oobCode,'missing verification code for '+user.email);
 await post('/accounts:update',{oobCode:row.oobCode});
 const signed=await post('/accounts:signInWithPassword',{email:user.email,password:user.password,returnSecureToken:true});
 return {...user,idToken:signed.idToken,localId:signed.localId}
}
async function invite(email){
 const id=encodeURIComponent(email.trim().toLowerCase());
 const response=await fetch(store+'/invites/'+id,{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({fields:{email:{stringValue:email.trim().toLowerCase()},active:{booleanValue:true},createdAt:{stringValue:new Date().toISOString()}}})});
 assert.equal(response.status,200,await response.text())
}
function metaBody(revision){
 return JSON.stringify({fields:{schemaVersion:{integerValue:'2'},revision:{integerValue:String(revision)},demo:{booleanValue:true},updatedAt:{stringValue:new Date().toISOString()},checksum:{stringValue:'abcd1234'},counts:{mapValue:{fields:{jobs:{integerValue:'0'},applications:{integerValue:'0'},contacts:{integerValue:'0'},documents:{integerValue:'0'}}}}}})
}
async function check(path,token,method,expected,body){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const response=await fetch(store+path,{method,headers,body});
 assert.equal(response.status,expected,method+' '+path+' '+await response.text())
}

const unverified=await account();
await invite(unverified.email);
await check('/users/'+unverified.localId+'/meta/state',unverified.idToken,'PATCH',403,metaBody(1));

const userA=await verify(await account());
const userB=await verify(await account());
const stranger=await verify(await account());
await invite(userA.email);
await invite(userB.email);

await check('/invites/'+encodeURIComponent(userA.email),userA.idToken,'GET',200);
await check('/invites/'+encodeURIComponent(userA.email),userA.idToken,'PATCH',403,JSON.stringify({fields:{active:{booleanValue:false}}}));
await check('/users/'+stranger.localId+'/meta/state',stranger.idToken,'PATCH',403,metaBody(1));

await check('/users/'+userA.localId+'/meta/state',userA.idToken,'PATCH',200,metaBody(1));
await check('/users/'+userA.localId+'/profiles/current',userA.idToken,'PATCH',200,JSON.stringify({fields:{name:{stringValue:'Pilot A'},email:{stringValue:userA.email},city:{stringValue:'Kochi'},stage:{stringValue:'ACCA student'},months:{integerValue:'0'},papers:{stringValue:'F4'},education:{stringValue:'BCom'},experience:{stringValue:'Audit intern'},skills:{arrayValue:{values:[{stringValue:'Excel'}]}},schemaVersion:{integerValue:'2'},updatedAt:{stringValue:new Date().toISOString()}}}));
await check('/users/'+userA.localId+'/jobs/job1',userA.idToken,'PATCH',200,JSON.stringify({fields:{id:{stringValue:'job1'},title:{stringValue:'Audit Trainee'},company:{stringValue:'Pilot Firm'},city:{stringValue:'Kochi'},mode:{stringValue:'On-site'},months:{integerValue:'0'},pay:{stringValue:'Undisclosed'},url:{stringValue:''},description:{stringValue:'Prepare working papers'},skills:{arrayValue:{values:[{stringValue:'Excel'}]}},required:{arrayValue:{values:[{stringValue:'Excel'}]}},affiliate:{booleanValue:false},demo:{booleanValue:false},schemaVersion:{integerValue:'2'},updatedAt:{stringValue:new Date().toISOString()}}}));
await check('/users/'+userA.localId+'/jobs',userA.idToken,'GET',200);
await check('/users/'+userA.localId+'/meta/state',userA.idToken,'GET',200);
await check('/users/'+userA.localId+'/meta/state',null,'GET',403);
await check('/users/'+userA.localId+'/meta/state',userB.idToken,'GET',403);
await check('/users/'+userA.localId+'/jobs',userB.idToken,'GET',403);
await check('/users/'+userA.localId+'/jobs/job1',userB.idToken,'GET',403);
await check('/users/'+userA.localId+'/jobs/job1',userB.idToken,'PATCH',403,JSON.stringify({fields:{id:{stringValue:'job1'},title:{stringValue:'Hijack'},company:{stringValue:'Other'},city:{stringValue:'Kochi'},mode:{stringValue:'On-site'},months:{integerValue:'0'},pay:{stringValue:'Undisclosed'},url:{stringValue:''},description:{stringValue:'no'},skills:{arrayValue:{values:[]}},required:{arrayValue:{values:[]}},affiliate:{booleanValue:false},demo:{booleanValue:false},schemaVersion:{integerValue:'2'},updatedAt:{stringValue:new Date().toISOString()}}}));
await check('/users/'+userA.localId+'/meta/state',userA.idToken,'PATCH',403,metaBody(1));
await check('/users/'+userA.localId+'/meta/state',userA.idToken,'PATCH',200,metaBody(2));
await check('/workspaces/'+userA.localId,userA.idToken,'PATCH',403,JSON.stringify({fields:{payload:{stringValue:'{}'},revision:{integerValue:'1'}}}));
await check('/jobs/shared',userA.idToken,'GET',403);
await check('/users/'+userA.localId+'/meta/state',userA.idToken,'DELETE',200);
await check('/users/'+userA.localId+'/jobs/job1',userA.idToken,'DELETE',200);
await check('/users/'+userA.localId+'/profiles/current',userA.idToken,'DELETE',200);

const reset=await fetch(auth+'/accounts:sendOobCode?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestType:'PASSWORD_RESET',email:userA.email})});
assert.equal(reset.status,200);
console.log('Hosting, invites, verification, split paths, isolation, list queries, stale revisions and owner writes passed');
