"""The live application browser.

One headless Chromium per session, streamed to the app as screenshots so it
works the same on a laptop and on a VPS. The user can click, scroll and type
in the stream. Autofill uses the RAG pattern store first, then a generic label
scan. The agent never presses a final Submit button: the user reviews and
submits in the live view.
"""
from __future__ import annotations

import base64
import queue
import random
import re
import threading
import time
from urllib.parse import urljoin, urlsplit

from .. import config
from ..rag.store import store
from . import fields as F
from . import launch_options
from .safety import public_host, public_https

WIDTH, HEIGHT = 1280, 820
KEYS = {'Enter', 'Backspace', 'Delete', 'Tab', 'Shift+Tab', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowLeft',
        'ArrowRight', 'Home', 'End', 'PageDown', 'PageUp', 'Control+a'}


PRACTICE = '''<!doctype html><meta charset="utf-8"><style>body{font:16px Arial;color:#152a41;background:#f4f8fb}
main{margin:28px auto;padding:26px 42px;max-width:655px;background:white;border-radius:14px}small{color:#087eb9;font-weight:bold;letter-spacing:2px}
label{display:block;margin-top:19px}input{display:block;border:1px solid #bccddd;border-radius:6px;width:100%;padding:10px;margin-top:5px;font:inherit;box-sizing:border-box}</style>
<main><small>LOCAL PRACTICE FORM</small><h1>{title}</h1><div>{company}</div><form>
<label>Full name<input id="full_name"></label><label>Email<input type="email" id="email"></label>
<label>City<input id="city"></label><label>Resume (PDF)<input type="file" accept=".pdf" id="resume"></label>
<label>Why do you want this role?<input id="why"></label></form><p>This form stays on this computer. No submission.</p></main>'''


def _esc(text) -> str:
    return str(text).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')[:200]


# True for a control inside a form with fields to fill: clicking it could submit the application.
SUBMITS_FORM = '''e => {
 const form = e.form || e.closest('form,[role="form"]');
 return !!form && !!form.querySelector(
   'input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=search]), textarea, select');
}'''
# True when contact details or a file are already in place, with or without a <form>.
FORM_STARTED = '''() => [...document.querySelectorAll('input')].some(
 e => (['email', 'tel'].includes(e.type) && e.value) || (e.type === 'file' && e.files.length))'''


class Stop(Exception):
    pass


def pdf_bytes(encoded) -> bytes | None:
    if not isinstance(encoded, str) or not encoded:
        return None
    try:
        data = base64.b64decode(encoded, validate=True)
    except ValueError:
        return None
    return data if len(data) <= 5_000_000 and data.startswith(b'%PDF-') else None


