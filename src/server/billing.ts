import "server-only";
import Stripe from "stripe";
import { requireEnv } from "./env";
import { billingMode } from "./domain/entitlements";

/** Null unless billing is configured and allowed. Live keys need explicit opt-in. */
export function stripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  return billingMode(key, process.env.ALLOW_LIVE_BILLING) === "off" ? null : new Stripe(key!);
}
export const billingOpen = () => !!stripe() && !!process.env.STRIPE_PRICE_ID && !!process.env.STRIPE_WEBHOOK_SECRET;

export async function checkoutUrl(profile: { id: string }, email: string, customerId: string | null): Promise<string> {
  const site = requireEnv("NEXT_PUBLIC_SITE_URL");
  const session = await stripe()!.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: requireEnv("STRIPE_PRICE_ID"), quantity: 1 }],
    ...(customerId ? { customer: customerId } : { customer_email: email }),
    client_reference_id: profile.id,
    subscription_data: { metadata: { profile_id: profile.id } },
    success_url: `${site}/benefits?status=processing`, cancel_url: `${site}/benefits`,
  });
  if (!session.url) throw new Error("Stripe returned no checkout URL");
  return session.url;
}
