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

1. In the editor, choose **Run** on `doGet` (you may need to pick it from the function dropdown).  
   Or use **Deploy** first (step 4) and submit a test from the live page.
2. When prompted, **Review permissions** → choose **scott@netwrxsolutions.com** → **Advanced** → **Go to Tender signup (unsafe)** → **Allow**.
3. The script needs permission to:
   - Read and write the spreadsheet
   - Send email as you
   - Access the web app URL (for unsubscribe links)

## 4. Deploy as a web app

1. Click **Deploy → New deployment**.
2. Type: **Web app**.
3. **Execute as:** Me (scott@netwrxsolutions.com).
4. **Who has access:** Anyone (anonymous users on the public website must be able to call it).
5. Click **Deploy** and copy the **Web app URL**. It should end with `/exec`.

Each time you change `Code.gs`, use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy** so the live URL picks up changes.

## 5. Connect the website

1. In the GitHub repo, open **`tender/config.js`**.
2. Set `webAppUrl` to your deployment URL, for example:
   ```javascript
   window.TENDER_SIGNUP = {
     webAppUrl: 'https://script.google.com/macros/s/AKfycb…/exec'
   };
   ```
3. Commit and deploy the site (merge the pull request when ready, or test on GitHub Pages from your branch if you use that).

Until `webAppUrl` is set, the page shows the prompt and guide but **does not claim** to have sent email.

## 6. Test

1. Open **https://www.netwrxsolutions.com/tender/** on your phone.
2. Use a personal email you can check. Submit the form **without** ticking marketing.
3. Confirm:
   - Row appears in **Signups** with timestamp, email, sector, marketing **no**, and a token.
   - Starter pack email arrives with links to the prompt, guide, and workshop page.
   - **Unsubscribe** link in the email opens a confirmation page and sets **Unsubscribed** to **yes** in the sheet.
4. Submit the same email again within 24 hours — you should get a friendly “already sent recently” message, not another email.
5. Test **Copy prompt** on mobile.

## What the script does (abuse protection)

- **Honeypot** hidden field — bots that fill it get a fake success with no email.
- **One email address only** — commas, semicolons and spaces are rejected (Gmail would otherwise treat commas as multiple recipients).
- **First name** — stored as entered (control characters stripped, max 80 characters). Email greeting uses Unicode letters, hyphens, apostrophes and single spaces (max 40); otherwise “Hello,”.
- **Marketing consent wording** is stored from the script constant, not from the browser.
- **No visitor-supplied text in the email body** beyond that optional first name; links are fixed URLs on this site.
- **Spreadsheet formula injection** — values starting with `=`, `+`, `-`, `@` are stored with a leading apostrophe.
- **LockService** around send + sheet write so concurrent signups cannot bypass cooldown or daily cap.
- **Row written only after email sends successfully** — a failed send does not trigger the 24-hour resend lockout.
- **One pack per email per 24 hours** (successful sends only).
- **Daily send cap** (300 by default) while **`MailApp.getRemainingDailyQuota()`** is at least 1; our counter stops at 300 even if Google’s remaining quota is higher.
- **Unsubscribe** — confirm button on the web app page (safe if link scanners prefetch the URL); unsubscribes every row for that email address.

The website submits signups with **`fetch`** (POST, `Content-Type: text/plain`, JSON body) and reads a **JSON** response from `doPost`. Allowed site origins: **www** and **non-www** `netwrxsolutions.com`, plus `localhost` for testing.

## Optional: local testing

Use `http://localhost:8080` — it is in the allowed origins list. Set `webAppUrl` in `tender/config.js` to your deployed `/exec` URL. **CORS on the web app response can only be fully confirmed after deployment** (submit once from the live or local page and check the form shows success, not a network error).

## Troubleshooting

| Problem | What to try |
|--------|-------------|
| Form says not connected | Set `webAppUrl` in `tender/config.js` and redeploy the site |
| No email | Check spam; Gmail **Sent**; Apps Script **Executions** for errors |
| Permission errors | Re-deploy with **Execute as: Me**; re-authorise |
| “Today's signup limit” | Wait until tomorrow or raise `DAILY_SEND_CAP` carefully |

## Future marketing

This setup **does not** send automated campaigns. If you mail people who opted in later, filter the sheet where **Marketing consent** is **yes** and **Unsubscribed** is not **yes**. That is outside this handout project.

## QR code for flyers

Printable QR files are in **`tender/qr/`** (SVG and PNG). They point to **https://www.netwrxsolutions.com/tender/**. Regenerate after changing the URL:

```bash
python3 tender/scripts/generate-qr.py
```

Requires: `pip install qrcode[pil]`