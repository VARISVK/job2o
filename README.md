# Job2O 0.3

For the hosted Firebase version see FIREBASE.md. For the standalone build open LedgerPath.html in Chrome or Edge. The file is self-contained. The sample profile and six vacancies are fictional. Select Set up my profile before entering personal jobs. Saving the first profile clears demo content. Use a private device with synthetic data during testing. Browser storage is unencrypted, scoped to this local file, and can be cleared or lost when moving it. Reset workspace removes the local data for this copy.

## Pilot workflow

1. Enter verified ACCA status, papers and exemptions, education and project details. Paste CV text or import a plain-text excerpt.
2. Paste a job description. Use Find skills and verify the suggestions, mandatory skills and experience in months. The percentage measures only confirmed skill overlap. It cannot establish eligibility or PER recognition.
3. Review missing skills. Confirm existing skills or open the course links. Some links are searches.
4. Prepare CV uses a deterministic template and places relevant confirmed skills first. Edit the preview, then print to PDF. Preview edits are temporary. Disable print headers and footers.
5. Review a referral draft and copy it. No messages or applications are sent. Save the role and update each milestone manually. Totals count distinct jobs with each logged event.

## Networking

Choose a vacancy, then Networking. For personal vacancies use the LinkedIn searches to find contacts. Add a name and optional LinkedIn profile. Existing connections skip the invitation. Copy and review each draft. Send manually on LinkedIn, attach the saved PDF yourself, and record completed steps with Update status. Referral requests and confirmed referrals sync to early application stages. Counters track conversations per vacancy. One optional reminder appears in the selected role after 48 hours at Referral requested or CV shared. No background notifications or LinkedIn API access are active. Contact data shares the same local storage as the candidate profile.

## Optional public employer feed

From the extracted source folder, run Python 3.12 with one or more employer-authorized Greenhouse board tokens, replacing BOARD_TOKEN.

    python collect.py BOARD_TOKEN --watch

Omit --watch for one fetch. This reads the [Greenhouse public listings endpoint](https://docs.greenhouse.io/job-board.html) hourly and writes leads.json in the current directory. Only use boards permitting this use. Select Import leads and choose that file. Review each lead, replace the board token with the employer name and verify the vacancy on its original page. The file is a current snapshot of successful boards, not an archive. Failed boards log errors. Disable watch with Ctrl+C. No boards are enabled automatically. The filter accepts India in the location or several common city names. Other locations without a country may be missed. Mixed-country roles and unrelated jobs may appear. No automatic vacancy expiry or countrywide coverage is claimed.

## Development

Node 22 and Python 3.12. No external packages required.

    node build.js
    node --test
    python -B -m unittest discover -s tests

Edit src files and rebuild. domain.js owns matching, record transitions and templates. app.js owns browser interactions and storage. collect.py is isolated from candidate information. No API keys belong in HTML.

## Engineering brief

Original prompt adapted from [X's project guidance discussion](https://x.com/i/trending/2034641322787881189) and [X's frontend prompting discussion](https://x.com/i/trending/2035150557342834738).

> Build one testable candidate journey at a time. Write down assumptions, trust boundaries and acceptance checks before changing code. Separate employer feeds, candidate facts and UI. Keep external text inert. Use confirmed skills only. Verify duplicate handling, failures, persistence, narrow screens and PDF output. Keep the page white, headings black, primary actions blue with white labels and secondary actions quiet. Report the checks performed and external services still unverified.

## Before a paid pilot

This is a local prototype. Avoid using real student records until access controls and retention are implemented. The hosted pilot adds Firebase Auth and tested per-user Firestore rules. Next add server-side model routing with usage limits, consent and audit logs. Keep shared listings separate from private profiles. Add a background queue with source-specific retries and stable job IDs. Confirm applications with receipts before counting them. Gmail OAuth, billing at the proposed ₹1,855 monthly price, PDF/DOCX parsing, model calls and live submission integrations are not connected.

