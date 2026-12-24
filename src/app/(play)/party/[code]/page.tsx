import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PartyRoom } from "@/components/party/room";
import { getProfile } from "@/server/auth";

export const metadata: Metadata = { title: "Water Cooler", robots: { index: false } };
export default async function Room({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) redirect("/party");
  return <PartyRoom code={code} username={(await getProfile())?.username ?? null} />;
}
