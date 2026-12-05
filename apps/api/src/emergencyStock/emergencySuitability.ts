import { Meal, StockItem } from "../planning/types";

export interface EmergencySuitability {
  suitable: boolean;
  /** Ingredients that are not covered by the emergency stock. */
  notInStock: string[];
}

/** Stock that only helps with a camping stove, or is equipment, does not make a meal possible. */
const CATEGORIES_NOT_EDIBLE_AS_IS = ["extra", "apparatuur"];
const WORDS_WITHOUT_MEANING = ["blik", "pot", "pak", "volkoren", "gemengde", "halfvolle", "flessen", "voor", "zonder", "met"];

function significantWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .split(/[^a-zà-ÿ]+/)
    .filter((word) => word.length >= 3 && !WORDS_WITHOUT_MEANING.includes(word));
}

function coveredBy(ingredient: string, stock: StockItem[]): boolean {
  const ingredientText = ingredient.toLowerCase();
  return stock.some(
    (item) =>
      !CATEGORIES_NOT_EDIBLE_AS_IS.includes(item.category) &&
      significantWords(item.name).some((word) => ingredientText.includes(word)),
  );
}

/**
 * A recipe suits an emergency (no power, no running water) when every ingredient is a product
 * the emergency stock keeps, because those are all edible without cooking or cooling.
 */
export function emergencySuitability(meal: Meal, stock: StockItem[]): EmergencySuitability {
  const notInStock = meal.ingredients.map((ingredient) => ingredient.item).filter((item) => !coveredBy(item, stock));
  return { suitable: meal.ingredients.length > 0 && notInStock.length === 0, notInStock };
}
