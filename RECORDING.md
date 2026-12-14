# Job2O recording guide

For the current Docker workflow, see [Application studio](APPLICATION-STUDIO.md). The walkthrough below covers the separate local test mode.

# Job2O · One-person recording

Open http://127.0.0.1:4174/tutorial or double-click Start-Tutorial.cmd if the server is offline. Use the local recording account configured for this PC, or select Use invited Firebase account to sign in through Firebase. This view keeps its own workspace in the tab. Sign out to clear it. Use the normal local workspace at http://127.0.0.1:4174/ for ongoing work.

## Before recording

- Use one text-based PDF, DOCX or TXT CV. Remove personal phone numbers, addresses and identifiers you do not want in the recording. Use an email that can appear on camera. The live preview and the PDF show profile details.
- Hide credentials and notifications. Sign in off camera or cut the login entry from the video.
- First rehearse with Template · free. For the actual AI demonstration select OpenAI · paid. One confirmed run requests one ranking. If there are no confirmed skills or certificates, the app offers the free template only.
- Check that your city and role preferences have current openings. The available live feeds cover Stripe and Toast and may include experienced roles. Random test job can select a practice role with flagged requirements when there is no clear fit. For a real application, verify all qualifications against the listing.

## Suggested 75-second walkthrough

| Time | Show | Suggested narration |
|---|---|---|
| 0–10 s | Sign-in screen, then signed-in workspace | “I built Job2O to help ACCA students prepare applications in India.” |
| 10–25 s | Upload one CV, review the extracted details, set roles and cities | “I upload my CV once, confirm my details and choose where I want to work.” |
| 25–35 s | Pick a matching listing and read its requirements | “These are employer listings. I check the requirements before choosing one.” |
| 35–48 s | Start automation with OpenAI and open View my CV | “The model ranks my confirmed skills and certifications for this role. Job2O generates the PDF without rewriting my employment history.” |
| 48–65 s | Show the actual browser cursor, fields, attachment and receipt | “This run uses a local test form. The browser fills the fields and attaches the CV. The form checks the PDF and returns a test receipt.” |
| 65–75 s | Return to opportunities, expand Test submissions | “This is a one-person pilot. Live employer submissions still need review. The next release will open to invited students.” |

Keep the test label visible. Only describe a real employer submission if you received confirmation. The local receipt is separate from Applied. If taking paid reservations, disclose the pilot status, the actual access date, the price, what is included, and the cancellation and refund terms before accepting payment.

## Scope

One browser worker at a time. The recording form uses an isolated, offline HTML sandbox with synthetic form delivery. There is no Docker or virtual machine. The offline worker uses a temporary Chrome profile with the Chrome process sandbox disabled for this Windows runner. It loads only the built-in form. The separate live listing preview uses WebKit. Application studio uses the local Docker Selenium desktop. The app does not expose an unrestricted model shell.

No funds are collected and no student accounts are created by this workflow.
