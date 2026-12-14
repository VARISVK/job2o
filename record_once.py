"""One approved recording per action. Only the studio's fresh Docker session is used."""
import json
import re
import secrets
from pathlib import Path
from time import monotonic, sleep
from urllib.parse import quote, urlsplit

SCRIPT = Path(__file__).with_name('recording_controls.js').read_text(encoding='utf-8-sig')
ELEMENT = 'element-6066-11e4-a52e-4f735466cecf'
DONE = {'submit': 'Submit application', 'invite': 'Send invitation'}
LABEL = {'apply':'Easy Apply', 'connect':'Connect', 'add':'Add a note',
         'write':'Entered the approved note', 'next':'Next', 'review':'Review',
         'skip_follow':'Cleared optional company follow',
         'upload':'Attached the selected CV', 'email':'Entered email',
         'first_name':'Entered first name', 'last_name':'Entered last name',
         'full_name':'Entered full name', **DONE}
STOP = {'manual':'A question, selection or field needs your review. Continue manually.',
        'identity':'The visible job, company or profile could not be matched exactly.',
        'ambiguous':'Several controls matched. No click made.',
        'verification':'Sign-in or verification is required. Handle it yourself.',
        'existing':'A dialog is already open. Close it before inspection.',
        'changed':'The page changed. Inspect the correct target again.',
        'wait':'No unique supported button appeared. Continue manually.'}


class Halt(Exception):
    pass


def canonical(url, kind):
    u=urlsplit(url)
    if u.scheme!='https' or u.netloc not in ('linkedin.com','www.linkedin.com'):
        raise Halt('Use a direct HTTPS LinkedIn link.')
    if kind=='easy':
        m=re.fullmatch(r'/jobs/view/(?:[a-zA-Z0-9-]+-)?([0-9]{1,20})/?',u.path)
        if m:
            return 'https://www.linkedin.com/jobs/view/'+m[1]+'/'
    elif kind=='note' and re.fullmatch(r'/in/[a-zA-Z0-9_-]{1,120}/?',u.path):
        return 'https://www.linkedin.com'+u.path.rstrip('/')+'/'
    raise Halt('Use the full /jobs/view/ or /in/ link for the selected task.')


def text(value, limit=180):
    if (not isinstance(value,str) or not value.strip() or len(value)>limit
            or re.search(r'[\x00-\x1f\x7f\ue000-\uf8ff]',value)):
        raise Halt('Use a short, nonempty, single line of plain text.')
    return value.strip()


