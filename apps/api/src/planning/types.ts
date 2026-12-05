export type MemberId = string;

export interface Member {
  id: MemberId;
  displayName: string;
}

export interface Ingredient {
  item: string;
  estimatedEuro: number;
  store: string;
  missing: boolean;
}

export interface Meal {
  id: string;
  name: string;
  tags: string[];
  minutes: number;
  vegetarian: boolean;
  note: string;
  estimatedTotalEuro: number;
  ingredients: Ingredient[];
  /** Stars (1 to 5) given by each member after eating the meal. */
  ratings?: Record<MemberId, number>;
  /** Chosen by the household as a meal for emergencies. */
  emergencyChoice?: boolean;
}

export interface MealOverride {
  description: string;
  recordedBy: MemberId;
  emergencyMealIds: string[];
}

/** How much time a member has to cook on a day. */
export type CookingTime = "little" | "normal" | "much";

export interface DayPlan {
  date: string;
  weekday: string;
  context: string;
  optionMealIds: string[];
  votes: Record<MemberId, string>;
  override: MealOverride | null;
  cookingTime?: Record<MemberId, CookingTime>;
  /** Extra meals of a recipe cooked that day for the freezer. */
  freezerBatch?: { mealId: string; meals: number } | null;
  /** Recipe eaten from the freezer that day, so it needs no shopping and little cooking. */
  usedFreezerMealId?: string | null;
  /** Members who do not eat at home that day. */
  absentMemberIds?: MemberId[];
}

export interface StockItem {
  id: string;
  name: string;
  unit: string;
  category: string;
  targetQuantity: number;
  currentQuantity: number;
  bestBefore: string | null;
  verifiedOn: string | null;
  buyInWeekOf: string;
  estimatedEuro: number;
  store: string;
  note: string;
}

/** Regular kitchen stock: only tracked as present or not. */
export interface PantryItem {
  id: string;
  name: string;
  inStock: boolean;
  verifiedOn: string | null;
}

export type EmergencyMealSlot = "breakfast" | "lunch" | "dinner";

export interface EmergencyMeal {
  id: string;
  name: string;
  slot: EmergencyMealSlot;
  estimatedTotalEuro: number;
  uses: { stockItemId: string; quantity: number }[];
}

export interface StoredPushSubscription {
  memberId: MemberId;
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PlannerState {
  members: Member[];
  meals: Meal[];
  days: DayPlan[];
  emergencyStock: StockItem[];
  emergencyMeals: EmergencyMeal[];
  pantry: PantryItem[];
  /** Complete home-cooked meals in the freezer, per recipe id; one meal feeds the household once. */
  freezer: Record<string, number>;
  pushSubscriptions: StoredPushSubscription[];
}

export class DomainError extends Error {
  constructor(
    message: string,
    public readonly kind: "not_found" | "invalid",
  ) {
    super(message);
  }
}
