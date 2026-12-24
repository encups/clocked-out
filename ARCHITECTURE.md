# Architecture

```
browser ── pages, server actions, /api ──> src/server/domain ──> SQL ──> Postgres
   └── game view ── input log ──> /api/attempts/[id]/submit ── replays it ──> score
```

| Path | Contents |
| --- | --- |
| `src/app/(site)` | Pages with navigation |
| `src/app/(play)` | Full-screen games and party rooms |
| `src/app/api` | Attempts, party, nightly job, Stripe webhook, dev seed |
| `src/games` | One folder per game, plus the SDK ([GAME_SDK.md](GAME_SDK.md)) |
| `src/server/domain` | All rules. Takes a database handle, knows nothing about HTTP |
| `src/server/{db,auth}` | Two drivers each: local and live |
| `src/lib` | Pure helpers shared by both sides |

## Local and live

`APP_MODE` picks the pair. Local uses PGlite and a password table; live uses `pg` and Supabase
Auth. Both run the same SQL. Local is assumed only by `next dev` without a `DATABASE_URL`, and
is ignored on Vercel.

A live deployment without settings runs in preview. `proxy.ts` sends everything that needs data
to `/setup`, `health.ts` decides whether the database works, and the front page, arcade and
practice never depend on it. Keep it that way: they are what a visitor sees first.

## Ranked attempts

1. The server issues one attempt per person per day. The day's seed is an HMAC of the date and
   a server secret, sent only when an attempt starts.
2. The browser plays and returns the **inputs**, not a score.
3. The server checks that enough real time passed, validates the log, replays it through the
   same game logic and stores the result.
4. Score, XP, PTO, streak and achievements commit in one transaction. Unique indexes and an
   idempotent ledger make a repeat submission harmless.

A dropped attempt can be restarted once. After that it expires.

### What this does not stop

Any browser game can be cheated by someone determined. Known limits:

- A bot can send perfect but physically possible inputs. Superhuman runs are flagged in
  `scores`, not rejected, and nothing acts on the flags yet.
- Clearing the guest cookie, a second account, or the one restart lets someone see the day's
  seed before their official attempt.
- There is no per-IP rate limiting in the app. Add it at the edge (Vercel Firewall) before
  opening to the public.

Leagues are private and between people who know each other. Don't attach prizes to scores.

## Party

The room row in Postgres is the truth. Any request moves an overdue room forward using the
server's clock, so no process has to stay alive. Clients poll; in live mode a Supabase
Realtime broadcast with no content tells them to poll sooner. Answers are never sent to other
players before the reveal. If the host goes quiet, the next player inherits the room.

## Weeks

Finished weeks are closed on the next visit to the company or by the nightly job, whichever
is first. Running it twice changes nothing.

## Security

- Every write goes through the server. Browser roles have no write grants (see DATABASE.md).
- JSON endpoints check origin, content type and body size. Server actions use Next's checks.
- Service-role and database credentials are read only in `server-only` modules.
- Billing is off by default, uses test keys only unless explicitly authorised, and webhooks
  are signature-checked, applied once, and safe out of order.