class LiveSession(threading.Thread):
    def __init__(self, data: dict):
        super().__init__(daemon=True)
        self.token = data['token']
        self.job = data
        self.commands: queue.Queue = queue.Queue()
        self.last = time.monotonic()
        self.stopping = False
        self.state = dict(mode='starting', note='Launching browser', frame='', history=[], questions=[])
        self.page = None
        self._last_frame = ''
        self._form_url = None

    # ------------------------------------------------------------ state
    def emit(self, **event) -> None:
        if 'note' in event:
            event['history'] = (self.state['history'] + [event['note']])[-12:]
        self.state = {**self.state, **event}

    def report(self, note: str) -> None:
        self.emit(mode='browsing', note=note)

    def send(self, data: dict) -> None:
        self.last = time.monotonic()
        self.commands.put(data)

    def close(self) -> None:
        self.stopping = True
        self.commands.put({'action': 'stop'})

    def alive(self) -> bool:
        return self.is_alive() and not self.stopping

    # ------------------------------------------------------------ thread
    def run(self) -> None:
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            self.emit(mode='error', note='Playwright is not installed. Run the installer again.')
            return
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(headless=True, **launch_options())
                try:
                    self._session(browser)
                finally:
                    browser.close()
        except Stop:
            pass
        except Exception:
            if not self.stopping:
                self.emit(mode='error', note='Unable to load the site. Check your connection or open the listing yourself.')
        finally:
            if self.state.get('mode') != 'error':
                self.emit(mode='stopped', note='Browser closed', frame='')
            self.stopping = True

    def _session(self, browser) -> None:
        url = self.job.get('url', '')
        if self.job.get('practice') is True:
            return self._practice(browser)
        if not public_https(url):
            self.emit(mode='error', note='Open a public https job link.')
            return
        context = browser.new_context(viewport={'width': WIDTH, 'height': HEIGHT}, accept_downloads=False,
                                      service_workers='block', locale='en-IN')
        context.route('**/*', self._route)
        page = self.page = context.new_page()
        page.set_default_timeout(4000)
        page.set_default_navigation_timeout(30000)
        page.on('dialog', lambda d: d.dismiss())
        page.on('popup', self._popup)
        self.emit(mode='starting', note='Opening ' + urlsplit(url).hostname)
        page.goto(url, wait_until='domcontentloaded')
        try:
            page.wait_for_function('() => document.body && document.body.innerText.trim()', timeout=30000)
        except Exception:
            pass
        self._leave_private_page()
        portal = store().detect(page.url, self._html())
        self.portal = portal
        self.emit(portal=portal['name'] if portal else '')
        self.report(('Detected ' + portal['name'] + ' · ' if portal else '') + 'Live page · Click, scroll or type directly in the browser.')
        if self.job.get('autofill') is True:
            self._safe(self.fill)
        idle = time.monotonic()
        while not self.stopping:
            try:
                cmd = self.commands.get(timeout=.19)
            except queue.Empty:
                cmd = None
            if cmd:
                if cmd.get('action') == 'stop':
                    raise Stop()
                if cmd.get('action') == 'interact' and isinstance(cmd.get('event'), dict):
                    self._safe(lambda: self.interact(cmd['event']))
                idle = time.monotonic()
            self.frame()
            if time.monotonic() - self.last > 180 and time.monotonic() - idle > 180:
                raise Stop()

    def _practice(self, browser) -> None:
        context = browser.new_context(viewport={'width': WIDTH, 'height': HEIGHT}, offline=True)
        context.route('**/*', lambda route: route.abort())
        page = self.page = context.new_page()
        page.set_content(PRACTICE.replace('{title}', _esc(self.job.get('title', 'Practice role')))
                         .replace('{company}', _esc(self.job.get('company', ''))))
        self.portal = None
        self.job['autofill'] = True
        self.emit(mode='running', note='Local practice form · Nothing is sent anywhere')
        self._safe(self.fill)
        self.emit(mode='review', note=self.state['note'] + ' · Practice only')
        while not self.stopping:
            try:
                cmd = self.commands.get(timeout=.25)
            except queue.Empty:
                cmd = None
            if cmd and cmd.get('action') == 'stop':
                raise Stop()
            self.frame()
            if time.monotonic() - self.last > 180:
                raise Stop()

    def _safe(self, fn) -> None:
        try:
            fn()
        except Stop:
            raise
        except Exception:
            self.report('Could not complete that action. Check the current page.')

    def _route(self, route) -> None:
        req = route.request
        if not public_https(req.url) and not req.url.startswith(('data:', 'blob:')):
            return route.abort()
        return route.continue_()

    def _popup(self, tab) -> None:
        target = tab.url
        try:
            tab.close()
        except Exception:
            pass
        if public_https(target):
            self.commands.put({'action': 'interact', 'event': {'op': 'goto', 'url': target, 'address': self.page.url}})

    def _html(self) -> str:
        try:
            return self.page.content()
        except Exception:
            return ''

    def gate(self) -> None:
        """Let stop commands through during long fills."""
        try:
            while True:
                cmd = self.commands.get_nowait()
                if cmd.get('action') == 'stop':
                    raise Stop()
                self.commands.put(cmd)
                break
        except queue.Empty:
            pass
        if self.stopping:
            raise Stop()

    def _leave_private_page(self) -> None:
        """Request routing does not see redirects, so never show a private page we landed on."""
        url = self.page.url
        if url.startswith(('http:', 'https:')) and not public_host(url):
            self.page.goto('about:blank')
            self._last_frame = ''
            self.emit(frame='')
            self.report('Blocked a redirect to a private address.')

    def frame(self) -> None:
        page = self.page
        try:
            self._leave_private_page()
            info = page.evaluate('() => ({title: document.title.slice(0, 140), scrollY: window.scrollY, ready: !!document.body?.innerText.trim()})')
            if not info['ready']:
                return
            shot = base64.b64encode(page.screenshot(type='jpeg', quality=80, timeout=3500)).decode()
            if shot != self._last_frame:
                self._last_frame = shot
                self.emit(frame=shot, address=page.url, width=WIDTH, height=HEIGHT, **info)
        except Stop:
            raise
        except Exception:
            pass

    # ------------------------------------------------------------ user input
    def interact(self, event: dict) -> None:
        page, op = self.page, event.get('op')
        if event.get('address') != page.url:
            return
        if op in ('click', 'wheel'):
            x, y = event.get('x'), event.get('y')
            if not all(isinstance(n, (int, float)) and 0 <= n <= 1 for n in (x, y)):
                return
            px, py = min(WIDTH - 1, x * WIDTH), min(HEIGHT - 1, y * HEIGHT)
            page.mouse.move(px, py)
            if op == 'click':
                page.mouse.click(px, py)
            elif isinstance(event.get('dy'), (int, float)):
                page.mouse.wheel(0, max(-1800, min(1800, event['dy'])))
        elif op == 'type' and isinstance(event.get('text'), str) and len(event['text']) <= 2000:
            page.keyboard.insert_text(event['text'])
        elif op == 'key' and event.get('key') in KEYS:
            page.keyboard.press(event['key'])
        elif op == 'answers' and self.job.get('autofill') is True and isinstance(event.get('answers'), list):
            self.job['answers'] = [a for a in event['answers'][:20] if isinstance(a, dict)]
            self.fill()
        elif op in ('back', 'forward', 'reload'):
            getattr(page, {'back': 'go_back', 'forward': 'go_forward', 'reload': 'reload'}[op])(wait_until='domcontentloaded')
            self.report('Live page · ' + urlsplit(page.url).hostname)
        elif op == 'goto' and public_https(event.get('url', '')):
            page.goto(event['url'], wait_until='domcontentloaded')
        self._last_frame = ''

    # ------------------------------------------------------------ autofill
    def _visible_one(self, frame, selector: str):
        try:
            loc = frame.locator(selector)
            if loc.count() != 1:
                return None
            el = loc.first
            if el.evaluate("e => e.type === 'file'") or el.is_visible():
                return el
        except Exception:
            return None
        return None

    def _click_step(self, step: str) -> bool:
        """Click a navigation step (apply, cookie) from the pattern store, else by visible text."""
        page = self.page
        for frame in page.frames:
            for selector in store().selectors(self.portal, page.url, step):
                el = self._visible_one(frame, selector)
                if el and not (step == 'apply' and el.evaluate(SUBMITS_FORM)):
                    el.scroll_into_view_if_needed()
                    el.click(timeout=3500)
                    return True
        if step == 'apply':
            for role in ('button', 'link'):
                loc = page.get_by_role(role, name=re.compile(F.APPLY_TEXT, re.I))
                try:
                    if loc.count() >= 1 and loc.first.is_visible() and not loc.first.evaluate(SUBMITS_FORM):
                        href = loc.first.get_attribute('href') or ''
                        if href and not href.startswith('#') and not public_https(urljoin(page.url, href)):
                            continue
                        loc.first.scroll_into_view_if_needed()
                        loc.first.click(timeout=3500)
                        return True
                except Exception:
                    continue
        return False

    def scan(self) -> list[dict]:
        """Find the application form's fields across the page and its frames."""
        rows: list[dict] = []
        for frame in self.page.frames:
            try:
                handles = frame.locator(F.CANDIDATES).element_handles()[:200]
            except Exception:
                continue
            for el in handles:
                try:
                    meta = el.evaluate(F.DESCRIBE)
                except Exception:
                    continue
                if meta:
                    rows.append({**meta, 'el': el, 'frame': frame})
        # Pattern selectors win over the generic scan for known portals.
        for kind in ('first_name', 'last_name', 'full_name', 'email', 'phone', 'city', 'linkedin', 'resume', 'letter'):
            if any(r['kind'] == kind for r in rows):
                continue
            for frame in self.page.frames:
                for selector in store().selectors(self.portal, self.page.url, kind):
                    el = self._visible_one(frame, selector)
                    if el and not el.evaluate('e => !!e.value'):
                        rows.append({'kind': kind, 'label': F.NAMES[kind], 'file': kind in ('resume', 'letter'),
                                     'selector': selector, 'el': el.element_handle(), 'frame': frame,
                                     'required': False, 'accept': '', 'maxLength': -1, 'group': -2})
                        break
                else:
                    continue
                break
        useful = [r for r in rows if r['kind'] in ('first_name', 'last_name', 'full_name', 'email', 'resume')]
        # A form filled earlier only has its unanswered questions left.
        if not useful and self._form_url != self.page.url:
            return []
        # Keep one control per kind; duplicate questions are left for the user.
        seen, unique = {}, []
        for r in rows:
            key = (r['kind'], r['label'] if r['kind'] == 'question' else '')
            seen[key] = seen.get(key, 0) + 1
        for r in rows:
            key = (r['kind'], r['label'] if r['kind'] == 'question' else '')
            if seen[key] == 1:
                unique.append(r)
        return unique

    def _form_started(self) -> bool:
        if self._form_url == self.page.url:
            return True
        for frame in self.page.frames:
            try:
                if frame.evaluate(FORM_STARTED):
                    return True
            except Exception:
                continue
        return False

    def fill(self) -> None:
        job, page = self.job, self.page
        key = config.openai_key()
        facts = {'full_name': job.get('name'), 'email': job.get('email'), 'city': job.get('city'),
                 **{k: v for k, v in (job.get('facts') or {}).items() if isinstance(v, str)}}
        files = {}
        for kind, name, encoded in (('resume', 'CV.pdf', job.get('pdf')), ('letter', 'Cover-letter.pdf', job.get('letterPdf'))):
            data = pdf_bytes(encoded)
            if data:
                files[kind] = {'name': name, 'mimeType': 'application/pdf', 'buffer': data}
        letter_text = job.get('letterText').strip() if isinstance(job.get('letterText'), str) else ''
        answers = {a.get('label'): a.get('value') for a in job.get('answers') or [] if isinstance(a.get('value'), str)}

        self.report('Finding the application form…')
        rows: list[dict] = []
        clicked = False
        for attempt in range(24):
            self.gate()
            rows = self.scan()
            if rows:
                break
            if not clicked and attempt in (1, 6) and not self._form_started():
                self._click_step('cookie')
                if self._click_step('apply'):
                    clicked = True
                    self.report('Clicked Apply…')
                    page.wait_for_load_state('domcontentloaded')
            time.sleep(.4)
            self.frame()
        if not rows:
            if self._form_started():
                return self.report('Nothing left to fill · Review and press Submit yourself')
            note = 'No application form found yet. '
            if self.portal and self.portal.get('notes'):
                note += self.portal['notes'] + ' '
            return self.report(note + 'Use the live view, then press Autofill again.')

        self._form_url = page.url
        missing, skipped = [], []
        count, attached, letter_status = 0, False, ''
        for row in rows:
            self.gate()
            kind, label, el = row['kind'], row['label'], row['el']
            if kind == 'question':
                mapped = store().classify_label(label, key)
                if mapped and (facts.get(mapped) or '').strip():
                    kind = mapped
            if row['file']:
                value = files.get(kind)
            elif kind == 'letter':
                value = letter_text
            else:
                raw = facts.get(kind) if kind != 'question' else answers.get(label)
                value = raw.strip() if isinstance(raw, str) else ''
            if not value:
                if kind == 'question':
                    missing.append(row)
                elif kind == 'resume' or (kind == 'letter' and row.get('required')):
                    skipped.append(F.NAMES[kind])
                continue
            try:
                self.report(('Attaching ' + value['name'] if row['file'] else 'Filling ' + F.NAMES.get(kind, 'your answer')) + '…')
                el.evaluate("e => (e.getClientRects().length ? e : (e.labels?.[0] || e.parentElement))?.scrollIntoView({block:'center'})")
                time.sleep(random.uniform(.35, .7))
                self.frame()
                if row['file']:
                    accept = (row.get('accept') or '').lower()
                    if accept and not any(t.strip() in ('.pdf', 'application/pdf', 'application/*', '*/*') for t in accept.split(',')):
                        raise ValueError('pdf not accepted')
                    el.set_input_files(value)
                    if not el.evaluate('(e, n) => e.files?.[0]?.name === n', value['name']):
                        raise ValueError()
                    if kind == 'resume':
                        attached = True
                    else:
                        letter_status = 'Cover letter attached'
                else:
                    if row.get('maxLength', -1) not in (-1, None) and 0 < row['maxLength'] < len(value):
                        raise ValueError()
                    el.fill(value, timeout=2500)
                    el.evaluate('e => e.blur()')
                    if not el.evaluate('e => !!e.value'):
                        raise ValueError()
                    if kind == 'letter':
                        letter_status = 'Cover letter filled'
                    count += 1
                if row.get('selector') and not self.portal:
                    store().learn(page.url, kind, row['selector'])
            except Stop:
                raise
            except Exception:
                skipped.append(F.NAMES.get(kind, 'An answer'))
        self.emit(questions=[r['label'] for r in missing][:12])
        if missing:
            try:
                missing[0]['el'].evaluate("e => e.scrollIntoView({block:'center'})")
            except Exception:
                pass
        self.report(' · '.join(filter(None, [
            f'{count} fields filled', 'PDF attached' if attached else '', letter_status,
            f'{len(missing)} questions need your answers' if missing else '',
            'Check ' + ', '.join(dict.fromkeys(skipped)) if skipped else '',
            'Review and press Submit yourself'])))


# ---------------------------------------------------------------- registry

_current: LiveSession | None = None
_lock = threading.Lock()


def handle(data: dict) -> tuple[int, dict]:
    """The /computer protocol used by the web UI."""
    global _current
    token, action = data.get('token'), data.get('action')
    if not isinstance(token, str) or len(token) != 36:
        return 400, {}
    with _lock:
        if action == 'start':
            if _current and _current.alive():
                return 409, {}
            if not isinstance(data.get('practice'), bool):
                return 400, {}
            _current = LiveSession(data)
            _current.start()
            return 200, _current.state
        if not _current or _current.token != token:
            return 404, {}
        _current.last = time.monotonic()
        if action == 'stop':
            _current.close()
            _current = None
            return 200, {'mode': 'stopped'}
        if action == 'interact':
            _current.send({'action': 'interact', 'event': data.get('event')})
            return 200, {}
        if action in ('pause', 'resume', 'take', 'attach'):
            return 200, _current.state
        if action != 'poll':
            return 400, {}
        return 200, _current.state
