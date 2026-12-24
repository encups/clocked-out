import type { GameId, GameLogic } from "./sdk/types";
import { inboxZero } from "./inbox-zero/logic";
import { mandatoryTraining } from "./mandatory-training/logic";
import { paperTrail } from "./paper-trail/logic";
import { punchIn } from "./punch-in/logic";
import { trashketball } from "./trashketball/logic";

/**
 * Every playable game. Order is the daily rotation order.
 * `any` is contained here: each module pairs its own Config and Log types.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: GameLogic<any, any>[] = [punchIn, inboxZero, mandatoryTraining, paperTrail, trashketball];

export const gameById = (id: string) => GAMES.find((g) => g.id === id) ?? null;
export const isGameId = (id: string): id is GameId => GAMES.some((g) => g.id === id);
