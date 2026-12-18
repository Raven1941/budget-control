# Family Budget

Phone-first family budget web app. English / Russian, CAD (optional USD, UAH).
Built with React + Vite + TypeScript, data in Supabase.

## Budget rules
- Purchases on credit (card, line of credit, store financing) count in their category **on the day of purchase**.
- Payments to a credit account are **transfers**: they reduce the debt and are not counted as spending again.
- Interest and fees are expenses in the "Interest and fees" category.
- "Cash after payments due" = bank balances minus credit payments still due this month.

## Run locally
```bash
npm install
npm run dev        # demo mode with sample data if .env.local is empty
npm test           # budget and credit calculation tests
npm run build
```

## Connect Supabase
1. Create a Supabase project (region: Canada Central).
2. SQL Editor → run `supabase/migrations/0001_init.sql`.
3. Authentication → URL configuration: add the app URL to Redirect URLs.
4. Copy `.env.example` to `.env.local` and fill in the Project URL and anon key.

## Database updates
Run each new file from `supabase/migrations/` once, in order, in Supabase → SQL Editor.
- `0008_security_hardening.sql` (Dec 2026): access rules for signed-in users only, no anonymous calls to database functions, indexes on all links between tables. Safe to run twice.
- `0009_goals_notifications.sql` (Dec 2026): savings goals, notification settings, phones registered for push, and a 15-minute timer that calls the `send-alerts` function. Safe to run twice.

## Learned categories
When you save an entry with a store name, the app remembers its category (the switch under the form is on by default) and fills it in next time. Bank text like `SOBEYS #622 BEDFORD NS` and typed `Sobeys` count as the same store. With no remembered rule, the app uses the category you picked most often for that store before. More → Learned categories lists every rule: change the category or forget it.

## Savings goals
More → Savings goals (or Goals in the side menu on a computer). Each goal has a target, an optional date and progress: typed in with Add money / Take out, or the balance of a linked savings account. With a date, the app shows how much to put aside each month.

## Phone notifications
The bell on Home lists what needs attention: bills due soon, budgets at 80% or over, large expenses. Turn on phone notifications there. On iPhone, first add the app to the Home Screen and open it from there.
- While the app is open, it shows new alerts as phone notifications by itself.
- For alerts while the app is closed: run migration 0009, turn on the `pg_cron` and `pg_net` extensions (Database → Extensions; run 0009 again if they were off), and deploy `supabase/functions/send-alerts` with **Verify JWT off**. No secrets to add: the push keys are made on the first run.

## Import from bank
Activity → upload icon (or More → Import from bank):
- **Paste alerts**: copy one or more CIBC alerts (email or SMS) and paste. The card's last 4 digits pick the account.
- **Bank CSV file**: CIBC Online Banking on a computer → account → Download transactions → CSV.
New lines go to "To review". Lines already in the app (same account, same amount, within 3 days, or imported before) are skipped. Card payments ("PAYMENT THANK YOU") are not imported: add them as Debt payment.

## Backups
More → "Back up all data" downloads one JSON file with every account, category, budget, transaction, rule, recurring payment and receipt record. Keep it somewhere safe (for example Google Drive) once a month.

## Code checks
Every pull request runs lint, tests and a build on GitHub Actions (`.github/workflows/ci.yml`).

## Roadmap
- Step 3: receipt photo / PDF bill reading with AI (EN/RU).
- Step 4: CIBC email alert import into the review queue. 
