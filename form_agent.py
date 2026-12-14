"""A single, explicitly owned Selenium session. No attachment to existing sessions."""
import record_once
import base64
import io
import json
import os
import random
import re
import threading
import time
import zipfile
from urllib.error import HTTPError
from urllib.parse import urlsplit, quote
from urllib.request import Request, build_opener, ProxyHandler, urlopen

GRID = 'http://127.0.0.1:4444'
LOCAL = build_opener(ProxyHandler({}))
HOSTS = {'stripe.com', 'careers.toasttab.com', 'job-boards.greenhouse.io', 'boards.greenhouse.io'}
KINDS = ('first_name', 'last_name', 'full_name', 'email', 'city', 'phone', 'years', 'linkedin', 'resume', 'letter')
FILES = ('resume', 'letter')
ELEMENT = 'element-6066-11e4-a52e-4f735466cecf'


class Notice(Exception):
    pass


def site(url):
    u = urlsplit(url)
    if (u.scheme != 'https' or u.netloc not in HOSTS or
            re.search(r'(^|/)(login|sign-?in|oauth|password|account|verify|authentication|authenticate)(/|$)', u.path, re.I)):
        raise Notice('Open a supported employer job page. Sign-in and other sites are manual.')
    return u.netloc


def grid(path, body=None, method=None):
    req = Request(GRID + path, data=None if body is None else json.dumps(body).encode(),
                  headers={'Content-Type': 'application/json'}, method=method)
    with LOCAL.open(req, timeout=30) as res:
        return json.load(res)['value']


def choose(fields, available, key):
    """Model sees only normalized field types and presence flags, never actual values."""
    if not key:
        raise Notice('Set a fresh OPENAI_API_KEY in .env and restart Job2O.')
    schema = {'type': 'object', 'additionalProperties': False, 'required': ['order'],
              'properties': {'order': {'type': 'array','items': {'type': 'string','enum': list(KINDS)}}}}
    payload = {
        'model': os.getenv('OPENAI_CV_MODEL', 'gpt-5.4-mini'),
        'store': False, 'max_output_tokens': 700,
        'instructions': 'Plan one job form. Return the order of supported fields to fill. Use only available facts and detected controls. Prefer full_name over split names. Put resume then cover letter last. Skip uncertain controls.',
        'input': json.dumps({'controls': fields, 'available': available}),
        'text': {'format': {'type': 'json_schema','name': 'application_plan','strict': True,'schema': schema}}
    }
    req = Request('https://api.openai.com/v1/responses', data=json.dumps(payload).encode(),
                  headers={'Content-Type':'application/json','Authorization':'Bearer '+key})
    try:
        with urlopen(req, timeout=35) as res:
            reply = json.load(res)
        if reply.get('status') != 'completed':
            raise ValueError()
        content = next(c['text'] for m in reply['output'] if m['type']=='message'
                       for c in m['content'] if c['type']=='output_text')
        order = json.loads(content)['order']
        if (not isinstance(order,list) or len(order)>len(KINDS) or len(order)!=len(set(order))
                or any(k not in fields or k not in available or k not in KINDS for k in order)):
            raise ValueError()
        return order
    except HTTPError as e:
        raise Notice('OpenAI request failed (HTTP %d). Check your key and credits.' % e.code) from None
    except Exception:
        raise Notice('No valid plan returned. Continue manually or try again.') from None


