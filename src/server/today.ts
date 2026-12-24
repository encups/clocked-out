import "server-only";
import { cache } from "react";
import { utcDate } from "@/lib/dates";
import { db } from "./db";
import { challengeFor, gameForDate } from "./domain/daily";
import { dailySecret } from "./env";
import { online } from "./health";

/** Today's challenge, once per request. Contains the seed: never pass it to a client component. */
export const todaysChallenge = cache(async () => challengeFor(await db(), utcDate(), dailySecret()));

/** Which game is on today. The rotation is fixed, so this works without a database. */
export const todaysGame = cache(async () => (await online()) ? (await todaysChallenge()).game_id : gameForDate(utcDate()));
