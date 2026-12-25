"""Local web server for the Job2O desktop app.

It listens on 127.0.0.1 only. Never expose it to the internet: it controls a
browser and holds your OpenAI key. On a VPS, reach it through an SSH tunnel.
"""
from __future__ import annotations

import json
import threading
import time

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, Response

from . import __version__, ai, config, leads
from .browser import session
from .linkedin.agent import LinkedInError, agent
from .rag.store import store

BUNDLE = ('application.js', 'targets.js', 'domain.js', 'network.js', 'automation.js', 'computer.js',
          'letter.js', 'linkedin.js', 'settings.js', 'app.js')
VENDOR = {'/reader.mjs': 'pdf.min.mjs', '/reader.worker.mjs': 'pdf.worker.min.mjs', '/zip.mjs': 'fflate.mjs',
          '/vendor/pdfmake.min.js': 'pdfmake.min.js', '/vendor/vfs_fonts.js': 'vfs_fonts.js'}

app = FastAPI(title='Job2O', version=__version__, docs_url=None, redoc_url=None, openapi_url=None)
ALLOWED_HOSTS: set[str] = set()
_last_ai = 0.0
_ai_lock = threading.Lock()


def configure(host: str, port: int) -> None:
    ALLOWED_HOSTS.clear()
    ALLOWED_HOSTS.update({f'127.0.0.1:{port}', f'localhost:{port}'})
    if host not in ('127.0.0.1', 'localhost'):
        ALLOWED_HOSTS.add(f'{host}:{port}')


def reply(body, status: int = 200) -> JSONResponse:
    return JSONResponse(body, status_code=status, headers={'Cache-Control': 'no-store'})


@app.middleware('http')
async def guard(request: Request, call_next):
    """Block DNS-rebinding and cross-site requests to the local API."""
    host = request.headers.get('host', '')
    if ALLOWED_HOSTS and host not in ALLOWED_HOSTS:
        return reply({}, 403)
    # Other sites may link to the app, but not call its API (searches can spend the OpenAI key).
    if request.url.path != '/' and request.headers.get('sec-fetch-site') in ('cross-site', 'same-site'):
        return reply({}, 403)
    if request.method == 'POST':
        origin = request.headers.get('origin', '')
        if origin.split('://', 1)[-1] not in ALLOWED_HOSTS or \
                request.headers.get('content-type', '').split(';')[0] != 'application/json':
            return reply({}, 403)
    response = await call_next(request)
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['X-Content-Type-Options'] = 'nosniff'
    return response


async def body(request: Request, limit: int) -> dict:
    raw = await request.body()
    if not 0 < len(raw) <= limit:
        raise ValueError('size')
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError()
    return data


# ---------------------------------------------------------------- page

def page() -> str:
    web = config.WEB
    read = lambda name: (web / name).read_text(encoding='utf-8')
    has_key = bool(config.openai_key())
    flags = {'localComputer': True, 'hasStudio': False, 'localReader': True, 'cvAI': has_key,
             'gmailEnabled': False, 'localDrafts': has_key, 'job2oVersion': __version__}
    script = ''.join(f'window.{k}={json.dumps(v)};' for k, v in flags.items())
    html = read('index.html')
    html = html.replace("script-src 'unsafe-inline'",
                        "script-src 'unsafe-inline' 'self'; worker-src 'self' blob:; img-src data: blob:; connect-src 'self'")
    html = html.replace('/*CSS*/', read('style.css'))
    html = html.replace('/*JS*/', script + '\n' + '\n'.join(read(f) for f in BUNDLE))
    html = html.replace('</body>', '<script src="/vendor/pdfmake.min.js"></script><script src="/vendor/vfs_fonts.js"></script></body>')
    return html


@app.get('/', response_class=HTMLResponse)
def index():
    return HTMLResponse(page(), headers={'Cache-Control': 'no-store'})


@app.get('/reader.mjs')
@app.get('/reader.worker.mjs')
@app.get('/zip.mjs')
@app.get('/vendor/pdfmake.min.js')
@app.get('/vendor/vfs_fonts.js')
def vendor(request: Request):
    path = config.WEB / 'vendor' / VENDOR[request.url.path]
    if not path.is_file():
        return Response('// missing vendor file: run the installer', media_type='text/javascript', status_code=404)
    return Response(path.read_bytes(), media_type='text/javascript', headers={'Cache-Control': 'max-age=3600'})


@app.get('/favicon.ico')
def favicon():
    return Response(status_code=204)


# ---------------------------------------------------------------- browser

@app.post('/computer')
async def computer(request: Request):
    try:
        data = await body(request, 7_000_000)
    except ValueError:
        return reply({}, 400)
    status, result = session.handle(data)
    return reply(result, status)


# ---------------------------------------------------------------- AI

async def ai_call(request: Request, operation, limit: int = 120_000):
    global _last_ai
    key = config.openai_key()
    if not key:
        return reply({'error': 'Add your OpenAI API key in Settings first.'}, 503)
    with _ai_lock:
        if time.monotonic() - _last_ai < 3:
            return reply({'error': 'Please wait a few seconds between requests.'}, 429)
        _last_ai = time.monotonic()
    try:
        data = await body(request, limit)
        import anyio
        return reply(await anyio.to_thread.run_sync(operation, data, key))
    except ai.AIError as exc:
        return reply({'error': str(exc)}, exc.status)
    except (ValueError, KeyError, TypeError):
        return reply({'error': 'Invalid request.'}, 422)


@app.post('/tailor')
async def tailor(request: Request):
    return await ai_call(request, ai.generate)


