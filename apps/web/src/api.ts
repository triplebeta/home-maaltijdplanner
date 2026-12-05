import type { Overview } from "../../api/src/planning/overview";

export type { Overview };
export type DayView = Overview["days"][number];
export type CookingTime = DayView["availableCookingTime"];

export type DayOption = DayView["options"][number];
export type Recipe = Overview["recipes"][number];

/** An ingredient as one line of text, with its quantity for two people in front. */
export function ingredientLine(ingredient: Recipe["ingredients"][number]): string {
  return ingredient.quantity ? `${ingredient.quantity} ${ingredient.item}` : ingredient.item;
}
export interface RecipeDraft {
  name: string;
  minutes: number;
  vegetarian: boolean;
  note: string;
  ingredients: string[];
}

export interface StockTarget {
  name: string;
  unit: string;
  targetQuantity: number;
}

const DEV_MEMBER_KEY = "dev-member";

export function devMember(): string {
  return localStorage.getItem(DEV_MEMBER_KEY) ?? "jeroen";
}

export function setDevMember(memberId: string): void {
  localStorage.setItem(DEV_MEMBER_KEY, memberId);
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (import.meta.env.DEV) headers["x-dev-member"] = devMember();
  const response = await fetch(`/api/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) {
    window.location.href = "/.auth/login/aad";
  }
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(problem?.error ?? `Serverfout (${response.status})`);
  }
  return (response.status === 204 ? null : await response.json()) as T;
}

export const api = {
  overview: () => call<Overview>("GET", "overview"),
  swipe: (date: string, mealId: string, approved: boolean) =>
    call<Overview>("PUT", `days/${date}/swipe`, { mealId, approved }),
  resetSwipes: (date: string) => call<Overview>("DELETE", `days/${date}/swipes`),
  eatSomethingElse: (date: string, description: string, emergencyMealIds: string[]) =>
    call<Overview>("PUT", `days/${date}/override`, { description, emergencyMealIds }),
  backToOptions: (date: string) => call<Overview>("DELETE", `days/${date}/override`),
  setSchedule: (date: string, cookingTime: Record<string, CookingTime>, absentMemberIds: string[]) =>
    call<Overview>("PUT", `days/${date}/schedule`, { cookingTime, absentMemberIds }),
  setFreezerBatch: (date: string, mealId: string, portions: number) =>
    call<Overview>("PUT", `days/${date}/freezer-batch`, { mealId, portions }),
  eatFromFreezer: (date: string, mealId: string, used: boolean) =>
    call<Overview>("PUT", `days/${date}/from-freezer`, { mealId, used }),
  setFreezerStock: (mealId: string, portions: number) => call<Overview>("PUT", `freezer/${mealId}`, { portions }),
  planMeal: (date: string, mealId: string) => call<Overview>("PUT", `days/${date}/planned-meal`, { mealId }),
  saveRecipe: (recipe: RecipeDraft, recipeId?: string) =>
    call<Overview>(recipeId ? "PUT" : "POST", recipeId ? `recipes/${recipeId}` : "recipes", recipe),
  rateMeal: (mealId: string, stars: number) => call<Overview>("PUT", `recipes/${mealId}/rating`, { stars }),
  clearRating: (mealId: string) => call<Overview>("DELETE", `recipes/${mealId}/rating`),
  chooseForEmergencies: (mealId: string, chosen: boolean) =>
    call<Overview>("PUT", `recipes/${mealId}/emergency`, { chosen }),
  addStockItem: (target: StockTarget) => call<Overview>("POST", "stock", target),
  changeStockTarget: (itemId: string, target: StockTarget) => call<Overview>("PUT", `stock/${itemId}/target`, target),
  verifyStock: (itemId: string, currentQuantity: number, bestBefore: string | null) =>
    call<Overview>("PUT", `stock/${itemId}`, { currentQuantity, bestBefore }),
  setPantryItem: (itemId: string, inStock: boolean) => call<Overview>("PUT", `pantry/${itemId}`, { inStock }),
  pushPublicKey: () => call<{ publicKey: string | null }>("GET", "push/public-key"),
  subscribeToPush: (subscription: PushSubscriptionJSON) => call<null>("POST", "push/subscriptions", subscription),
};

export const euro = (amount: number): string =>
  new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(amount);

/** "Vandaag", "Morgen" or a short date, relative to the household's today. */
export function dayLabel(date: string, today: string): string {
  const days = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  if (days === 0) return "Vandaag";
  if (days === 1) return "Morgen";
  return new Date(`${date}T12:00:00`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" });
}
