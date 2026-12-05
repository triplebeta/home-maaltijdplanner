/**
 * Port for supermarket receipts (first source: Albert Heijn digital receipts).
 * The adapter and the use case that updates stock and prices from receipts are not implemented yet.
 */
export interface ReceiptLine {
  description: string;
  quantity: number;
  totalEuro: number;
}

export interface Receipt {
  id: string;
  store: string;
  purchasedAt: string;
  lines: ReceiptLine[];
}

export interface ReceiptSource {
  listReceiptsSince(isoDate: string): Promise<Receipt[]>;
}
