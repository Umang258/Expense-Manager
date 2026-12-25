# Roadmap: private, offline-first finance app

## Decisions

- **Records live on the device.** `src/local/api.js` has the same methods as the server, and `src/services/api.js` chooses between them, so both share the same screens.
- **Online accounts keep working** with the features they have today. New record types are built only for the device. An online account can be copied to the device in Settings.
- **Money is stored in whole paise** (`src/utils/money.js`).
- **Balances are calculated** from the opening balance and history, never stored. A transfer is one record, so it can't be half saved.
- **Database upgrades** are steps in `src/local/db.js`. Backups carry the same version number, and `UPGRADES` in `src/local/backup.js` brings older files up to date.
- **Money set aside for a goal stays in its account.** Lending changes an account but isn't income or spending.

## Audit

| Area | Before | Status |
|---|---|---|
| Dashboard | Balance, income, expenses, budgets, upcoming payments, charts | Phase 2: goals, due soon, saved this month. Phase 6: reminders, choose and order the sections |
| Transactions | Add, edit, delete, quick add | Phase 1: duplicate, account, merchant. Phase 4: location, receipts, saved places |
| Accounts and transfers | None | Phase 1 |
| Budgets | Monthly, overall and per category, 2 alert levels | Phase 2: yearly, forecast, levels at 50, 75, 90 and 100% |
| Goals, credit cards, lending | None | Phase 2. Phase 6: reminders, and notifications while the app is open |
| Recurring | Weekly, monthly, yearly | Phase 2: daily, every N days to years, pause, skip, transfers |
| Reports | Monthly, print to PDF, CSV export | Phase 5: yearly, all time, custom dates, by account, payment method and merchant, savings trend |
| Categories | Custom names | Phase 4: colours, icons, default (device mode) |
| Search | Text, category, type, date | Phase 1: account, merchant. Phase 4: location. Phase 5: amount range |
| No sign-up, on-device storage | None | Phase 1 |
| Backup file | None | Phase 1: encrypted, checked, replace. Phase 6: merge, optional Google Drive |
| Receipts, text recognition, profiles | None | Phase 4 |
| CSV import, account statements, invoices, currencies | None | Phase 5 |
| Everything else in the brief | None | Phases 3 to 7 |

## Phases

