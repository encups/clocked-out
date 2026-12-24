import "server-only";
import { cache } from "react";
import { utcDate } from "@/lib/dates";
import { db } from "./db";
import { challengeFor } from "./domain/daily";
import { dailySecret } from "./env";

/** Today's challenge, once per request. Contains the seed: never pass it to a client component. */
export const todaysChallenge = cache(async () => challengeFor(await db(), utcDate(), dailySecret()));
