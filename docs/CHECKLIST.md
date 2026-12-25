# The 32-item checklist

Checked in December 2026. "Not needed" means it would add cost or complexity without helping an app of this size. The last column says when to look again.

## Fast

| # | Item | Result | Details |
|---|---|---|---|
| 1 | Redis caching | Not needed | Every reply is one person's own records, so there is little to share. Look again if the database becomes the slow part. |
| 2 | Debounce search | Not needed | Search runs on the device, over records already loaded, and sends nothing. |
| 3 | Lazy-load images | Done | Receipt pictures. |
| 4 | WebP photos | Done | Receipts are saved as WebP where the browser can make it. |
| 5 | Paginate the API | Not needed yet | Totals, reports and offline use need all records on the device. The list shows 20 at a time. Look again at about 10,000 transactions for one person. |
| 6 | N+1 queries | Done | "Load Default Categories" saved each one separately. It now takes one query. |
| 7 | Brotli | Done | By Vercel. |

## Looks good

| # | Item | Result | Details |
|---|---|---|---|
| 8 | Skeleton loaders | Done | Dashboard, Reports, and the first opening of a page. |
| 9 | Optimistic UI | Done for deleting | A deleted entry disappears at once, and comes back if the server refuses. New entries appear at once when offline. Online, forms wait for the server so that problems are shown in the form. |
| 10 | Layout shifts | Done | From 0.145 to 0.038 on the dashboard with a slow connection. Under 0.1 is good. |
| 11 | Responsive | Done | Tested at 375 pixels wide. |
| 12 | Empty states | Done | The transaction list says how to add the first one, or offers to clear the filters. |
| 13 | Page transitions | Done | A short fade. Off when the device is set to show less movement. |

## Secure

| # | Item | Result | Details |
|---|---|---|---|
| 14 | Argon2id | Not needed | Passwords are stored with bcrypt (cost 10), which is still accepted. Changing it means a new native package. |
| 15 | API keys on the server | Done | The Google client ID is in the page, which is how Google intends it. |
| 16 | Role-based access | Not needed | There are no roles. Every query is limited to the signed-in user, and tests check it. |
| 17 | SQL injection | Done | There is no SQL. Query objects sent in place of text are refused at sign-in. |
| 18 | Rate limiting | Done | Sign-up, sign-in and password reset, counted in the database for all servers together. |
| 19 | Secure cookies | Done | See below. |
| + | Security headers | Added | Only this app's own code, and Google's sign-in, can run on the page. Other sites can't show the app in a frame. |
| + | Error messages | Fixed | Errors showed internal details to users. They now go to the log. |
| + | Caching of private replies | Fixed | API replies were marked "public". They are now "no-store". |

## Scalable

| # | Item | Result | Details |
|---|---|---|---|
| 20 | Horizontal scaling | Done | By Vercel. |
| 21 | Job queue | Not needed | The only background job is the daily reminder email. Look again above a few hundred people with reminders on. |
| 22 | Stateless servers | Done | |
| 23 | Load balancing | Done | By Vercel. |
| 24 | Circuit breakers | Not needed | The only other services are the database and email, and both have time limits. |

## Reliable

| # | Item | Result | Details |
|---|---|---|---|
| 25 | Idempotency keys | Done | `clientId` on transactions, `recurringKey` on recurring payments. |
| 26 | Automated backups | Script ready, **needs the owner** | See "Database backups" in README.md. |
| 27 | Structured logging | Done | One line of JSON per request, without emails, amounts, notes or tokens. |
| 28 | OpenTelemetry | Not needed | There is one server. The log lines have the time each request took. |
| 29 | API timeouts | Done | 20 seconds in the app, 8 seconds for connecting to the database. |
| 30 | Integration tests | Done | Run by GitHub on every pull request. |
| 31 | Automated rollbacks | Not needed | Tests must pass before merging. "Instant Rollback" in Vercel brings back an earlier version. |
| 32 | Monitor p95 latency | Done | `.github/workflows/monitor.yml`, see below. |

## How sign-in works

- The sign-in token is in a cookie (`HttpOnly`, `Secure`, `SameSite=Strict`, `__Host-`). Scripts can't read it, and browsers don't send it with requests from other sites.
- People who were signed in before this change stay signed in. The app moves their token into the cookie when it opens.
- Logging out without internet works. The cookie is then removed the next time there is internet.
- The app and the API must share one address, so `VITE_API_URL` is only for development.

## How the headers work

- They are in `vercel.json`. The service worker sends the same ones, because it answers with the page itself.
- The small script in `index.html` is allowed by its hash. If you change the script, the build stops and prints the new hash.

## How monitoring works

- Every hour GitHub opens the page, and asks `/api/health` 20 times. It fails if something doesn't answer, or if p95 is over 1.5 seconds. GitHub then emails the owner.
- It measures from GitHub's computers, not from people's phones. The request log has the real times.
- `databaseMs` is the time between the server and the database. If it is high, move the server closer to the database (Vercel, Settings, Functions, Region).
- GitHub stops scheduled checks after 60 days without changes to the repository, and sends an email first.
