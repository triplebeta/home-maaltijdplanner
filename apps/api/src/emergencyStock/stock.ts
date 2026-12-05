import { DomainError, PlannerState, StockItem } from "../planning/types";

export const REQUIRED_DAYS_COVERED = 3;
export const DAYS_BETWEEN_STOCK_COUNTS = 30;

export function setPantryItem(state: PlannerState, itemId: string, inStock: boolean, verifiedOn: string): void {
  const item = state.pantry.find((candidate) => candidate.id === itemId);
  if (!item) throw new DomainError(`Unknown pantry item ${itemId}`, "not_found");
  item.inStock = inStock;
  item.verifiedOn = verifiedOn;
}

/** Date of the oldest verification across all stock; null when something was never counted. */
export function lastFullCountOn(state: PlannerState): string | null {
  const dates = [...state.emergencyStock, ...state.pantry].map((item) => item.verifiedOn);
  if (dates.length === 0 || dates.some((date) => date === null)) return null;
  return (dates as string[]).reduce((oldest, date) => (date < oldest ? date : oldest));
}

export function stockCountIsDue(state: PlannerState, today: string): boolean {
  const lastCount = lastFullCountOn(state);
  if (lastCount === null) return true;
  const due = new Date(`${lastCount}T00:00:00Z`);
  due.setUTCDate(due.getUTCDate() + DAYS_BETWEEN_STOCK_COUNTS);
  return due.toISOString().slice(0, 10) <= today;
}

export function verifyStockItem(
  state: PlannerState,
  itemId: string,
  currentQuantity: number,
  bestBefore: string | null,
  verifiedOn: string,
): void {
  const item = state.emergencyStock.find((candidate) => candidate.id === itemId);
  if (!item) throw new DomainError(`Unknown stock item ${itemId}`, "not_found");
  item.currentQuantity = currentQuantity;
  item.bestBefore = bestBefore;
  item.verifiedOn = verifiedOn;
}

export function shortfall(item: StockItem): number {
  return Math.max(0, Math.round((item.targetQuantity - item.currentQuantity) * 100) / 100);
}

/** Items that should be used in a regular meal soon, so they get replaced before they expire. */
export function expiringItems(stock: StockItem[], today: string, withinDays: number): StockItem[] {
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + withinDays);
  const limitDate = limit.toISOString().slice(0, 10);
  return stock.filter((item) => item.currentQuantity > 0 && item.bestBefore !== null && item.bestBefore <= limitDate);
}

export interface StockTarget {
  name: string;
  unit: string;
  targetQuantity: number;
}

function assertUniqueName(state: PlannerState, name: string, exceptId?: string): void {
  const duplicate = state.emergencyStock.find(
    (item) => item.id !== exceptId && item.name.toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) throw new DomainError(`"${duplicate.name}" staat al in de noodvoorraad`, "invalid");
}

/** Adds a product a member wants to keep in the emergency stock, starting with nothing in the house. */
export function addStockItem(state: PlannerState, target: StockTarget, today: string): string {
  assertUniqueName(state, target.name);
  const id = `own-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  state.emergencyStock.push({
    id,
    ...target,
    category: "eigen",
    currentQuantity: 0,
    bestBefore: null,
    verifiedOn: today,
    buyInWeekOf: today,
    estimatedEuro: 0,
    store: "AH",
    note: "",
  });
  return id;
}

export function changeStockTarget(state: PlannerState, itemId: string, target: StockTarget): void {
  const item = state.emergencyStock.find((candidate) => candidate.id === itemId);
  if (!item) throw new DomainError(`Unknown stock item ${itemId}`, "not_found");
  assertUniqueName(state, target.name, itemId);
  // Keep the price per unit when the minimum changes.
  if (item.targetQuantity > 0) item.estimatedEuro = Math.round((item.estimatedEuro / item.targetQuantity) * target.targetQuantity * 100) / 100;
  Object.assign(item, target);
}
