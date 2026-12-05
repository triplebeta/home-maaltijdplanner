import { shortfall } from "../emergencyStock/stock";
import { agreedMealId } from "../planning/voting";
import { PlannerState } from "../planning/types";

export interface ShoppingLine {
  item: string;
  estimatedEuro: number;
  reason: string;
}

export interface StoreShoppingList {
  store: string;
  lines: ShoppingLine[];
  estimatedTotalEuro: number;
}

function roundEuro(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * Shopping list from `fromDate` onwards: missing ingredients of agreed meals plus
 * emergency stock that is below target and due to be bought in or before `stockDueBefore`.
 */
export function buildShoppingList(state: PlannerState, fromDate: string, stockDueBefore: string): StoreShoppingList[] {
  const byStore = new Map<string, ShoppingLine[]>();
  const add = (store: string, line: ShoppingLine) => byStore.set(store, [...(byStore.get(store) ?? []), line]);

  for (const day of state.days) {
    if (day.date < fromDate || day.override) continue;
    const meal = state.meals.find((candidate) => candidate.id === agreedMealId(day, state.members));
    if (!meal) continue;
    for (const ingredient of meal.ingredients.filter((candidate) => candidate.missing)) {
      add(ingredient.store, {
        item: ingredient.item,
        estimatedEuro: ingredient.estimatedEuro,
        reason: `${day.weekday}: ${meal.name}`,
      });
    }
  }

  for (const item of state.emergencyStock) {
    const missingQuantity = shortfall(item);
    if (missingQuantity === 0 || item.buyInWeekOf > stockDueBefore) continue;
    add(item.store, {
      item: `${missingQuantity} ${item.unit} ${item.name}`,
      estimatedEuro: roundEuro((item.estimatedEuro / item.targetQuantity) * missingQuantity),
      reason: "noodvoorraad",
    });
  }

  return [...byStore.entries()].map(([store, lines]) => ({
    store,
    lines,
    estimatedTotalEuro: roundEuro(lines.reduce((total, line) => total + line.estimatedEuro, 0)),
  }));
}
