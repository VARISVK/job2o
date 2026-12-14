"""Opt-in local Selenium smoke test. No browser input goes to external sites."""
from unittest.mock import patch
from urllib.parse import quote
from uuid import uuid4
from base64 import b64encode
import form_agent as agent

def fill(studio, call, facts, pdf, letter=None):
    payload=dict(facts=facts,pdf=pdf)
    if letter:
        payload['letterPdf']=letter
    fields=call('plan',**payload)
    print(fields)
    while True:
        result=call('next')
        if not result['more']:
            break
    return fields

def main():
    studio=agent.Studio()
    token=str(uuid4())
    def call(op,**kwargs):
        return studio.run(dict(op=op,token=token,**kwargs),None)
    print(call('start'))
    try:
        try:
            call('open',url='https://stripe.com/jobs/')
            raise AssertionError('Setup gate missing')
        except agent.Notice:
            pass
        call('ready')
        html='<form onsubmit="event.preventDefault();window.testReceipt=(window.testReceipt||0)+1"><input id=full_name><input type=email><input id=city><input type=file id=resume><label>Cover letter<textarea id=cover_letter></textarea></label><button>Submit application</button></form>'
        studio.cmd('/url',{'url':'data:text/html,'+quote(html)})
        studio.host='local-test'
        pdf=b64encode(b'%PDF-1.4 test').decode()
        letter=b64encode(b'%PDF-1.4 letter').decode()
        with patch.object(agent,'site',return_value='local-test'):
            fields=fill(studio,call,{'full_name':'Test Applicant','email':'test@example.org','city':'Kochi'},pdf)
            assert set(fields['fields'])>={'full_name','email','city','resume'}
            assert studio.script("return Array.from(document.querySelectorAll('input')).map(x=>x.files?x.files[0].name:x.value)")==['Test Applicant','test@example.org','Kochi','CV.pdf']
            assert studio.script("return document.querySelector('textarea').value")==''
            fields=call('plan',facts={'full_name':'Test Applicant','email':'test@example.org','city':'Kochi'},pdf=pdf,letterText='Dear Hiring Team,\n\nPlease consider my application.')
            while call('next')['more']:
                pass
            assert 'Hiring Team' in studio.script("return document.querySelector('textarea').value")
            assert not studio.script('return Boolean(window.testReceipt)')
            call('review_submit')
            call('submit',confirm=True)
            assert studio.script('return window.testReceipt')==1
            try:
                call('submit',confirm=True)
                raise AssertionError('Duplicate submit')
            except agent.Notice:
                pass
            inner='<form><label>First name<input id=first_name></label><label>Email<input type=email></label><label>Resume<input type=file id=resume></label><label>Cover letter<input type=file id=cover_letter></label></form>'
            parent='<iframe srcdoc="'+inner.replace('"','&quot;')+'"></iframe>'
            studio.cmd('/url',{'url':'data:text/html,'+quote(parent)})
            fields=fill(studio,call,{'first_name':'Test','email':'frame@example.org'},pdf,letter)
            assert 'resume' in fields['fields'] and 'letter' in fields['fields']
            studio.form_context()
            names=studio.script("return Array.from(document.querySelectorAll('input[type=file]')).map(x=>x.files[0]&&x.files[0].name)")
            studio.top()
            assert names==['CV.pdf','Cover-letter.pdf']
            print('PASS isolated Docker form, iframe upload, cover letter, one approved submission and duplicate rejection')
    finally:
        call('stop')

if __name__=='__main__':
    main()
