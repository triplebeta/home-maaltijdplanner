import { membersEating } from "./schedule";
import { DayPlan, DomainError, Meal, PlannerState } from "./types";
import { findDay } from "./voting";

/** Time to thaw and reheat a home-cooked meal from the freezer. */
export const FROZEN_MEAL_MINUTES = 10;

function assertRecipe(state: PlannerState, mealId: string): void {
  if (!state.meals.some((meal) => meal.id === mealId)) throw new DomainError(`Unknown recipe ${mealId}`, "not_found");
}

export function frozenPortions(state: PlannerState, mealId: string): number {
  return state.freezer[mealId] ?? 0;
}

function addToFreezer(state: PlannerState, mealId: string, portions: number): void {
  const total = Math.max(0, frozenPortions(state, mealId) + portions);
  if (total === 0) delete state.freezer[mealId];
  else state.freezer[mealId] = total;
}

/** Portions needed to feed everyone who eats at home on a day. */
function portionsNeeded(state: PlannerState, day: DayPlan): number {
  return Math.max(1, membersEating(day, state.members).length);
}

/** Portions of a recipe that were already in the freezer before this day's own batch is cooked. */
export function frozenPortionsAvailableOn(state: PlannerState, day: DayPlan, mealId: string): number {
  const cookedToday = day.freezerBatch?.mealId === mealId ? day.freezerBatch.portions : 0;
  return Math.max(0, frozenPortions(state, mealId) - cookedToday);
}

/** Whether the freezer holds enough of a recipe to feed everyone eating at home on a day. */
export function canEatFromFreezer(state: PlannerState, day: DayPlan, mealId: string): boolean {
  return frozenPortionsAvailableOn(state, day, mealId) >= portionsNeeded(state, day);
}

/** Cooking time of a recipe on a day: short when it can be or is eaten from the freezer. */
export function minutesOn(state: PlannerState, day: DayPlan, meal: Meal): number {
  const fromFreezer = day.usedFreezerMealId === meal.id || canEatFromFreezer(state, day, meal.id);
  return fromFreezer ? Math.min(meal.minutes, FROZEN_MEAL_MINUTES) : meal.minutes;
}

export function setFreezerStock(state: PlannerState, mealId: string, portions: number): void {
  assertRecipe(state, mealId);
  addToFreezer(state, mealId, portions - frozenPortions(state, mealId));
}

/** Records that extra portions of a recipe are cooked on a day for the freezer; 0 undoes it. */
export function setFreezerBatch(state: PlannerState, date: string, mealId: string, portions: number): void {
  const day = findDay(state, date);
  assertRecipe(state, mealId);
  if (day.freezerBatch) addToFreezer(state, day.freezerBatch.mealId, -day.freezerBatch.portions);
  day.freezerBatch = portions > 0 ? { mealId, portions } : null;
  if (day.freezerBatch) addToFreezer(state, mealId, portions);
}

/** Marks the meal of a day as eaten from the freezer, taking a portion per person out of the freezer stock. */
export function eatFromFreezer(state: PlannerState, date: string, mealId: string, used: boolean): void {
  const day = findDay(state, date);
  if (day.usedFreezerMealId) {
    addToFreezer(state, day.usedFreezerMealId, day.usedFreezerPortions ?? portionsNeeded(state, day));
    day.usedFreezerMealId = null;
    delete day.usedFreezerPortions;
  }
  if (!used) return;
  const portions = portionsNeeded(state, day);
  if (frozenPortions(state, mealId) < portions) {
    throw new DomainError("Er liggen niet genoeg porties van dit recept in de vriezer", "invalid");
  }
  addToFreezer(state, mealId, -portions);
  day.usedFreezerMealId = mealId;
  day.usedFreezerPortions = portions;
}

/** Undoes the freezer plans of a day that belong to another recipe than the one now agreed upon. */
export function dropFreezerPlansExceptFor(state: PlannerState, day: DayPlan, mealId: string | null): void {
  if (day.freezerBatch && day.freezerBatch.mealId !== mealId) setFreezerBatch(state, day.date, day.freezerBatch.mealId, 0);
  if (day.usedFreezerMealId && day.usedFreezerMealId !== mealId) eatFromFreezer(state, day.date, day.usedFreezerMealId, false);
}
