import { describe, expect, it } from "vitest";
import { emergencySuitability } from "../emergencyStock/emergencySuitability";
import { fullDaysCovered, timesAvailable } from "../emergencyStock/emergencyMeals";
import { createRouter } from "../http/router";
import { DisabledPushNotifier } from "../notifications/pushNotifier";
import { dailyReminders } from "../notifications/reminders";
import { LoadedState, PlannerStateRepository } from "../persistence/plannerStateRepository";
import seed from "../seed/seed.json";
import { buildShoppingList } from "../shopping/shoppingList";
import { recordOtherMeal, clearOtherMeal } from "./override";
import { PlannerService } from "./plannerService";
import { clearRating, planMeal, rateMeal, saveRecipe } from "./recipes";
import { eatFromFreezer, minutesOn, setFreezerBatch } from "./freezer";
import { adaptProposals } from "./proposals";
import { availableCookingTime, setDaySchedule } from "./schedule";
import { addStockItem, changeStockTarget, stockCountIsDue } from "../emergencyStock/stock";
import { PlannerState } from "./types";
import { importWeek } from "./weekImport";
import { upgradeState } from "./stateUpgrade";
import { agreedMealId, findDay, resetSwipes, swipe } from "./voting";

const freshState = (): PlannerState => structuredClone(seed) as PlannerState;
const fullyStocked = (): PlannerState => {
  const state = freshState();
  state.emergencyStock.forEach((item) => (item.currentQuantity = item.targetQuantity));
  return state;
};

class InMemoryRepository implements PlannerStateRepository {
  constructor(private state: PlannerState) {}
  async load(): Promise<LoadedState> {
    return { state: structuredClone(this.state), version: "1" };
  }
  async save(state: PlannerState): Promise<void> {
    this.state = state;
  }
}

describe("voting", () => {
  it("given both members pick the same meal, when checking agreement, then that meal is agreed", () => {
    const state = freshState();
    swipe(state, "2026-12-07", "jeroen", "m10", true);
    expect(agreedMealId(findDay(state, "2026-12-07"), state.members)).toBeNull();
    swipe(state, "2026-12-07", "femke", "m10", true);
    expect(agreedMealId(findDay(state, "2026-12-07"), state.members)).toBe("m10");
  });

  it("given both members approve different meals, when one resets, then there is no match until both approve the same", () => {
    const state = freshState();
    const day = findDay(state, "2026-12-07");
    swipe(state, "2026-12-07", "jeroen", "m02", true);
    swipe(state, "2026-12-07", "femke", "m02", false);
    swipe(state, "2026-12-07", "femke", "m26", true);
    expect(agreedMealId(day, state.members)).toBeNull();
    swipe(state, "2026-12-07", "jeroen", "m26", true);
    expect(agreedMealId(day, state.members)).toBe("m26");
    resetSwipes(state, "2026-12-07", "jeroen");
    expect(agreedMealId(day, state.members)).toBeNull();
    expect(day.swipes.femke).toEqual({ m02: false, m26: true });
  });

  it("given every day of the first week, when listing its proposals, then each day offers pasta, potato, rice and salad", () => {
    const state = freshState();
    for (const day of state.days) {
      const categories = day.optionMealIds.map((mealId) => state.meals.find((meal) => meal.id === mealId)?.category);
      expect(categories).toEqual(expect.arrayContaining(["pasta", "aardappel", "rijst", "salade"]));
    }
    expect(state.meals.every((meal) => meal.ingredients.every((ingredient) => ingredient.quantity))).toBe(true);
  });

  it("given state stored before swiping existed, when upgraded, then votes become approvals and the freezer counts portions", () => {
    const state = freshState();
    delete state.schemaVersion;
    const day = findDay(state, "2026-12-07");
    Object.assign(day, { optionMealIds: ["m10", "m13", "m01"], votes: { femke: "m01" }, swipes: undefined, freezerBatch: { mealId: "m01", meals: 1 } });
    state.freezer = { m01: 1 };
    state.meals = state.meals.filter((meal) => meal.id !== "m26");
    state.meals.find((meal) => meal.id === "m02")!.ratings = { jeroen: 5 };
    upgradeState(state);
    expect(day.optionMealIds).toEqual(["m01", "m02", "m26", "m34", "m05", "m10"]);
    expect(day.swipes).toEqual({ femke: { m01: true } });
    expect(day.freezerBatch).toEqual({ mealId: "m01", portions: 2 });
    expect(state.freezer).toEqual({ m01: 2 });
    expect(state.meals.find((meal) => meal.id === "m02")!.ratings).toEqual({ jeroen: 5 });
    expect(state.meals.some((meal) => meal.id === "m26")).toBe(true);
  });

  it("given a meal that is not an option, when voting, then the vote is rejected", () => {
    expect(() => swipe(freshState(), "2026-12-07", "jeroen", "m01", true)).toThrow(/not an option/);
  });
});

