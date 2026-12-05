import { minutesOn } from "./freezer";
import { availableCookingTime, MINUTES_LIMIT } from "./schedule";
import { DayPlan, Meal, PlannerState } from "./types";

function averageRating(meal: Meal): number {
  const stars = Object.values(meal.ratings ?? {});
  return stars.length === 0 ? 3 : stars.reduce((total, value) => total + value, 0) / stars.length;
}

/**
 * Makes the proposals of a day fit the available cooking time: a proposal nobody voted for that
 * takes too long is replaced by a recipe that fits, preferably one not proposed on another day.
 * Returns the names of the recipes that were swapped in.
 */
export function adaptProposals(state: PlannerState, day: DayPlan): string[] {
  const limit = MINUTES_LIMIT[availableCookingTime(day, state.members)];
  const fits = (meal: Meal) => minutesOn(state, day, meal) <= limit;
  const mealsById = new Map(state.meals.map((meal) => [meal.id, meal]));
  const votedIds = new Set(Object.values(day.votes));
  const proposedElsewhere = new Set(state.days.filter((other) => other !== day).flatMap((other) => other.optionMealIds));

  const candidates = state.meals
    .filter((meal) => fits(meal) && !day.optionMealIds.includes(meal.id) && averageRating(meal) >= 3)
    .sort(
      (left, right) =>
        Number(proposedElsewhere.has(left.id)) - Number(proposedElsewhere.has(right.id)) ||
        averageRating(right) - averageRating(left) ||
        right.minutes - left.minutes,
    );

  const swappedIn: string[] = [];
  day.optionMealIds = day.optionMealIds.map((mealId) => {
    const meal = mealsById.get(mealId);
    if (!meal || fits(meal) || votedIds.has(mealId)) return mealId;
    const replacement = candidates.shift();
    if (!replacement) return mealId;
    swappedIn.push(replacement.name);
    return replacement.id;
  });
  return swappedIn;
}
