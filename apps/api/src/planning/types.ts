export type MemberId = string;

export interface Member {
  id: MemberId;
  displayName: string;
  /** Only this member may update stock quantities. */
  managesStock?: boolean;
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
}

export interface MealOverride {
  description: string;
  recordedBy: MemberId;
  emergencyMealIds: string[];
}

export interface DayPlan {
  date: string;
  weekday: string;
  context: string;
  optionMealIds: string[];
  votes: Record<MemberId, string>;
  override: MealOverride | null;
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
  pushSubscriptions: StoredPushSubscription[];
}

export class DomainError extends Error {
  constructor(
    message: string,
    public readonly kind: "not_found" | "invalid" | "forbidden",
  ) {
    super(message);
  }
}
