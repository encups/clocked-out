import { one, type Database, type Sql } from "../db/types";

export type BillingMode = "off" | "test" | "live";
/** Billing is off by default, and a live key alone is not enough to turn it on. */
export function billingMode(key: string | undefined, allowLive: string | undefined): BillingMode {
  if (!key) return "off";
  if (/^(sk|rk)_test_/.test(key)) return "test";
  return /^(sk|rk)_live_/.test(key) && allowLive === "I_AUTHORIZE_LIVE_BILLING" ? "live" : "off";
}

export interface Entitlement { status: "inactive" | "active" | "past_due" | "canceled"; current_period_end: string | null; stripe_customer_id: string | null }
export const entitlementFor = (sql: Sql, profileId: string) => one<Entitlement>(sql, "select status, current_period_end, stripe_customer_id from public.subscription_entitlements where profile_id = $1", [profileId]);
export const isExecutive = (e: Entitlement | null, now = Date.now()) => e?.status === "active" && (!e.current_period_end || Date.parse(e.current_period_end) > now);

export interface SubscriptionEvent {
  eventId: string; type: string; createdAt: number; profileId: string | null; customerId: string; subscriptionId: string; stripeStatus: string; periodEnd: number | null;
}
const STATUS: Record<string, Entitlement["status"]> = {
  active: "active", trialing: "active", past_due: "past_due", unpaid: "past_due", canceled: "canceled", incomplete_expired: "canceled",
};
/** Each event is applied once, and an older event never overwrites a newer one. */
export async function applySubscriptionEvent(db: Database, e: SubscriptionEvent): Promise<"applied" | "duplicate" | "stale" | "unknown_profile"> {
  return db.transaction(async (tx) => {
    if (!(await one(tx, "insert into public.stripe_events (id, type) values ($1,$2) on conflict do nothing returning id", [e.eventId, e.type]))) return "duplicate";
    const profile = await one<{ id: string }>(tx, e.profileId
      ? "select id from public.profiles where id = $1 for update" : "select profile_id as id from public.subscription_entitlements where stripe_subscription_id = $1", [e.profileId ?? e.subscriptionId]);
    if (!profile) return "unknown_profile";
    const row = await one(tx,
      `insert into public.subscription_entitlements as t (profile_id, status, source, stripe_customer_id, stripe_subscription_id, current_period_end, last_event_at, updated_at)
       values ($1,$2,'stripe',$3,$4,to_timestamp($5::float8),to_timestamp($6::float8),now())
       on conflict (profile_id) do update set status=excluded.status, source='stripe', stripe_customer_id=excluded.stripe_customer_id,
         stripe_subscription_id=excluded.stripe_subscription_id, current_period_end=excluded.current_period_end, last_event_at=excluded.last_event_at, updated_at=now()
       where (t.last_event_at is null or t.last_event_at <= excluded.last_event_at)
         -- Stripe timestamps are whole seconds: a late "incomplete" must not undo "active".
         and not (t.last_event_at = excluded.last_event_at and excluded.status = 'inactive')
         -- A second, dead subscription must not switch off a live one.
         and (t.stripe_subscription_id is null or t.stripe_subscription_id = excluded.stripe_subscription_id
              or t.status <> 'active' or excluded.status = 'active')
       returning 1`,
      [profile.id, STATUS[e.stripeStatus] ?? "inactive", e.customerId, e.subscriptionId, e.periodEnd, e.createdAt]);
    return row ? "applied" : "stale";
  });
}
