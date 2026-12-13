# Setup guide (no coding needed)

This takes about 5 minutes. You only copy and paste. Everything runs inside your own Google account.

## 1. Create the sheet

1. Open [sheets.new](https://sheets.new) to create a blank Google Sheet.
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
   - Why is this safe? You are the developer here. The code is in your own sheet, you can read every line, and it sends your data nowhere. See [Privacy](../README.md#privacy).

## 5. Use it, step by step

| Step | Menu item | What it does | Changes your Gmail? |
|---|---|---|---|
| 1 | **1. Audit senders** | Lists who sends you the most mail, with unread counts | No |
| 2 | **2. Find unsubscribe links** | Shows the official unsubscribe link for your top senders | No |
| 3 | Edit the **Rules** sheet | Tick **Enabled** on rules you want; add your own | No |
| 4 | **3. Preview rules (dry run)** | Shows how many emails each rule matches and what it would do | No |
| 5 | **4. Apply rules** | Creates labels and filters, sorts existing mail. Asks you to confirm first | Yes |

Tip: on the **Senders** sheet, select some rows and click **Add selected senders to Rules** to turn noisy senders into rules in one go.

## 6. Unsubscribing

The tool never clicks unsubscribe links for you. On the **Unsubscribe** sheet, open each link yourself, confirm on the sender's page, then tick **Done**. A **One-click: Yes** sender supports the standard one-click unsubscribe, which is usually the fastest.

## Settings

The **Settings** sheet controls how much mail is scanned:

| Setting | Default | Meaning |
|---|---|---|
| Audit search | `newer_than:180d -in:sent -in:chats` | Which mail the audit looks at (any Gmail search works) |
| Max threads to scan | 1000 | Upper limit for the audit |
| Senders to check for unsubscribe links | 50 | How many top senders to check |
| Max threads to update per rule | 500 | Limit when applying a rule to existing mail |

Google stops scripts after 6 minutes. If the Log sheet says "stopped early", make the search narrower (for example `newer_than:30d`) or run the step again.

## Undo

- **Filters:** Gmail > Settings > See all settings > **Filters and Blocked Addresses**, then delete the ones you do not want.
- **Labels:** in Gmail's left sidebar, open a label's menu and choose **Remove label**. Your emails stay; only the label goes.
- **Archived mail** is still in **All Mail**. Nothing is ever deleted by this tool.

## Removing access

Visit [myaccount.google.com/permissions](https://myaccount.google.com/permissions) and remove **Gmail Organizer** at any time.
