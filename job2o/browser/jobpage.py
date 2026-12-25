"""Read a job post from its link (no OpenAI key needed).

Most job pages embed schema.org ``JobPosting`` data for Google. We read that;
if it is missing we fall back to the page title and visible text.
"""
from __future__ import annotations

import html
import json
import re

from . import launch_options
from .safety import public_host, public_https

EXTRACT = r"""() => ({
  ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent).slice(0, 12),
  og: document.querySelector('meta[property="og:title"]')?.content || '',
  site: document.querySelector('meta[property="og:site_name"]')?.content || '',
  title: document.title || '',
  h1: document.querySelector('h1')?.innerText || '',
  text: (document.querySelector('main') || document.body)?.innerText || ''
})"""


def _plain(value, limit: int = 18000) -> str:
    plain = re.sub(r'<[^>]*>', ' ', html.unescape(str(value or '')))
    return ' '.join(html.unescape(plain).split())[:limit]


def _postings(blobs: list[str]):
    for blob in blobs:
        try:
            data = json.loads(blob)
        except ValueError:
            continue
        items = data if isinstance(data, list) else (data.get('@graph') or [data]) if isinstance(data, dict) else []
        for item in items:
            if not isinstance(item, dict):
                continue
            kind = item.get('@type')
            if kind == 'JobPosting' or (isinstance(kind, list) and 'JobPosting' in kind):
                yield item


def _city(item: dict) -> str:
    places = item.get('jobLocation')
    places = places if isinstance(places, list) else [places] if places else []
    names = []
    for place in places:
        address = place.get('address') if isinstance(place, dict) else None
        if isinstance(address, dict):
            parts = [address.get('addressLocality'), address.get('addressRegion')]
            names.append(', '.join(str(p) for p in parts if p))
    city = '; '.join(n for n in names if n)
    if 'TELECOMMUTE' in str(item.get('jobLocationType', '')).upper():
        city = (city + ' · Remote') if city else 'Remote'
    return city[:80]


def parse(page: dict, url: str) -> dict:
    """Turn the raw page data into the fields of the Add a job form."""
    for item in _postings(page.get('ld', [])):
        org = item.get('hiringOrganization')
        company = org.get('name') if isinstance(org, dict) else org
        return {'title': _plain(item.get('title'), 160), 'company': _plain(company, 120), 'city': _city(item),
                'description': _plain(item.get('description')), 'url': url, 'source': 'structured'}
    title = (page.get('h1') or page.get('og') or page.get('title') or '').strip()
    company = (page.get('site') or '').strip()
    if not company and ' - ' in (page.get('title') or ''):
        company = page['title'].rsplit(' - ', 1)[-1].strip()
    return {'title': _plain(title, 160), 'company': _plain(company, 120), 'city': '',
            'description': _plain(page.get('text')), 'url': url, 'source': 'page'}


def read(url: str) -> dict:
    if not public_https(url):
        raise ValueError('Paste a public https job link.')
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, **launch_options())
        try:
            context = browser.new_context(service_workers='block', accept_downloads=False, locale='en-IN')
            context.route('**/*', lambda r: r.continue_() if public_https(r.request.url) or r.request.url.startswith('data:') else r.abort())
            page = context.new_page()
            page.set_default_navigation_timeout(30000)
            page.goto(url, wait_until='domcontentloaded')
            try:
                page.wait_for_function('() => document.body && document.body.innerText.trim().length > 200', timeout=12000)
            except Exception:
                pass
            # Request routing does not see redirects, so check where the page ended up.
            if not public_host(page.url):
                raise ValueError('That link leads to a private address.')
            final = page.url if public_https(page.url) else url
            return parse(page.evaluate(EXTRACT), final)
        finally:
            browser.close()
