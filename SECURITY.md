# Security and privacy

## How your data is handled

- Gmail Organizer runs as a Google Apps Script inside your own Google account and your own Google Sheet.
- It reads email headers only (sender, recipients, subject, date, Gmail category, List-Unsubscribe). It never reads message bodies.
- By default it only talks to Google services (Gmail, Gmail API, Sheets) and makes no other network requests.
- The optional AI step is off by default. If you add your own Gemini API key and turn it on, the script also calls Google's Gemini API (`generativelanguage.googleapis.com`) with the address and up to 3 subject lines of each sender the built-in rules could not sort. On Google's free tier, Google says such content may be used to improve its products ([pricing page](https://ai.google.dev/gemini-api/docs/pricing)).
- The Gemini key is stored in the script's user properties, which only your Google account can read. It is never written to the sheet or to this repository.
- It stores results only in your sheet (including a hidden `_AnalysisData` sheet with per-sender counts and up to 3 subjects). There is no server, database, analytics or telemetry.
- It never sends, trashes or deletes email, and never opens unsubscribe links on your behalf.
- Text copied from email headers is written to the sheet as plain text, so a sender cannot inject spreadsheet formulas.

## Revoking access

Remove the script at [myaccount.google.com/permissions](https://myaccount.google.com/permissions), and delete the sheet if you want the results gone.

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's **Report a vulnerability** button under the repository's **Security** tab, so the report stays private until it is fixed.
