"use client";
import { useActionState, useState } from "react";
import { TIE_RULES, type TieRule } from "@/lib/schedule";
import { shareText } from "@/lib/share";
import { companyCommand, createCompanyAction, joinCompanyAction, updateCompanyAction } from "@/server/actions/companies";
import { CompanyLogo, LOGO_COLORS, LOGO_MARKS } from "./logo";

function LogoPicker({ initial }: { initial: { mark: number; color: number } }) {
  const [l, set] = useState(initial);
  const cell = (on: boolean) => `grid size-12 place-items-center border-2 border-ink ${on ? "outline-4 outline-offset-2 outline-ink" : ""}`;
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Logo</legend>
      <input type="hidden" name="mark" value={l.mark} /><input type="hidden" name="color" value={l.color} />
      <div className="flex flex-wrap gap-2.5">{LOGO_MARKS.map((m, i) => <button key={m} type="button" aria-label={m} aria-pressed={l.mark === i} className={cell(l.mark === i)} onClick={() => set({ ...l, mark: i })}><CompanyLogo logo={{ mark: i, color: l.color }} className="size-full" /></button>)}</div>
      <div className="mt-3 flex flex-wrap gap-2.5">{LOGO_COLORS.map((c, i) => <button key={c} type="button" aria-label={`Logo color ${i + 1}`} aria-pressed={l.color === i} className={cell(l.color === i)} style={{ background: c }} onClick={() => set({ ...l, color: i })} />)}</div>
    </fieldset>
  );
}
const Problem = ({ text }: { text?: string }) => (text ? <p role="alert" className="font-semibold text-red-deep">{text}</p> : null);

export function JoinForm() {
  const [s, act, busy] = useActionState(joinCompanyAction, {});
  return (
    <form action={act} className="space-y-4">
      <div><label htmlFor="code" className="mb-1 block font-semibold">Invite code</label>
        <input id="code" name="code" required maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="6 characters" className="field uppercase" /></div>
      <Problem text={s.error} />
      <button className="btn btn-yellow w-full" disabled={busy}>{busy ? "Checking..." : "Join company"}</button>
    </form>
  );
}
export function CreateForm() {
  const [s, act, busy] = useActionState(createCompanyAction, {});
  return (
    <form action={act} className="space-y-4">
      <div><label htmlFor="name" className="mb-1 block font-semibold">Company name</label><input id="name" name="name" required minLength={2} maxLength={32} autoComplete="off" className="field" /></div>
      <LogoPicker initial={{ mark: 0, color: 0 }} />
      <Problem text={s.error} />
      <button className="btn btn-yellow w-full" disabled={busy}>{busy ? "Incorporating..." : "Start company"}</button>
    </form>
  );
}

export function InvitePanel({ code, name }: { code: string; name: string }) {
  const [note, setNote] = useState("");
  return (
    <div>
      <p className="font-semibold">Invite code</p>
      <p className="font-type text-4xl tracking-wider" data-testid="invite-code">{code}</p>
      <button type="button" className="btn btn-yellow btn-sm mt-3" onClick={async () => {
        const out = await shareText(`Join ${name} on Clocked Out. Code: ${code}`, `${location.origin}/join/${code}`);
        setNote(out === "copied" ? "Link copied." : out === "failed" ? "Copy the code instead." : "");
      }}>Share invite link</button>
      <p role="status" className="mt-2 min-h-6 font-semibold">{note}</p>
    </div>
  );
}

export function Command({ company, command, target, label, confirm, tone = "btn-paper", children }: {
  company: string; command: string; target?: string; label: string; confirm?: string; tone?: string; children?: React.ReactNode;
}) {
  const [s, act, busy] = useActionState(companyCommand.bind(null, company), {});
  const [sure, setSure] = useState(false);
  return (
    <form action={act} onSubmit={() => setSure(false)} className="space-y-3">
      <input type="hidden" name="command" value={command} />{target && <input type="hidden" name="target" value={target} />}
      {children}
      {confirm && !sure
        ? <button type="button" className={`btn btn-sm ${tone}`} onClick={() => setSure(true)}>{label}</button>
        : <div className="flex flex-wrap items-center gap-2">{sure && <span className="w-full font-semibold">{confirm}</span>}
          <button className={`btn btn-sm ${sure ? "btn-red" : tone}`} disabled={busy}>{busy ? "Working..." : sure ? `Yes, ${label.toLowerCase()}` : label}</button>
          {sure && <button type="button" className="btn btn-sm btn-paper" onClick={() => setSure(false)}>Cancel</button>}</div>}
      <Problem text={s.error} />
    </form>
  );
}
export function SeasonStart({ company, members }: { company: string; members: number }) {
  const per = members % 2 ? members : members - 1;
  const [n, setN] = useState(per < 4 ? 2 : 1);
  return (
    <Command company={company} command="start" label="Start season" tone="btn-yellow">
      <label htmlFor="cycles" className="block font-semibold">Times everyone plays each other</label>
      <select id="cycles" name="cycles" className="field" value={n} onChange={(e) => setN(Number(e.target.value))}>{[1, 2, 3].map((x) => <option key={x} value={x}>{x === 1 ? "Once" : x === 2 ? "Twice" : "Three times"} ({per * x} {per * x === 1 ? "week" : "weeks"})</option>)}</select>
    </Command>
  );
}
export function CompanySettings({ id, name, logo, tieRule }: { id: string; name: string; logo: { mark: number; color: number }; tieRule: TieRule }) {
  const [s, act, busy] = useActionState(updateCompanyAction.bind(null, id), {});
  return (
    <form action={act} className="space-y-4">
      <div><label htmlFor="co-name" className="mb-1 block font-semibold">Company name</label><input id="co-name" name="name" defaultValue={name} required minLength={2} maxLength={32} className="field" /></div>
      <LogoPicker initial={logo} />
      <div><label htmlFor="tieRule" className="mb-1 block font-semibold">If a week ends level</label>
        <select id="tieRule" name="tieRule" defaultValue={tieRule} className="field">{Object.entries(TIE_RULES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <Problem text={s.error} />
      <button className="btn btn-paper" disabled={busy}>{busy ? "Saving..." : "Save settings"}</button> <span role="status" className="ml-2 font-semibold">{s.ok}</span>
    </form>
  );
}
