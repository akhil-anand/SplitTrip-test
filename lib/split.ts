export const currencies = ["USD", "EUR", "GBP", "INR", "CAD", "AUD"] as const;

export function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(cents / 100);
}

export function parseCents(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,7}(\.\d{1,2})?$/.test(value.trim())) {
    throw new InputError("Enter an amount with up to two decimal places.");
  }
  const [whole, fraction = ""] = value.trim().split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export class InputError extends Error {}

export type Member = { id: number; name: string };
export type Share = { memberId: number; cents: number };
export type Expense = {
  id: number; description: string; payerId: number; cents: number;
  category: string; date: string; shares: Share[];
};
export type Trip = {
  id: number; name: string; currency: string; members: Member[]; expenses: Expense[];
};

export const categories = ["Food & drinks", "Transport", "Accommodation", "Activities", "Other"];

export function equalShares(total: number, members: number[]): Share[] {
  const base = Math.floor(total / members.length);
  const remainder = total % members.length;
  return members.map((memberId, index) => ({ memberId, cents: base + Number(index < remainder) }));
}

export function summarize(trip: Trip) {
  const balances = trip.members.map(member => ({ ...member, paid: 0, share: 0, net: 0 }));
  const byId = new Map(balances.map(balance => [balance.id, balance]));
  let total = 0;
  for (const expense of trip.expenses) {
    total += expense.cents;
    byId.get(expense.payerId)!.paid += expense.cents;
    for (const share of expense.shares) byId.get(share.memberId)!.share += share.cents;
  }
  for (const balance of balances) balance.net = balance.paid - balance.share;

  const debtors = balances.filter(item => item.net < 0).map(item => ({ ...item, remaining: -item.net }));
  const creditors = balances.filter(item => item.net > 0).map(item => ({ ...item, remaining: item.net }));
  const transfers: { from: Member; to: Member; cents: number }[] = [];
  let debtor = 0;
  let creditor = 0;
  while (debtor < debtors.length && creditor < creditors.length) {
    const from = debtors[debtor];
    const to = creditors[creditor];
    const cents = Math.min(from.remaining, to.remaining);
    transfers.push({ from, to, cents });
    from.remaining -= cents;
    to.remaining -= cents;
    if (from.remaining === 0) debtor++;
    if (to.remaining === 0) creditor++;
  }
  return { total, balances, transfers };
}
