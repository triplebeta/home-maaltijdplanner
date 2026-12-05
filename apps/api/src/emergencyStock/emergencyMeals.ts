import { DomainError, EmergencyMeal, EmergencyMealSlot, PlannerState, StockItem } from "../planning/types";

const MAX_SIMULATED_DAYS = 14;
const SLOTS: EmergencyMealSlot[] = ["breakfast", "lunch", "dinner"];

type Quantities = Map<string, number>;

function quantitiesOf(stock: StockItem[]): Quantities {
  return new Map(stock.map((item) => [item.id, item.currentQuantity]));
}

function canMake(meal: EmergencyMeal, quantities: Quantities): boolean {
  return meal.uses.every((use) => (quantities.get(use.stockItemId) ?? 0) >= use.quantity - 1e-9);
}

function consume(meal: EmergencyMeal, quantities: Quantities): void {
  for (const use of meal.uses) {
    quantities.set(use.stockItemId, (quantities.get(use.stockItemId) ?? 0) - use.quantity);
  }
}

/** How many times a single emergency meal can be made from the current stock, ignoring other meals. */
export function timesAvailable(meal: EmergencyMeal, stock: StockItem[]): number {
  const quantities = quantitiesOf(stock);
  const perIngredient = meal.uses.map((use) =>
    Math.floor(((quantities.get(use.stockItemId) ?? 0) + 1e-9) / use.quantity),
  );
  return perIngredient.length === 0 ? 0 : Math.min(...perIngredient);
}

/** Number of full days (breakfast, lunch and dinner) the current stock covers, meals sharing ingredients. */
export function fullDaysCovered(state: PlannerState): number {
  const quantities = quantitiesOf(state.emergencyStock);
  let days = 0;
  while (days < MAX_SIMULATED_DAYS) {
    for (const slot of SLOTS) {
      const meal = state.emergencyMeals.find((candidate) => candidate.slot === slot && canMake(candidate, quantities));
      if (!meal) return days;
      consume(meal, quantities);
    }
    days += 1;
  }
  return days;
}

function mealById(state: PlannerState, mealId: string): EmergencyMeal {
  const meal = state.emergencyMeals.find((candidate) => candidate.id === mealId);
  if (!meal) throw new DomainError(`Unknown emergency meal ${mealId}`, "not_found");
  return meal;
}

function adjustStock(state: PlannerState, meal: EmergencyMeal, direction: 1 | -1): void {
  for (const use of meal.uses) {
    const item = state.emergencyStock.find((candidate) => candidate.id === use.stockItemId);
    if (!item) continue;
    const adjusted = item.currentQuantity + direction * use.quantity;
    item.currentQuantity = Math.max(0, Math.round(adjusted * 100) / 100);
  }
}

export function consumeEmergencyMeal(state: PlannerState, mealId: string): void {
  adjustStock(state, mealById(state, mealId), -1);
}

export function restoreEmergencyMeal(state: PlannerState, mealId: string): void {
  adjustStock(state, mealById(state, mealId), 1);
}
