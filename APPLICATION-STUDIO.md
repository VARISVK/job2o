# Job2O · Three recording tasks

## Before recording

1. Start Docker Desktop and start the existing ledger-browser container. Confirm that http://127.0.0.1:4444/status reports ready. Close any previous WebDriver session first. The studio creates its own session and never takes over an existing one.
2. Keep both published ports bound to 127.0.0.1. A local process can control Selenium and other viewers with the desktop password can observe or interact. Use the Docker desktop for public employer forms only. Keep personal logins, passwords and verification codes in your normal browser. Change the default noVNC password when recreating the container.
3. Revoke any exposed API key. Put a new OPENAI_API_KEY in the project .env file and restart the local server. The free template path works without an API key. Never put an API key into the viewer.
4. Double-click Start-Tutorial.cmd if the server is offline. Open http://127.0.0.1:4174/tutorial and sign in. Upload the CV, check all facts and select roles and cities. For the regular local workspace use http://127.0.0.1:4174/. The studio is available only after profile setup on the local server.
5. Open Opportunities → Application studio. Sign into LinkedIn separately. Connect the embedded desktop, then click Setup complete. Crop personal data, notifications and passwords from recordings. Use the job and contact only with permission.

## What to demonstrate

**Employer site.** Select a real job you qualify for on Toast, Stripe or a supported Greenhouse board. Choose the free template or paid OpenAI mode. Prepare CV and open job creates the PDF and cover letter, then opens the actual listing in Docker. The paid option ranks confirmed skills and certifications. Review the PDF. Check separate first and last names when needed. Toast cookie dialogs are accepted automatically. Find application follows the employer Apply page and any Greenhouse application frame. Plan autofill checks empty fields, including the CV upload and a dedicated cover-letter field, and optionally asks OpenAI to order the detected types. This request excludes field values and browser contents. The CV ranking request is separate and includes job details, ACCA stage, skills and certifications.

Review the field list before Approve and fill. The Selenium browser waits 2 or 3 seconds at random before each field or attachment. Websites may save entries and uploads immediately. Use Pause to halt between fields. Check any validation errors and complete questions and consents yourself. Review final submission looks for a unique eligible submit control. Confirm only if ready to send a real application. A changed page, ambiguous control or unsupported form requires manual completion. Check the employer receipt before recording a submission. A click alone never increases Applied. If uncertain, check status before trying again.

**Easy Apply.** Paste a LinkedIn /jobs/view/ link and job description in Add a LinkedIn vacancy. Verify Easy Apply is available. Prepare and download a separate PDF. Optionally draft an answer from a pasted question. Open the LinkedIn link in your normal browser. Review, attach and submit there. Record the result only after confirmation.

**Connection note.** Choose the right role. Open a people search for that employer, review the profiles and pick a relevant person. Enter a name and optionally a profile link. Prepare a note and optionally refine it with OpenAI. Check the facts and length, copy and send it manually. Record invitation sent only after sending. Use Networking and Follow-ups to track responses.

End session closes the studio's Chrome window. The Docker container keeps running. The tutorial workspace is session-based. Save the PDFs you need before changing tasks or closing the tab.

## Optional one-time recording

**Assisted mode is the default.** [LinkedIn's policy on automated activity](https://www.linkedin.com/help/linkedin/answer/a1341543) prohibits third-party automation. Even a single use can put an account at risk. The recording controls are experimental, unaffiliated with LinkedIn and tested against local pages. Keep assisted mode on for normal use.

This feature uses the fresh Docker Chromium session. It cannot see an existing LinkedIn session in Brave or Chrome. The noVNC password does not protect the separate Selenium control port from local programs. Do not use personal credentials in an untrusted or shared setup. Do not send anyone your password, cookies, verification codes or DevTools export.

1. In Application studio → Account setup, expand One-time recording controls. Enable one-time inspection only if you understand the risk. On a private desktop, complete any required account setup yourself in the Docker browser, off camera. Select Setup complete.
2. For Easy Apply, choose the job. Use the exact title and company visible on a direct LinkedIn job page. Prepare the CV, check the PDF, the email and the contact information saved in LinkedIn. For Connection note, select the role, enter the exact full name and /in/ profile URL, then review your edited, single-line note of up to 200 characters.
3. **Open and inspect controls** opens the selected page and reads the current document with Chrome DevTools. It checks the target and finds a unique visible Easy Apply or Connect control. Merely inspecting does not click either button. No LinkedIn DOM, passwords or cookies are sent to OpenAI. Separate paid drafting tools use the inputs described in their own prompts.
4. If the target and reviewed content are correct, Approve one application or Approve one invitation asks for confirmation. Confirming authorizes the entire run including a real final click without another prompt. Stop recording run interrupts between actions. It cannot recall a click or an uploaded file.
5. Inspect the result in the live desktop. A click does not establish receipt. Record the outcome manually only once the site confirms it. When filming, identify this as an experimental single run. Ordinary use remains assisted.

Each inspection expires in two minutes. A run is limited to 18 steps and two minutes. Direct English controls, standard contact fields and a recognized PDF upload are supported. The agent clears a recognized optional company-follow checkbox. A hidden Connect option, a screening question, an ambiguous control, an unverified attachment or a changed document can require manual completion. No alternative answers are generated automatically. Verification and login prompts are left to you.

The two final actions each have a separate, durable one-use limit per project checkout. The local marker is created before the final click. If the browser response is lost, check the result on LinkedIn. Do not assume failure or immediately retry. The app does not automatically resend or mark success. End session closes the Docker browser.

Run `python -B verify_recording.py` with the Docker browser idle to exercise both workflows against isolated synthetic pages. Tests use temporary markers and do not consume live attempts.

## Verification

Run node --test and python -B -m unittest discover -s tests. With an idle Docker browser, python -B verify_docker.py tests entry, upload and one approved submit on a private page. With the local app running, node verify-studio.cjs tests the public Toast page read-only, a PDF, a LinkedIn handoff and a draft. It uses synthetic data, requires an available Toast listing and reads SE_VNC_PASSWORD if set. No paid request is made by those checks.
