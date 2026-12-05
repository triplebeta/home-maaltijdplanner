import seed from "../seed/seed.json";
import { Meal, PlannerState } from "./types";

const CURRENT_SCHEMA_VERSION = 2;

/**
 * Version 2: proposals are swiped instead of voted for, the freezer counts portions per person
 * instead of meals for the household, and the seeded recipes carry quantities for two people.
 */
function upgradeToSwipes(state: PlannerState, defaults: PlannerState): void {
  const portionsPerMeal = Math.max(1, state.members.length);
  for (const mealId of Object.keys(state.freezer)) state.freezer[mealId] = (state.freezer[mealId] ?? 0) * portionsPerMeal;

  const seededMeals = new Map(defaults.meals.map((meal) => [meal.id, meal]));
  state.meals = state.meals.map((meal): Meal => {
    const seeded = seededMeals.get(meal.id);
    seededMeals.delete(meal.id);
    return seeded ? { ...structuredClone(seeded), ratings: meal.ratings, emergencyChoice: meal.emergencyChoice } : meal;
  });
  state.meals.push(...structuredClone([...seededMeals.values()]));

  const seededDays = new Map(defaults.days.map((day) => [day.date, day]));
  for (const day of state.days) {
    const legacyBatch = day.freezerBatch as { mealId: string; meals?: number; portions?: number } | null | undefined;
    if (legacyBatch && legacyBatch.portions === undefined) {
      day.freezerBatch = { mealId: legacyBatch.mealId, portions: (legacyBatch.meals ?? 0) * portionsPerMeal };
    }
    const seeded = seededDays.get(day.date);
    if (seeded) {
      // Recipes a member planned or voted for stay in front of the new, more varied proposals.
      const chosen = day.optionMealIds.filter((mealId) => Object.values(day.votes ?? {}).includes(mealId));
      day.optionMealIds = [...new Set([...chosen, ...seeded.optionMealIds])];
    }
    day.swipes ??= {};
    for (const [memberId, mealId] of Object.entries(day.votes ?? {})) {
      day.swipes[memberId] = { ...day.swipes[memberId], [mealId]: true };
    }
    delete day.votes;
  }
}

/** Fills in parts of the state that were introduced after the stored state was first written. */
export function upgradeState(state: PlannerState): PlannerState {
  const defaults = seed as PlannerState;
  state.pantry ??= structuredClone(defaults.pantry);
  state.freezer ??= {};
  if ((state.schemaVersion ?? 1) < 2) upgradeToSwipes(state, defaults);
  state.schemaVersion = CURRENT_SCHEMA_VERSION;
  return state;
}
