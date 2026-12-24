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
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` by hand |
| `npm run start:local` | Production build in local mode |
| `npm run db:reset` | Delete the local database (stop the server first) |

First e2e run on a new machine: `npx playwright install chromium`.
`APP_MODE=local LOCAL_FORCE_GAME=trashketball npm run dev` pins the daily game.
Only one process can open the local database at a time.

## Deploy (Vercel + Supabase)

1. **Vercel**: import the repository and deploy. With no settings the site runs in **preview**:
   the front page and all five games work for practice, everything else says it isn't open.
2. **Connect Supabase**: in the Vercel project, open **Storage**, add Supabase, and connect it
   to this project. That fills in every required setting.
3. **Redeploy** (Deployments > the latest one > Redeploy). Production deployments create or
   update the tables first (`scripts/migrate.mjs`). A failed change is rolled back.
4. **Auth**: in Supabase, under Authentication > URL Configuration, set the Site URL to your
   address and add `https://YOUR-ADDRESS/auth/callback` as a redirect URL. Supabase's built-in
   email is for testing only: connect an SMTP provider before inviting people.
   Recommended: make confirmation links sign people in from any browser or mail app. Under
   Authentication > Email Templates > Confirm signup, change the link's address to
   `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email`.

`/setup` on the site shows which step is missing. To set things by hand, see `.env.example`.
Optional: `CRON_SECRET` for the nightly job, which otherwise happens on the next visit.

Local data is never used in a deployment, whatever `APP_MODE` says.

### Billing (optional, off)

Set `STRIPE_SECRET_KEY` (`sk_test_...`), `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET`, and
point a Stripe webhook at `/api/stripe/webhook` for `customer.subscription.created`,
`.updated` and `.deleted`. Live keys are ignored unless `ALLOW_LIVE_BILLING` is also set.
Nothing in the app is gated behind the subscription yet.

## Docs

[PRODUCT](PRODUCT.md) · [ARCHITECTURE](ARCHITECTURE.md) · [GAME_SDK](GAME_SDK.md) · [DATABASE](DATABASE.md) · [ROADMAP](ROADMAP.md)
