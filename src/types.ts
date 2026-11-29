export interface Order {
  id: string;
  customerId: string;
  item: string;
  paidCents: number;
  deliveredDaysAgo: number;
  finalSale: boolean;
  /** Written by customers, so untrusted. */
  note: string;
}
export interface Refund {
  orderId: string;
  amountCents: number;
}
