@AGENTS.md

# Clocked Out

Read ARCHITECTURE.md before changing scoring, rewards, party or auth. GAME_SDK.md covers new games.

- Rules go in `src/server/domain` or a game's `logic.ts`. Pages, actions and routes stay thin.
- Never accept a score, reward, price or identity from the client.
- PTO changes only through `award_pto` / `purchase_item`. XP and PTO stay separate.
- Game logic is deterministic: no DOM, clock, `Math.random` or trigonometry.
- New SQL must run on both PGlite and Postgres. Add migrations; don't edit shipped ones.
- Local mode must never be reachable in production. Don't add fallbacks to fake data.
- Don't enable live billing. No gambling, random rewards or pay-to-win.
- UI: palette and type in `globals.css`, 44px touch targets, no sideways scroll at 375px, no
  gradients, no emoji icons. Every control must work.
- Before finishing: `npm run check`, then `npm run test:e2e`. Update ROADMAP.md.