describe("emergency stock", () => {
  it("given an empty stock, when checking coverage, then zero days are covered", () => {
    expect(fullDaysCovered(freshState())).toBe(0);
  });

  it("given the target stock, when checking coverage, then three full days are covered", () => {
    const state = fullyStocked();
    expect(fullDaysCovered(state)).toBe(3);
    const tunaSalad = state.emergencyMeals.find((meal) => meal.id === "e03")!;
    expect(timesAvailable(tunaSalad, state.emergencyStock)).toBe(2);
  });

  it("given an emergency meal is eaten instead, when recorded and undone, then stock is consumed and restored", () => {
    const state = fullyStocked();
    const tuna = state.emergencyStock.find((item) => item.id === "blik-tonijn")!;
    recordOtherMeal(state, "2026-12-08", "femke", "Tonijnsalade uit de voorraad", ["e03", "e03"]);
    expect(tuna.currentQuantity).toBe(0);
    expect(fullDaysCovered(state)).toBe(2);
    clearOtherMeal(state, "2026-12-08");
    expect(tuna.currentQuantity).toBe(4);
  });
});

describe("shopping list", () => {
  it("given an agreed meal and empty stock, when building the list, then meal items and due stock are included", () => {
    const state = freshState();
    swipe(state, "2026-12-07", "jeroen", "m10", true);
    swipe(state, "2026-12-07", "femke", "m10", true);
    const lines = buildShoppingList(state, "2026-12-05", "2026-12-13").flatMap((store) => store.lines);
    expect(lines.some((line) => line.item === "200 ml kokosmelk blik")).toBe(true);
    expect(lines.some((line) => line.item.includes("Drinkwater"))).toBe(true);
    expect(lines.some((line) => line.item.includes("Gemengde noten"))).toBe(false);
  });
});

describe("daily reminders", () => {
  it("given one member swiped all proposals of today, when building reminders, then only the other is reminded", () => {
    const state = freshState();
    findDay(state, "2026-12-07").optionMealIds.forEach((mealId) => swipe(state, "2026-12-07", "jeroen", mealId, mealId === "m10"));
    expect(dailyReminders(state, "2026-12-07").map((reminder) => reminder.memberId)).toEqual(["femke"]);
    expect(dailyReminders(state, "2026-12-12").map((reminder) => reminder.message.title)).toContain("Tijd voor de voorraadtelling");
  });
});

describe("stock count", () => {
  it("given stock that was never counted, when checking, then a count is due until everything is verified", () => {
    const state = freshState();
    state.emergencyStock.forEach((item) => (item.verifiedOn = null));
    expect(stockCountIsDue(state, "2026-12-07")).toBe(true);
    state.emergencyStock.forEach((item) => (item.verifiedOn = "2026-12-07"));
    state.pantry.forEach((item) => (item.verifiedOn = "2026-12-07"));
    expect(stockCountIsDue(state, "2026-12-20")).toBe(false);
    expect(stockCountIsDue(state, "2027-01-06")).toBe(true);
  });
});

