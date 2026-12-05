import { consumeEmergencyMeal, restoreEmergencyMeal } from "../emergencyStock/emergencyMeals";
import { findDay } from "./voting";
import { DomainError, MemberId, PlannerState } from "./types";

/** Records that the household eats something outside the proposed options and keeps the stock in sync. */
export function recordOtherMeal(
  state: PlannerState,
  date: string,
  memberId: MemberId,
  description: string,
  emergencyMealIds: string[],
): void {
  const day = findDay(state, date);
  for (const mealId of emergencyMealIds) {
    if (!state.emergencyMeals.some((meal) => meal.id === mealId)) {
      throw new DomainError(`Unknown emergency meal ${mealId}`, "invalid");
    }
  }
  clearOtherMeal(state, date);
  emergencyMealIds.forEach((mealId) => consumeEmergencyMeal(state, mealId));
  day.override = { description, recordedBy: memberId, emergencyMealIds };
}

export function clearOtherMeal(state: PlannerState, date: string): void {
  const day = findDay(state, date);
  if (!day.override) return;
  day.override.emergencyMealIds.forEach((mealId) => restoreEmergencyMeal(state, mealId));
  day.override = null;
}