# This script returns only WebDriver elements and fixed field categories. No text leaves the page.
SCAN = r"""
if(location.href!==arguments[0] || document.querySelector('input[type=password],input[autocomplete=one-time-code]')) return null;
const visible = e=>!!e.getClientRects().length && getComputedStyle(e).visibility==='visible';
const results={};
for(const e of document.querySelectorAll('input,textarea')){
 const type=e.tagName==='TEXTAREA'?'textarea':e.type;
 if(e.disabled || e.readOnly || e.value || e.closest('[inert]') || !['email','text','file','tel','url','textarea'].includes(type))continue;
 if(type!=='file' && !visible(e))continue;
 if(e.closest('form')?.querySelector('input[type=password]'))continue;
 const labelledBy=(e.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ');
 const label=[e.id,e.name,e.autocomplete,e.placeholder,e.getAttribute('aria-label'),labelledBy,e.labels?.[0]?.textContent]
   .filter(Boolean).join(' ').replace(/[_-]+/g,' ').toLowerCase();
 if(/subscribe|newsletter|login|sign in|reference|referrer|friend|manager|emergency|confirm|verify|other/.test(label))continue;
 let kind='';
 if(/\bcover\s*letter\b/.test(label)){
  if(/\b(resume|curriculum vitae|cv)\b/.test(label) || !['file','textarea'].includes(type))continue;
  kind='letter'
 }else if(type==='file'){
  if(/\b(resume|cv|curriculum vitae)\b|résumé/.test(label))kind='resume'
 }else if(/\b(first ?name|given name)\b/.test(label))kind='first_name';
 else if(/\b(last ?name|family name|surname)\b/.test(label))kind='last_name';
 else if(/\bfull ?name\b/.test(label)||e.autocomplete==='name')kind='full_name';
 else if(type==='email'||/\be ?mail\b/.test(label))kind='email';
 else if(type==='tel'||/\bphone\b/.test(label))kind='phone';
 else if(/linkedin/.test(label))kind='linkedin';
 else if(/\bcity\b/.test(label))kind='city';
 else if(/years of (?:work )?experience do you have overall|total years of (?:work )?experience\b/.test(label))kind='years';
 if(kind)(results[kind]??=[]).push(e);
}
return Object.fromEntries(Object.entries(results).filter(([,els])=>els.length===1).map(([k,els])=>[k,els[0]]))
"""
FILLED = r"""
if(location.href!==arguments[0] || document.querySelector('input[type=password],input[autocomplete=one-time-code]')) return null;
const visible = e=>!!e.getClientRects().length && getComputedStyle(e).visibility==='visible';
const results={};
for(const e of document.querySelectorAll('input,textarea')){
 const type=e.tagName==='TEXTAREA'?'textarea':e.type;
 if(e.disabled || e.closest('[inert]') || !['email','text','file','tel','url','textarea'].includes(type))continue;
 if(type!=='file' && !visible(e))continue;
 const labelledBy=(e.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ');
 const label=[e.id,e.name,e.autocomplete,e.placeholder,e.getAttribute('aria-label'),labelledBy,e.labels?.[0]?.textContent]
   .filter(Boolean).join(' ').replace(/[_-]+/g,' ').toLowerCase();
 if(/subscribe|newsletter|login|sign in|reference|referrer|friend|manager|emergency|confirm|verify|other/.test(label))continue;
 let kind='';
 if(/\bcover\s*letter\b/.test(label)){
  if(/\b(resume|curriculum vitae|cv)\b/.test(label) || !['file','textarea'].includes(type))continue;
  kind='letter'
 }else if(type==='file'){
  if(/\b(resume|cv|curriculum vitae)\b|résumé/.test(label))kind='resume'
 }else if(/\b(first ?name|given name)\b/.test(label))kind='first_name';
 else if(/\b(last ?name|family name|surname)\b/.test(label))kind='last_name';
 else if(/\bfull ?name\b/.test(label)||e.autocomplete==='name')kind='full_name';
 else if(type==='email'||/\be ?mail\b/.test(label))kind='email';
 else if(type==='tel'||/\bphone\b/.test(label))kind='phone';
 else if(/linkedin/.test(label))kind='linkedin';
 else if(/\bcity\b/.test(label))kind='city';
 else if(/years of (?:work )?experience do you have overall|total years of (?:work )?experience\b/.test(label))kind='years';
 if(kind)(results[kind]??=[]).push({value:e.value||'',file:e.files?.[0]?.name||'',type});
}
return Object.fromEntries(Object.entries(results).filter(([,els])=>els.length===1).map(([k,els])=>[k,els[0]]))
"""
# Never click a submit control. Only reveal a section on the current employer page.
REVEAL = r"""
if(location.href!==arguments[0] || document.querySelector('input[type=password],input[autocomplete=one-time-code]'))return false;
const apply=[...document.querySelectorAll('a[href="#applynow"]')].filter(e=>
 e.getClientRects().length && /^\s*apply now\s*$/i.test((e.innerText||'').trim()));
if(apply.length){apply[0].scrollIntoView({block:'center'});apply[0].click();return true}
const target=document.querySelector('#application, #application_form, #application-form, #apply, #applynow, #grnhse_app');
if(target && target.getClientRects().length){target.scrollIntoView({block:'start'});return true}
const links=[...document.querySelectorAll('a[href^="#"],button[type="button"]')].filter(e=>
 !e.closest('form') && !e.form && e.getClientRects().length && /^(apply|apply now|apply for this job)$/i.test(e.innerText.trim()));
if(links.length!==1)return false;
links[0].scrollIntoView({block:'center'});links[0].click();return true
"""
FIND_FRAME = r"""
const frames=[...document.querySelectorAll('iframe')].filter(f=>{
 const src=f.getAttribute('src')||'';
 if(!src || src==='about:srcdoc') return Boolean(f.getAttribute('srcdoc'));
 try{
  const u=new URL(src, location.href);
  return ['job-boards.greenhouse.io','boards.greenhouse.io'].includes(u.hostname)
    || (u.origin===location.origin && /apply|application|embed/.test(u.pathname+u.search));
 }catch{return false}
});
if(frames.length===0)return false;
if(frames.length!==1)return null;
return frames[0];
"""
APPLY = r"""
if(location.href!==arguments[0] || document.querySelector('input[type=password],input[autocomplete=one-time-code]'))return null;
const links=[...new Set([...document.querySelectorAll('a[href]')].map(a=>a.href).filter(h=>{
 try{const u=new URL(h);return u.origin===location.origin && /\/(?:careers\/)?apply(?:\/|$)/i.test(u.pathname)}catch{return false}
}))];
return links.length===1?links[0]:null;
"""
COOKIES = r"""
if(location.hostname!=='careers.toasttab.com')return true;
const button=document.querySelector('button#consent_agree[type="button"]');
if(!button || !button.getClientRects().length)return true;
if(!/^\s*i accept\s*$/i.test(button.innerText||''))return false;
button.click();
return true;
"""


