# How the portal pattern RAG works

Every company uses a different careers site, but most of them run on a handful of
recruiting platforms: Workday, Greenhouse, Lever, iCIMS, Oracle/Taleo, SAP
SuccessFactors and so on. Each platform builds its forms the same way for every
company. Workday's first-name box always has
`data-automation-id="legalNameSection_firstName"`, for example.

A typical AI agent reads the whole page (thousands of lines of HTML), sends it to
a model and asks "where is the email field?". That is slow and costs tokens on
every page. Job2O looks the answer up in a local knowledge base first.

## The pieces

```text
job2o/rag/patterns/*.json   one file per portal: how to recognise it + selectors
job2o/rag/store.py          loads patterns, detects portals, searches, learns
~/.job2o/learned_patterns.json   selectors learned on new sites (per host)
~/.job2o/rag_vectors.json        cached embeddings (only if you have an OpenAI key)
```

A pattern file looks like this (shortened):

```json
{
  "id": "workday",
  "name": "Workday",
  "match": {"hosts": ["\\.myworkdayjobs\\.com$"], "markers": ["data-automation-id"]},
  "fields": {
    "first_name": ["[data-automation-id='legalNameSection_firstName']"],
    "resume": ["[data-automation-id='file-upload-input-ref']"]
  },
  "steps": {
    "apply": ["[data-automation-id='adventureButton']"],
    "next": ["[data-automation-id='bottom-navigation-next-button']"]
  },
  "notes": "The agent stops at sign-in pages."
}
```

## What happens when you press Autofill

1. **Detect the portal.** The page address is matched against each pattern's
   `hosts`. Company sites that embed a portal (for example a Greenhouse form inside
   `careers.company.com`) are caught by `markers` in the page HTML.
2. **Retrieve selectors.** For each field (name, email, phone, CV, cover letter)
   and step (Apply, Next), the store returns the selectors learned for this exact
   site first, then the portal's known selectors.
3. **Generic scan as a fallback.** A small script reads each input's label and
   sorts it into a field type. Only labels are used. No page text is sent to OpenAI.
4. **Label search.** Labels the scan doesn't recognise ("Mail id", "Mobile no.")
   are matched to a field type with the search index (below).
5. **Learn.** When a field on an unknown site is filled successfully, its selector
   is saved for that host. Next time the lookup hits directly.

## Retrieval

Each pattern is split into small documents: one per portal, per field and per
step, with synonyms (for example "phone, mobile, contact number"). Search is
hybrid:

- **Keyword (BM25):** always on, works offline, no key needed.
- **Embeddings:** if you saved an OpenAI key, documents are embedded once with
  `text-embedding-3-small` and cached locally. Query scores blend 40% keyword and
  60% cosine similarity.

You can try it while the app runs:

```text
http://127.0.0.1:4174/api/rag/search?q=workday next button
http://127.0.0.1:4174/api/rag/portals
```

## Adding or fixing a portal

1. Open the job site in Chrome, right-click a field → **Inspect**.
2. Find a stable attribute: `id`, `name`, `data-automation-id`, `aria-label`.
   Avoid generated class names like `css-1x2y3z`.
3. Add it to the right JSON file in `job2o/rag/patterns/` (or copy one to make a
   new portal), then run `python -m unittest tests.py.test_rag`.

The selectors that ship with Job2O are known starting points, not guarantees:
sites change their markup. That is what the learning step is for, and pull
requests with fixes are welcome.
