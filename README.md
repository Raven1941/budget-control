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
