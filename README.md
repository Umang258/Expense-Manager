# Expense Manager Web App

A responsive web application to manage daily expenses and income, compare income vs expenses, and generate monthly reports.

## Tech Stack

- **Frontend**: React (Vite), Tailwind CSS v4, Recharts, React Hook Form
- **Backend**: Node.js, Express, MongoDB
- **Auth**: JWT

## Features

- Expense & income tracking with categories
- Use without an account: records stay on the device and work offline
- Accounts, transfers and balance corrections (device mode)
- Savings goals, lending, credit card due dates, yearly budgets and flexible recurring payments (device mode)
- PIN or password lock that encrypts records, with optional fingerprint or face unlock (device mode)
- One tap to hide all amounts and receipt photos
- Receipt photos, with the amount, date and shop read on the device for you to check (device mode)
- Separate profiles, saved places, and category icons and colours (device mode)
- Backup files, with optional password encryption, that can replace or be added to what is on the device (device mode)
- Optional encrypted backup to Google Drive, once it is [set up](docs/ROADMAP.md) (device mode)
- Reminders for bills, budgets, goals, backups and weekly summaries, with optional notifications
- Choice of colour, start page and dashboard sections
- Quick add: type `250 lunch yesterday` and it fills in the amount, category, note and date
- Safe to spend today, worked out from the total monthly budget
- Dashboard with balance, charts, recent transactions
- Reports by month, year, any dates or all time, saved as PDF or CSV
- CSV import with preview and duplicate detection, account statements and invoices (device mode)
- 48 currencies, with your own exchange rates (device mode)
- Settings for categories management
- Theme system (change colors in `src/styles/theme.css`)

See [docs/ROADMAP.md](docs/ROADMAP.md) for the plan and platform limits.

## Setup

### 1. Install dependencies

```bash
# Frontend
npm install

# Backend
cd server && npm install
```

### 2. Environment

Copy and configure environment files:

```bash
cp .env.example .env
cp server/.env.example server/.env
```

Edit `server/.env` with your MongoDB URI and JWT secret.

### 3. Run development

**Terminal 1 - Backend:**
```bash
cd server && npm run dev
```

**Terminal 2 - Frontend:**
```bash
npm run dev
```

Open http://localhost:5173

### 4. First-time setup

After signing up, go to **Settings** → **Load Default Categories** to add expense and income categories.

### Upgrading from shared categories

Categories are now private to each user. If your database has data from an older version, back it up and run this before using the app:

```bash
cd server
npm run migrate:categories             # preview only
npm run migrate:categories -- --apply  # make the changes
```

## Tests

```bash
npm test      # runs all tests
npm run lint
```

The server tests use a temporary MongoDB, downloaded on the first run, and a fake mail server. They never touch your real database. To use a MongoDB you already have installed, set `MONGOMS_SYSTEM_BINARY` to the path of `mongod`.

GitHub runs the same checks on every pull request.

## Deploy to Vercel

Vercel serves the frontend and runs the backend as a function (`api/index.js`), so both share one address. The database must be hosted online, for example on MongoDB Atlas.

In the Vercel project settings, add these environment variables:

- `MONGODB_URI` - connection string of the hosted database
- `JWT_SECRET` - a long random value
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` - mail account that sends password reset emails. For Gmail use `smtp.gmail.com`, `465`, your address and an [app password](https://myaccount.google.com/apppasswords).
- `EMAIL_FROM` (optional) - sender address, if different from `SMTP_USER`
- `CRON_SECRET` (optional) - long random text that turns on daily reminder emails. They also need the `SMTP_` settings. Vercel starts the daily run between 14:00 and 15:00 UTC (see `crons` in `vercel.json`).
- `APP_URL` (optional) - public address used in reset links. Defaults to the project's Vercel production address.

Leave `VITE_API_URL` unset.

## Theme

Edit `src/styles/theme.css` to change the color palette. All colors use CSS variables:

- `--color-primary` - Main brand color
- `--color-secondary` - Accent
- `--color-income` / `--color-expense` - Semantic colors
- `--color-text`, `--color-bg`, etc.

Switch themes by adding `.theme-blue` or `.theme-violet` to the `<html>` element.

## Project Structure

```
src/
  components/     # Layout, Modal, TransactionModal, ProtectedRoute
  context/        # AuthContext
  hooks/          # useTransactions, useCategories
  pages/          # Login, Signup, Dashboard, Reports, Settings
  services/       # api.js
  styles/         # theme.css
  utils/          # helpers.js

server/
  config/         # MongoDB connection
  middleware/     # JWT auth
  models/         # User, Category, Transaction
  routes/         # auth, categories, transactions, seed
```
