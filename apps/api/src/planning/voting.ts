import { membersEating } from "./schedule";
import { DayPlan, DomainError, Member, MemberId, PlannerState } from "./types";

export function findDay(state: PlannerState, date: string): DayPlan {
  const day = state.days.find((candidate) => candidate.date === date);
  if (!day) throw new DomainError(`No meal plan exists for date ${date}`, "not_found");
  return day;
}

/** Records that a member approves or rejects a proposal of a day. */
export function swipe(state: PlannerState, date: string, memberId: MemberId, mealId: string, approved: boolean): void {
  const day = findDay(state, date);
  if (!day.optionMealIds.includes(mealId)) {
    throw new DomainError(`Meal ${mealId} is not an option on ${date}`, "invalid");
  }
  day.swipes[memberId] = { ...day.swipes[memberId], [mealId]: approved };
}

/** Forgets what a member swiped on a day, so that member can go through the proposals again. */
export function resetSwipes(state: PlannerState, date: string, memberId: MemberId): void {
  delete findDay(state, date).swipes[memberId];
}

export function approves(day: DayPlan, memberId: MemberId, mealId: string): boolean {
  return day.swipes[memberId]?.[mealId] === true;
}

/** The match of a day: the first proposal that every member who eats at home that day approved. */
export function agreedMealId(day: DayPlan, members: Member[]): string | null {
  const eating = membersEating(day, members);
  if (eating.length === 0) return null;
  return day.optionMealIds.find((mealId) => eating.every((member) => approves(day, member.id, mealId))) ?? null;
}

/** Members eating at home who still have proposals of the day to swipe. */
export function membersStillSwiping(day: DayPlan, members: Member[]): Member[] {
  return membersEating(day, members).filter((member) =>
    day.optionMealIds.some((mealId) => day.swipes[member.id]?.[mealId] === undefined),
  );
}
