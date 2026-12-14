"""A small local RAG store of job-portal page patterns.

Instead of sending a whole page (DOM) to a model to work out where the
buttons and fields are, the agent:

1. detects which portal it is on (Workday, Greenhouse, Lever ...) from the
   address and a few markers in the page,
2. retrieves that portal's known selectors for each step (Apply button,
   name/email/phone fields, resume upload, Next, Submit),
3. falls back to a generic label scan only when nothing matches, and
4. saves selectors that worked on a new site, so the store grows with use.

Retrieval is hybrid: BM25-style keyword scoring always works offline; when an
OpenAI key is set, cosine similarity over cached embeddings is blended in.
"""
from __future__ import annotations

import hashlib
import json
import math
import re
import threading
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

from .. import config

PATTERNS = Path(__file__).with_name('patterns')
STEPS = ('apply', 'next', 'submit', 'consent', 'cookie')
FIELD_KINDS = ('first_name', 'last_name', 'full_name', 'email', 'phone', 'city', 'linkedin',
               'years', 'resume', 'letter')
TOKEN = re.compile(r'[a-z0-9]+')


def tokens(text: str) -> list[str]:
    return TOKEN.findall(text.lower())


@dataclass
class Doc:
    id: str
    portal: str
    kind: str          # 'portal', 'field:<kind>' or 'step:<step>'
    text: str
    selectors: list[str]

    @property
    def digest(self) -> str:
        return hashlib.sha1(self.text.encode()).hexdigest()


