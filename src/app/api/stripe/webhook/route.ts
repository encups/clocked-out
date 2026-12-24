import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/server/billing";
import { db } from "@/server/db";
import { applySubscriptionEvent } from "@/server/domain/entitlements";

const id = (v: string | { id: string }) => (typeof v === "string" ? v : v.id);

export async function POST(req: Request) {
  const client = stripe(), secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!client || !secret) return NextResponse.json({ error: "billing_off" }, { status: 503 });
  let event: Stripe.Event;
  try { event = await client.webhooks.constructEventAsync(await req.text(), req.headers.get("stripe-signature") ?? "", secret); }
  catch { return NextResponse.json({ error: "bad_signature" }, { status: 400 }); }

  if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const s = event.data.object;
    const profileId = s.metadata.profile_id;
    const outcome = await applySubscriptionEvent(await db(), {
      eventId: event.id, type: event.type, createdAt: event.created, customerId: id(s.customer), subscriptionId: s.id, stripeStatus: s.status,
      profileId: profileId && /^[0-9a-f-]{36}$/.test(profileId) ? profileId : null, periodEnd: s.items.data[0]?.current_period_end ?? null,
    });
    return NextResponse.json({ outcome });
  }
  return NextResponse.json({ outcome: "ignored" });
}
