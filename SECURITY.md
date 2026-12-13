# Security and privacy

## How your data is handled

- Gmail Organizer runs as a Google Apps Script inside your own Google account and your own Google Sheet.
- It only talks to Google services (Gmail, Gmail API, Sheets). It makes no other network requests.
- It stores results only in your sheet. There is no server, database, analytics or telemetry.
- It never sends, trashes or deletes email, and never opens unsubscribe links on your behalf.
- Text copied from email headers is written to the sheet as plain text, so a sender cannot inject spreadsheet formulas.

## Revoking access

Remove the script at [myaccount.google.com/permissions](https://myaccount.google.com/permissions), and delete the sheet if you want the results gone.

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's **Report a vulnerability** button under the repository's **Security** tab, so the report stays private until it is fixed.
