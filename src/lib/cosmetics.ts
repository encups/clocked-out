/** Slots and display text. Prices and ownership live in the database. */
export const SLOTS = ["background", "border", "nameplate", "title", "badge", "color", "texture"] as const;
export type Slot = (typeof SLOTS)[number];
export type Equipped = Partial<Record<Slot, string>>;
export const SLOT_LABEL: Record<Slot, string> = {
  background: "Backgrounds", border: "Borders", nameplate: "Nameplates", title: "Titles",
  badge: "Badges", color: "Profile colors", texture: "Textures",
};
export const TITLE_TEXT: Record<string, string> = {
  "title-synergist": "Chief Synergist", "title-replyall": "Reply-All Survivor",
  "title-snacks": "VP of Snacks", "title-ghost": "Technically Employed",
};
export const CARD_COLORS: Record<string, { fill: string; on: string }> = {
  default: { fill: "#FFCE32", on: "#171717" },
  "color-red": { fill: "#F45050", on: "#171717" },
  "color-blue": { fill: "#4169E1", on: "#FFFEFA" },
  "color-green": { fill: "#26C281", on: "#171717" },
  "color-toner": { fill: "#8F8C84", on: "#171717" },
};
