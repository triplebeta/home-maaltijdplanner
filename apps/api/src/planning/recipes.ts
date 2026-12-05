import { randomBytes } from "node:crypto";
import { DomainError, Ingredient, Meal, MemberId, PlannerState } from "./types";
import { ingredientLine } from "./ingredients";
import { findDay, swipe } from "./voting";

export interface RecipeInput {
  name: string;
  minutes: number;
  vegetarian: boolean;
  note: string;
  /** One ingredient per entry, as typed by the member, in amounts for two people. */
  ingredients: string[];
}

const DEFAULT_STORE = "AH";

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
}

/** An ingredient counts as present when it mentions a pantry item that is in stock. */
function toIngredient(line: string, state: PlannerState, previous: Ingredient[]): Ingredient {
  const known = previous.find((ingredient) => ingredientLine(ingredient).toLowerCase() === line.toLowerCase());
  if (known) return known;
  const inPantry = state.pantry.some((item) => item.inStock && line.toLowerCase().includes(item.name.toLowerCase().replace(/ \(.*\)$/, "")));
  return { item: line, estimatedEuro: 0, store: DEFAULT_STORE, missing: !inPantry };
}

/** Creates a recipe, or updates the recipe with `mealId`. Returns the recipe id. */
export function saveRecipe(state: PlannerState, input: RecipeInput, mealId?: string): string {
  const existing = mealId ? state.meals.find((meal) => meal.id === mealId) : undefined;
  if (mealId && !existing) throw new DomainError(`Unknown recipe ${mealId}`, "not_found");
  const duplicate = state.meals.find(
    (meal) => meal.id !== mealId && meal.name.toLowerCase() === input.name.toLowerCase(),
  );
  if (duplicate) throw new DomainError(`Er bestaat al een recept met de naam "${duplicate.name}"`, "invalid");

  const ingredients = input.ingredients.map((line) => toIngredient(line, state, existing?.ingredients ?? []));
  const recipe: Meal = {
    id: existing?.id ?? `r-${slug(input.name)}-${randomBytes(3).toString("hex")}`,
    name: input.name,
    category: existing?.category,
    tags: existing?.tags ?? ["eigen recept"],
    minutes: input.minutes,
    vegetarian: input.vegetarian,
    note: input.note,
    estimatedTotalEuro: Math.round(ingredients.reduce((total, ingredient) => total + ingredient.estimatedEuro, 0) * 100) / 100,
    ingredients,
  };
  if (existing) Object.assign(existing, recipe, { ratings: existing.ratings, emergencyChoice: existing.emergencyChoice });
  else state.meals.push(recipe);
  return recipe.id;
}

/** Puts a recipe on a day because a member wants it: it becomes the first proposal, approved by that member. */
export function planMeal(state: PlannerState, date: string, memberId: MemberId, mealId: string): void {
  const day = findDay(state, date);
  if (!state.meals.some((meal) => meal.id === mealId)) throw new DomainError(`Unknown recipe ${mealId}`, "not_found");
  if (!day.optionMealIds.includes(mealId)) day.optionMealIds.unshift(mealId);
  swipe(state, date, memberId, mealId, true);
}

export function rateMeal(state: PlannerState, mealId: string, memberId: MemberId, stars: number): void {
  const meal = state.meals.find((candidate) => candidate.id === mealId);
  if (!meal) throw new DomainError(`Unknown recipe ${mealId}`, "not_found");
  meal.ratings = { ...meal.ratings, [memberId]: stars };
}

export function clearRating(state: PlannerState, mealId: string, memberId: MemberId): void {
  const meal = state.meals.find((candidate) => candidate.id === mealId);
  if (!meal) throw new DomainError(`Unknown recipe ${mealId}`, "not_found");
  if (meal.ratings) delete meal.ratings[memberId];
}

export function chooseForEmergencies(state: PlannerState, mealId: string, chosen: boolean): void {
  const meal = state.meals.find((candidate) => candidate.id === mealId);
  if (!meal) throw new DomainError(`Unknown recipe ${mealId}`, "not_found");
  meal.emergencyChoice = chosen;
}
