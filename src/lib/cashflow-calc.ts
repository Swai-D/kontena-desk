const darMonth = (date: Date | string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date(date)).slice(0, 7);

export type CashflowMonth = { month: string; in: number; out: number; net: number };

/**
 * Group money received and money paid out by Dar es Salaam calendar month.
 * Payments are money in; expenses and paid salaries are money out.
 */
export function aggregateCashflow(
  payments: readonly { amount: number; paidAt: Date | string }[],
  expenses: readonly { amount: number; date: Date | string }[],
) {
  const months = new Map<string, { in: number; out: number }>();
  const get = (month: string) => {
    let entry = months.get(month);
    if (!entry) {
      entry = { in: 0, out: 0 };
      months.set(month, entry);
    }
    return entry;
  };
  for (const payment of payments) get(darMonth(payment.paidAt)).in += payment.amount;
  for (const expense of expenses) get(darMonth(expense.date)).out += expense.amount;

  const list: CashflowMonth[] = [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, value]) => ({ month, ...value, net: value.in - value.out }));
  return {
    list,
    totalIn: list.reduce((sum, month) => sum + month.in, 0),
    totalOut: list.reduce((sum, month) => sum + month.out, 0),
  };
}
