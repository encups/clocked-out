# Clocked Out

Terrible for productivity. Great for morale.

A mobile-first office satire: a new two-minute game every day, private leagues with
coworkers, and a party game for the whole room. Next.js, strict TypeScript, Postgres.

## Run it

Needs Node 22 or newer. No accounts or keys.

```bash
npm install
npm run dev          # http://localhost:3000
npm run db:seed      # optional, second terminal: demo coworkers and a company
```

This is **local mode**: a real Postgres (PGlite) stored in `.local-data/`, running the same
migrations as production. A blue banner shows whenever it is on.

| Command | What it does |
| --- | --- |
| `npm run check` | Lint, types, unit tests, production build |
| `npm test` | Unit and database tests on PGlite |
| `npm run test:pg` | The same tests through the live driver. Set `TEST_DATABASE_URL` to a **throwaway** Postgres superuser URL; it creates databases there |
| `npm run test:e2e` | Browser tests against the production build (needs `npm run build` first, or `E2E_REBUILD=1`). About two minutes: two games last a real minute |
| `npm run start:local` | Production build in local mode |
| `npm run db:reset` | Delete the local database (stop the server first) |

First e2e run on a new machine: `npx playwright install chromium`.
`APP_MODE=local LOCAL_FORCE_GAME=trashketball npm run dev` pins the daily game.
Only one process can open the local database at a time.

## Deploy (Supabase + Vercel)

1. **Supabase**: create a project, then `npx supabase login`, `npx supabase init`,
   `npx supabase link`, `npx supabase db push`. Only `supabase/migrations` is applied.
   Never run `supabase/local/bootstrap.sql` there.
2. **Auth**: in Authentication > URL Configuration set the Site URL to your domain and add
   `https://YOUR-DOMAIN/auth/callback` as a redirect URL.
3. **Vercel**: import the repository and set the live-mode variables from `.env.example`.
   `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DAILY_SEED_SECRET` and `CRON_SECRET` are
   server-only. `vercel.json` schedules the nightly job at 00:05 UTC.
4. **Check**: sign up, confirm the email, play the daily, then open a party on two phones.

A deployment with missing settings returns errors. It never falls back to local data.

### Billing (optional, off)

Set `STRIPE_SECRET_KEY` (`sk_test_...`), `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET`, and
point a Stripe webhook at `/api/stripe/webhook` for `customer.subscription.created`,
`.updated` and `.deleted`. Live keys are ignored unless `ALLOW_LIVE_BILLING` is also set.
Nothing in the app is gated behind the subscription yet.

## Docs

[PRODUCT](PRODUCT.md) · [ARCHITECTURE](ARCHITECTURE.md) · [GAME_SDK](GAME_SDK.md) · [DATABASE](DATABASE.md) · [ROADMAP](ROADMAP.md)