class Recording:
    def __init__(self,studio,archive,folder=None):
        self.browser=studio
        self.archive=archive
        self.folder=folder or Path(__file__).parent
        self.clear()

    def clear(self):
        self.plan=None
        self.proof=None
        self.pdf=None
        self.armed=False
        self.previous=None
        self.left=0
        self.expires=0

    def marker(self,kind):
        if kind not in ('easy','note'):
            raise Halt('Choose a valid recording task.')
        return self.folder / ('.recording-'+kind+'.used')

    def available(self):
        return {k:not self.marker(k).exists() for k in ('easy','note')}

    def check(self):
        href=self.browser.cmd('/url')
        if re.search(r'/(login|checkpoint|authwall|uas|challenge)(/|$)',urlsplit(href).path):
            raise Halt(STOP['verification'])
        if canonical(href,self.plan['kind'])!=self.plan['url']:
            raise Halt(STOP['changed'])
        return href

    def scan(self):
        """The only CDP expression is our bundled read-only inspector. No user JavaScript."""
        args=json.dumps(self.plan,ensure_ascii=True)
        value=self.browser.cmd('/goog/cdp/execute',{
            'cmd':'Runtime.evaluate','params':{
                'expression':'('+SCRIPT+')('+args+',null)',
                'returnByValue':True,'silent':True,'timeout':2000}})
        action=value.get('result',{}).get('value')
        if action not in LABEL and action not in STOP:
            raise Halt('Could not inspect this document. Continue manually.')
        return action

    def element(self,action):
        if self.check()!=self.plan['href']:
            raise Halt(STOP['changed'])
        el=self.browser.script('return ('+SCRIPT+')(arguments[0], arguments[1])',self.plan,action)
        if not isinstance(el,dict) or ELEMENT not in el:
            raise Halt('The control changed before the action. Continue manually.')
        return '/element/'+quote(el[ELEMENT],safe='')

    def inspect(self,data):
        self.clear()
        kind=data['kind']
        if self.marker(kind).exists():
            raise Halt('This recording has been used. Assisted mode is available.')
        url=canonical(data['url'],kind)
        self.plan=dict(kind=kind,url=url,started=False,facts={})
        if kind=='easy':
            self.plan.update(title=text(data['title']),company=text(data['company']))
        else:
            self.plan.update(name=text(data['name']))
        self.browser.cmd('/url',{'url':url})
        for _ in range(16):
            self.plan['href']=self.check()
            action=self.scan()
            if action not in ('identity','wait'):
                break
            sleep(.4)
        if action!=('apply' if kind=='easy' else 'connect'):
            raise Halt(STOP.get(action,STOP['manual']))
        self.previous=self.element(action)
        self.proof=secrets.token_hex(16)
        self.expires=monotonic()+120
        return {'proof':self.proof,'note':LABEL[action]+' found on the selected page. Review the target before starting.'}

    def arm(self,data):
        if self.armed or data.get('confirm') is not True:
            raise Halt('A fresh approval is required.')
        p=self.plan
        if p['kind']=='easy':
            for k in ('full_name','first_name','last_name','email'):
                if data['facts'].get(k):
                    p['facts'][k]=text(data['facts'][k],250)
            if not p['facts'].get('email'):
                raise Halt('Confirm your application email first.')
            p['filename']='Job2O-'+secrets.token_hex(4)+'.pdf'
            self.pdf=self.archive(data['pdf'],p['filename'])
        else:
            p['note']=text(data['note'],200)
        self.armed=True
        self.left=18
        self.expires=monotonic()+120

    def step(self):
        p=self.plan
        if not self.armed or self.left<=0 or self.marker(p['kind']).exists():
            raise Halt('No remaining approval. Continue manually.')
        self.left-=1
        if self.check()!=p['href']:
            raise Halt(STOP['changed'])
        for _ in range(12):
            action=self.scan()
            if action!='wait':
                break
            sleep(.35)
        if action in STOP:
            raise Halt(STOP[action])
        path=self.element(action)
        if not p['started'] and path!=self.previous:
            raise Halt('The inspected button was replaced. Inspect again.')
        if p['started'] and (action in ('apply','connect') or self.previous==path and self.last_action==action):
            raise Halt('Page did not advance. Verify the current step manually.')
        if monotonic()>self.expires:
            raise Halt('Recording approval expired.')
        self.previous=path
        self.last_action=action
        p['started']=True
        if action in DONE:
            # Reserve the irreversible action before the WebDriver call. A timeout
            # or a server restart must never cause a second click.
            marker=self.marker(p['kind'])
            try:
                with marker.open('x',encoding='ascii') as file:
                    file.write('Final click reserved. Check the outcome manually.\n')
            except OSError:
                raise Halt('Could not reserve a unique final click. No retry.')
            self.clear()
            try:
                self.browser.cmd(path+'/click',{})
            except Exception:
                raise Halt('Result unknown. Check LinkedIn. Automatic retry is disabled.') from None
            return {'done':True,'note':DONE[action]+' clicked once. Verify receipt on LinkedIn before recording it.'}
        if action=='upload':
            if p.get('uploaded') or not self.pdf:
                raise Halt('Check the attachment manually.')
            remote=self.browser.cmd('/se/file',{'file':self.pdf})
            if self.element(action)!=path:
                raise Halt(STOP['changed'])
            self.browser.cmd(path+'/value',{'text':remote})
            self.pdf=None
            p['uploaded']=True
        elif action=='write':
            if p.get('written'):
                raise Halt('Check your note manually.')
            self.browser.cmd(path+'/value',{'text':p['note']})
            p['written']=True
        elif action in p['facts']:
            self.browser.cmd(path+'/value',{'text':p['facts'][action]})
        elif action in ('apply','connect','add','review','next','skip_follow'):
            self.browser.cmd(path+'/click',{})
            if action=='skip_follow':
                p['unfollowed']=True
            if action=='review':
                p['reviewed']=True
        else:
            raise Halt(STOP['manual'])
        return {'done':False,'note':LABEL[action]}

    def run(self,data):
        op=data['op']
        if op=='record_status':
            return self.available()
        if op=='record_cancel':
            self.clear()
            return {'note':'Stopped. Continue manually.'}
        try:
            if op=='record_inspect':
                return self.inspect(data)
            if (not self.plan or not self.proof or self.proof!=data.get('proof')
                    or monotonic()>self.expires):
                raise Halt('Inspect the target again before starting.')
            if op=='record_run':
                self.arm(data)
            elif op!='record_step':
                raise Halt('Unknown action.')
            return self.step()
        except Exception:
            self.clear()
            raise