@app.post('/writing')
async def writing(request: Request):
    return await ai_call(request, ai.writing)


@app.post('/draft')
async def draft(request: Request):
    return await ai_call(request, ai.rewrite, 12_000)


@app.post('/cover-letter')
async def cover_letter(request: Request):
    return await ai_call(request, ai.cover_letter)


# ---------------------------------------------------------------- leads

@app.get('/leads')
def get_leads():
    return reply(dict(leads.feed.snapshots))


@app.get('/api/jobs/status')
def jobs_status():
    return reply(leads.feed.status())


@app.post('/api/jobs/refresh')
async def jobs_refresh(request: Request):
    leads.feed.trigger()
    return reply({'started': True})


@app.post('/api/job-from-url')
async def job_from_url(request: Request):
    import anyio
    from .browser import jobpage
    try:
        data = await body(request, 4000)
        return reply(await anyio.to_thread.run_sync(jobpage.read, str(data.get('url', ''))))
    except ValueError as exc:
        return reply({'error': str(exc) if str(exc) not in ('size', '') else 'Paste a public https job link.'}, 422)
    except Exception:
        return reply({'error': 'Could not read that page. Open it in the live browser, or add the job by hand.'}, 502)


# ---------------------------------------------------------------- settings

@app.get('/api/settings')
def get_settings():
    key = config.openai_key()
    return reply({**config.load().public(), 'has_key': bool(key), 'has_adzuna': bool(config.env('ADZUNA_APP_ID') and config.env('ADZUNA_APP_KEY')),
                  'default_sources': leads.default_sources(),
                  'key_hint': ('…' + key[-4:]) if key else '', 'data_dir': str(config.DATA)})


@app.post('/api/settings')
async def post_settings(request: Request):
    try:
        data = await body(request, 20_000)
        if 'openai_key' in data:
            if not isinstance(data['openai_key'], str):
                raise ValueError('Invalid key')
            config.save_openai_key(data.pop('openai_key'))
        for field, name in (('adzuna_app_id', 'ADZUNA_APP_ID'), ('adzuna_app_key', 'ADZUNA_APP_KEY')):
            if field in data:
                if not isinstance(data[field], str):
                    raise ValueError('Invalid value')
                config.save_secret(name, data.pop(field).strip())
                leads.feed.trigger()
        before = config.load().job_sources
        config.update(data)
        if config.load().job_sources != before or 'skip_default_sources' in data:
            leads.feed.trigger()
    except ValueError as exc:
        return reply({'error': str(exc) or 'Invalid settings.'}, 422)
    return get_settings()


@app.post('/api/settings/test-key')
async def test_key(request: Request):
    key = config.openai_key()
    if not key:
        return reply({'ok': False, 'error': 'No key saved yet.'}, 200)
    import anyio
    try:
        await anyio.to_thread.run_sync(lambda: ai.respond('Reply with the single word OK.', 'ping', key, max_tokens=16))
        return reply({'ok': True})
    except ai.AIError as exc:
        messages = {401: 'The key was rejected. Check it on platform.openai.com.',
                    403: 'This key has no access to the model. Check project permissions.',
                    429: 'No credit left or rate limited. Check billing on platform.openai.com.'}
        return reply({'ok': False, 'error': messages.get(exc.status, str(exc))})


# ---------------------------------------------------------------- LinkedIn

def li_error(exc: Exception):
    if isinstance(exc, LinkedInError):
        return reply({'error': str(exc)}, exc.status)
    return reply({'error': 'Invalid request.'}, 422)


@app.get('/api/linkedin/status')
def li_status():
    return reply(agent().status())


@app.post('/api/linkedin/setup')
async def li_setup(request: Request):
    try:
        agent().setup()
    except LinkedInError as exc:
        return li_error(exc)
    return li_status()


@app.post('/api/linkedin/disconnect')
async def li_disconnect(request: Request):
    try:
        agent().disconnect()
    except LinkedInError as exc:
        return li_error(exc)
    return li_status()


@app.post('/api/linkedin/find')
async def li_find(request: Request):
    import anyio
    try:
        data = await body(request, 4000)
        people = await anyio.to_thread.run_sync(agent().find_people, str(data.get('company', '')), str(data.get('keywords', '')))
    except (LinkedInError, ValueError) as exc:
        return li_error(exc)
    return reply({'people': people})


@app.post('/api/linkedin/send')
async def li_send(request: Request):
    try:
        data = await body(request, 8000)
        result = agent().send(str(data.get('url', '')), data.get('text'), str(data.get('kind', '')))
    except (LinkedInError, ValueError) as exc:
        return li_error(exc)
    return reply(result)


# ---------------------------------------------------------------- RAG

@app.get('/api/rag/portals')
def rag_portals():
    s = store()
    return reply({'portals': [{'id': p['id'], 'name': p['name'], 'fields': sorted(p.get('fields', {})),
                               'steps': sorted(p.get('steps', {}))} for p in s.portals.values()],
                  'learned_hosts': sorted(s.learned)})


@app.get('/api/rag/search')
def rag_search(q: str = '', k: int = 5):
    q = q.strip()[:300]
    if not q:
        return reply({'results': []})
    hits = store().search(q, k=max(1, min(k, 20)), key=config.openai_key())
    return reply({'results': [{'id': d.id, 'portal': d.portal, 'kind': d.kind, 'selectors': d.selectors,
                               'score': round(s, 3)} for d, s in hits]})


@app.get('/api/health')
def health():
    return reply({'ok': True, 'version': __version__})


def start_background() -> None:
    threading.Thread(target=leads.feed.loop, daemon=True).start()

