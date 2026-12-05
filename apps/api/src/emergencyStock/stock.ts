import { DomainError, Member, PlannerState, StockItem } from "../planning/types";

export const REQUIRED_DAYS_COVERED = 3;
export const DAYS_BETWEEN_STOCK_COUNTS = 30;

export function assertManagesStock(member: Member): void {
  if (!member.managesStock) {
    throw new DomainError(`Member ${member.id} is not allowed to update the stock`, "forbidden");
  }
}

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
