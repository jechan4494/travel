import type { Expense } from '../../types/adventure';

export function settle(rows: Pick<Expense, 'krw' | 'participants' | 'user_id'>[]) {
  const balances = new Map<string, number>();
  const add = (id: string, value: number) => balances.set(id, (balances.get(id) ?? 0) + value);
  for (const { krw, participants, user_id } of rows) {
    if (!participants.length || !Number.isSafeInteger(krw) || krw < 0) throw Error('Invalid expense');
    add(user_id, krw);
    const each = Math.floor(krw / participants.length);
    participants.forEach((id, i) => add(id, -each - Number(i < krw % participants.length)));
  }
  const debtors = [...balances].filter(([, n]) => n < 0);
  const creditors = [...balances].filter(([, n]) => n > 0);
  const transfers: { from: string; to: string; amount: number }[] = [];
  for (const debtor of debtors) {
    for (const creditor of creditors) {
      const amount = Math.min(-debtor[1], creditor[1]);
      if (amount > 0) transfers.push({ from: debtor[0], to: creditor[0], amount });
      debtor[1] += amount;
      creditor[1] -= amount;
    }
  }
  return transfers;
}
