import { addStockItem, changeStockTarget, setPantryItem, StockTarget, verifyStockItem } from "../emergencyStock/stock";
import { PushMessage, PushNotifier } from "../notifications/pushNotifier";
import { AddressedMessage, dailyReminders, voteCastMessage } from "../notifications/reminders";
import { ConcurrentUpdateError, PlannerStateRepository } from "../persistence/plannerStateRepository";
import { buildOverview, Overview } from "./overview";
import { clearOtherMeal, recordOtherMeal } from "./override";
import { chooseForEmergencies, clearRating, planMeal, rateMeal, RecipeInput, removeOption, saveRecipe } from "./recipes";
import { eatFromFreezer, setFreezerBatch, setFreezerStock } from "./freezer";
import { adaptProposals } from "./proposals";
import { setDaySchedule } from "./schedule";
import { upgradeState } from "./stateUpgrade";
import { Member, MemberId, PlannerState, StoredPushSubscription, CookingTime } from "./types";
import { importWeek, WeekImport } from "./weekImport";
import { agreedMealId, castVote, findDay, retractVote } from "./voting";

const MAX_UPDATE_ATTEMPTS = 3;

export interface Clock {
  /** Current date in the household's time zone, as YYYY-MM-DD. */
  today(): string;
}

export const amsterdamClock: Clock = {
  today: () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date()),
};

/** Application service: orchestrates use cases on the planner state. */
export class PlannerService {
  constructor(
    private readonly repository: PlannerStateRepository,
    private readonly notifier: PushNotifier,
    private readonly clock: Clock,
  ) {}

  async members(): Promise<Member[]> {
    return (await this.load()).state.members;
  }

  async overview(me: Member): Promise<Overview> {
    const { state } = await this.load();
    return buildOverview(state, me, this.clock.today());
  }

  async vote(me: Member, date: string, mealId: string): Promise<Overview> {
    const state = await this.update((draft) => castVote(draft, date, me.id, mealId));
    const day = findDay(state, date);
    const mealName = state.meals.find((meal) => meal.id === mealId)?.name ?? mealId;
    const others = state.members.filter((member) => member.id !== me.id);
    await this.deliver(
      state,
      others.map((member) => ({ memberId: member.id, message: voteCastMessage(me.displayName, mealName, day.weekday, agreedMealId(day, state.members) === mealId) })),
    );
    return buildOverview(state, me, this.clock.today());
  }

  async retractVote(me: Member, date: string): Promise<Overview> {
    const state = await this.update((draft) => retractVote(draft, date, me.id));
    return buildOverview(state, me, this.clock.today());
  }

  async eatSomethingElse(me: Member, date: string, description: string, emergencyMealIds: string[]): Promise<Overview> {
    const state = await this.update((draft) => recordOtherMeal(draft, date, me.id, description, emergencyMealIds));
    const day = findDay(state, date);
    const message: PushMessage = { title: `${day.weekday}: we eten iets anders`, body: description, url: "/" };
    await this.deliver(
      state,
      state.members.filter((member) => member.id !== me.id).map((member) => ({ memberId: member.id, message })),
    );
    return buildOverview(state, me, this.clock.today());
  }

  async backToOptions(me: Member, date: string): Promise<Overview> {
    const state = await this.update((draft) => clearOtherMeal(draft, date));
    return buildOverview(state, me, this.clock.today());
  }

  async setDaySchedule(
    me: Member,
    date: string,
    cookingTime: Record<MemberId, CookingTime>,
    absentMemberIds: MemberId[],
  ): Promise<Overview> {
    const state = await this.update((draft) => {
      setDaySchedule(draft, date, cookingTime, absentMemberIds);
      adaptProposals(draft, findDay(draft, date));
    });
    return buildOverview(state, me, this.clock.today());
  }

  async setFreezerBatch(me: Member, date: string, mealId: string, meals: number): Promise<Overview> {
    const state = await this.update((draft) => setFreezerBatch(draft, date, mealId, meals));
    return buildOverview(state, me, this.clock.today());
  }

  async eatFromFreezer(me: Member, date: string, mealId: string, used: boolean): Promise<Overview> {
    const state = await this.update((draft) => eatFromFreezer(draft, date, mealId, used));
    return buildOverview(state, me, this.clock.today());
  }

  async setFreezerStock(me: Member, mealId: string, meals: number): Promise<Overview> {
    const state = await this.update((draft) => setFreezerStock(draft, mealId, meals));
    return buildOverview(state, me, this.clock.today());
  }

  async planMeal(me: Member, date: string, mealId: string): Promise<Overview> {
    const state = await this.update((draft) => planMeal(draft, date, me.id, mealId));
    const day = findDay(state, date);
    const mealName = state.meals.find((meal) => meal.id === mealId)?.name ?? mealId;
    await this.deliver(
      state,
      state.members
        .filter((member) => member.id !== me.id)
        .map((member) => ({ memberId: member.id, message: voteCastMessage(me.displayName, mealName, day.weekday, agreedMealId(day, state.members) === mealId) })),
    );
    return buildOverview(state, me, this.clock.today());
  }

