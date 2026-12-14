"""LinkedIn setup, people search and referral messages.

* Setup opens a real browser window on LinkedIn. The user signs in there
  themselves. The session is kept in a local browser profile, so the app never
  sees or stores the password.
* Assist mode (default) opens the person's profile, fills in the note and
  leaves the window open so the user presses Send.
* Auto mode (opt-in in Settings) presses Send itself, with daily limits and
  random pauses. LinkedIn's User Agreement does not allow automated messaging,
  and accounts can be restricted, so it is off unless the user turns it on.
"""
from __future__ import annotations

import json
import random
import re
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from urllib.parse import quote, urlsplit

from .. import config
from ..browser import launch_options
from ..rag.store import store

LOGIN = 'https://www.linkedin.com/login'
FEED = 'https://www.linkedin.com/feed/'


class LinkedInError(Exception):
    def __init__(self, message: str, status: int = 409):
        super().__init__(message)
        self.status = status


def profile_url(url: str) -> str:
    """Normalise a LinkedIn /in/ profile URL or return ''."""
    try:
        u = urlsplit(url.strip())
    except (ValueError, AttributeError):
        return ''
    if u.scheme != 'https' or not re.fullmatch(r'([a-z]{2,3}\.)?linkedin\.com', (u.hostname or '').lower()):
        return ''
    if u.username or u.password or u.port or not re.fullmatch(r'/in/[^/]+/?', u.path):
        return ''
    return 'https://www.linkedin.com' + u.path.rstrip('/').lower() + '/'


class Log:
    """Local record of LinkedIn actions, used for daily limits."""

    def __init__(self, path: Path):
        self.path = path
        with self._db() as db:
            db.execute('create table if not exists actions(ts real, day text, kind text, profile text, mode text, result text)')

    @contextmanager
    def _db(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.path)
        try:
            with db:
                yield db
        finally:
            db.close()

    def add(self, kind: str, profile: str, mode: str, result: str) -> None:
        with self._db() as db:
            db.execute('insert into actions values (?,?,?,?,?,?)',
                       (time.time(), date.today().isoformat(), kind, profile, mode, result))

    def sent_today(self, kind: str) -> int:
        with self._db() as db:
            return db.execute("select count(*) from actions where day=? and kind=? and mode='auto' and result='sent'",
                              (date.today().isoformat(), kind)).fetchone()[0]

    def recent(self, limit: int = 30) -> list[dict]:
        with self._db() as db:
            rows = db.execute('select ts, kind, profile, mode, result from actions order by ts desc limit ?', (limit,)).fetchall()
        return [dict(zip(('ts', 'kind', 'profile', 'mode', 'result'), r)) for r in rows]


