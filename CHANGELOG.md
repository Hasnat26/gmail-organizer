# Changelog

## 0.2.0 - 2026-12-13

Labels now come from your own mailbox instead of a fixed sample list.

- New **1. Analyse my mailbox**: reads headers (sender, subject, date, Gmail category, List-Unsubscribe) of the last 12 months plus the Sent folder, never bodies. Resumable across the 6-minute limit.
- New **Suggestions** sheet with count, sample subjects, proposed label, keep-in-inbox or move, and the reason for each suggestion.
- 12 top-level categories on a new **Categories** sheet, renameable or switchable off.
- Sub-labels such as `Finance/Paypal` for senders with 10+ mails; smaller senders grouped under the parent label.
- `People/Name` labels for people with 5+ mails both ways in the last 3 months, kept in the inbox. Colleagues at a company domain are excluded from that company's label.
- Security codes and sign-in alerts stay in the inbox; every rule that moves mail out excludes those subjects.
- Fix: old mail now leaves the inbox. Suggestions always set both Skip inbox and Apply to existing mail, the sample rules are consistent, and Preview shows how many existing threads will leave the inbox.
- Preview and Apply count past Gmail's 500-results-per-search limit.
- Optional Gemini step for unsorted senders with your own key (off by default, key kept in user properties, free-tier data use disclosed).
- Settings sheet gains new settings automatically when you run **0. Set up sheets**.
- Default "Max threads to update per rule" raised from 500 to 2000.
- Tests grown from 16 to 35.

## 0.1.0 - 2026-12-13

First release.

- Sender audit with message and unread counts
- Unsubscribe link finder (List-Unsubscribe and one-click support)
- Rules sheet with labels, skip inbox, mark as read and apply to existing mail
- Dry-run preview and confirmed apply step
- Add selected senders to Rules
- Export rules as a Gmail filters XML file
- Setup guide, rules cookbook and CSV template
- Unit tests for the pure helpers
