import { DayPlan, DomainError, Meal, PlannerState } from "./types";

export interface WeekImport {
  meals: Meal[];
  days: Pick<DayPlan, "date" | "weekday" | "context" | "optionMealIds" | "cookingTime">[];
}

const DAYS_OF_HISTORY_KEPT = 14;

function daysBefore(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() - days);
  return result.toISOString().slice(0, 10);
}

/**
 * Adds a new week to the plan: meals are added or updated by id, days are added or replaced by date.
 * A replaced day loses its swipes and override, because its options changed.
 */
export function importWeek(state: PlannerState, week: WeekImport, today: string): void {
  const mealsById = new Map(state.meals.map((meal) => [meal.id, meal]));
  week.meals.forEach((meal) => mealsById.set(meal.id, meal));

  for (const day of week.days) {
    const unknown = day.optionMealIds.filter((mealId) => !mealsById.has(mealId));
    if (unknown.length > 0) {
      throw new DomainError(`Day ${day.date} refers to unknown meals: ${unknown.join(", ")}`, "invalid");
    }
    if (new Set(day.optionMealIds).size !== day.optionMealIds.length) {
      throw new DomainError(`Day ${day.date} lists the same meal more than once`, "invalid");
    }
  }

  const importedDates = new Set(week.days.map((day) => day.date));
  const oldestKept = daysBefore(today, DAYS_OF_HISTORY_KEPT);
  state.meals = [...mealsById.values()];
  state.days = [
    ...state.days.filter((day) => !importedDates.has(day.date) && day.date >= oldestKept),
    ...week.days.map((day): DayPlan => ({ ...day, swipes: {}, override: null })),
  ].sort((left, right) => left.date.localeCompare(right.date));
}
