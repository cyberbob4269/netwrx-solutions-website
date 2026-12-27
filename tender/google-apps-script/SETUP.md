# Tender starter pack — Google Apps Script setup

This connects the form on **https://www.netwrxsolutions.com/tender/** to your Google account so visitors receive the starter pack email and signups are recorded. It costs nothing beyond your existing Google Workspace.

Use **Google Chrome** (not Edge) and sign in as **scott@netwrxsolutions.com**.

## 1. Create the spreadsheet

1. Open [Google Sheets](https://sheets.google.com) and create a new spreadsheet, for example **Tender starter pack signups**.
2. You can leave the first sheet empty — the script creates a **Signups** tab with headers on first run.

## 2. Add the script

1. In the spreadsheet, open **Extensions → Apps Script**.
2. Delete any sample code in `Code.gs`.
3. Copy the full contents of **`Code.gs`** from this folder in the GitHub repo and paste into the editor.
4. Click **Save** (disk icon). Name the project something like **Tender signup**.

## 3. Authorise the script (once)

1. In the editor, run **`doGet`** once from the function dropdown and authorise when prompted.
2. The script needs permission to read and write the spreadsheet, send email as you, and run as a web app.

## 4. Deploy as a web app

1. Click **Deploy → New deployment**.
2. Type: **Web app**.
3. **Execute as:** Me (scott@netwrxsolutions.com).
4. **Who has access:** Anyone.
5. Click **Deploy** and copy the **Web app URL** (ends with `/exec`).

Each time you change `Code.gs`, use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**.

**Do not ask visitors to open the script.google.com URL in a browser** — multi-account Google sessions often show “unable to open the file”. The public site talks to the API via `fetch` only; unsubscribe uses **https://www.netwrxsolutions.com/tender/unsubscribe.html**.

## 5. Website connection

`tender/config.js` in the repo should set `webAppUrl` to your `/exec` URL. After you merge or deploy the site, signups and unsubscribe both POST JSON to that URL.

## 6. Test (after deploy)

1. Open **https://www.netwrxsolutions.com/tender/** and submit the form with a test email (marketing unticked).
2. Confirm a **Signups** row and starter pack email (unsubscribe link points to **netwrxsolutions.com/tender/unsubscribe.html?token=…**, not script.google.com).
3. Open the unsubscribe link, click **Yes, unsubscribe me**, confirm **Unsubscribed** is **yes** for all rows with that email.
4. Repeat signup with the same email within 24 hours — “already sent recently”, no second email.

## Abuse protection

- Honeypot, single-email validation, LockService, send-then-record row, 24h per-email cooldown, 300/day cap with `MailApp.getRemainingDailyQuota()`.
- Unsubscribe via `action: 'unsubscribe'` — no email sent, not subject to the daily send cap.
- Marketing consent wording stored from the script constant.

## Data retention

- **Privacy promise:** non-marketing signups deleted after **12 months**; opted-in rows kept until unsubscribe or deletion request.
- **`cleanupOldNonMarketingRecords()`** — deletes rows older than 12 months where **Marketing consent** is not `yes`. Safe to run from a **daily time-driven trigger** you add manually (**Triggers → Add trigger** → function `cleanupOldNonMarketingRecords`, time-driven, day timer). The script does **not** create triggers for you.
- **`maybeRunDailyCleanup_()`** — the same cleanup runs **at most once per day** automatically during a normal signup `doPost` (while the lock is held).

## Troubleshooting

| Problem | What to try |
|--------|-------------|
| Form network error | Web app deployed as **Anyone**; check browser console; CORS should return `Access-Control-Allow-Origin: *` on JSON responses |
| No email | Spam; Gmail Sent; Apps Script Executions |
| Unsubscribe fails | Redeploy script after Code.gs changes; token in URL; confirm button (not prefetch) |

## QR code for flyers

**`tender/qr/`** — regenerate with `python3 tender/scripts/generate-qr.py` (`pip install 'qrcode[pil]'`).