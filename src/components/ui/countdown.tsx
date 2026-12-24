"use client";
import { useEffect, useState } from "react";

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
};
/** Time left until the next UTC reset, ticking in the player's own clock. */
export function Countdown({ to, className }: { to: number; className?: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(to - Date.now());
    const first = setTimeout(tick, 0), id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [to]);
  return <time className={`tabular-nums ${className ?? ""}`} role="timer">{left === null ? "--:--:--" : fmt(left)}</time>;
}
/** The local wall-clock time of the reset. */
export function LocalResetTime({ at }: { at: number }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setText(new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })), 0);
    return () => clearTimeout(id);
  }, [at]);
  return <>{text ? `${text} your time` : "midnight UTC"}</>;
}
