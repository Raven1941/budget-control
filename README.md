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

## Roadmap
- Step 3: receipt photo / PDF bill reading with AI (EN/RU).
- Step 4: CIBC email alert import into the review queue. 