1. **Foundation (done):** on-device database, exact money, accounts, transfers, corrections, use without sign-up, backup files, copying an online account.
2. **Planning (done):** goals, credit cards, lending, full recurring schedules, yearly budgets, forecasts, four alert levels.
3. **Security (done):** PIN lock with encrypted storage, privacy mode, automatic locking, fingerprint or face unlock where the browser supports it. This comes before receipts, so that images are encrypted from the start.
4. **Capture (done):** receipts, on-device text recognition, saved places, profiles, category colours and icons.
5. **Money in and out (done):** CSV import, more reports, PDF statements, invoices, currencies.
6. **Backup and reminders (done, Drive needs the owner's client ID):** Google Drive, merging backups, in-app reminders, personalisation, Free and Premium settings.
7. **Android and iPhone apps:** the Android app, with notifications while closed, fingerprint unlock, widgets, app icons and automatic backups, is done. Next: local network companion. Then iPhone.
8. **The 32-item checklist (done, before phase 7):** see [CHECKLIST.md](CHECKLIST.md).

## How the lock works

- One random key encrypts all records (AES-256-GCM). Each kind of record is one encrypted block in the `vault` store, and the normal stores are emptied.
- That key is stored only in encrypted form: once with a key made from the PIN (PBKDF2, 600,000 rounds), and once for fingerprint or face unlock if it is on (WebAuthn `prf`, or the phone's key store in the Android app).
- The open key is only in memory, so closing or reloading the app locks it.
- Limits: a six-digit PIN can be guessed by someone who copies the browser's files and has strong hardware. A long password can't, in practice. The browser may keep traces of old unencrypted data on disk for a while after the lock is turned on. The wait after wrong attempts only slows down someone using the app itself.
- Online accounts keep their sign-in in a cookie that scripts can't read. See [CHECKLIST.md](CHECKLIST.md).

## How receipts and profiles work

- Photos are made smaller on the device (up to 1600 pixels), which also removes hidden details such as the location. Each is stored separately in `receipts`, and encrypted with the same key while the lock is on.
- Text is read by Tesseract in the browser. Its files come from this app's own address (`/ocr/`, see `vite.config.js`), about 7 MB on first use, then kept for offline use. The photo isn't sent anywhere. Only English is included.
- `src/utils/receiptText.js` guesses the amount, date and shop. The guess only fills in the form, and nothing is saved until the user saves it. Blurred or handwritten receipts may not be read correctly.
- Backups include every profile and photo, so files with many receipts are large.
- Every record belongs to a profile. `transact` in `src/local/db.js` only shows the current profile's records, so screens can't mix them. Backups use `transactAll`. The lock covers all profiles together.

## How currencies, invoices and imports work

- Each profile has a main currency for reports, budgets and goals. It can only be changed while the profile has no amounts. The 48 currencies and their decimals are in `src/utils/currencies.js`. The decimals decide how amounts are stored, so they must never change.
- An account can use another currency. Its income and expenses store both amounts and the rate that was used (`accountMinor`, `amountMinor`, `rate`), so a new rate doesn't change old reports. Rates are typed in by the user. A transfer between currencies stores what was sent and what arrived.
- Recurring payments, lending and invoices only work with accounts in the main currency.
- PDFs are made by the browser's print window (`PrintSheet.jsx`). Sharing an invoice sends its details as text. The PDF can be shared after saving it.
- The payment of an invoice and its income are saved together. Deleting that income makes the invoice unpaid again.
- CSV files are read in `src/utils/csv.js`. An import is saved completely or not at all. A row counts as a duplicate if the account already has an entry with the same day, type and amount.

## How merging and Google Drive work

- Merging (`src/local/merge.js`) adds what is missing. If a record is on both sides, the one on the device stays. Accounts, categories, people and places with the same name become one. Entries deleted since the backup come back, because a backup can't know about the deletion.
- Drive backups are encrypted with a password before they are sent. The key made from it is stored in the browser in a form that can't be read out. The password itself isn't stored.
- They go to the app's own hidden folder, with the `drive.appdata` permission, which gives no access to other files. Every backup is a new file. It is checked after sending, and then only the newest 10 are kept.
- Google's sign-in script is loaded only when someone sets up Drive or has it set up and opens the backup screen. The access token is only in memory.
- Backups include the app's settings. They don't include the Drive connection or the PIN.
- Reminders are worked out on the device (`src/utils/reminders.js`). Notifications leave out names and amounts unless the user turns them on.
- `src/utils/plan.js` decides what is free. Everything is free now, and there are no purchases. Limits may only stop adding new things, never opening or exporting old ones.

### Setting up Google Drive (owner, once)

1. Open https://console.cloud.google.com and create a project.
2. Under "APIs & Services", open "Library" and enable the **Google Drive API**.
3. Set up the OAuth consent screen: user type External, then the app's name and your email. Add the scope `https://www.googleapis.com/auth/drive.appdata`.
4. Under "Credentials", create an OAuth client ID of type **Web application**. As authorised JavaScript origins, add `https://expense-manager-uj.vercel.app`, and `http://localhost:5173` for development.
5. In Vercel, under Settings, Environment Variables, add `VITE_GOOGLE_CLIENT_ID` with the client ID. Then deploy again. The client ID isn't secret. The client secret isn't needed, so don't add it anywhere.
6. While the consent screen is in testing, only the test users listed there can connect. Publish it to let everyone use it.

## How the Android app works

- It is this same app in a web view (Capacitor). `npm run build:android` builds it with the mode `android`. `isNative` in `src/services/platform.js` is then true. Code used only there is in `src/native`, and isn't part of the website.
- The manifest removes the `INTERNET` permission, so Android itself stops the app from going online. The build fails if a package adds it back. Android's own cloud backup and phone-to-phone copy are off too.
- `DevicePlugin.java` does what a page can't: saving files where the user chooses, printing and PDFs, sharing text, and the colours of the system bars.
- Reminders are planned for 14 days ahead each time the app is left (`src/native/reminders.js`), because Android can't run the app's code while it is closed. They show no names or amounts unless the user turns that on.
- Automatic backups (`src/local/autoBackup.js`) are made when the app is opened or left, if one is due and a record has changed. Records only change while the app is used, so nothing has to run while it is closed. They go to a folder the user chose. The newest 10 are kept, and only files with the exact name of an automatic backup are ever deleted. While the lock is on, they need a password.
- Each app icon is an `activity-alias` in the manifest. Never remove or rename one, or the app disappears from the home screen of whoever chose it.
- `test/android/app.js` uses the app on an emulated phone, and saves pictures of the screens with each run on GitHub.
- The app's ID, `io.github.umang258.expensemanager`, can't change after people have installed it.
- Fingerprint or face unlock (`UnlockPlugin.java`) doesn't use WebAuthn, because web views don't support it. A random secret opens the records' key. The secret is stored encrypted with a key in the phone's key store, which works only right after the person is checked. Adding a new fingerprint to the phone makes that key useless, and then the PIN is needed.
- Widgets (`Widgets.java`) can't read the records. Each time the app is left, it hands them a small summary (`src/native/widgets.js`). The summary isn't encrypted, so it is empty while the lock is on or amounts are hidden. It is also empty if no widget is in use.

## What a website can't do

| Feature | Why | Needs |
|---|---|---|
| Home screen widgets | Not available to websites | The Android app |
| Changing the app icon | The same | The Android app |
| Notifications while closed | A website only runs while open. Push messages would need our server to know the schedule. | The Android app |
| Automatic backups | Browsers ask where to save each file | The Android app |
| Local network companion | A browser can't accept connections from other devices | Phase 7 |
| Google Drive | Google requires a registered app | A Google Cloud client ID from the owner, see above |
| Drive backups without a tap | Google gives websites permission for about an hour at a time | Phase 7 |
| iPhone app | Apple's rules | A Mac, or a cloud build service, and a paid Apple developer account |
| Premium payments | Needs a real payment provider | A decision by the owner. Until then there are only settings, no purchases. |

## Checklist items that don't fit records kept on the device

Redis, job queues, load balancing, circuit breakers and API pagination improve a busy server. In device mode there are no server requests for records. They matter only if the online accounts grow.
