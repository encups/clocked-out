import type { CardData } from "@/components/card/employee-card";
import { SKILLS, type Ratings } from "./progression";

/** Demonstration only. Shown exclusively under a visible "Sample" label. */
const ratings = (overall: number, v: number[]): Ratings => ({
  overall: { value: overall, provisional: false }, samples: 40,
  skills: Object.fromEntries(SKILLS.map((s, i) => [s, { value: v[i], provisional: false }])) as Ratings["skills"],
});
export const SAMPLE_CARDS: CardData[] = [
  { username: "Brenda_AP", employeeNumber: null, jobTitle: "Accounts Payable", avatar: { skin: 3, hairColor: 0, hair: 3, face: 3, shirt: 2, extra: 1 }, level: 14, ratings: ratings(88, [82, 91, 90, 86, 93]), wins: 21, losses: 6, championships: 2, streak: 40, equipped: { background: "bg-sunset", nameplate: "plate-brass", badge: "badge-plant", border: "border-chrome", color: "color-green" } },
  { username: "TemporaryDoug", employeeNumber: null, jobTitle: "Temp (Since 2009)", avatar: { skin: 1, hairColor: 4, hair: 0, face: 1, shirt: 0, extra: 0 }, level: 6, ratings: ratings(71, [77, 58, 74, 69, 78]), wins: 9, losses: 11, championships: 0, streak: 3, equipped: {} },
  { username: "NightShift", employeeNumber: null, jobTitle: "Facilities", avatar: { skin: 5, hairColor: 0, hair: 1, face: 2, shirt: 1, extra: 2 }, level: 9, ratings: ratings(79, [90, 72, 81, 77, 75]), wins: 14, losses: 8, championships: 1, streak: 12, equipped: { background: "bg-midnight", color: "color-blue", nameplate: "plate-led", border: "border-hazard" } },
];
