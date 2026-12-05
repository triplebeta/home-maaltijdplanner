import { Ingredient } from "./types";

/** An ingredient as one line of text, with its quantity for two people in front. */
export function ingredientLine(ingredient: Pick<Ingredient, "item" | "quantity">): string {
  return ingredient.quantity ? `${ingredient.quantity} ${ingredient.item}` : ingredient.item;
}
