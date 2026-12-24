"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { utcDate } from "@/lib/dates";
import { requireProfile } from "../auth";
import { db } from "../db";
import * as co from "../domain/companies";
import { AppError } from "../errors";

export interface CoState { error?: string; ok?: string }
const Name = z.string().trim().min(2, "Company names need at least 2 characters.").max(32, "Company names can be up to 32 characters.");
const Logo = z.object({ mark: z.coerce.number().int().min(0).max(5), color: z.coerce.number().int().min(0).max(5) });
const Id = z.uuid();

async function run(fn: (me: string) => Promise<string | undefined>, ok?: string): Promise<CoState> {
  let to: string | undefined;
  try { to = await fn((await requireProfile()).id); }
  catch (e) {
    if (e instanceof AppError) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    throw e;
  }
  revalidatePath("/", "layout");
  if (to) redirect(to);
  return { ok };
}
const logo = (f: FormData) => Logo.parse({ mark: f.get("mark"), color: f.get("color") });

export const createCompanyAction = async (_: CoState, f: FormData) => run(async (me) =>
  `/companies/${await co.createCompany(await db(), me, { name: Name.parse(f.get("name")), logo: logo(f) })}`);
export const joinCompanyAction = async (_: CoState, f: FormData) => run(async (me) =>
  `/companies/${await co.joinCompany(await db(), me, String(f.get("code") ?? ""))}`);
export const updateCompanyAction = async (id: string, _: CoState, f: FormData) => run(async (me) => {
  await co.updateCompany(await db(), me, Id.parse(id), { name: Name.parse(f.get("name")), logo: logo(f), tieRule: z.enum(["tie", "best_single", "sixth_score"]).parse(f.get("tieRule")) });
  return undefined;
}, "Saved.");

/** Single-button commands from the management panel. */
export const companyCommand = async (id: string, _: CoState, f: FormData) => {
  const target = () => Id.parse(f.get("target"));
  return run(async (me) => {
    const database = await db(), company = Id.parse(id);
    switch (f.get("command")) {
      case "start": await co.startSeason(database, me, company, z.coerce.number().int().min(1).max(3).parse(f.get("cycles")), utcDate()); return;
      case "reset-code": await co.resetInvite(database, me, company); return;
      case "remove": await co.removeMember(database, me, company, target()); return;
      case "transfer": await co.transferCompany(database, me, company, target()); return;
      case "leave": await co.leaveCompany(database, me, company); return "/companies";
      default: throw new AppError("unknown", "Unrecognized request.");
    }
  }, "Done.");
};
