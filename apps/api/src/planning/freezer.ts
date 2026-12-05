import { DayPlan, DomainError, Meal, PlannerState } from "./types";
import { findDay } from "./voting";

/** Time to thaw and reheat a home-cooked meal from the freezer. */
export const FROZEN_MEAL_MINUTES = 10;

function assertRecipe(state: PlannerState, mealId: string): void {
  if (!state.meals.some((meal) => meal.id === mealId)) throw new DomainError(`Unknown recipe ${mealId}`, "not_found");
}

export function frozenMeals(state: PlannerState, mealId: string): number {
  return state.freezer[mealId] ?? 0;
}

function addToFreezer(state: PlannerState, mealId: string, meals: number): void {
  const total = Math.max(0, frozenMeals(state, mealId) + meals);
  if (total === 0) delete state.freezer[mealId];
  else state.freezer[mealId] = total;
}

/** Meals of a recipe that were already in the freezer before this day's own batch is cooked. */
export function frozenMealsAvailableOn(state: PlannerState, day: DayPlan, mealId: string): number {
  const cookedToday = day.freezerBatch?.mealId === mealId ? day.freezerBatch.meals : 0;
  return Math.max(0, frozenMeals(state, mealId) - cookedToday);
}

/** Cooking time of a recipe on a day: short when a meal of it was already in the freezer or is eaten from it. */
export function minutesOn(state: PlannerState, day: DayPlan, meal: Meal): number {
  const fromFreezer = day.usedFreezerMealId === meal.id || frozenMealsAvailableOn(state, day, meal.id) > 0;
  return fromFreezer ? Math.min(meal.minutes, FROZEN_MEAL_MINUTES) : meal.minutes;
}

/** Cooking time of a recipe today: short when a meal of it is waiting in the freezer. */
export function effectiveMinutes(state: PlannerState, meal: Meal): number {
  return frozenMeals(state, meal.id) > 0 ? Math.min(meal.minutes, FROZEN_MEAL_MINUTES) : meal.minutes;
}

export function setFreezerStock(state: PlannerState, mealId: string, meals: number): void {
  assertRecipe(state, mealId);
  addToFreezer(state, mealId, meals - frozenMeals(state, mealId));
}

/** Records that extra meals of a recipe are cooked on a day for the freezer; 0 undoes it. */
export function setFreezerBatch(state: PlannerState, date: string, mealId: string, meals: number): void {
  const day = findDay(state, date);
  assertRecipe(state, mealId);
  if (day.freezerBatch) addToFreezer(state, day.freezerBatch.mealId, -day.freezerBatch.meals);
  day.freezerBatch = meals > 0 ? { mealId, meals } : null;
  if (day.freezerBatch) addToFreezer(state, mealId, meals);
}

/** Marks the meal of a day as eaten from the freezer, taking one meal out of the freezer stock. */
export function eatFromFreezer(state: PlannerState, date: string, mealId: string, used: boolean): void {
  const day = findDay(state, date);
  if (day.usedFreezerMealId) {
    addToFreezer(state, day.usedFreezerMealId, 1);
    day.usedFreezerMealId = null;
  }
  if (!used) return;
  if (frozenMeals(state, mealId) < 1) throw new DomainError("Er ligt geen maaltijd van dit recept in de vriezer", "invalid");
  addToFreezer(state, mealId, -1);
  day.usedFreezerMealId = mealId;
}
