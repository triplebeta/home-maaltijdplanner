import { shortfall } from "../emergencyStock/stock";
import { agreedMealId } from "../planning/voting";
import { ingredientLine } from "../planning/ingredients";
import { PlannerState } from "../planning/types";

/** Number of people the ingredient amounts of a recipe are written for. */
export const RECIPE_PORTIONS = 2;

export interface ShoppingLine {
  item: string;
  estimatedEuro: number;
  reason: string;
  /** Date the product is used; null for stock that has no planned use. */
  neededOn: string | null;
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
    if (!meal || day.usedFreezerMealId === meal.id) continue;
    // Recipes list amounts for two people; extra portions for the freezer need more of everything.
    const extraPortions = day.freezerBatch?.mealId === meal.id ? day.freezerBatch.portions : 0;
    const scale = (RECIPE_PORTIONS + extraPortions) / RECIPE_PORTIONS;
    for (const ingredient of meal.ingredients.filter((candidate) => candidate.missing)) {
      add(ingredient.store, {
        item: ingredientLine(ingredient),
        estimatedEuro: roundEuro(ingredient.estimatedEuro * scale),
        reason: extraPortions > 0 ? `${meal.name}, ×${String(scale).replace(".", ",")} voor ${extraPortions} extra` : meal.name,
        neededOn: day.date,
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
      neededOn: null,
    });
  }

  // Soonest use first; stock without a planned use comes last.
  const byUseDate = (left: ShoppingLine, right: ShoppingLine) =>
    (left.neededOn ?? "9999").localeCompare(right.neededOn ?? "9999");
  return [...byStore.entries()].map(([store, lines]) => ({
    store,
    lines: [...lines].sort(byUseDate),
    estimatedTotalEuro: roundEuro(lines.reduce((total, line) => total + line.estimatedEuro, 0)),
  }));
}
