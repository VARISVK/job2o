# Job2O

**A free desktop AI assistant that helps ACCA students and affiliates in India apply for jobs.**

Job2O runs on your own computer. It finds and ranks roles, builds a CV and cover letter for each job, fills in employer application forms for you, and helps you ask for referrals on LinkedIn. You bring your own OpenAI API key, so nothing costs money unless you use AI features, and your data never leaves your machine except to go to OpenAI, LinkedIn and the employer sites you open.

> Job2O never presses the final **Submit** button on a job application. It fills the form, then you check it and submit it yourself.

---

## What it does

| Feature | How it works |
|---|---|
| **Finding jobs (no AI key needed)** | Job2O checks company job boards on Greenhouse, Lever and Ashby every hour for finance, audit, tax and ACCA roles in India, and lists them on the Opportunities page. Add more companies in Settings, add a free [Adzuna](https://developer.adzuna.com/) key for wide India coverage, or press **+ Add from link** to paste any job page (company site, Naukri, LinkedIn, Indeed) and have Job2O read it for you. |
| **Profile and job matching** | Upload your CV (PDF, DOCX or TXT) or type your details. Each job shows a skill match and eligibility flags. |
| **Tailor-made CV for each job** | Press **Prepare CV**, then **Tailor with OpenAI**. Job2O sends the job post and your *confirmed* skills and certificates to OpenAI, which ranks them for that role and the CV's summary and credential order are rebuilt. It can only reorder facts you confirmed; it never invents any. This needs your own OpenAI key (Settings); without one you still get the free template CV. |
| **Cover letters** | A free template letter, or **Write with OpenAI** for a letter tailored to the job. Edit it, save it, download it as a PDF. It is attached automatically when a form asks for one. |
| **Autofill on any job site** | Opens the job in a live browser inside the app. Detects the portal (Workday, Greenhouse, Lever, SmartRecruiters, iCIMS, Oracle/Taleo, SuccessFactors, Workable, BambooHR, Ashby, Indeed, Naukri, LinkedIn) and fills your details and CV. Questions it can't answer are shown to you. |
| **Portal pattern RAG** | A local knowledge base of how each job portal is built (field and button selectors), searched before touching the page. It learns new sites as you use it. See [docs/RAG.md](docs/RAG.md). |
| **Set up LinkedIn** | After you finish your profile, a **Set up LinkedIn** card appears. You sign in on LinkedIn itself. Job2O keeps the session on your computer and never sees your password. |
| **Referral messages** | Find people at the company, add them as contacts, and send connection notes and referral messages. By default Job2O writes the note and you press Send. Auto-send is opt-in, with daily limits. |
| **Tracking** | Applications, replies, interviews and follow-up reminders. |

## Quick start

You need **Python 3.10 or newer** ([download](https://www.python.org/downloads/); on Windows tick *Add python.exe to PATH*).

### Windows

1. Download this repo (green **Code** button → **Download ZIP**) and unzip it, or `git clone` it.
2. Double-click **`Install-Job2O.cmd`**. It sets everything up (about 2 minutes, downloads a browser).
3. Double-click **`Start-Job2O.cmd`**. Job2O opens in your browser at http://127.0.0.1:4174/.

### macOS / Linux

```bash
git clone https://github.com/VARISVK/job2o.git
cd job2o
./install.sh
./start.sh
```

Keep the start window open while you use Job2O. Close it (or press Ctrl+C) to stop.

### First steps in the app

1. **Upload my CV** or **I don't have a CV** and fill in your profile.
2. Go to **Settings** and paste your OpenAI API key (optional, for AI features). Get one at [platform.openai.com/api-keys](https://platform.openai.com/api-keys). It is saved only on your computer.
3. Press **Set up LinkedIn** when the card appears, and sign in on the LinkedIn window.
4. Add jobs, press **Prepare CV** and **Cover letter**, then **Open live browser** to fill the application.

## LinkedIn: please read

LinkedIn's User Agreement does not allow bots or automated messaging, and accounts that send lots of automated invites can be restricted. That is why Job2O works like this:

- **Assist mode (default):** Job2O opens the person's profile, writes your note in the box and stops. You read it and press **Send** yourself.
- **Auto-send (opt-in in Settings):** Job2O presses Send for you, with daily limits (default 15 invites and 25 messages a day) and random pauses. Use it at your own risk.

Your LinkedIn login is stored in a private browser profile inside your Job2O data folder. **Disconnect** on the LinkedIn page deletes it.

## Where your data lives

| What | Where |
|---|---|
| Profile, jobs, contacts, letters | Your browser's storage for http://127.0.0.1:4174 (use **Export** to back up) |
| OpenAI key, settings, LinkedIn session, learned portal patterns, LinkedIn activity log | Data folder: `~/.job2o` (Windows: `C:\Users\<you>\.job2o`). Change it with `JOB2O_HOME`. |

Nothing personal is stored in this repository. `.gitignore` blocks `.env` and other secret files.

## Run 24/7 on a paid VPS (recommended)

On your own computer Job2O only works while the PC is on and the start window is open. For nightly job searches, form filling and LinkedIn follow-ups that never stop, **run it on a paid VPS**: a small Linux server with 2 GB RAM or more, typically about ₹400–800 a month from any provider. You pay the provider directly and bring your own OpenAI key, so Job2O itself stays free. Step-by-step guide: [docs/VPS.md](docs/VPS.md).

## For developers

```text
job2o/
  __main__.py        start the app: python -m job2o
  server.py          local API (FastAPI) and page assembly
  config.py          data folder, OpenAI key, settings
  ai.py              OpenAI calls: CV ranking, cover letters, writing
  leads.py           job discovery: Greenhouse, Lever, Ashby, Adzuna (+ sources.json)
  browser/           live browser session and autofill (Playwright)
  rag/               portal pattern store + patterns/*.json
  linkedin/          LinkedIn setup, people search, messages
web/                 the app UI (plain JS, no build step) + vendor/ libraries
tests/py, tests/js   tests
docs/                RAG and VPS guides
```

```bash
pip install -r requirements-dev.txt
python -m playwright install chromium
python -m unittest discover -s tests/py -t .   # Python tests (includes real browser autofill tests)
npm test                                       # UI logic tests (Node 22)
```

Edit files in `web/` and reload the page; there is no build step. Add or fix a job portal by editing a JSON file in `job2o/rag/patterns/` (see [docs/RAG.md](docs/RAG.md)).

## Disclaimer

Job2O helps you apply; it does not guarantee interviews or jobs. Always check what is filled in before you submit, follow each site's terms, and only send information that is true.

## License

[MIT](LICENSE)
