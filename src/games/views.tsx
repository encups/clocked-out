"use client";
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { GameId, GameViewProps } from "./sdk/types";

const Loading = () => <p className="grid h-full place-items-center font-type">Fetching equipment...</p>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyView = ComponentType<GameViewProps<any, any>>;

/** Each game is its own chunk; players only download the one they open. */
export const VIEWS: Record<GameId, AnyView> = {
  "punch-in": dynamic(() => import("./punch-in/view").then((m) => m.PunchInView), { ssr: false, loading: Loading }),
  "inbox-zero": dynamic(() => import("./inbox-zero/view").then((m) => m.InboxZeroView), { ssr: false, loading: Loading }),
  "mandatory-training": dynamic(() => import("./mandatory-training/view").then((m) => m.MandatoryTrainingView), { ssr: false, loading: Loading }),
  "paper-trail": dynamic(() => import("./paper-trail/view").then((m) => m.PaperTrailView), { ssr: false, loading: Loading }),
  "trashketball": dynamic(() => import("./trashketball/view").then((m) => m.TrashketballView), { ssr: false, loading: Loading }),
};
