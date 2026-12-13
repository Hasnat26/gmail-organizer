<div align="center">

# 📬 Gmail Organizer

**See who floods your inbox, unsubscribe in minutes, and auto-sort Gmail with labels and filters you manage from a Google Sheet.**

Free and open source. No server, no sign-up, no AI subscription. Runs 100% inside your own Google account.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Tests](https://github.com/Hasnat26/gmail-organizer/actions/workflows/test.yml/badge.svg)](https://github.com/Hasnat26/gmail-organizer/actions/workflows/test.yml)
[![Google Apps Script](https://img.shields.io/badge/Google%20Apps%20Script-4285F4?logo=google&logoColor=white)](https://developers.google.com/apps-script)
[![No coding needed](https://img.shields.io/badge/setup-5%20minutes%2C%20no%20coding-blue)](docs/setup-guide.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[Quick start](#-quick-start-5-minutes) · [Features](#-features) · [How it compares](#-how-it-compares) · [Rules cookbook](docs/rules-cookbook.md) · [FAQ](#-faq)

</div>

---

## Why

Most inbox clutter comes from a small number of senders: newsletters you never read, job alerts, shop promotions, social notifications. Gmail can fix all of it with filters and labels, but building 20 filters by hand is tedious, and you can't easily see **who** is filling your inbox in the first place.

Gmail Organizer gives you that view in a spreadsheet and turns it into Gmail filters for you.

```mermaid
flowchart LR
    A["1 · Audit<br/>Who sends the most?"] --> B["2 · Unsubscribe<br/>Official links, you click"]
    B --> C["3 · Rules<br/>Edit a simple sheet"]
    C --> D["4 · Preview<br/>Dry run, nothing changes"]
    D --> E["5 · Apply<br/>Labels + filters created"]
```

## ✨ Features

- **Sender audit.** Ranks every sender in your recent mail by volume, with unread counts and last-received dates. The "top 20" usually explains most of the clutter.
- **Unsubscribe finder.** Reads the standard `List-Unsubscribe` header and lists the official unsubscribe link (and one-click support) for your top senders. It never clicks links for you.
- **Rules in a Google Sheet.** One row = one rule: a Gmail search, a label, and tick boxes for *Skip inbox*, *Mark as read* and *Apply to existing mail*. Nested labels like `Finance/Statements` work.
- **Dry-run preview.** See how many emails each rule matches and exactly what it will do before anything changes.
- **Real Gmail filters.** Applying a rule creates the label and a native Gmail filter, so new mail is sorted by Gmail itself, even when the script isn't running.
- **Clean up existing mail.** Optionally label, archive or mark as read the mail you already have.
- **One-click rules from senders.** Select noisy senders in the audit and turn them into rules.
- **Export to XML.** Download your rules as a Gmail filters file you can import into any other account.
- **Safe by design.** Never deletes email, never auto-unsubscribes, asks before every change, skips filters that already exist, and keeps a log.

## 🚀 Quick start (5 minutes)

1. **Create a sheet.** Open [sheets.new](https://sheets.new), then **Extensions > Apps Script**.
2. **Paste the code.** Replace everything with [`src/Code.gs`](src/Code.gs), save, then click **Services +** > **Gmail API** > **Add**.
3. **Run it.** Reload the sheet and use the new **Gmail Organizer** menu, starting with **0. Set up sheets**.

New to Apps Script? The [step-by-step setup guide](docs/setup-guide.md) walks through every click, including the "unverified app" screen.

## 🗂️ What the sheet looks like

**Rules** (you edit this):

| Enabled | Rule name | Gmail search | Label | Skip inbox | Mark as read | Apply to existing mail |
|:-:|---|---|---|:-:|:-:|:-:|
| ☑ | Receipts | `subject:(receipt OR invoice)` | Receipts | ☐ | ☐ | ☑ |
| ☑ | Promotions | `category:promotions` | Promotions | ☑ | ☑ | ☐ |
| ☑ | Job alerts | `subject:("job alert")` | Job alerts | ☑ | ☐ | ☑ |

**Senders** (filled in by the audit):

| Rank | Sender email | Messages | Unread | Suggested search |
|--:|---|--:|--:|---|
| 1 | alerts@jobs.example.com | 412 | 398 | `from:(alerts@jobs.example.com)` |
| 2 | news@shop.example.com | 236 | 231 | `from:(news@shop.example.com)` |

<sub>Example data only.</sub>

Need ideas? The [rules cookbook](docs/rules-cookbook.md) has 20+ ready-made rules for receipts, deliveries, job alerts, newsletters, travel and more. A CSV template is in [`templates/rules-template.csv`](templates/rules-template.csv).

## 🔍 How it compares

There are great Gmail tools already. Pick the one that fits you:

| Tool | Best for | Setup | Where it runs |
|---|---|---|---|
| **Gmail Organizer** (this) | Non-coders who want an audit, unsubscribe list **and** label/filter rules in one sheet | Copy-paste, 5 min | Your Google account |
| [labnol/unsubscribe-gmail](https://github.com/labnol/unsubscribe-gmail) | Unsubscribing only | Copy a sheet | Your Google account |
| [mbrt/gmailctl](https://github.com/mbrt/gmailctl) | Developers who want filters as code (Jsonnet, version control) | Go CLI + OAuth app | Your computer |
| [Gururagavendra/gmail-cleaner](https://github.com/Gururagavendra/gmail-cleaner) | Bulk delete / mark read / unsubscribe from a local app | Python + OAuth app | Your computer |
| [elie222/inbox-zero](https://github.com/elie222/inbox-zero) | AI email assistant with a full web app | Hosted or self-host | Their servers or yours |

Gmail Organizer deliberately stays small: no install, no OAuth app to register, no server, and every rule is a plain Gmail search you can read.

## 🔒 Privacy

- The code runs in **your** Google account, as **you**, inside **your** sheet.
- It makes no network calls other than Google's own Gmail and Sheets services. No analytics, no tracking, no third-party server.
- Results stay in your sheet. Delete the sheet and they are gone.
- It never deletes email and never opens unsubscribe links.
- You can read every line in [`src/Code.gs`](src/Code.gs) (one file) and remove access any time at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

More in [SECURITY.md](SECURITY.md).

## ❓ FAQ

**Google says "This app isn't verified". Is that a problem?**
That screen appears for any Apps Script you add to your own account. You are both the developer and the user here. Click **Advanced > Go to Gmail Organizer (unsafe) > Allow**. Read the code first if you like; it's one file.

**What permissions does it need, and why?**
Gmail (read senders and headers, add labels, archive), Gmail settings (create labels and filters), and Sheets (write results). Because Google's built-in `GmailApp` service only comes with Google's broadest Gmail permission, the consent screen will say the script can "read, compose, send and permanently delete" email. The code never sends, trashes or deletes any email; you can check that in the one file, [`src/Code.gs`](src/Code.gs).

**Will it delete anything?**
No. The worst it can do is add a label, archive (move out of the inbox, still in All Mail) or mark as read, and only after you confirm.

**I have 100,000 emails. Will it work?**
Yes. The audit scans a sample you control (the last 180 days by default, up to 1,000 threads), which is enough to find the noisy senders. Google limits each run to 6 minutes, so the tool stops cleanly and tells you if it runs out of time.

**Does it work with Google Workspace accounts?**
Usually yes. Some organisations block Apps Script or advanced Gmail access; your admin decides.

**Does it work with Outlook or Yahoo?**
No, Gmail only.

**Can I undo?**
Yes. Delete filters in Gmail settings, remove labels from the sidebar, and find archived mail in All Mail. See [Undo](docs/setup-guide.md#undo).

## 🛣️ Roadmap

- [x] Sender audit, unsubscribe finder, sheet rules, dry run, apply, XML export
- [ ] Scheduled weekly audit with an email summary
- [ ] Auto-archive or trash rules for mail older than N days
- [ ] Import your existing Gmail filters into the Rules sheet
- [ ] "Copy this template" Google Sheet link for even faster setup
- [ ] Translations of the setup guide

Ideas welcome in [issues](https://github.com/Hasnat26/gmail-organizer/issues).

## 🤝 Contributing

Bug reports, new cookbook rules and pull requests are all welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Tests run with plain Node, no install needed:

```bash
node tests/run-tests.js
```

## ⭐ Support the project

If Gmail Organizer saved you some time, a star helps other people find it. Sharing your before/after inbox count in an issue or on social media helps too.

## License

[MIT](LICENSE). Not affiliated with or endorsed by Google. Gmail is a trademark of Google LLC.
