# Gmail Organizer

A free, open-source Gmail organizer that runs inside your own Google account. No install, no server, no third-party access to your mail.

Gmail Organizer helps you take back control of a noisy inbox in three steps:

1. **Audit**: see which senders send you the most mail, in a Google Sheet.
2. **Unsubscribe**: get a clean list of newsletters and bulk senders, with their unsubscribe links, so you can cut them in minutes.
3. **Organize**: write simple rules in the Sheet (one rule per row) and let the script create the matching Gmail labels and filters for you. New mail is sorted automatically from then on.

> **Status:** early development. The repository is public so you can follow along, suggest ideas and contribute. The first working version is not released yet.

## Why another Gmail tool?

Most existing tools do only one part of the job:

- Filter-as-code tools are powerful but need a developer setup (CLI, config languages).
- Cleanup tools delete or archive old mail but do not keep the inbox clean afterwards.
- Unsubscribe scripts remove newsletters but do not label or sort anything.

Gmail Organizer puts audit, unsubscribe and labeling in one place, driven by a spreadsheet that anyone can edit.

## How it works

- Built with **Google Apps Script**, so it runs under your own Google account.
- Your rules live in a **Google Sheet** you own. Example rules ship as a template:

  | Rule name  | Match (Gmail search)                  | Label      | Skip inbox |
  |------------|---------------------------------------|------------|------------|
  | Statements | `from:(statements@yourbank.example)`  | Statements | No         |
  | Projects   | `subject:(project OR proposal)`       | Projects   | No         |
  | To read    | `from:(newsletter@example.com)`       | To read    | Yes        |
  | Promotions | `category:promotions`                 | Promotions | Yes        |

- **Dry run first.** The script always shows what it would change before it changes anything. Nothing is applied until you confirm.
- Your email never leaves your Google account.

## Planned structure

```
gmail-organizer/
├── src/          Apps Script source files
├── templates/    Example rules sheet (CSV)
├── docs/         Setup guide and screenshots
├── LICENSE
└── README.md
```

## Roadmap

- [ ] Sender audit (top senders by volume)
- [ ] Unsubscribe list from `List-Unsubscribe` headers
- [ ] Rules sheet to Gmail labels and filters
- [ ] Dry-run preview and confirmation
- [ ] Export rules as a Gmail filters XML file (manual import option)
- [ ] Step-by-step setup guide with screenshots

## FAQ

**Google says "This app isn't verified". Is that safe?**
When you run your own copy of an Apps Script project that reads Gmail, Google shows this warning because the script has not gone through Google's app review. The code runs only in your account, and you can read every line of it in this repository before you allow it.

## Contributing

Ideas, issues and pull requests are welcome. Please open an issue first to discuss larger changes.

## License

[MIT](LICENSE)