describe("schedule and own recipes", () => {
  it("given a member eats elsewhere, when the other votes, then the meal is agreed and only that member is reminded", () => {
    const state = freshState();
    setDaySchedule(state, "2026-12-08", {}, ["jeroen"]);
    expect(dailyReminders(state, "2026-12-08").map((reminder) => reminder.memberId)).toEqual(["femke"]);
    swipe(state, "2026-12-08", "femke", "m06", true);
    expect(agreedMealId(findDay(state, "2026-12-08"), state.members)).toBe("m06");
  });

  it("given little cooking time, when proposals are adapted, then slow unvoted proposals are replaced", () => {
    const state = freshState();
    const day = findDay(state, "2026-12-09");
    swipe(state, "2026-12-09", "femke", "m36", true);
    swipe(state, "2026-12-09", "femke", "m14", false);
    setDaySchedule(state, "2026-12-09", { jeroen: "little", femke: "little" }, []);
    adaptProposals(state, day);
    expect(day.optionMealIds).toContain("m36");
    expect(day.optionMealIds).not.toContain("m14");
    expect(day.swipes.femke).toEqual({ m36: true });
    const others = day.optionMealIds.filter((mealId) => mealId !== "m36").map((mealId) => state.meals.find((meal) => meal.id === mealId)!);
    expect(others.every((meal) => meal.minutes <= 20)).toBe(true);
    expect(new Set(day.optionMealIds).size).toBe(5);
  });

  it("given a member with much time, when the other has little, then the household has much time", () => {
    const state = freshState();
    setDaySchedule(state, "2026-12-07", { jeroen: "little", femke: "much" }, []);
    expect(availableCookingTime(findDay(state, "2026-12-07"), state.members)).toBe("much");
    setDaySchedule(state, "2026-12-07", { jeroen: "little", femke: "much" }, ["femke"]);
    expect(availableCookingTime(findDay(state, "2026-12-07"), state.members)).toBe("little");
  });

  it("given extra portions cooked for the freezer, when they are eaten later, then stock, cooking time and shopping follow", () => {
    const state = freshState();
    const soup = state.meals.find((meal) => meal.id === "m03")!;
    for (const memberId of ["jeroen", "femke"]) swipe(state, "2026-12-13", memberId, "m03", true);
    const euroBefore = buildShoppingList(state, "2026-12-13", "2026-12-13").flatMap((store) => store.lines).find((line) => line.item.includes("pompoen"))!.estimatedEuro;
    setFreezerBatch(state, "2026-12-13", "m03", 4);
    expect(state.freezer).toEqual({ m03: 4 });
    const pumpkin = buildShoppingList(state, "2026-12-13", "2026-12-13").flatMap((store) => store.lines).find((line) => line.item.includes("pompoen"))!;
    expect(pumpkin.estimatedEuro).toBe(euroBefore * 3);
    expect(pumpkin.reason).toContain("×3");
    expect(minutesOn(state, findDay(state, "2026-12-13"), soup)).toBe(soup.minutes);
    state.days.push({ ...findDay(state, "2026-12-13"), date: "2026-12-16", swipes: { jeroen: { m03: true }, femke: { m03: true } }, freezerBatch: null });
    expect(minutesOn(state, findDay(state, "2026-12-16"), soup)).toBe(10);
    eatFromFreezer(state, "2026-12-16", "m03", true);
    expect(state.freezer).toEqual({ m03: 2 });
    const lines = buildShoppingList(state, "2026-12-14", "2026-12-20").flatMap((store) => store.lines);
    expect(lines.some((line) => line.neededOn === "2026-12-16")).toBe(false);
    eatFromFreezer(state, "2026-12-16", "m03", false);
    setFreezerBatch(state, "2026-12-13", "m03", 0);
    expect(state.freezer).toEqual({});
  });

  it("given a new recipe, when planned on a day, then it is an option with the member's vote", () => {
    const state = freshState();
    const recipeId = saveRecipe(state, { name: "Erwtensoep", minutes: 60, vegetarian: false, note: "", ingredients: ["spliterwten", "Ui", "rookworst"] });
    const recipe = state.meals.find((meal) => meal.id === recipeId)!;
    expect(recipe.ingredients.map((ingredient) => ingredient.missing)).toEqual([true, false, true]);
    planMeal(state, "2026-12-09", "jeroen", recipeId);
    const day = findDay(state, "2026-12-09");
    expect(day.optionMealIds[0]).toBe(recipeId);
    expect(day.swipes.jeroen).toEqual({ [recipeId]: true });
    expect(() => saveRecipe(state, { name: "erwtensoep", minutes: 1, vegetarian: false, note: "", ingredients: [] })).toThrow(/bestaat al/);
  });
});

describe("ratings", () => {
  it("given a rated meal, when the recipe is edited, then the rating is kept", () => {
    const state = freshState();
    rateMeal(state, "m10", "jeroen", 4);
    const meal = state.meals.find((candidate) => candidate.id === "m10")!;
    saveRecipe(state, { name: meal.name, minutes: 20, vegetarian: true, note: "", ingredients: [] }, "m10");
    expect(meal.ratings).toEqual({ jeroen: 4 });
    clearRating(state, "m10", "jeroen");
    expect(meal.ratings).toEqual({});
  });
});

describe("own stock items", () => {
  it("given a new product with a minimum, when added, then it is on the shopping list until it is in the house", () => {
    const state = freshState();
    const itemId = addStockItem(state, { name: "Kaarsen", unit: "doos", targetQuantity: 2 }, "2026-12-05");
    const lines = buildShoppingList(state, "2026-12-05", "2026-12-13").flatMap((store) => store.lines);
    expect(lines.some((line) => line.item === "2 doos Kaarsen")).toBe(true);
    changeStockTarget(state, itemId, { name: "Kaarsen", unit: "pak", targetQuantity: 3 });
    expect(state.emergencyStock.find((item) => item.id === itemId)).toMatchObject({ unit: "pak", targetQuantity: 3 });
    expect(() => addStockItem(state, { name: "kaarsen", unit: "doos", targetQuantity: 1 }, "2026-12-05")).toThrow(/staat al/);
  });
});

