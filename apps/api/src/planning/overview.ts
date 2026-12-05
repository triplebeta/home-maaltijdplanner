import { emergencySuitability, EmergencySuitability } from "../emergencyStock/emergencySuitability";
import { fullDaysCovered, timesAvailable } from "../emergencyStock/emergencyMeals";
import { expiringItems, lastFullCountOn, REQUIRED_DAYS_COVERED, shortfall, stockCountIsDue } from "../emergencyStock/stock";
import { buildShoppingList, StoreShoppingList } from "../shopping/shoppingList";
import { frozenMealsAvailableOn, minutesOn } from "./freezer";
import { availableCookingTime, cookingTimeOf, membersEating, MINUTES_LIMIT } from "./schedule";
import { agreedMealId } from "./voting";
import { EmergencyMeal, Meal, MealOverride, Member, PantryItem, PlannerState, StockItem, CookingTime } from "./types";

export type RecipeView = Meal & { emergency: EmergencySuitability };

export interface DayOptionView {
  meal: RecipeView;
  votedBy: string[];
  missingEuro: number;
  /** Cooking time today, shorter when a meal of this recipe is in the freezer. */
  minutes: number;
  frozenMeals: number;
  fitsCookingTime: boolean;
}

export interface DayView {
  date: string;
  weekday: string;
  context: string;
  options: DayOptionView[];
  agreedMealId: string | null;
  override: MealOverride | null;
  cookingTime: Record<string, CookingTime>;
  availableCookingTime: CookingTime;
  freezerBatch: { mealId: string; meals: number } | null;
  usedFreezerMealId: string | null;
  absentMemberIds: string[];
  peopleEating: number;
}

export interface Overview {
  me: Member;
  members: Member[];
  today: string;
  days: DayView[];
  recipes: RecipeView[];
  shopping: StoreShoppingList[];
  emergency: {
    daysCovered: number;
    requiredDays: number;
    meals: (EmergencyMeal & { timesAvailable: number })[];
    stock: (StockItem & { shortfall: number })[];
    expiringSoon: StockItem[];
  };
  pantry: PantryItem[];
  freezer: { mealId: string; name: string; meals: number }[];
  stockCount: { lastFullCountOn: string | null; due: boolean };
}

const EXPIRY_WARNING_DAYS = 30;

function endOfWeek(today: string): string {
  const date = new Date(`${today}T00:00:00Z`);
  const daysUntilSunday = (7 - date.getUTCDay()) % 7;
  date.setUTCDate(date.getUTCDate() + daysUntilSunday + 7);
  return date.toISOString().slice(0, 10);
}

export function buildOverview(state: PlannerState, me: Member, today: string): Overview {
  const recipes = state.meals.map((meal): RecipeView => ({ ...meal, emergency: emergencySuitability(meal, state.emergencyStock) }));
  const mealsById = new Map(recipes.map((meal) => [meal.id, meal]));
  const days = state.days.map((day): DayView => ({
    date: day.date,
    weekday: day.weekday,
    context: day.context,
    agreedMealId: agreedMealId(day, state.members),
    override: day.override,
    cookingTime: Object.fromEntries(state.members.map((member) => [member.id, cookingTimeOf(day, member.id)])),
    availableCookingTime: availableCookingTime(day, state.members),
    freezerBatch: day.freezerBatch ?? null,
    usedFreezerMealId: day.usedFreezerMealId ?? null,
    absentMemberIds: day.absentMemberIds ?? [],
    peopleEating: membersEating(day, state.members).length,
    options: day.optionMealIds.flatMap((mealId) => {
      const meal = mealsById.get(mealId);
      if (!meal) return [];
      const missing = meal.ingredients.filter((ingredient) => ingredient.missing);
      return [
        {
          meal,
          votedBy: state.members.filter((member) => day.votes[member.id] === mealId).map((member) => member.id),
          minutes: minutesOn(state, day, meal),
          frozenMeals: frozenMealsAvailableOn(state, day, meal.id),
          fitsCookingTime: minutesOn(state, day, meal) <= MINUTES_LIMIT[availableCookingTime(day, state.members)],
          missingEuro: Math.round(missing.reduce((total, ingredient) => total + ingredient.estimatedEuro, 0) * 100) / 100,
        },
      ];
    }),
  }));

  return {
    me,
    members: state.members,
    today,
    days,
    recipes: [...recipes].sort((left, right) => left.name.localeCompare(right.name, "nl")),
    shopping: buildShoppingList(state, today, endOfWeek(today)),
    emergency: {
      daysCovered: fullDaysCovered(state),
      requiredDays: REQUIRED_DAYS_COVERED,
      meals: state.emergencyMeals.map((meal) => ({ ...meal, timesAvailable: timesAvailable(meal, state.emergencyStock) })),
      stock: state.emergencyStock.map((item) => ({ ...item, shortfall: shortfall(item) })),
      expiringSoon: expiringItems(state.emergencyStock, today, EXPIRY_WARNING_DAYS),
    },
    pantry: state.pantry,
    freezer: Object.entries(state.freezer).map(([mealId, meals]) => ({
      mealId,
      name: mealsById.get(mealId)?.name ?? mealId,
      meals,
    })),
    stockCount: {
      lastFullCountOn: lastFullCountOn(state),
      due: stockCountIsDue(state, today),
    },
  };
}
