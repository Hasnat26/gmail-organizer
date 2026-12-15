<div align="center">

<a href="#-quick-start-5-minutes">
  <img src="assets/social/cover.svg" alt="Gmail Organizer: a private, review-first Gmail label and filter assistant" width="100%">
</a>

# Gmail Organizer

**Let your own mailbox decide your labels. Gmail Organizer studies who actually emails you, suggests a clean label system with sub-labels, keeps people and security codes in your inbox, and moves the rest, old mail included, into place.**

<!-- DEMO GIF: docs/demo.gif, 15-20 s, addresses blurred -->

Free and open source. No server, no sign-up, no subscription. Runs inside your own Google account from a Google Sheet. AI is optional and off by default.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Tests](https://github.com/Hasnat26/gmail-organizer/actions/workflows/test.yml/badge.svg)](https://github.com/Hasnat26/gmail-organizer/actions/workflows/test.yml)
[![GitHub release](https://img.shields.io/github/v/release/Hasnat26/gmail-organizer)](https://github.com/Hasnat26/gmail-organizer/releases/latest)
[![Google Apps Script](https://img.shields.io/badge/Google%20Apps%20Script-4285F4?logo=google&logoColor=white)](https://developers.google.com/apps-script)
[![No coding needed](https://img.shields.io/badge/setup-5%20minutes%2C%20no%20coding-blue)](docs/setup-guide.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[Quick start](#-quick-start-5-minutes) · [How it works](#-how-it-works) · [Features](#-features) · [Optional AI](#-optional-ai-gemini) · [How it compares](#-how-it-compares) · [FAQ](#-faq)

</div>

---

## Why

Everyone's inbox is different. A fixed list of "Receipts, Promotions, Newsletters" fits nobody perfectly, and building 30 Gmail filters by hand is tedious.

Gmail Organizer looks at **your** last 12 months of mail first (sender, subject, date and Gmail category only, never the body), then proposes labels that match what you really receive:

- a fixed, readable set of top-level labels such as **Finance**, **Jobs**, **Travel**, **Newsletters**,
- a **sub-label for every sender that emails you a lot**, for example `Finance/Paypal` or `Jobs/Indeed`,
- a **`People/Name` label for people you write to often**, kept in the inbox so you still get notified,
- **security codes and sign-in alerts stay in the inbox**, so you never hunt for an OTP.

You review the suggestions in a sheet, tick what you want, preview, and apply.

## 🔄 How it works

```mermaid
flowchart LR
    A["1 · Analyse<br/>Who emails you, and what about?"] --> B["Suggestions<br/>Labels, sub-labels, People/Name"]
    B --> C["2 · Tick<br/>Keep what you like"]
    C --> D["3 · Preview<br/>Counts, nothing changes"]
    D --> E["4 · Apply<br/>Labels + filters + old mail sorted"]
```

## ✨ Features

- **Mailbox analysis.** Reads headers of the last 12 months (configurable), plus your Sent folder to find the people you actually talk to. Large mailboxes are handled in several runs; it remembers where it stopped.
- **Smart, explainable sorting without AI.** Each sender is classified from Gmail's own categories, a list of well-known international services, subject keywords, `noreply`-style addresses and mailing-list headers. Every suggestion says *why*.
- **12 ready categories you can rename or switch off**: Finance, Receipts & Orders, Deliveries, Security & OTP, Travel, Jobs, Newsletters, Promotions, Social, Notifications, Bills & Utilities, People.
- **Sub-labels for big senders.** A company with 10+ mails gets its own sub-label; smaller ones are grouped under the parent label. Threshold is a setting.
- **People labels.** Anyone with 5+ mails both ways in the last 3 months gets `People/Name`, and that mail **stays in the inbox**. Colleagues at a company domain are never swept into that company's label.
- **Inbox rules that make sense.** Security codes, personal mail and People stay in the inbox. Everything else is labelled and moved out, **including mail you already have**.
- **Dry-run preview.** See how many threads each rule matches and how many existing threads will leave the inbox before anything changes.
- **Real Gmail filters.** Applying creates labels and native Gmail filters, so new mail is sorted by Gmail itself even when the script isn't running.
- **Unsubscribe finder.** Lists the official `List-Unsubscribe` link for your top senders. It never clicks links for you.
- **Optional AI for leftovers.** Bring your own free Gemini API key to sort senders the built-in rules could not. Off by default.
- **Export to XML.** Download your rules as a Gmail filters file for any other account.
- **Safe by design.** Never deletes email, never sends email, never auto-unsubscribes, asks before every change, skips filters that already exist, and keeps a log.

## 🚀 Quick start (5 minutes)

1. **Create a sheet.** Open [sheets.new](https://sheets.new), then **Extensions > Apps Script**. (Several Google accounts in one browser? See the [tip in the guide](docs/setup-guide.md#several-google-accounts-in-one-browser).)
2. **Paste the code.** Replace everything with [`src/Code.gs`](src/Code.gs), save, then click **Services +** > **Gmail API** > **Add**.
3. **Run it.** Reload the sheet and use the **Gmail Organizer** menu:
   **0. Set up sheets** → **1. Analyse my mailbox** → review **Suggestions** → **2. Add ticked suggestions to Rules** → **3. Preview** → **4. Apply**.

New to Apps Script? The [step-by-step setup guide](docs/setup-guide.md) walks through every click, including the "unverified app" screen.

## 🗂️ What the Suggestions sheet looks like

| Use | Category | Label | Mails | Inbox | Why |
|:-:|---|---|--:|---|---|
| ☑ | Security & OTP | Security & OTP | 38 | Keep in inbox | Codes and sign-in alerts need to be seen at once |
| ☑ | People | People/Pat Lee | 41 | Keep in inbox | 9 mails both ways recently |
| ☑ | Finance | Finance/Paypal | 57 | Move out of inbox | Well-known finance sender; 57 mails |
| ☑ | Jobs | Jobs/Indeed | 120 | Move out of inbox | Well-known jobs sender; 120 mails |
| ☑ | Newsletters | Newsletters | 33 | Move out of inbox | 8 smaller senders grouped together |
| ☐ | Other | Other | 6 | Move out of inbox | Not sure what these are: check before ticking |

<sub>Example data only. Each row also shows the Gmail search it will use, its senders and sample subjects.</sub>

Prefer writing rules yourself? The Rules sheet still works on its own, and the [rules cookbook](docs/rules-cookbook.md) has 20+ ready-made rules.

## 🤖 Optional AI (Gemini)

Some senders can't be sorted by rules alone. If you want, Gmail Organizer can ask Google's Gemini model about **only those leftover senders**.

- **Off by default.** Nothing is sent anywhere unless you add a key and set *Use AI for unsorted senders* to `TRUE`.
- **Your own key.** Get a free key in [Google AI Studio](https://aistudio.google.com/), then use **Gmail Organizer > Optional AI (Gemini) > Add or replace Gemini API key**. The key is stored in your script's private user properties, not in the sheet or anywhere in this repo.
- **Minimal data.** Only the sender's address and up to 3 subject lines per sender are sent. Never email bodies.
- **Be aware:** on Google's **free tier**, Google says content you send may be *used to improve its products*; the paid tier is not used that way. See Google's [Gemini API pricing page](https://ai.google.dev/gemini-api/docs/pricing). If that is not acceptable for your mail, leave AI off. Everything else works without it.

Step-by-step: [Add a Gemini key](docs/setup-guide.md#optional-add-a-free-gemini-api-key).

## 🔍 How it compares

There are great Gmail tools already. Pick the one that fits you:

| Tool | Best for | Setup | Where it runs |
|---|---|---|---|
| **Gmail Organizer** (this) | Non-coders who want labels suggested from their own mailbox, plus filters and cleanup of old mail, in one sheet | Copy-paste, 5 min | Your Google account |
| [labnol/unsubscribe-gmail](https://github.com/labnol/unsubscribe-gmail) | Unsubscribing only | Copy a sheet | Your Google account |
| [mbrt/gmailctl](https://github.com/mbrt/gmailctl) | Developers who want filters as code (Jsonnet, version control) | Go CLI + OAuth app | Your computer |
| [Gururagavendra/gmail-cleaner](https://github.com/Gururagavendra/gmail-cleaner) | Bulk delete / mark read / unsubscribe from a local app | Python + OAuth app | Your computer |
| [elie222/inbox-zero](https://github.com/elie222/inbox-zero) | AI email assistant with a full web app | Hosted or self-host | Their servers or yours |

Gmail Organizer deliberately stays small: no install, no OAuth app to register, no server, and every rule is a plain Gmail search you can read.

## 🔒 Privacy

- The code runs in **your** Google account, as **you**, inside **your** sheet.
- It reads **headers only** (sender, recipients, subject, date, Gmail category, unsubscribe header), never message bodies.
- Without AI, it calls nothing but Google's own Gmail and Sheets services. No analytics, no tracking, no third-party server.
- With AI turned on, it also calls Google's Gemini API with your own key, sending only addresses and subjects of unsorted senders (see above).
- Results stay in your sheet. Delete the sheet and they are gone.
- You can read every line in [`src/Code.gs`](src/Code.gs) (one file) and remove access any time at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

More in [SECURITY.md](SECURITY.md).

## ❓ FAQ

**Google says "This app isn't verified". Is that a problem?**
That screen appears for any Apps Script you add to your own account. You are both the developer and the user here. Click **Advanced > Go to Gmail Organizer (unsafe) > Allow**. Read the code first if you like; it's one file.

**What permissions does it need, and why?**
Gmail (read headers, add labels, archive), Gmail settings (create labels and filters), Sheets (write results) and "connect to an external service" (only used for the optional Gemini call). Because Google's built-in `GmailApp` service only comes with Google's broadest Gmail permission, the consent screen will say the script can "read, compose, send and permanently delete" email. The code never sends, trashes or deletes any email; you can check that in [`src/Code.gs`](src/Code.gs).

**Will it delete anything?**
No. The most it does is add a label, archive (move out of the inbox, still in All Mail and under its label) or mark as read, and only after you confirm.

**My old mail stayed in the inbox. Why?**
Only rules with both **Skip inbox** and **Apply to existing mail** ticked move existing mail. Suggestions always set both; the Preview sheet shows how many existing threads will leave the inbox.

**I have 100,000 emails. Will it work?**
Yes, but analysis takes several runs because Google stops each run after 6 minutes. Just run **1. Analyse my mailbox** again until it says it's finished. Applying works the same way.

**Does it work with Google Workspace accounts?**
Usually yes. Some organisations block Apps Script or advanced Gmail access; your admin decides.

**Does it work with Outlook or Yahoo?**
Not yet. An Outlook / Microsoft 365 version is on the roadmap.

**Can I undo?**
Yes. Delete filters in Gmail settings, remove labels from the sidebar, and find archived mail in All Mail. See [Undo](docs/setup-guide.md#undo).

## 🛣️ Roadmap

- [x] Sender audit, unsubscribe finder, sheet rules, dry run, apply, XML export (v0.1)
- [x] Mailbox analysis, suggested labels with sub-labels, People labels, OTP stays in inbox, optional Gemini (v0.2)
- [ ] Outlook / Microsoft 365 version
- [ ] Scheduled re-analysis with a short email summary
- [ ] Import your existing Gmail filters into the Rules sheet
- [ ] "Copy this template" Google Sheet link for even faster setup
- [ ] Translations of the setup guide

Ideas welcome in [issues](https://github.com/Hasnat26/gmail-organizer/issues). Know a big sender that should be in the built-in list? Add it to `KNOWN_DOMAINS` in a pull request.

## 🤝 Contributing

Bug reports, new known senders, cookbook rules and pull requests are all welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Tests run with plain Node, no install needed:

```bash
node tests/run-tests.js
```

## ⭐ Support the project

If Gmail Organizer saved you some time, a star helps other people find it. Sharing your before/after inbox count in an issue or on social media helps too.

## License

[MIT](LICENSE). Not affiliated with or endorsed by Google. Gmail and Gemini are trademarks of Google LLC.
