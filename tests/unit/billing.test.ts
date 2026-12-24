import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/server/db/types";
import { applySubscriptionEvent, billingMode, entitlementFor, isExecutive } from "@/server/domain/entitlements";
import { freshDb, hire } from "./helpers";

let db: Database;
beforeAll(async () => { db = await freshDb(); });
afterAll(() => db.close());

it("keeps billing off unless it is explicitly turned on", () => {
  expect(billingMode(undefined, undefined)).toBe("off"); expect(billingMode("sk_test_x", undefined)).toBe("test");
  expect(billingMode("sk_live_x", undefined)).toBe("off"); expect(billingMode("sk_live_x", "true")).toBe("off");
  expect(billingMode("sk_live_x", "I_AUTHORIZE_LIVE_BILLING")).toBe("live");
});
it("applies each event once and ignores out-of-order ones", async () => {
  const p = await hire(db), now = Math.floor(Date.now() / 1000);
  const e = { eventId: "e1", type: "t", createdAt: now, profileId: p.id, customerId: "c", subscriptionId: "s", stripeStatus: "active", periodEnd: now + 999 };
  expect(await applySubscriptionEvent(db, e)).toBe("applied"); expect(await applySubscriptionEvent(db, e)).toBe("duplicate");
  expect(isExecutive(await entitlementFor(db, p.id))).toBe(true);
  expect(await applySubscriptionEvent(db, { ...e, eventId: "e2", createdAt: now + 5, stripeStatus: "canceled", profileId: null })).toBe("applied");
  expect(await applySubscriptionEvent(db, { ...e, eventId: "e3", createdAt: now + 1 })).toBe("stale");
  expect(isExecutive(await entitlementFor(db, p.id))).toBe(false);
  expect(await applySubscriptionEvent(db, { ...e, eventId: "e4", profileId: null, subscriptionId: "zzz" })).toBe("unknown_profile");
});
it("keeps a live subscription when a second one dies or an update arrives late", async () => {
  const p = await hire(db), now = Math.floor(Date.now() / 1000);
  const e = { eventId: "f1", type: "t", createdAt: now, profileId: p.id, customerId: "c2", subscriptionId: "live", stripeStatus: "active", periodEnd: now + 999 };
  await applySubscriptionEvent(db, e);
  expect(await applySubscriptionEvent(db, { ...e, eventId: "f2", stripeStatus: "incomplete" })).toBe("stale");
  expect(await applySubscriptionEvent(db, { ...e, eventId: "f3", createdAt: now + 9, subscriptionId: "other", stripeStatus: "canceled" })).toBe("stale");
  expect(isExecutive(await entitlementFor(db, p.id))).toBe(true);
});
