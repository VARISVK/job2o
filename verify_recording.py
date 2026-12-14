"""Run the two recording workflows on offline fixtures with a real Docker browser."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import quote
from uuid import uuid4
import subprocess
import threading
import form_agent
import local_agent
import record_once


JOB='https://www.linkedin.com/jobs/view/1000000001/'
PROFILE='https://www.linkedin.com/in/studio-test/'
START="""<!doctype html><meta charset=utf-8><p>Offline browser test</p>
<script>window.clicks=0;function done(){clicks++;document.querySelector('dialog').close()}</script>"""
EASY=START+"""
<main><h1>Audit Assistant</h1><a href="/company/test/">Sample company</a>
<button aria-label="Easy Apply to Audit Assistant at Sample company" onclick="d.showModal()">Easy Apply</button></main>
<dialog id=d><h2>Apply to Sample company</h2>
<section id=contact><label>Email<input name=email type=email required></label>
<button onclick="contact.hidden=true;cv.hidden=false">Next</button></section>
<section id=cv hidden><label>Resume<input type=file id=resume accept=".pdf" onchange="chosen.textContent=this.files[0].name"></label>
<button onclick="cv.hidden=true;review.hidden=false">Review</button></section>
<section id=review hidden><p>Review your application</p><label>Follow Sample company<input type="checkbox" checked id="follow"></label><button onclick="done()">Submit application</button></section>
<div id=chosen></div></dialog>
"""
NOTE=START+"""
<main><section><h1>Sample Person</h1>
<button aria-label="Invite Sample Person to connect" onclick="d.showModal()">Connect</button></section>
<button aria-label="Invite Other Person to connect" onclick="window.wrong=true">Connect</button></main>
<dialog id=d><h2>Invitation to Sample Person</h2>
<button onclick="this.hidden=true;note.hidden=false">Add a note</button>
<button onclick="window.wrong=true">Send without a note</button>
<section id=note hidden><textarea maxlength=200></textarea>
<button onclick="done()">Send</button></section></dialog>
"""
TARGETS={JOB:EASY, PROFILE:NOTE}
original=record_once.canonical


class Fixture(form_agent.Studio):
    def __init__(self,path):
        super().__init__()
        self.recording.folder=Path(path)
        self.sent=[]
        self.loaded=None

    def target(self,url,kind):
        if self.loaded and url==self.loaded[0]:
            return self.loaded[1]
        return original(url,kind)

    def cmd(self,path,body=None):
        if path=='/url' and body is not None:
            url=body['url']
            page='data:text/html;charset=utf-8,'+quote(TARGETS[url],safe='')
            self.loaded=(page,url)
            body={'url':page}
        return super().cmd(path,body)

    def run(self,data,key):
        result=super().run(data,key)
        if result.get('done'):
            assert self.script("return window.clicks===1 && !window.wrong")
            if self.loaded[1]==JOB:
                assert self.script("return document.querySelector('input[type=email]').value==='test@example.org' && resume.files[0].size>100 && chosen.textContent===resume.files[0].name && !follow.checked")
            else:
                assert self.script("return document.querySelector('textarea').value==='Hello, Sample. Could we connect?'")
            self.sent.append(self.loaded[1])
        return result


def negative(browser):
    token=str(uuid4())
    def call(op,**kw):
        return browser.run(dict(token=token,op=op,**kw),None)
    call('start')
    try:
        call('ready')
        for scenario in ('replaced','screening','duplicate','changed','password'):
            info=call('record_inspect',kind='easy',url=JOB,company='Sample company',title='Audit Assistant')
            args=dict(proof=info['proof'],confirm=True,pdf='JVBERi0xLg==',facts={'email':'test@example.org'})
            if scenario=='replaced':
                browser.script("const b=document.querySelector('button');b.replaceWith(b.cloneNode(true))")
            elif scenario=='duplicate':
                browser.script("const b=document.querySelector('button'); b.after(b.cloneNode(true))")
            elif scenario=='changed':
                browser.cmd('/url',{'url':PROFILE})
            elif scenario=='password':
                browser.script("document.body.insertAdjacentHTML('afterbegin','<input type=password>')")
            elif scenario=='screening':
                call('record_run',**args)
                browser.script("d.insertAdjacentHTML('afterbegin','<h3>Additional questions</h3>')")
            try:
                call('record_step' if scenario=='screening' else 'record_run',**args)
            except record_once.Halt as error:
                assert browser.script('return window.clicks')==0
                print('PASS',scenario,str(error),flush=True)
            else:
                raise AssertionError(scenario)
    finally:
        call('stop')


def main():
    nonce=uuid4().hex
    class FixtureServer(local_agent.Local):
        def do_GET(self):
            if self.path=='/fixture-id':
                return self.reply(nonce.encode(),200,'text/plain')
            super().do_GET()
    with TemporaryDirectory() as directory, local_agent.LocalServer(('127.0.0.1',0),FixtureServer) as server:
        browser=Fixture(directory)
        with patch.object(record_once,'canonical',browser.target),patch.object(form_agent,'studio',browser):
            negative(browser)
            local_agent.CV_KEY=None
            local_agent.KEY=None
            local_agent.HOST='127.0.0.1:'+str(server.server_port)
            local_agent.ORIGIN='http://'+local_agent.HOST
            threading.Thread(target=server.serve_forever,daemon=True).start()
            try:
                subprocess.run(['node','verify-recording.cjs',local_agent.ORIGIN,nonce],check=True,timeout=100)
                assert browser.sent==[JOB,PROFILE]
                assert not browser.sid
                assert Fixture(directory).recording.available()=={'easy':False,'note':False}
                print('PASS one final click for each action, persistent limit, Docker session closed')
            finally:
                server.shutdown()
                browser.close()


if __name__=='__main__':
    main()
