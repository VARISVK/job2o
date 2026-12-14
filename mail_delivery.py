"""Optional single-user Gmail delivery. No stored passwords or refresh tokens."""
from base64 import b64decode, urlsafe_b64encode
from email.message import EmailMessage
from contextlib import closing
import hashlib
import re
import sqlite3
import time

def connect(client_path):
    from google_auth_oauthlib.flow import InstalledAppFlow
    from google.auth.transport.requests import AuthorizedSession
    flow=InstalledAppFlow.from_client_secrets_file(client_path,scopes=['https://www.googleapis.com/auth/gmail.send'])
    credentials=flow.run_local_server(host='127.0.0.1',port=0,access_type='online',prompt='select_account')
    return AuthorizedSession(credentials)

def deliver(payload,session,ledger):
    recipient=payload['recipient']
    if not re.fullmatch(r'[\w.+-]+@[\w.-]+\.[a-z]{2,}',recipient,re.I|re.ASCII):
        raise ValueError('Invalid address')
    pdf=b64decode(payload['base64'],validate=True)
    if not pdf.startswith(b'%PDF-') or len(pdf)>5000000:
        raise ValueError('Invalid attachment')
    if not payload['job'] or not payload['subject'].strip() or not payload['body'].strip():
        raise ValueError('Missing fields')
    msg=EmailMessage()
    msg['To']=recipient
    msg['Subject']=payload['subject']
    msg.set_content(payload['body'])
    msg.add_attachment(pdf,maintype='application',subtype='pdf',filename='CV.pdf')
    raw=urlsafe_b64encode(msg.as_bytes()).decode('ascii')
    key=hashlib.sha256(payload['job'].strip().casefold().encode()).hexdigest()
    with closing(sqlite3.connect(ledger)) as con, con:
        con.execute('CREATE TABLE IF NOT EXISTS attempts (job TEXT PRIMARY KEY, created INTEGER, receipt TEXT)')
        con.execute('INSERT INTO attempts VALUES (?,?,NULL)',(key,int(time.time())))
    result=session.post('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',json={'raw':raw},timeout=30)
    result.raise_for_status()
    receipt=result.json()['id']
    if not receipt:
        raise ValueError('No receipt')
    with closing(sqlite3.connect(ledger)) as con, con:
        con.execute('UPDATE attempts SET receipt=? WHERE job=?',(receipt,key))
    return receipt
