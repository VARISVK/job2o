"""Job discovery from public job-board APIs. No OpenAI key is needed.

Sources are written as ``type:token``:

* ``greenhouse:razorpay``  boards-api.greenhouse.io (public, no key)
* ``lever:cred``           api.lever.co (public, no key)
* ``ashby:example``        api.ashbyhq.com posting API (public, no key)
* Adzuna (optional)        broad India coverage; free app id and key from
                           https://developer.adzuna.com/ saved in Settings.

Only finance / ACCA-type roles in India (or remote India) are kept.
"""
from __future__ import annotations

import html
import json
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from . import config

FINANCE = re.compile(r"\b(?:acca|fcca|accountants?|accounting|audit(?:or|ing)?|tax(?:ation)?|finance|financial|assurance|payable|receivable|payroll|treasury|controller|bookkeep\w*|reconciliation|fp&a|ifrs|gst|tds)\b", re.I)
INDIA = re.compile(r"\b(?:India|Bengaluru|Bangalore|Mumbai|Pune|Delhi|New Delhi|NCR|Noida|Gurugram|Gurgaon|Chennai|Hyderabad|Kochi|Cochin|Kolkata|Ahmedabad|Calicut|Kozhikode|Thiruvananthapuram|Trivandrum|Jaipur|Chandigarh|Indore|Coimbatore|Remote)\b", re.I)
REMOTE_ONLY = re.compile(r"^\s*remote\s*$", re.I)
SPEC = re.compile(r'(greenhouse|lever|ashby):([A-Za-z0-9_-]{1,80})')
TIMEOUT = 20
MAX_BYTES = 16_000_000
UA = {'User-Agent': 'Job2O/1.0 (open-source job assistant)'}


def _get(url: str) -> object:
    with urlopen(Request(url, headers=UA), timeout=TIMEOUT) as res:
        raw = res.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError('Response too large')
    return json.loads(raw)


def _text(value: str | None, limit: int = 18000) -> str:
    plain = re.sub(r'<[^>]*>', ' ', html.unescape(value or ''))
    return ' '.join(html.unescape(plain).split())[:limit]


def wanted(title: str, location: str, description: str = '') -> bool:
    if not FINANCE.search(title):
        return False
    return bool(INDIA.search(location or '')) or bool(INDIA.search(title))


def lead(title, city, company, url, description, source) -> dict:
    return dict(title=title.strip()[:160], city=(city or 'India').strip()[:80], company=company,
                url=url, description=_text(description), source=source)


def pretty(token: str) -> str:
    return re.sub(r'[-_]+', ' ', token).title()


# ---------------------------------------------------------------- fetchers

def greenhouse(token: str) -> list[dict]:
    data = _get(f'https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true')
    out = []
    for row in data['jobs']:
        loc = (row.get('location') or {}).get('name') or ''
        if wanted(row['title'], loc):
            out.append(lead(row['title'], loc, pretty(token), row['absolute_url'], row.get('content'), f'greenhouse:{token}'))
    return out


def extract(board, payload):
    """Kept for compatibility with the original collector tests."""
    for row in payload['jobs']:
        loc = (row.get('location') or {}).get('name') or ''
        if wanted(row['title'], loc):
            yield lead(row['title'], loc, board, row['absolute_url'], row.get('content'), f'greenhouse:{board}')


def lever(token: str) -> list[dict]:
    data = _get(f'https://api.lever.co/v0/postings/{token}?mode=json')
    out = []
    for row in data:
        cats = row.get('categories') or {}
        locs = cats.get('allLocations') or [cats.get('location') or '']
        loc = ', '.join(l for l in locs if l)
        if wanted(row['text'], loc):
            out.append(lead(row['text'], loc, pretty(token), row['hostedUrl'],
                            row.get('descriptionPlain') or row.get('description'), f'lever:{token}'))
    return out


def ashby(token: str) -> list[dict]:
    data = _get(f'https://api.ashbyhq.com/posting-api/job-board/{token}')
    out = []
    for row in data['jobs']:
        loc = ', '.join(filter(None, [row.get('location'), *[s.get('location') if isinstance(s, dict) else s
                                                               for s in row.get('secondaryLocations') or []]]))
        if row.get('isRemote') and not loc:
            loc = 'Remote'
        if wanted(row['title'], loc):
            out.append(lead(row['title'], loc, pretty(token), row['jobUrl'],
                            row.get('descriptionPlain') or row.get('descriptionHtml'), f'ashby:{token}'))
    return out


ADZUNA_QUERIES = ('accountant', 'audit', 'tax', 'finance', 'ACCA', 'accounts payable', 'financial analyst')


