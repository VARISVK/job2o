# CV-first local pilot

From this folder run npm ci, then npm run build and python -B local_agent.py. Open http://127.0.0.1:4174/ on the same PC. This is a standalone local demo, separate from the Firebase account. Use sample data. Unencrypted browser storage is specific to this origin. Close the server with Ctrl+C.

The local reader extracts text from TXT, PDF and DOCX. Scans require a manual paste. Review names, contact details, skill suggestions and extracted content. CV preparation uses a template. With no model CV you can enter personal details. Empty role and city filters allow any listing in the available feed. Comma-separated preferences match literal words or phrases with several city aliases.

The local process polls Stripe and Toast public Greenhouse boards hourly using collect.py. An open personal opportunities screen refreshes the latest snapshot each minute. It is an in-memory snapshot, not a permanent history. Unknown and expired jobs need manual verification. All India coverage, unattended submissions, inbox synchronization, real LinkedIn account synchronization and cloud scheduling are pending. Mark applied records an already completed submission. A follow-up becomes visible after 48 hours when the relevant view is reopened.

Optional local draft refinement uses the server environment variable DEEPSEEK_API_KEY. Never paste a key into the browser, chat or repository. A confirmed click sends the visible draft to DeepSeek and can incur costs. No key is needed for template drafting. The default launch disables direct email delivery. Do not run this single-user server on a public interface. The Firebase build needs its updated Firestore rules together with the new client. This local server is independent of Firebase.

## Recording a walkthrough

Sign in to your own LinkedIn and mail accounts before recording, outside Job2O. Use a separate test profile and hide notifications. Choose Upload my CV or I don't have a CV. Review the profile and role and city preferences, select a job, review the CV and save a PDF. Check the suggested channel against the advertisement. Website forms and LinkedIn Easy Apply require manual submission. Confirm only completed applications. Use Follow-ups to record connections, replies and referrals manually. Keep sample roles clearly identified.

## Optional Gmail delivery on this PC

Enable Gmail API in your Google Cloud project. Configure OAuth consent, add your test account if needed and download a Desktop OAuth client JSON outside this folder. Stop the default local server before starting this one in PowerShell.

```powershell
python -m pip install google-auth-oauthlib requests
$env:LEDGERPATH_GOOGLE_CLIENT = 'C:\Private\client_secret.json'
python -B local_agent.py --gmail
```

Replace the example path with your private JSON path. Select the sender in Google's browser consent screen before recording. Job2O requests send access only. It does not save the password or token to disk. Restart and authorize again if the session expires. Use one sender per pilot directory.

For a real vacancy verify the address, attach the final PDF and confirm Send via Gmail. A Gmail message ID counts as sent, without proving employer receipt. Sample delivery is disabled. The local .delivery.sqlite3 file reserves each job URL or fallback identifier before sending. Retries for that identifier are blocked even after errors. Check Sent before manual reconciliation. Alternate URLs can refer to the same vacancy, so check your history too.
## Optional OpenAI CV tailoring

Set OPENAI_API_KEY in the ignored .env in this folder and restart local_agent.py. The server reads the process environment first. OPENAI_CV_MODEL in the process environment overrides gpt-5.4-mini. The hosted site has no AI endpoint. Never copy .env into public.

Choose Skills & certificates next to the top role. Confirm the facts before saving. OpenAI receives the job details, ACCA stage and confirmed skill and certificate lists for ranking. The experience field stays local. Confirm only if you have permission to share the input. Each confirmed generation can cost API credits. Review the summary and work history for accuracy, edit the preview and save as PDF before closing. Restore template resets preview edits. Generated text is temporary. The original profile remains unchanged.

## Live Computer on Windows

Double-click Start-Job2O.cmd in the project folder from your normal Windows account to launch the built application. An idle temporary pilot hands off port 4174 to the desktop server. Finish any active practice or application session first. Keep the console open. Use the same browser profile to retain your saved data. If Chrome fails to start, Open job in new window opens the listing for manual completion in your current browser. Retry Chrome keeps the existing PDF. Use Full screen to expand an active preview.

For development, run npm ci, npm run build and python -B local_agent.py from the project using a normal Windows account with Chrome installed. Visit http://127.0.0.1:4174/ and choose a role. Prepare CV → Create PDF → Download PDF → Live Computer carries the PDF into this session. The panel uses an isolated Chrome profile and polls screenshots locally. The Stop button, closing the panel or losing contact for three minutes closes the Chrome session. Take control ends preview capture and leaves manual interaction in the separate window until stopped.

Start practice runs a local static form with network access blocked and Chrome sandbox disabled for compatibility with the restricted Windows runner. Only use the practice window for the built-in form. Live sites require sandboxed Chrome. Allowlisted destinations include Stripe, Toast and two Greenhouse boards. Use only with authorization. Directly visible, unambiguous full name, email, city and resume fields are supported. Embedded forms, separate name fields, login, final submission and unsupported sites require manual work. Field values can be transmitted by employer websites immediately. Click Attach PDF only after verifying the site. Practice never records an application. LinkedIn is a manual handoff. Optional OpenAI drafting uses visible text only. Browser frames are not sent to OpenAI.

Run node verify-computer.cjs against the running local server to test the practice flow with fictional data.
