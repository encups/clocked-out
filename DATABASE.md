# Database

Migrations live in `supabase/migrations` and run in order, unchanged, on PGlite and Supabase.
Add new files; don't edit ones that have shipped.

| Area | Tables |
| --- | --- |
| People | `profiles`, `memos`, `achievements`, `profile_achievements` |
| Games | `games`, `daily_challenges`, `game_attempts`, `scores` |
| Leagues | `companies`, `company_memberships`, `seasons`, `matchups` |
| Fantasy (schema only, unused) | `departments`, `department_rosters`, `department_trades` |
| Party | `party_rooms`, `party_participants`, `party_rounds`, `party_responses` |
| Store | `cosmetic_items`, `user_inventory`, `equipped_cosmetics`, `currency_transactions` |
| Billing | `subscription_entitlements`, `stripe_events` |

## Guarantees the database enforces

- One attempt per person per challenge, and one ranked score per person per day.
- The PTO ledger can't be updated, and each reward has a unique (person, reason, reference).
- `award_pto` and `purchase_item` lock the profile, so balance and ledger always agree.
- One active season per company, one host per room.

## Access

Row-level security is on for every table, and browser roles start with no privileges. Signed-in
users can read their own records and their companies' league data; everyone can read the
catalogues. Nobody can write directly. Attempts, seeds and party answers are not readable at
all. The app itself connects through `DATABASE_URL`, which bypasses RLS, so ownership checks in
`src/server/domain` matter: they are the main line of defence and RLS is the backstop.

## Seed data

Games, achievements and cosmetics are product data and ship in a migration. Demo people exist
only through `npm run db:seed`, whose endpoint returns 404 outside local mode.
