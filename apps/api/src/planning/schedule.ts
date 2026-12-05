import { CookingTime, DayPlan, DomainError, Member, MemberId, PlannerState } from "./types";
import { findDay } from "./voting";

export const MINUTES_LIMIT: Record<CookingTime, number> = { little: 20, normal: 35, much: Number.POSITIVE_INFINITY };
const ORDER: CookingTime[] = ["little", "normal", "much"];

/** Cooking time of a member on a day; days planned before this was stored derive it from their context text. */
export function cookingTimeOf(day: DayPlan, memberId: MemberId): CookingTime {
  const stored = day.cookingTime?.[memberId];
  if (stored) return stored;
  return /weekend|vrije|uitgebreid/.test(day.context) ? "much" : "normal";
}

export function membersEating(day: DayPlan, members: Member[]): Member[] {
  const absent = day.absentMemberIds ?? [];
  return members.filter((member) => !absent.includes(member.id));
}

/** The household can cook as long as the member with the most time who eats at home. */
export function availableCookingTime(day: DayPlan, members: Member[]): CookingTime {
  const times = membersEating(day, members).map((member) => ORDER.indexOf(cookingTimeOf(day, member.id)));
  return ORDER[Math.max(0, ...times)] ?? "normal";
}

export function setDaySchedule(
  state: PlannerState,
  date: string,
  cookingTime: Record<MemberId, CookingTime>,
  absentMemberIds: MemberId[],
): void {
  const day = findDay(state, date);
  const isMember = (memberId: MemberId) => state.members.some((member) => member.id === memberId);
  const unknown = [...absentMemberIds, ...Object.keys(cookingTime)].filter((memberId) => !isMember(memberId));
  if (unknown.length > 0) throw new DomainError(`Unknown members: ${unknown.join(", ")}`, "invalid");
  day.cookingTime = { ...day.cookingTime, ...cookingTime };
  day.absentMemberIds = [...new Set(absentMemberIds)];
}