class Agent:
    def __init__(self):
        self.busy = threading.Lock()
        self.note = ''
        self.state_path = config.data_dir() / 'linkedin.json'
        self.profile_dir = config.data_dir() / 'browser-profile' / 'linkedin'
        self.log = Log(config.data_dir() / 'linkedin.sqlite3')

    # ------------------------------------------------------------ helpers
    def _state(self) -> dict:
        try:
            return json.loads(self.state_path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return {}

    def _save_state(self, **changes) -> None:
        state = {**self._state(), **changes}
        self.state_path.write_text(json.dumps(state), encoding='utf-8')

    def _selectors(self, name: str) -> list[str]:
        pattern = store().portals.get('linkedin', {})
        learned = store().learned.get('www.linkedin.com', {}).get('steps', {}).get(name, [])
        return list(dict.fromkeys(learned + pattern.get('network', {}).get(name, [])))

    def _find(self, page, name: str, timeout: float = 6):
        """First visible element for a named LinkedIn control, from the pattern store."""
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            for selector in self._selectors(name):
                try:
                    loc = page.locator(selector)
                    if loc.count() and loc.first.is_visible():
                        return loc.first
                except Exception:
                    continue
            time.sleep(.3)
        return None

    def _context(self, pw, headless: bool):
        self.profile_dir.mkdir(parents=True, exist_ok=True)
        return pw.chromium.launch_persistent_context(
            str(self.profile_dir), headless=headless, **launch_options(), viewport={'width': 1280, 'height': 860}, locale='en-IN')

    @staticmethod
    def _signed_in(context) -> bool:
        return any(c['name'] == 'li_at' and 'linkedin.com' in c['domain'] for c in context.cookies())

    def _run(self, target, *args) -> None:
        if not self.busy.acquire(blocking=False):
            raise LinkedInError('A LinkedIn window is already open. Finish there first.')

        def wrapper():
            try:
                from playwright.sync_api import sync_playwright
                with sync_playwright() as pw:
                    target(pw, *args)
            except LinkedInError as exc:
                self.note = str(exc)
            except Exception:
                self.note = 'LinkedIn window closed or the page changed. Try again.'
            finally:
                self.busy.release()
        threading.Thread(target=wrapper, daemon=True).start()

    # ------------------------------------------------------------ status
    def status(self) -> dict:
        s = config.load()
        state = self._state()
        return {'connected': bool(state.get('connected')), 'since': state.get('since'), 'busy': self.busy.locked(),
                'note': self.note, 'mode': s.linkedin_mode,
                'today': {'invites': self.log.sent_today('connect'), 'messages': self.log.sent_today('message')},
                'limits': {'invites': s.linkedin_daily_invites, 'messages': s.linkedin_daily_messages},
                'recent': self.log.recent(10)}

    # ------------------------------------------------------------ setup
    def setup(self) -> None:
        self.note = 'Sign in to LinkedIn in the window that just opened.'
        self._run(self._setup)

    def _setup(self, pw) -> None:
        context = self._context(pw, headless=False)
        try:
            page = context.pages[0] if context.pages else context.new_page()
            page.goto(FEED if self._signed_in(context) else LOGIN, wait_until='domcontentloaded')
            end = time.monotonic() + 600
            while time.monotonic() < end:
                if self._signed_in(context) and '/login' not in page.url and '/checkpoint' not in page.url:
                    self._save_state(connected=True, since=date.today().isoformat())
                    self.note = 'LinkedIn connected. You can close the window.'
                    page.goto(FEED, wait_until='domcontentloaded')
                    time.sleep(2)
                    return
                if page.is_closed():
                    break
                time.sleep(1)
            self.note = 'LinkedIn sign-in was not completed. Press Set up LinkedIn to try again.'
        finally:
            context.close()

    def disconnect(self) -> None:
        if self.busy.locked():
            raise LinkedInError('Close the open LinkedIn window first.')
        import shutil
        shutil.rmtree(self.profile_dir, ignore_errors=True)
        self._save_state(connected=False, since=None)
        self.note = 'LinkedIn disconnected and the local session deleted.'

    # ------------------------------------------------------------ search
    def find_people(self, company: str, keywords: str) -> list[dict]:
        """Search people at a company. Runs in the background browser and returns results."""
        if not self._state().get('connected'):
            raise LinkedInError('Set up LinkedIn first.', 412)
        company, keywords = company.strip()[:120], keywords.strip()[:120]
        if not company:
            raise ValueError()
        if not self.busy.acquire(timeout=1):
            raise LinkedInError('A LinkedIn window is already open. Finish there first.')
        try:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as pw:
                context = self._context(pw, headless=True)
                try:
                    if not self._signed_in(context):
                        self._save_state(connected=False)
                        raise LinkedInError('Your LinkedIn session expired. Set up LinkedIn again.', 412)
                    page = context.new_page()
                    query = quote(' '.join(filter(None, [company, keywords])))
                    page.goto(f'https://www.linkedin.com/search/results/people/?keywords={query}', wait_until='domcontentloaded')
                    time.sleep(random.uniform(2.5, 4))
                    people = page.evaluate(r"""() => {
                      const seen = new Set(), out = [];
                      for (const a of document.querySelectorAll('a[href*="/in/"]')) {
                        const url = a.href.split('?')[0];
                        if (seen.has(url)) continue;
                        const card = a.closest('li') || a.parentElement;
                        const name = (a.innerText || '').split('\n')[0].trim();
                        if (!name || name.length > 80 || /^linkedin member$/i.test(name)) continue;
                        seen.add(url);
                        const lines = (card?.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
                        out.push({name, url, headline: lines.find(l => l !== name && l.length > 12 && !/^(connect|message|follow|view)/i.test(l)) || ''});
                        if (out.length >= 10) break;
                      }
                      return out;
                    }""")
                    return [p for p in people if profile_url(p['url'])]
                finally:
                    context.close()
        finally:
            self.busy.release()

    # ------------------------------------------------------------ messages
    def send(self, url: str, text: str, kind: str) -> dict:
        target = profile_url(url)
        if not target or kind not in ('connect', 'message') or not isinstance(text, str):
            raise ValueError()
        text = text.strip()
        if not 0 < len(text) <= (300 if kind == 'connect' else 2000):
            raise LinkedInError('Connection notes must be under 300 characters.' if kind == 'connect' else 'Message is empty or too long.', 422)
        if not self._state().get('connected'):
            raise LinkedInError('Set up LinkedIn first.', 412)
        settings = config.load()
        auto = settings.linkedin_mode == 'auto'
        if auto:
            limit = settings.linkedin_daily_invites if kind == 'connect' else settings.linkedin_daily_messages
            if self.log.sent_today(kind) >= limit:
                raise LinkedInError(f'Daily limit of {limit} reached. Try again tomorrow.', 429)
        self.note = 'Opening LinkedIn…'
        self._run(self._send, target, text, kind, auto)
        return {'mode': 'auto' if auto else 'assist'}

    def _send(self, pw, url: str, text: str, kind: str, auto: bool) -> None:
        context = self._context(pw, headless=auto and config.load().headless)
        try:
            page = context.pages[0] if context.pages else context.new_page()
            page.goto(url, wait_until='domcontentloaded')
            time.sleep(random.uniform(2, 4))
            if '/login' in page.url or '/checkpoint' in page.url:
                self._save_state(connected=False)
                raise LinkedInError('Your LinkedIn session expired. Set up LinkedIn again.')
            box = self._open_box(page, kind)
            if not box:
                self.log.add(kind, url, 'auto' if auto else 'assist', 'not-found')
                raise LinkedInError('Could not find the ' + ('Connect' if kind == 'connect' else 'Message') +
                                    ' button on this profile. You may already be connected, or need to message instead.')
            box.click()
            if kind == 'connect':
                box.fill(text)
            else:
                page.keyboard.insert_text(text)
            time.sleep(random.uniform(.8, 1.6))
            if not auto:
                self.note = 'Check the message in the LinkedIn window and press Send yourself.'
                self.log.add(kind, url, 'assist', 'prepared')
                end = time.monotonic() + 300
                while time.monotonic() < end and not page.is_closed():
                    time.sleep(1)
                return
            button = self._find(page, 'send_invite' if kind == 'connect' else 'send_message')
            if not button:
                self.log.add(kind, url, 'auto', 'not-sent')
                raise LinkedInError('Send button not found. Nothing was sent.')
            button.click()
            time.sleep(random.uniform(2, 4))
            self.log.add(kind, url, 'auto', 'sent')
            self.note = 'Sent. Waiting a little before the next one keeps your account safer.'
            time.sleep(random.uniform(20, 45))
        finally:
            context.close()

    def _open_box(self, page, kind: str):
        if kind == 'message':
            button = self._find(page, 'message')
            if not button:
                return None
            button.click()
            return self._find(page, 'message_box', 8)
        button = self._find(page, 'connect', 3)
        if not button:
            more = self._find(page, 'more', 3)
            if more:
                more.click()
                button = self._find(page, 'menu_connect', 3)
        if not button:
            return None
        button.click()
        note = self._find(page, 'add_note', 5)
        if note:
            note.click()
        return self._find(page, 'note_box', 5)


_agent: Agent | None = None


def agent() -> Agent:
    global _agent
    if _agent is None:
        _agent = Agent()
    return _agent