  async rateMeal(me: Member, mealId: string, stars: number): Promise<Overview> {
    const state = await this.update((draft) => rateMeal(draft, mealId, me.id, stars));
    return buildOverview(state, me, this.clock.today());
  }

  async clearRating(me: Member, mealId: string): Promise<Overview> {
    const state = await this.update((draft) => clearRating(draft, mealId, me.id));
    return buildOverview(state, me, this.clock.today());
  }

  async chooseForEmergencies(me: Member, mealId: string, chosen: boolean): Promise<Overview> {
    const state = await this.update((draft) => chooseForEmergencies(draft, mealId, chosen));
    return buildOverview(state, me, this.clock.today());
  }

  async removeOption(me: Member, date: string, mealId: string): Promise<Overview> {
    const state = await this.update((draft) => removeOption(draft, date, mealId));
    return buildOverview(state, me, this.clock.today());
  }

  async saveRecipe(me: Member, input: RecipeInput, mealId?: string): Promise<Overview> {
    const state = await this.update((draft) => {
      saveRecipe(draft, input, mealId);
    });
    return buildOverview(state, me, this.clock.today());
  }

  async verifyStock(me: Member, itemId: string, currentQuantity: number, bestBefore: string | null): Promise<Overview> {
    const today = this.clock.today();
    const state = await this.update((draft) => verifyStockItem(draft, itemId, currentQuantity, bestBefore, today));
    return buildOverview(state, me, today);
  }

  async addStockItem(me: Member, target: StockTarget): Promise<Overview> {
    const today = this.clock.today();
    const state = await this.update((draft) => {
      addStockItem(draft, target, today);
    });
    return buildOverview(state, me, today);
  }

  async changeStockTarget(me: Member, itemId: string, target: StockTarget): Promise<Overview> {
    const state = await this.update((draft) => changeStockTarget(draft, itemId, target));
    return buildOverview(state, me, this.clock.today());
  }

  async setPantryItem(me: Member, itemId: string, inStock: boolean): Promise<Overview> {
    const today = this.clock.today();
    const state = await this.update((draft) => setPantryItem(draft, itemId, inStock, today));
    return buildOverview(state, me, today);
  }

  get pushPublicKey(): string | null {
    return this.notifier.publicKey;
  }

  async subscribeToPush(subscription: StoredPushSubscription): Promise<void> {
    await this.update((draft) => {
      draft.pushSubscriptions = [
        ...draft.pushSubscriptions.filter((existing) => existing.endpoint !== subscription.endpoint),
        subscription,
      ];
    });
  }

  async sendDailyReminders(): Promise<number> {
    const { state } = await this.load();
    const reminders = dailyReminders(state, this.clock.today());
    await this.deliver(state, reminders);
    return reminders.length;
  }

  /** Planner state for the weekly planning job; push subscriptions are left out. */
  async exportState(): Promise<Omit<PlannerState, "pushSubscriptions"> & { today: string }> {
    const { state } = await this.load();
    const { pushSubscriptions: _omitted, ...exported } = state;
    return { ...exported, today: this.clock.today() };
  }

  async importWeek(week: WeekImport): Promise<number> {
    const today = this.clock.today();
    const state = await this.update((draft) => importWeek(draft, week, today));
    const message: PushMessage = { title: "Nieuw weekmenu", body: "Kies samen wat jullie gaan eten.", url: "/" };
    await this.deliver(state, state.members.map((member) => ({ memberId: member.id, message })));
    return week.days.length;
  }

  private async load() {
    const loaded = await this.repository.load();
    return { state: upgradeState(loaded.state), version: loaded.version };
  }

  private async deliver(state: PlannerState, messages: AddressedMessage[]): Promise<void> {
    const expiredEndpoints: string[] = [];
    for (const { memberId, message } of messages) {
      for (const subscription of state.pushSubscriptions.filter((candidate) => candidate.memberId === memberId)) {
        const stillValid = await this.notifier.send(subscription, message);
        if (!stillValid) expiredEndpoints.push(subscription.endpoint);
      }
    }
    if (expiredEndpoints.length > 0) {
      await this.update((draft) => {
        draft.pushSubscriptions = draft.pushSubscriptions.filter(
          (subscription) => !expiredEndpoints.includes(subscription.endpoint),
        );
      });
    }
  }

  private async update(change: (draft: PlannerState) => void): Promise<PlannerState> {
    for (let attempt = 1; ; attempt += 1) {
      const { state, version } = await this.load();
      change(state);
      try {
        await this.repository.save(state, version);
        return state;
      } catch (error) {
        if (!(error instanceof ConcurrentUpdateError) || attempt >= MAX_UPDATE_ATTEMPTS) throw error;
      }
    }
  }
}
