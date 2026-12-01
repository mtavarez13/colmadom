import { reportDateKey } from './accounting-report';

const SALE_TYPES = new Set(['Sale', 'BarSale', 'OrderDelivery']);
const amount = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number * 100)) : 0;
};

export function buildPaymentSalesReport(transactions: any[], startDate: string, endDate: string) {
  const rows = !startDate || !endDate || startDate > endDate ? [] : transactions.flatMap(tx => {
    const date = reportDateKey(tx.createdAt);
    if (tx.isAnnulled || !SALE_TYPES.has(String(tx.transactionType || '')) || date < startDate || date > endDate) return [];

    const totalCents = amount(tx.totalAmount);
    const cashCents = amount(tx.cashAmount ?? (['Efectivo', 'Cash'].includes(tx.paymentMethod) ? tx.totalAmount : 0));
    const cardCents = amount(tx.cardAmount ?? (['Tarjeta', 'Card'].includes(tx.paymentMethod) ? tx.totalAmount : 0));
    if (cashCents === 0 && cardCents === 0) return [];

    return [{
      id: String(tx.id || ''),
      date,
      customerName: String(tx.customerName || 'Venta local'),
      cashierName: String(tx.cashierName || '—'),
      paymentMethod: String(tx.paymentMethod || (cashCents && cardCents ? 'Mixto' : cardCents ? 'Tarjeta' : 'Efectivo')),
      cashAmount: cashCents / 100,
      cardAmount: cardCents / 100,
      otherAmount: (totalCents - cashCents - cardCents) / 100,
      totalAmount: totalCents / 100,
    }];
  });

  const totals = rows.reduce((sum, row) => ({
    cash: sum.cash + Math.round(row.cashAmount * 100),
    card: sum.card + Math.round(row.cardAmount * 100),
    other: sum.other + Math.round(row.otherAmount * 100),
    sales: sum.sales + Math.round(row.totalAmount * 100),
  }), { cash: 0, card: 0, other: 0, sales: 0 });

  return {
    rows,
    totals: {
      cash: totals.cash / 100,
      card: totals.card / 100,
      other: totals.other / 100,
      sales: totals.sales / 100,
      count: rows.length,
    },
  };
}
