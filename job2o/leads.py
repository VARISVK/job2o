"""Collect public India finance leads from explicitly selected Greenhouse boards."""
import argparse
import html
import json
import re
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen

FINANCE = re.compile(r"\b(?:acca|accountants?|accounting|audit(?:or|ing)?|tax(?:ation)?|finance|assurance|payable|receivable|financial reporting|bookkeep\w*)\b", re.I)
INDIA = re.compile(r"\b(?:India|Bengaluru|Bangalore|Mumbai|Pune|Delhi|Noida|Gurugram|Gurgaon|Chennai|Hyderabad|Kochi|Kolkata|Ahmedabad|Calicut|Kozhikode|Thiruvananthapuram)\b", re.I)

def extract(board, payload):
    for row in payload['jobs']:
        title = row['title']
        location = (row.get('location') or {}).get('name') or ''
        if not INDIA.search(location) or not FINANCE.search(title):
            continue
        plain = re.sub('<[^>]*>', ' ', html.unescape(row.get('content') or ''))
        yield dict(title=title, city=location, company=board, url=row['absolute_url'],
                   description=' '.join(html.unescape(plain).split())[:18000])

def fetch(board):
    if not re.fullmatch('[a-zA-Z0-9_-]{1,80}', board):
        raise ValueError('Expected a Greenhouse board token')
    url = f'https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true'
    req = Request(url, headers={'User-Agent':'LedgerPathPilot/0.1'})
    with urlopen(req, timeout=20) as response:
        raw = response.read(16_000_001)
        if len(raw) > 16_000_000:
            raise ValueError('Board response too large')
        return list(extract(board, json.loads(raw)))

def collect(boards, dest):
    rows = {}
    successes = 0
    for board in dict.fromkeys(boards):
        try:
            for lead in fetch(board):
                rows[lead['url']] = lead
            successes += 1
        except (KeyError, ValueError, OSError, TypeError) as error:
            print(board, str(error), file=sys.stderr)
    if not successes:
        return False
    tmp = dest.with_suffix('.tmp')
    tmp.write_text(json.dumps(list(rows.values()), ensure_ascii=False),encoding='utf-8')
    tmp.replace(dest)
    print(f'{len(rows)} leads from {successes} boards written to {dest}', flush=True)
    return True

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('boards', nargs='+')
    parser.add_argument('--watch',action='store_true',help='Refresh hourly')
    args = parser.parse_args()
    while True:
        ok = collect(args.boards, Path('leads.json'))
        if not args.watch:
            sys.exit(0 if ok else 1)
        time.sleep(3600)