class Store:
    def __init__(self, folder: Path = PATTERNS, learned: Path | None = None):
        self.lock = threading.Lock()
        self.folder = folder
        self.learned_path = learned
        self.reload()

    # ------------------------------------------------------------ loading
    def reload(self) -> None:
        self.portals: dict[str, dict] = {}
        for path in sorted(self.folder.glob('*.json')):
            data = json.loads(path.read_text(encoding='utf-8'))
            self.portals[data['id']] = data
        self.learned: dict[str, dict] = {}
        if self.learned_path and self.learned_path.is_file():
            try:
                self.learned = json.loads(self.learned_path.read_text(encoding='utf-8'))
            except ValueError:
                self.learned = {}
        self.docs = self._documents()
        self._index()
        self.vectors: dict[str, list[float]] = {}

    def _documents(self) -> list[Doc]:
        docs: list[Doc] = []
        for pid, p in self.portals.items():
            head = f"{p['name']} {' '.join(p.get('aliases', []))}"
            docs.append(Doc(f'{pid}/portal', pid, 'portal',
                            f"{head} {p.get('description', '')} {' '.join(p['match'].get('hosts', []))}", []))
            for kind, sel in p.get('fields', {}).items():
                words = ' '.join(FIELD_WORDS.get(kind, [kind]))
                docs.append(Doc(f'{pid}/field/{kind}', pid, f'field:{kind}', f'{head} field {kind} {words}', sel))
            for step, sel in p.get('steps', {}).items():
                docs.append(Doc(f'{pid}/step/{step}', pid, f'step:{step}', f"{head} button {step} {' '.join(STEP_WORDS.get(step, []))}", sel))
        for host, entry in self.learned.items():
            for kind, sel in entry.get('fields', {}).items():
                docs.append(Doc(f'learned:{host}/field/{kind}', 'learned:' + host, f'field:{kind}',
                                f"{host} learned field {kind} {' '.join(FIELD_WORDS.get(kind, []))}", sel))
        return docs

    def _index(self) -> None:
        self.tf = [tokens(d.text) for d in self.docs]
        n = len(self.docs) or 1
        df: dict[str, int] = {}
        for toks in self.tf:
            for t in set(toks):
                df[t] = df.get(t, 0) + 1
        self.idf = {t: math.log(1 + (n - c + .5) / (c + .5)) for t, c in df.items()}
        self.avg = sum(map(len, self.tf)) / n

    # ------------------------------------------------------------ detection
    def detect(self, url: str, html: str = '') -> dict | None:
        """Return the portal pattern for a page, or None when unknown."""
        host = (urlsplit(url).hostname or '').lower()
        for p in self.portals.values():
            for pattern in p['match'].get('hosts', []):
                if re.search(pattern, host):
                    return p
        lowered = html[:400000].lower()
        if lowered:
            best, score = None, 0
            for p in self.portals.values():
                hits = sum(1 for marker in p['match'].get('markers', []) if marker.lower() in lowered)
                if hits > score:
                    best, score = p, hits
            if best and score >= best['match'].get('min_markers', 1):
                return best
        return None

    def learned_for(self, url: str) -> dict:
        host = (urlsplit(url).hostname or '').lower()
        return self.learned.get(host, {})

    def selectors(self, portal: dict | None, url: str, kind: str) -> list[str]:
        """Known selectors for a field kind or step on this page, most specific first."""
        found: list[str] = []
        learned = self.learned_for(url)
        if kind in FIELD_KINDS:
            found += learned.get('fields', {}).get(kind, [])
            if portal:
                found += portal.get('fields', {}).get(kind, [])
        else:
            found += learned.get('steps', {}).get(kind, [])
            if portal:
                found += portal.get('steps', {}).get(kind, [])
        return list(dict.fromkeys(found))

    # ------------------------------------------------------------ retrieval
    def _bm25(self, query: str) -> list[float]:
        q = tokens(query)
        scores = []
        for toks in self.tf:
            score, length = 0.0, len(toks) or 1
            for t in q:
                f = toks.count(t)
                if f:
                    score += self.idf.get(t, 0) * f * 2.2 / (f + 1.2 * (.25 + .75 * length / self.avg))
            scores.append(score)
        return scores

    def _ensure_vectors(self, key: str) -> None:
        from .. import ai
        cache_path = config.data_dir() / 'rag_vectors.json'
        try:
            cache = json.loads(cache_path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            cache = {}
        missing = [d for d in self.docs if d.digest not in cache]
        for i in range(0, len(missing), 96):
            batch = missing[i:i + 96]
            for doc, vec in zip(batch, ai.embed([d.text for d in batch], key)):
                cache[doc.digest] = vec
        if missing:
            cache_path.write_text(json.dumps(cache), encoding='utf-8')
        self.vectors = {d.id: cache[d.digest] for d in self.docs if d.digest in cache}

    def search(self, query: str, k: int = 5, kind_prefix: str = '', key: str = '') -> list[tuple[Doc, float]]:
        """Hybrid search. Embeddings are used only if a key is available and reachable."""
        with self.lock:
            keyword = self._bm25(query)
            top = max(keyword) or 1
            scores = [s / top for s in keyword]
            if key:
                try:
                    from .. import ai
                    if not self.vectors:
                        self._ensure_vectors(key)
                    qv = ai.embed([query], key)[0]
                    for i, doc in enumerate(self.docs):
                        v = self.vectors.get(doc.id)
                        if v:
                            scores[i] = .4 * scores[i] + .6 * max(0.0, cosine(qv, v))
                except Exception:
                    pass  # offline or no credit: keyword scores still work
            ranked = sorted(((d, s) for d, s in zip(self.docs, scores)
                             if s > 0 and d.kind.startswith(kind_prefix)), key=lambda x: -x[1])
            return ranked[:k]

    def classify_label(self, label: str, key: str = '') -> str | None:
        """Map a free-text form label (e.g. 'Mobile number') to a field kind."""
        lowered = label.lower()
        for kind, words in FIELD_WORDS.items():
            if any(re.search(r'\b' + re.escape(w) + r'\b', lowered) for w in words[:3]):
                return kind
        hits = self.search(label, k=3, kind_prefix='field:', key=key)
        if hits and hits[0][1] >= .55:
            return hits[0][0].kind.split(':', 1)[1]
        return None

    # ------------------------------------------------------------ learning
    def learn(self, url: str, kind: str, selector: str) -> None:
        """Remember a selector that worked on this host."""
        if not self.learned_path or not selector or len(selector) > 300:
            return
        host = (urlsplit(url).hostname or '').lower()
        if not host:
            return
        group = 'fields' if kind in FIELD_KINDS else 'steps'
        with self.lock:
            entry = self.learned.setdefault(host, {})
            bucket = entry.setdefault(group, {}).setdefault(kind, [])
            if selector in bucket:
                return
            bucket.insert(0, selector)
            del bucket[5:]
            self.learned_path.parent.mkdir(parents=True, exist_ok=True)
            self.learned_path.write_text(json.dumps(self.learned, indent=1), encoding='utf-8')
            self.docs = self._documents()
            self._index()
            self.vectors = {}


def cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1
    nb = math.sqrt(sum(y * y for y in b)) or 1
    return dot / (na * nb)


FIELD_WORDS = {
    'first_name': ['first name', 'given name', 'forename', 'firstname'],
    'last_name': ['last name', 'family name', 'surname', 'lastname'],
    'full_name': ['full name', 'your name', 'candidate name', 'name'],
    'email': ['email', 'e-mail', 'email address', 'mail id'],
    'phone': ['phone', 'mobile', 'contact number', 'telephone', 'mobile number', 'whatsapp'],
    'city': ['city', 'current location', 'location', 'town', 'place of residence'],
    'linkedin': ['linkedin', 'linkedin profile', 'linkedin url', 'profile url'],
    'years': ['years of experience', 'total experience', 'work experience years', 'experience overall'],
    'resume': ['resume', 'cv', 'curriculum vitae', 'upload resume', 'attach cv'],
    'letter': ['cover letter', 'motivation letter', 'covering letter', 'letter of interest'],
}
STEP_WORDS = {
    'apply': ['apply', 'apply now', 'apply for this job', 'easy apply', 'start application'],
    'next': ['next', 'continue', 'save and continue', 'review'],
    'submit': ['submit', 'submit application', 'send application', 'finish'],
    'consent': ['accept', 'agree', 'privacy', 'terms'],
    'cookie': ['cookies', 'accept all', 'consent banner'],
}

_store: Store | None = None


def store() -> Store:
    global _store
    if _store is None:
        _store = Store(learned=config.data_dir() / 'learned_patterns.json')
    return _store
