# Rules cookbook

Copy any row into the **Rules** sheet. Each rule is a normal [Gmail search](https://support.google.com/mail/answer/7190), so you can test it first by pasting the search into Gmail's search box.

Replace `example.com` with the real sender's domain from your **Suggestions** or **Senders** sheet.

Columns: **Gmail search** | **Label** | **Skip inbox** | **Mark as read**

Tick **Apply to existing mail** on every rule you copy. Together with **Skip inbox**, that is what moves mail you already have out of the inbox; without it, only new mail is sorted.

Tip: since v0.2, **1. Analyse my mailbox** builds rules like these for you from your own mail. Use this cookbook for extra rules.

## Money

| Gmail search | Label | Skip inbox | Mark as read |
|---|---|---|---|
| `subject:(receipt OR invoice OR "order confirmation")` | Receipts | no | no |
| `subject:statement has:attachment` | Finance/Statements | no | no |
| `subject:("payment received" OR "payment confirmation")` | Finance/Payments | yes | yes |
| `from:(billing@example.com OR invoices@example.com)` | Finance/Bills | no | no |
| `subject:(refund OR "return label")` | Receipts/Returns | no | no |

## Shopping and deliveries

| Gmail search | Label | Skip inbox | Mark as read |
|---|---|---|---|
| `subject:(shipped OR "out for delivery" OR delivered OR tracking)` | Deliveries | yes | no |
| `category:promotions` | Promotions | yes | yes |

## Work and career

| Gmail search | Label | Skip inbox | Mark as read |
|---|---|---|---|
| `subject:("job alert" OR "jobs for you" OR "new jobs")` | Job alerts | yes | no |
| `subject:("your application" OR "application received" OR interview)` | Career/Applications | no | no |
| `from:(@yourcompany.example)` | Work | no | no |
| `filename:invite.ics` | Calendar | no | no |
| `subject:(webinar OR "register now" OR "save your seat")` | Events | yes | yes |

## Notifications

| Gmail search | Label | Skip inbox | Mark as read |
|---|---|---|---|
| `category:social` | Social | yes | no |
| `from:(notifications@github.com)` | Dev/GitHub | yes | no |
| `subject:("security alert" OR "new sign-in" OR "verification code")` | Security | no | no |
| `from:(noreply OR no-reply OR donotreply)` | Automated | yes | no |

## Reading and learning

| Gmail search | Label | Skip inbox | Mark as read |
|---|---|---|---|
| `list:(newsletter.example.com)` | To read | yes | no |
| `from:(@substack.com)` | To read/Substack | yes | no |
| `subject:(course OR lesson OR "new module")` | Learning | yes | no |

## Travel

| Gmail search | Label | Skip inbox | Mark as read |
|---|---|---|---|
| `subject:(itinerary OR "boarding pass" OR "booking confirmation" OR "e-ticket")` | Travel | no | no |
| `subject:("hotel reservation" OR "your stay")` | Travel/Hotels | no | no |

## Search tips

- `from:(a@example.com OR b@example.org)` matches several senders in one rule.
- `list:(example.com)` matches mailing lists by their List-ID, which is more stable than the sender address.
- `-from:(boss@example.com)` excludes something.
- `older_than:1y`, `newer_than:7d`, `larger:10M` and `has:attachment` narrow results.
- Nested labels use `/`, for example `Finance/Statements`.

Have a useful rule? [Open a pull request](../CONTRIBUTING.md) to add it here.
