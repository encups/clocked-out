import type { Metadata } from "next";
import { HostForm, JoinPartyForm } from "@/components/party/entry";
import { getProfile } from "@/server/auth";

export const metadata: Metadata = { title: "Party: Mandatory Fun" };
export default async function Party() {
  const username = (await getProfile())?.username ?? null;
  return (
    <div className="min-h-[calc(100dvh-7.5rem)] md:min-h-[calc(100dvh-4rem)] bg-[#8FE3BE]">
      <div className="mx-auto max-w-5xl px-4 py-6 md:py-12 lg:px-6">
        <h1 className="text-6xl md:text-8xl">Mandatory Fun</h1>
        <p className="mt-3 max-w-prose text-lg">Party games. Tonight it&apos;s Water Cooler: everyone answers a terrible question in secret, then guesses what the majority said. Reading the room is worth 100 points. For 2 to 16 people, best with 4 or more.</p>
        <div className="mt-7 grid items-start gap-6 md:grid-cols-2">
          <section id="join" className="sheet p-5 md:p-6"><h2 className="mb-4 text-3xl">Join a room</h2><JoinPartyForm username={username} /></section>
          <section id="host" className="sheet p-5 md:p-6"><h2 className="mb-4 text-3xl">Host a room</h2><HostForm username={username} /></section>
        </div>
      </div>
    </div>
  );
}