# Final click is separate from the model's plan. Only a single explicit, visible
# submit action in the same application form can be approved.
SUBMIT = r"""
if(location.href!==arguments[0] || document.querySelector('input[type=password],input[autocomplete=one-time-code]')) return null;
const candidates=Array.from(document.querySelectorAll('button[type=submit],input[type=submit],form button:not([type])')).filter(b=>{
 const f=b.form;
 if(!f||b.disabled||b.getAttribute('aria-disabled')==='true'||!b.getClientRects().length)return false;
 if(!f.querySelector('input[type=email]')||!f.querySelector('input[type=file]'))return false;
 if(f.querySelector(':invalid'))return false;
 const label=(b.innerText||b.value||'').trim();
 return /^(submit application|submit my application|send application)$/i.test(label)
});
if(candidates.length!==1)return null;
const b=candidates[0];
b.scrollIntoView({block:'center'});
return b;
"""


def file_archive(encoded,filename='CV.pdf'):
    pdf = base64.b64decode(encoded, validate=True)
    if len(pdf)>5_000_000 or not pdf.startswith(b'%PDF-'):
        raise Notice('Generate a valid PDF under 5 MB.')
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        z.writestr(filename,pdf)
    return base64.b64encode(buf.getvalue()).decode()


class Studio:
    def __init__(self):
        self.lock = threading.Lock()
        self.recording = record_once.Recording(self, file_archive)
        self.token = self.sid = self.host = self.plan = None
        self.last = self.last_ai = 0
        self.ready = False
        self.filled = self.approval = None

    def cmd(self,path,body=None):
        return grid('/session/'+self.sid+path,body)

    def script(self,script,*args):
        return self.cmd('/execute/sync',dict(script=script,args=list(args)))

    def close(self):
        self.recording.clear()
        try:
            if self.sid:
                grid('/session/'+self.sid,method='DELETE')
        except HTTPError as e:
            if e.code!=404:
                raise
        self.token = self.sid = self.host = self.plan = None
        self.ready = False
        self.filled = self.approval = None

    def top(self):
        if self.sid:
            self.cmd('/frame',{'id':None})

    def check(self):
        self.top()
        url = self.cmd('/url')
        if site(url)!=self.host:
            raise Notice('Site changed. Reopen the selected listing or use manual control.')
        return url

    def form_url_ok(self,frame_url,parent):
        if frame_url.startswith(('about:srcdoc','data:')):
            return True
        host=site(frame_url)
        return host==site(parent) or host in HOSTS

    def form_context(self):
        parent=self.check()
        found=self.script(FIND_FRAME)
        if found is None:
            raise Notice('Several application frames are open. Continue manually.')
        if isinstance(found,dict) and ELEMENT in found:
            self.cmd('/frame',{'id':found})
            frame_url=self.script('return location.href')
            if not isinstance(frame_url,str) or not self.form_url_ok(frame_url,parent):
                self.top()
                raise Notice('The application frame is not a supported employer form. Continue manually.')
            return parent,frame_url
        return parent,parent

    def cookies(self):
        self.top()
        if self.host=='careers.toasttab.com' and self.script(COOKIES) is False:
            raise Notice('Could not close the Toast cookie dialog. Check the banner, then retry.')
        time.sleep(.35)

    def wait_ready(self):
        current=''
        for _ in range(30):
            current=self.cmd('/url')
            try:
                site(current)
                if self.script("return Boolean(document.body?.innerText.trim())"):
                    return current
            except Notice:
                pass
            time.sleep(.4)
        return current

    def supported_fields(self,fields):
        return any(k in fields for k in ('full_name','first_name','last_name','resume','letter'))

    def locate(self):
        self.cookies()
        url=self.check()
        found=self.script(REVEAL,url)
        if found and self.host=='careers.toasttab.com':
            self.pause()
        else:
            time.sleep(.4)
        try:
            _,form_url=self.form_context()
            fields=self.scan(form_url)
            if self.supported_fields(fields):
                return url,fields
        except Notice:
            self.top()
        href=self.script(APPLY,self.check())
        if isinstance(href,str) and href:
            if site(href)!=self.host:
                raise Notice('Open a supported employer job page. Sign-in and other sites are manual.')
            self.cmd('/url',{'url':href})
            self.wait_ready()
            self.cookies()
            url=self.check()
        _,form_url=self.form_context()
        return url,self.scan(form_url)

    def scan(self,url):
        fields=self.script(SCAN,url)
        if not isinstance(fields,dict):
            raise Notice('Page changed or a sign-in field is present. Continue manually.')
        return {k:v[ELEMENT] for k,v in fields.items() if k in KINDS and ELEMENT in v}

    def pause(self):
        time.sleep(random.choice((2,3)))

    def run(self,data,key):
        token,op=data['token'],data['op']
        if not isinstance(token,str) or not re.fullmatch(r'[0-9a-f-]{36}',token):
            raise ValueError()
        if op=='start':
            if self.sid and time.monotonic()-self.last>300:
                self.close()
            ready=False
            for _ in range(10):
                if grid('/status').get('ready'):
                    ready=True
                    break
                time.sleep(.4)
            if self.sid or not ready:
                raise Notice('A browser is already in use. Finish that session first.')
            caps={'browserName':'chrome','pageLoadStrategy':'eager','timeouts':{'pageLoad':20000,'script':5000}}
            session=grid('/session',{'capabilities':{'alwaysMatch':caps}})
            self.sid=session['sessionId']
            self.token=token
            self.last=time.monotonic()
            try:
                self.cmd('/window/maximize',{})
            except OSError:
                pass
            return {'note':'Manual setup · The agent is off.'}
        if not self.sid or self.token!=token:
            raise Notice('No active session for this panel. Close and reopen the studio.')
        self.last=time.monotonic()
        if op=='stop':
            self.close()
            return {'note':'Browser closed.'}
        if op=='ping':
            if self.recording.plan and time.monotonic()>self.recording.expires:
                self.recording.clear()
            self.top()
            self.cmd('/window/handles')
            return {}
        if op=='ready':
            self.ready=True
            return {'note':'Setup complete. Select a task.'}
        if not self.ready:
            raise Notice('Complete manual setup first.')
        if op.startswith('record_'):
            self.top()
            if op=='record_inspect':
                self.plan=self.host=self.filled=self.approval=None
            return self.recording.run(data)
        if op=='open':
            self.recording.clear()
            self.plan=self.host=self.filled=self.approval=None
            url=data['url']
            site(url)
            if not re.search(r'/(jobs?|careers)(?:/|\?|$)',urlsplit(url).path):
                raise Notice('Choose a job listing.')
            self.top()
            self.cmd('/url',{'url':url})
            # Redirects can leave Chromium on a transient loading document.
            self.wait_ready()
            current=self.cmd('/url')
            try:
                self.host=site(current)
            except Notice:
                raise Notice('The listing opened '+current.split('?')[0]+'. Reopen a supported job page.')
            self.cookies()
            return {'note':'Opened '+self.host+' · Review the role before continuing.'}
        if not self.host:
            raise Notice('Open a supported listing first.')
        if op=='reveal':
            self.plan=self.filled=self.approval=None
            url,fields=self.locate()
            found=self.supported_fields(fields)
            return {'note':'Application section located. Check the form.' if found else 'Open Apply manually in the live browser.'}
        if op=='plan':
            self.plan=self.filled=self.approval=None
            url,fields=self.locate()
            if not self.supported_fields(fields):
                raise Notice('No supported application form found. Open Apply or continue manually.')
            values={}
            for k in KINDS:
                value=data.get('facts',{}).get(k,'')
                if not isinstance(value,str) or len(value)>250 or re.search(r'[\x00-\x1f\ue000-\uf8ff]',value):
                    raise ValueError()
                if k in fields and k not in FILES and value.strip():
                    values[k]=value.strip()
            if 'resume' in fields and data.get('pdf'):
                values['resume']=file_archive(data['pdf'])
            if 'letter' in fields:
                letter_type=self.script('return arguments[0].tagName==="TEXTAREA"?"textarea":arguments[0].type',{ELEMENT:fields['letter']})
                letter_text=data.get('letterText','')
                if letter_text and (not isinstance(letter_text,str) or len(letter_text)>8000 or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\ue000-\uf8ff]',letter_text)):
                    raise ValueError()
                if letter_type=='file' and data.get('letterPdf'):
                    values['letter']=file_archive(data['letterPdf'],'Cover-letter.pdf')
                elif letter_type=='textarea' and isinstance(letter_text,str) and letter_text.strip():
                    values['letter']=letter_text.strip()
            if not values:
                raise Notice('No empty fields match your confirmed details.')
            order=list(values)
            if data.get('ai') is True:
                if time.monotonic()-self.last_ai<5:
                    raise Notice('Please wait five seconds between requests.')
                self.last_ai=time.monotonic()
                order=choose(list(fields),list(values),key)
            if not order:
                raise Notice('No confident matches. Complete the fields manually.')
            self.plan=(url,[(k,fields[k],values[k]) for k in order])
            return {'host':site(url),'fields':order,'note':'Review the proposed fields before filling.'}
        if op=='next' and self.plan:
            url,actions=self.plan
            self.plan=None
            kind,element,value=actions[0]
            parent,form_url=self.form_context()
            if parent!=url or self.scan(form_url).get(kind)!=element:
                raise Notice('The form changed. Review the page and scan again.')
            file_field=kind in FILES and self.script('return arguments[0].type==="file"',{ELEMENT:element}) is True
            if file_field:
                value=self.cmd('/se/file',{'file':value})
                parent,form_url=self.form_context()
                if parent!=url or self.scan(form_url).get(kind)!=element:
                    raise Notice('Upload cancelled because the page changed.')
            self.pause()
            parent,form_url=self.form_context()
            if parent!=url or self.scan(form_url).get(kind)!=element:
                raise Notice('Form changed. Review before filling.')
            self.script("arguments[0].scrollIntoView({block:'center',behavior:'smooth'})",{ELEMENT:element})
            if not file_field:
                self.cmd('/element/'+quote(element,safe='')+'/click',{})
            self.cmd('/element/'+quote(element,safe='')+'/value',{'text':value})
            try:
                self.script("arguments[0].dispatchEvent(new Event('input',{bubbles:true}));arguments[0].dispatchEvent(new Event('change',{bubbles:true}))",{ELEMENT:element})
            except HTTPError:
                pass
            parent,form_url=self.form_context()
            filled=self.script(FILLED,form_url)
            info=filled.get(kind) if isinstance(filled,dict) else None
            if file_field:
                name='Cover-letter.pdf' if kind=='letter' else 'CV.pdf'
                if not info or info.get('file')!=name:
                    raise Notice('The attachment could not be verified. Check the employer form.')
            elif not info or not str(info.get('value') or '').strip():
                raise Notice('The field could not be verified. Check the employer form.')
            if len(actions)>1:
                self.plan=(url,actions[1:])
            else:
                self.filled=url
            return {'kind':kind,'more':bool(self.plan),'note':'Sent to the field. Review the form for validation errors.'}
        if op in ('review_submit','submit') and self.filled:
            url=self.check()
            if url!=self.filled:
                raise Notice('The page changed. Review and submit manually.')
            parent,form_url=self.form_context()
            if parent!=url:
                raise Notice('The page changed. Review and submit manually.')
            button=self.script(SUBMIT,form_url)
            if not isinstance(button,dict) or ELEMENT not in button:
                self.approval=None
                raise Notice('Unable to verify one ready Submit application button. Check the form and submit manually.')
            element=button[ELEMENT]
            if op=='review_submit':
                self.approval=(element,time.monotonic())
                return {'host':site(url),'note':'Review the employer page before authorizing the final click.'}
            approval=self.approval
            self.approval=None
            if (data.get('confirm') is not True or not approval or approval[0]!=element
                    or time.monotonic()-approval[1]>60 or self.check()!=url):
                raise Notice('Approval expired or the button changed. Review the form again.')
            # Consume the permission before the request, even if the result is uncertain.
            self.filled=None
            parent,form_url=self.form_context()
            if parent!=url:
                raise Notice('The page changed. Review and submit manually.')
            self.cmd('/element/'+quote(element,safe='')+'/click',{})
            return {'note':'Submit clicked once. Check the employer response before recording it. Do not retry blindly.'}
        if op=='cancel':
            self.plan=self.filled=self.approval=None
            return {'note':'Paused. Review the page and scan again to continue.'}
        raise Notice('Review a fresh plan first.')


studio=Studio()


def handle(handler,key):
    try:
        size=int(handler.headers['Content-Length'])
        if not 0<size<=7_000_000:
            raise ValueError()
        data=json.loads(handler.rfile.read(size))
        with studio.lock:
            result=studio.run(data,key)
        code=200
    except (Notice,record_once.Halt) as error:
        result,code={'error':str(error)},409
    except HTTPError as error:
        if error.code==404 and isinstance(data,dict):
            with studio.lock:
                if studio.token==data.get('token') and b'invalid session id' in error.read(2500):
                    studio.sid=studio.token=studio.host=studio.plan=None
                    studio.recording.clear()
                    studio.ready=False
                    studio.approval=studio.filled=None
        result,code={'error':'Browser command failed. Check the page or reopen the studio if your session ended.'},502
    except (KeyError,ValueError,TypeError,AttributeError):
        result,code={'error':'Invalid request or profile field.'},400
    except OSError:
        result,code={'error':'Cannot reach Selenium. Check ledger-browser on localhost port 4444.'},503
    handler.reply(json.dumps(result).encode(),code)
