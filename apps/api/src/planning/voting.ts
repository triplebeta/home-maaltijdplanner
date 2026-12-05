import { membersEating } from "./schedule";
import { DayPlan, DomainError, Member, MemberId, PlannerState } from "./types";

export function findDay(state: PlannerState, date: string): DayPlan {
  const day = state.days.find((candidate) => candidate.date === date);
  if (!day) throw new DomainError(`No meal plan exists for date ${date}`, "not_found");
  return day;
}

export function castVote(state: PlannerState, date: string, memberId: MemberId, mealId: string): void {
  const day = findDay(state, date);
  if (!day.optionMealIds.includes(mealId)) {
    throw new DomainError(`Meal ${mealId} is not an option on ${date}`, "invalid");
  }
  day.votes[memberId] = mealId;
}

export function retractVote(state: PlannerState, date: string, memberId: MemberId): void {
  delete findDay(state, date).votes[memberId];
}

/** A meal is agreed upon once every member who eats at home that day voted for the same option. */
export function agreedMealId(day: DayPlan, members: Member[]): string | null {
  const picks = membersEating(day, members).map((member) => day.votes[member.id]);
  const first = picks[0];
  if (!first || picks.some((pick) => pick !== first)) return null;
  return first;
}

export function membersWithoutVote(day: DayPlan, members: Member[]): Member[] {
  return membersEating(day, members).filter((member) => !day.votes[member.id]);
}
