"use client";
import { useState, useTransition } from "react";
import { AVATAR_PARTS, type AvatarConfig } from "@/lib/avatar";
import { cardToPng } from "@/lib/export-card";
import { saveProfileAction } from "@/server/actions/profile";
import { EmployeeCard, type CardData } from "./employee-card";

const TABS: { key: keyof AvatarConfig; label: string }[] = [
  { key: "hair", label: "Hair" }, { key: "hairColor", label: "Hair color" }, { key: "skin", label: "Skin" },
  { key: "face", label: "Expression" }, { key: "shirt", label: "Shirt" }, { key: "extra", label: "Equipment" },
];

/** The player's own badge: live preview, editing and PNG export. */
export function CardStudio({ card }: { card: CardData }) {
  const [draft, setDraft] = useState({ username: card.username, jobTitle: card.jobTitle, avatar: card.avatar });
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, startSave] = useTransition();
  const shown: CardData = { ...card, ...draft, username: draft.username || " " };

  const save = () => startSave(async () => {
    const out = await saveProfileAction(draft);
    setNote(out.ok ? { text: "Badge reprinted." } : { text: out.error, bad: true });
    if (out.ok) setEditing(false);
  });
  const cancel = () => { setDraft({ username: card.username, jobTitle: card.jobTitle, avatar: card.avatar }); setEditing(false); setNote(null); };
  const share = async () => {
    setNote({ text: "Printing..." });
    try {
      const blob = await cardToPng(document.getElementById("my-badge") as unknown as SVGSVGElement);
      const file = new File([blob], `${card.username}-badge.png`, { type: "image/png" });
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setNote(null);
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        setNote({ text: "Badge saved as a PNG." });
      }
    } catch (e) {
      setNote((e as Error).name === "AbortError" ? null : { text: "The badge printer jammed. Try again.", bad: true });
    }
  };

  return (
    <div className="mx-auto w-full max-w-sm">
      <EmployeeCard data={shown} svgId="my-badge" className="w-full drop-shadow-[0_8px_0_rgba(23,23,23,.25)]" />
      {!editing ? (
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" className="btn btn-yellow" onClick={() => { setEditing(true); setNote(null); }}>Edit badge</button>
          <button type="button" className="btn btn-paper" onClick={share}>Share badge</button>
        </div>
      ) : (
        <div className="sheet mt-6 space-y-4 p-4">
          <div>
            <label htmlFor="jobTitle" className="mb-1 block font-semibold">Job title</label>
            <input id="jobTitle" className="field" maxLength={32} value={draft.jobTitle} onChange={(e) => setDraft({ ...draft, jobTitle: e.target.value })} />
            {card.equipped.title && <p className="mt-1 text-base text-muted">Your equipped title from the store is shown instead of this.</p>}
          </div>
          <div>
            <label htmlFor="username" className="mb-1 block font-semibold">Username</label>
            <input id="username" className="field" maxLength={18} autoCapitalize="off" spellCheck={false} value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} />
          </div>
          {TABS.map(({ key, label }) => (
            <fieldset key={key}>
              <legend className="mb-1.5 font-semibold">{label}</legend>
              <div className="flex flex-wrap gap-2">
                {AVATAR_PARTS[key].map((opt, i) => {
                  const on = draft.avatar[key] === i, swatch = opt.startsWith("#");
                  return (
                    <button key={opt} type="button" aria-pressed={on} aria-label={swatch ? `${label} ${i + 1}` : undefined}
                      onClick={() => setDraft({ ...draft, avatar: { ...draft.avatar, [key]: i } })}
                      className={`h-11 border-2 border-ink font-cond text-base font-semibold ${swatch ? "w-11" : "px-3"} ${on ? "outline-4 outline-offset-2 outline-ink" : ""} ${!swatch && on ? "bg-yellow" : ""}`}
                      style={{ borderRadius: 3, background: swatch ? opt : undefined }}>{swatch ? "" : opt}</button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button type="button" className="btn btn-yellow" onClick={save} disabled={busy}>{busy ? "Saving..." : "Save"}</button>
            <button type="button" className="btn btn-paper" onClick={cancel}>Cancel</button>
          </div>
        </div>
      )}
      <p role={note?.bad ? "alert" : "status"} className={`mt-3 min-h-6 font-semibold ${note?.bad ? "text-red-deep" : ""}`}>{note?.text}</p>
    </div>
  );
}
