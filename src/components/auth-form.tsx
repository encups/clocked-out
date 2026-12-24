"use client";
import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/server/actions/auth";

export function AuthForm({ kind, action, next, problem, notice }: {
  kind: "up" | "in"; action: (s: FormState, f: FormData) => Promise<FormState>; next?: string; problem?: string; notice?: string;
}) {
  const [state, submit, busy] = useActionState(action, problem ? { error: problem } : {});
  const up = kind === "up";
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => {
    const bad = state.field === name;
    return (
      <div>
        <label htmlFor={name} className="mb-1 block font-semibold">{label}</label>
        <input id={name} name={name} required className={`field ${bad ? "!border-red-deep" : ""}`} aria-invalid={bad}
          aria-describedby={bad ? `${name}-error` : hint ? `${name}-hint` : undefined} defaultValue={state.values?.[name]} {...props} />
        {bad ? <p id={`${name}-error`} role="alert" className="mt-1 font-semibold text-red-deep">{state.error}</p>
          : hint && <p id={`${name}-hint`} className="mt-1 text-base text-muted">{hint}</p>}
      </div>
    );
  };
  if (state.notice) return <div className="sheet p-6" role="status"><span className="stamp text-green-deep">Pending</span><p className="mt-4">{state.notice}</p><Link href={`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="link mt-4 inline-block">Sign in</Link></div>;
  return (
    <form action={submit} className="sheet space-y-4 p-5 md:p-7">
      {notice && !state.error && <p role="status" className="border-2 border-ink bg-green px-3 py-2 font-semibold">{notice}</p>}
      {next && <input type="hidden" name="next" value={next} />}
      {up && field("username", "Username", { autoComplete: "username", maxLength: 18, autoCapitalize: "off", spellCheck: false }, "Printed on your badge. You can change it later.")}
      {field("email", "Email", { type: "email", autoComplete: "email" })}
      {field("password", "Password", { type: "password", autoComplete: up ? "new-password" : "current-password", minLength: up ? 8 : undefined }, up ? "At least 8 characters." : undefined)}
      {state.error && !state.field && <p role="alert" className="font-semibold text-red-deep">{state.error}</p>}
      <button className="btn btn-yellow w-full" disabled={busy}>{busy ? "Processing..." : up ? "Get hired" : "Sign in"}</button>
      <p className="text-base">
        {up ? <>Already on the payroll? <Link className="link" href={`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Sign in</Link></>
          : <>No employee file yet? <Link className="link" href={`/hired${next ? `?next=${encodeURIComponent(next)}` : ""}`}>Get hired</Link></>}
      </p>
    </form>
  );
}
