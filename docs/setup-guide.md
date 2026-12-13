# Setup guide (no coding needed)

This takes about 5 minutes. You only copy and paste. Everything runs inside your own Google account.

## Several Google accounts in one browser

[sheets.new](https://sheets.new) opens a sheet in your browser's **default** Google account, which is usually the first one you signed in to. If you want to organise a different Gmail account, do one of these first:

- Open [sheets.google.com](https://sheets.google.com), click your profile picture at the top right, switch to the account you want, then click **Blank spreadsheet**; or
- Open an **Incognito / Private window**, sign in only to the account you want, then open [sheets.new](https://sheets.new).

The script always works on the Gmail account that owns the sheet.

## 1. Create the sheet

1. Open [sheets.new](https://sheets.new) to create a blank Google Sheet (see the tip above if you have several accounts).
2. Name it something like **Gmail Organizer**.

## 2. Add the script

1. In the sheet, click **Extensions > Apps Script**. A code editor opens in a new tab.
2. Delete everything in the `Code.gs` file there.
3. Open [`src/Code.gs`](../src/Code.gs) in this repository, click the **Copy raw file** button, and paste it into the editor.
4. Click **Untitled project** at the top and rename it to **Gmail Organizer**.
5. Click the **Save** icon.

## 3. Turn on the Gmail API service

Labels and filters need Google's Gmail service, which is off by default.

1. In the Apps Script editor, find **Services** in the left sidebar and click the **+** next to it.
2. Choose **Gmail API** and click **Add**.

(Optional) To use the exact manifest from this repo: open **Project Settings** (gear icon), tick **Show "appsscript.json" manifest file in editor**, then replace its contents with [`src/appsscript.json`](../src/appsscript.json).

## 4. Run it the first time

1. Go back to the sheet tab and reload the page.
2. A new menu **Gmail Organizer** appears after a few seconds.
3. Click **Gmail Organizer > 0. Set up sheets**.
4. Google asks you to authorize the script. Choose your account.
5. You will see **"Google hasn't verified this app"**. This is normal for any script you add yourself. Click **Advanced**, then **Go to Gmail Organizer (unsafe)** (it shows your project name), then **Allow**.
   - Why is this safe? You are the developer here. The code is in your own sheet and you can read every line. See [Privacy](../README.md#-privacy).

## 5. Use it, step by step

| Step | Menu item | What it does | Changes your Gmail? |
|---|---|---|---|
| 1 | **1. Analyse my mailbox** | Reads headers of the last 12 months plus your Sent folder and fills the **Suggestions** sheet. Big mailboxes need several runs: run it again until it says *Analysis finished* | No |
| 2 | Review **Suggestions** | Untick rows you don't want. Rows marked *Other* are unticked: check them first | No |
| 3 | **2. Add ticked suggestions to Rules** | Copies ticked rows into the **Rules** sheet, enabled | No |
| 4 | **3. Preview rules (dry run)** | Shows matching threads per rule and how many existing threads will leave the inbox | No |
| 5 | **4. Apply rules** | Creates labels and filters and sorts existing mail. Asks you to confirm first. If it stops at the time limit, run it again | Yes |

What stays in the inbox: security codes and sign-in alerts, personal mail from people, and everything under **People/…** (labelled and kept in the inbox, so you still get notified). Everything else is labelled and moved out of the inbox, old mail included.

### Choosing your categories

The **Categories** sheet lists the 12 top-level labels. You can:

- rename a label (for example **Finance** to **Money**),
- untick **Use** to drop a category from suggestions,
- tick or untick **Keep in inbox** per category.

Run **1. Analyse my mailbox** again after changing categories (use **More tools > Restart analysis from scratch** if the last analysis already finished, or simply run step 1 again: a finished analysis starts fresh).

## Optional: add a free Gemini API key

AI is **off by default** and not needed. It only helps with senders the built-in rules could not sort (shown as *Other*).

Before you start: on Google's **free tier**, Google says content you send may be *used to improve its products*. Only sender addresses and up to 3 subject lines of unsorted senders are sent, never email bodies. Details: [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing).

1. Open [Google AI Studio](https://aistudio.google.com/) and sign in with your Google account.
2. Click **Get API key**, then **Create API key**. Copy the key.
3. In your sheet, click **Gmail Organizer > Optional AI (Gemini) > Add or replace Gemini API key**, paste the key and click **OK**. The key is stored in the script's private user properties, not in the sheet.
4. On the **Settings** sheet, set **Use AI for unsorted senders (TRUE/FALSE)** to `TRUE`.
5. Run **1. Analyse my mailbox** again.

To stop using AI, set the setting back to `FALSE` or use **Optional AI (Gemini) > Remove Gemini API key**. You can also delete the key in AI Studio.

If Google renames its free models, change **AI model** on the Settings sheet to a current free model name from the pricing page.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| Analysis window (months) | 12 | How far back the analysis looks |
| Sender sub-label threshold (mails) | 10 | A sender or company with at least this many mails gets its own sub-label |
| People label threshold (mails both ways) | 5 | Mails to and from one person needed for a `People/Name` label |
| People window (months) | 3 | Period counted for the People threshold |
| Keep-in-inbox subject words | `OTP, "verification code", …` | Subjects that always stay in the inbox (comma-separated) |
| Use AI for unsorted senders (TRUE/FALSE) | FALSE | Turns the optional Gemini step on |
| AI model | `gemini-3.5-flash-lite` | Gemini model name |
| Audit search | `newer_than:180d -in:sent -in:chats` | Search used by **More tools > Audit senders (quick)** |
| Max threads to scan | 1000 | Limit for the quick audit |
| Senders to check for unsubscribe links | 50 | How many top senders to check |
| Max threads to update per rule | 2000 | Limit per rule when sorting existing mail |

## More tools

- **Audit senders (quick)** ranks senders by volume without building suggestions.
- **Find unsubscribe links** lists official unsubscribe links for the top audited senders. The tool never clicks them; open each link yourself, confirm on the sender's page, then tick **Done**.
- **Add selected senders to Rules**: on the **Senders** sheet, select rows and turn them into rules.
- **Export rules as Gmail filters XML** for importing into another account.

## Updating from v0.1

1. Replace all the code in `Code.gs` with the new [`src/Code.gs`](../src/Code.gs) and save.
2. Reload the sheet and run **0. Set up sheets**. It adds the new **Categories** sheet and new settings without touching your Rules.
3. Google may ask you to authorize again, because the optional AI needs permission to connect to an external service.
4. Your old **Max threads to update per rule** value is kept; raise it to 2000 if you want more old mail sorted per run.

## Undo

- **Filters:** Gmail > Settings > See all settings > **Filters and Blocked Addresses**, then delete the ones you do not want.
- **Labels:** in Gmail's left sidebar, open a label's menu and choose **Remove label**. Your emails stay; only the label goes.
- **Archived mail** is still in **All Mail**. Nothing is ever deleted by this tool.

## Removing access

Visit [myaccount.google.com/permissions](https://myaccount.google.com/permissions) and remove **Gmail Organizer** at any time.
