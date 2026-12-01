import { reportDateKey } from './accounting-report';

export type PaymentSaleItem = { name: string; quantity: number | null; unitType: string; lineTotal: number | null };
export type PaymentMethodFilter = 'all' | 'cash' | 'card';
export type PaymentSaleRow = {
  id: string; date: string; customerName: string; cashierName: string; paymentMethod: string;
  cashAmount: number; cardAmount: number; otherAmount: number; totalAmount: number; items: PaymentSaleItem[];
};

const SALE_TYPES = new Set(['Sale', 'BarSale', 'OrderDelivery']);
const amount = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number * 100)) : 0;
};
const itemAmount = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) / 100 : null;
};

export function firstPaymentSaleDate(transactions: any[]): string {
  return transactions.reduce((first, tx) => {
    if (tx.isAnnulled || !SALE_TYPES.has(String(tx.transactionType || ''))) return first;
    const cashCents = amount(tx.cashAmount ?? (['Efectivo', 'Cash'].includes(tx.paymentMethod) ? tx.totalAmount : 0));
    const cardCents = amount(tx.cardAmount ?? (['Tarjeta', 'Card'].includes(tx.paymentMethod) ? tx.totalAmount : 0));
    const date = reportDateKey(tx.createdAt);
    return date && (cashCents > 0 || cardCents > 0) && (!first || date < first) ? date : first;
  }, '' as string);
}

export function buildPaymentSalesReport(transactions: any[], startDate: string, endDate: string, method: PaymentMethodFilter = 'all') {
  const rows: PaymentSaleRow[] = !startDate || !endDate || startDate > endDate ? [] : transactions.flatMap((tx): PaymentSaleRow[] => {
    const date = reportDateKey(tx.createdAt);
    if (tx.isAnnulled || !SALE_TYPES.has(String(tx.transactionType || '')) || date < startDate || date > endDate) return [];

    const totalCents = amount(tx.totalAmount);
    const cashCents = amount(tx.cashAmount ?? (['Efectivo', 'Cash'].includes(tx.paymentMethod) ? tx.totalAmount : 0));
    const cardCents = amount(tx.cardAmount ?? (['Tarjeta', 'Card'].includes(tx.paymentMethod) ? tx.totalAmount : 0));
    if (method === 'cash' ? cashCents === 0 : method === 'card' ? cardCents === 0 : cashCents === 0 && cardCents === 0) return [];

    const items: PaymentSaleItem[] = Array.isArray(tx.items) ? tx.items.map((item: any) => {
      const rawQuantity = Number(item.quantity ?? item.qty);
      const quantity = Number.isFinite(rawQuantity) && rawQuantity > 0 ? rawQuantity : null;
      const recordedTotal = itemAmount(item.lineTotal ?? item.amountInDop);
      const unitPrice = itemAmount(item.price ?? item.unitPrice);
      return {
        name: String(item.name || item.productName || 'Artículo sin nombre'),
        quantity,
        unitType: String(item.unitType || ''),
        lineTotal: recordedTotal ?? (unitPrice !== null && quantity !== null ? itemAmount(unitPrice * quantity) : null),
      };
    }) : [];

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
      items,
    }];
  });

  const totals = rows.reduce((sum, row) => ({
    cash: sum.cash + (method === 'card' ? 0 : Math.round(row.cashAmount * 100)),
    card: sum.card + (method === 'cash' ? 0 : Math.round(row.cardAmount * 100)),
    other: sum.other + (method === 'all' ? Math.round(row.otherAmount * 100) : 0),
    sales: sum.sales + Math.round((method === 'cash' ? row.cashAmount : method === 'card' ? row.cardAmount : row.totalAmount) * 100),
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
