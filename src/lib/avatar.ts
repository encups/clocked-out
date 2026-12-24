import { z } from "zod";

export const AVATAR_PARTS = {
  skin: ["#F6D2B3", "#E5AE84", "#C98A5E", "#9C6240", "#6E4229", "#4A2C1D"],
  hairColor: ["#171717", "#5A3A22", "#B5651D", "#E2B13C", "#9A9A94", "#F45050"],
  hair: ["Side part", "Buzz", "Long", "Curly", "Bun", "Bald"],
  face: ["Neutral", "Fake smile", "Deadline", "Unconvinced"],
  shirt: ["#F6F4EE", "#4169E1", "#F45050", "#26C281", "#FFCE32"],
  extra: ["None", "Glasses", "Headset", "Visor", "Sleep mask"],
} as const;

const idx = (n: number) => z.number().int().min(0).max(n - 1);
export const AvatarSchema = z.object({
  skin: idx(AVATAR_PARTS.skin.length), hairColor: idx(AVATAR_PARTS.hairColor.length).default(0),
  hair: idx(AVATAR_PARTS.hair.length), face: idx(AVATAR_PARTS.face.length),
  shirt: idx(AVATAR_PARTS.shirt.length), extra: idx(AVATAR_PARTS.extra.length),
});
export type AvatarConfig = z.infer<typeof AvatarSchema>;
export const DEFAULT_AVATAR: AvatarConfig = { skin: 1, hairColor: 0, hair: 0, face: 0, shirt: 1, extra: 0 };
/** Tolerates partial or outdated rows. */
export const readAvatar = (v: unknown): AvatarConfig => {
  const parsed = AvatarSchema.safeParse({ ...DEFAULT_AVATAR, ...(typeof v === "object" ? v : {}) });
  return parsed.success ? parsed.data : DEFAULT_AVATAR;
};
/** New hires get a face at random; it is only ever a starting point. */
export const randomAvatar = (): AvatarConfig => {
  const r = (n: number) => Math.floor(Math.random() * n);
  return { skin: r(6), hairColor: r(5), hair: r(6), face: r(4), shirt: 1 + r(4), extra: r(3) };
};
