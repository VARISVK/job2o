"""One short-lived browser worker per local computer session."""
import json
import os
from pathlib import Path
import subprocess
import threading
import time

current = None


class Run:
    def __init__(self, data):
        self.writer=threading.Lock()
        self.token = data['token']
        self.last = time.monotonic()
        self.state = dict(mode='starting', note='Launching browser', frame='', history=[])
        self.live = data.get('practice') is False
        worker = 'embedded.cjs' if self.live else 'computer.cjs'
        self.proc = subprocess.Popen(
            ['node', str(Path(__file__).with_name(worker))],
            env={k:v for k,v in os.environ.items() if k.upper() in {
                'PATH','SYSTEMROOT','WINDIR','HOMEDRIVE','HOMEPATH','USERPROFILE',
                'TEMP','TMP','LOCALAPPDATA','APPDATA','PROGRAMFILES','PROGRAMFILES(X86)',
                'PROGRAMW6432','COMSPEC','PATHEXT','SYSTEMDRIVE','USERNAME','PUBLIC',
                'PROCESSOR_ARCHITECTURE','DISPLAY','HOME','LANG'}},
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        threading.Thread(target=self.read, daemon=True).start()
        threading.Thread(target=self.watch, daemon=True).start()
        self.send(data)

    def read(self):
        try:
            for row in self.proc.stdout:
                event = json.loads(row)
                if 'note' in event:
                    event['history'] = (self.state['history'] + [event['note']])[-12:]
                self.state = {**self.state, **event}
        finally:
            if self.state['mode'] != 'error':
                self.state = dict(mode='stopped', note='Browser closed', frame='', history=[])

    def watch(self):
        while self.proc.poll() is None:
            time.sleep(3)
            if time.monotonic() - self.last > 180:
                self.close()
                return

    def send(self, data):
        with self.writer:
            self.proc.stdin.write(json.dumps(data).encode() + b'\n')
            self.proc.stdin.flush()

    def close(self):
        try:
            self.send({'action': 'stop'})
        except OSError:
            pass
        try:
            self.proc.wait(timeout=4)
        except subprocess.TimeoutExpired:
            self.proc.kill()


def handle(handler):
    global current
    try:
        size = int(handler.headers['Content-Length'])
        if not 0 < size <= 7000000:
            return handler.reply(b'{}', 413)
        data = json.loads(handler.rfile.read(size))
        token, action = data['token'], data['action']
        if not isinstance(token, str) or len(token) != 36:
            raise ValueError()
        if action == 'start':
            if current and current.proc.poll() is None:
                return handler.reply(b'{}', 409)
            if not isinstance(data.get('practice'), bool):
                raise ValueError()
            current = Run(data)
        elif not current or current.token != token:
            return handler.reply(b'{}', 404)
        elif action == 'stop':
            current.close()
            current = None
            return handler.reply(b'{"mode":"stopped"}')
        elif action == 'interact' and current.live and size <= 16000:
            current.last = time.monotonic()
            current.send(data)
            return handler.reply(b'{}')
        elif action in ('pause', 'resume', 'take', 'attach') and not current.live:
            current.send({'action': action})
        elif action != 'poll':
            raise ValueError()
        current.last = time.monotonic()
        result = json.dumps(current.state).encode()
    except (ValueError, KeyError, TypeError, OSError):
        return handler.reply(b'{}', 400)
    handler.reply(result)