def adzuna(app_id: str, app_key: str) -> list[dict]:
    seen, out = set(), []
    for what in ADZUNA_QUERIES:
        query = urlencode({'app_id': app_id, 'app_key': app_key, 'results_per_page': 50, 'what': what,
                           'sort_by': 'date', 'max_days_old': 30, 'content-type': 'application/json'},
                          quote_via=quote)
        data = _get(f'https://api.adzuna.com/v1/api/jobs/in/search/1?{query}')
        for row in data.get('results', []):
            url = row.get('redirect_url') or ''
            if url in seen or not url.startswith('https://'):
                continue
            title = _text(row.get('title'), 160)
            loc = (row.get('location') or {}).get('display_name') or 'India'
            seen.add(url)
            out.append(lead(title, loc, (row.get('company') or {}).get('display_name') or 'Employer', url,
                            row.get('description'), 'adzuna'))
    return out


FETCHERS = {'greenhouse': greenhouse, 'lever': lever, 'ashby': ashby}


def fetch(spec: str) -> list[dict]:
    """Fetch one source. A bare token is treated as a Greenhouse board."""
    m = SPEC.fullmatch(spec) or SPEC.fullmatch('greenhouse:' + spec)
    if not m:
        raise ValueError('Expected a source like greenhouse:token')
    return FETCHERS[m[1]](m[2])


# ---------------------------------------------------------------- scheduler

DEFAULTS = Path(__file__).with_name('sources.json')


def default_sources() -> list[str]:
    try:
        return [s for s in json.loads(DEFAULTS.read_text(encoding='utf-8')) if SPEC.fullmatch(s)]
    except (OSError, ValueError):
        return []


def all_sources() -> list[str]:
    settings = config.load()
    extra = [s for s in settings.job_sources if SPEC.fullmatch(s)]
    base = [] if settings.skip_default_sources else default_sources()
    return list(dict.fromkeys(extra + base))


class Feed:
    """Background refresher. Results live in ``snapshots`` and ``status``."""

    def __init__(self):
        self.snapshots: dict[str, dict] = {}
        self.errors: dict[str, str] = {}
        self.refreshing = False
        self.last_run = 0.0
        self.wake = threading.Event()
        self.lock = threading.Lock()

    def _one(self, spec: str) -> None:
        try:
            self.snapshots[spec] = {'checked': time.time(), 'rows': fetch(spec), 'stale': False}
            self.errors.pop(spec, None)
        except Exception as exc:  # any network or format problem means "try again later"
            self.snapshots[spec] = {**self.snapshots.get(spec, {'rows': [], 'checked': 0}), 'stale': True}
            self.errors[spec] = type(exc).__name__ + (f' {exc.code}' if hasattr(exc, 'code') else '')

    def _adzuna(self) -> None:
        app_id, app_key = config.env('ADZUNA_APP_ID'), config.env('ADZUNA_APP_KEY')
        if not (app_id and app_key):
            self.snapshots.pop('adzuna', None)
            self.errors.pop('adzuna', None)
            return
        try:
            self.snapshots['adzuna'] = {'checked': time.time(), 'rows': adzuna(app_id, app_key), 'stale': False}
            self.errors.pop('adzuna', None)
        except Exception as exc:
            self.snapshots['adzuna'] = {**self.snapshots.get('adzuna', {'rows': [], 'checked': 0}), 'stale': True}
            self.errors['adzuna'] = type(exc).__name__ + (f' {exc.code}' if hasattr(exc, 'code') else '')

    def refresh(self) -> None:
        with self.lock:
            if self.refreshing:
                return
            self.refreshing = True
        try:
            specs = all_sources()
            for gone in [k for k in self.snapshots if k != 'adzuna' and k not in specs]:
                self.snapshots.pop(gone, None)
                self.errors.pop(gone, None)
            with ThreadPoolExecutor(8) as pool:
                list(pool.map(self._one, specs))
            self._adzuna()
            self.last_run = time.time()
        finally:
            self.refreshing = False

    def trigger(self) -> None:
        self.wake.set()

    def loop(self) -> None:
        while True:
            self.refresh()
            self.wake.wait(3600)
            self.wake.clear()

    def status(self) -> dict:
        sources = [{'id': k, 'ok': not v.get('stale'), 'count': len(v['rows']), 'error': self.errors.get(k, '')}
                   for k, v in sorted(dict(self.snapshots).items())]
        return {'refreshing': self.refreshing, 'last_run': self.last_run, 'sources': sources,
                'roles': sum(s['count'] for s in sources if s['ok']),
                'reachable': sum(1 for s in sources if s['ok']), 'total': len(sources),
                'adzuna': bool(config.env('ADZUNA_APP_ID') and config.env('ADZUNA_APP_KEY'))}


feed = Feed()