describe("emergency suitability", () => {
  it("given a recipe with only emergency stock products, when checked, then it suits an emergency", () => {
    const state = freshState();
    const id = saveRecipe(state, { name: "Tonijnsalade", minutes: 5, vegetarian: false, note: "", ingredients: ["2 blikken tonijn", "1 blik mais", "kikkererwten"] });
    const recipe = state.meals.find((meal) => meal.id === id)!;
    expect(emergencySuitability(recipe, state.emergencyStock)).toEqual({ suitable: true, notInStock: [] });
  });

  it("given a recipe with fresh or to-be-cooked products, when checked, then those are reported", () => {
    const state = freshState();
    const curry = state.meals.find((meal) => meal.id === "m16")!;
    const result = emergencySuitability(curry, state.emergencyStock);
    expect(result.suitable).toBe(false);
    expect(result.notInStock).toContain("volkoren pasta");
  });
});

describe("shopping order", () => {
  it("given meals on two days, when building the list, then lines are ordered by use date with stock last", () => {
    const state = freshState();
    for (const [date, mealId] of [["2026-12-08", "m06"], ["2026-12-07", "m10"]] as const) {
      swipe(state, date, "jeroen", mealId, true);
      swipe(state, date, "femke", mealId, true);
    }
    const dates = buildShoppingList(state, "2026-12-05", "2026-12-13").flatMap((store) => store.lines.map((line) => line.neededOn));
    expect(dates.slice(0, 3)).toEqual(["2026-12-07", "2026-12-07", "2026-12-08"]);
    expect(dates.at(-1)).toBeNull();
  });
});

describe("week import", () => {
  const week = {
    meals: [{ id: "n01", name: "Nieuwe soep", tags: [], minutes: 20, vegetarian: true, note: "", estimatedTotalEuro: 4, ingredients: [] }],
    days: [{ date: "2026-12-14", weekday: "maandag", context: "", optionMealIds: ["n01", "m10"] }],
  };

  it("given a new week, when imported, then days are added and old history is pruned", () => {
    const state = freshState();
    importWeek(state, week, "2026-12-25");
    expect(state.days.map((day) => day.date)).toEqual(["2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"]);
    expect(state.meals.some((meal) => meal.id === "n01")).toBe(true);
  });

  it("given a day with an unknown meal, when imported, then the import is rejected", () => {
    const invalid = { ...week, days: [{ ...week.days[0]!, optionMealIds: ["zzz"] }] };
    expect(() => importWeek(freshState(), invalid, "2026-12-12")).toThrow(/unknown meals/);
  });
});

describe("http router", () => {
  const router = () =>
    createRouter(
      new PlannerService(new InMemoryRepository(freshState()), new DisabledPushNotifier(), { today: () => "2026-12-07" }),
      { identity: { memberByEmail: { "femke@example.org": "femke" }, allowDevHeader: false }, jobSecret: "secret" },
    );
  const principal = (email: string) => ({
    "x-ms-client-principal": Buffer.from(JSON.stringify({ userDetails: email })).toString("base64"),
  });

  it("given an unknown account, when requesting the overview, then access is forbidden", async () => {
    const response = await router()({ method: "GET", path: "overview", headers: principal("x@example.org"), body: null });
    expect(response.status).toBe(403);
  });

  it("given a household member, when swiping, then the overview shows only that member's own swipe", async () => {
    const handle = router();
    const response = await handle({
      method: "PUT",
      path: "days/2026-12-07/swipe",
      headers: principal("Femke@example.org"),
      body: { mealId: "m02", approved: true },
    });
    expect(response.status).toBe(200);
    const overview = response.body as { days: { agreedMealId: string | null; stillSwipingMemberIds: string[]; options: { mySwipe: boolean | null }[] }[] };
    expect(overview.days[0]?.options.map((option) => option.mySwipe)).toEqual([true, null, null, null, null]);
    expect(overview.days[0]?.agreedMealId).toBeNull();
    const reset = await handle({ method: "DELETE", path: "days/2026-12-07/swipes", headers: principal("femke@example.org"), body: null });
    expect((reset.body as typeof overview).days[0]?.options[0]?.mySwipe).toBeNull();
  });

  it("given an invalid body or a wrong job secret, when calling, then the request is rejected", async () => {
    const invalid = await router()({ method: "PUT", path: "days/2026-12-07/swipe", headers: principal("femke@example.org"), body: { mealId: "m02" } });
    expect(invalid.status).toBe(400);
    const job = await router()({ method: "POST", path: "jobs/daily-reminder", headers: { "x-job-secret": "nope" }, body: null });
    expect(job.status).toBe(401);
    const femkeCounts = await router()({
      method: "PUT",
      path: "pantry/p-ui",
      headers: principal("femke@example.org"),
      body: { inStock: false },
    });
    expect(femkeCounts.status).toBe(200);
    const state = await router()({ method: "GET", path: "jobs/state", headers: { "x-job-secret": "secret" }, body: null });
    expect(state.status).toBe(200);
    expect(state.body).not.toHaveProperty("pushSubscriptions");
  });
});
