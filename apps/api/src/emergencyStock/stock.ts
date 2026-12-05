import { DomainError, PlannerState, StockItem } from "../planning/types";

export const REQUIRED_DAYS_COVERED = 3;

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
