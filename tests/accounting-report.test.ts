import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAccountingReport, reportDateKey, reportDateRangeBounds } from '../src/lib/accounting-report';

test('atribuye las ventas nocturnas al día del negocio y limita la consulta antes de calcular', () => {
  const start = '2026-11-01';
  const end = '2026-11-30';
  const bounds = reportDateRangeBounds(start, end);
  const transactions = [
    { transactionType: 'Sale', createdAt: '2026-11-30T23:45:41.413Z', totalAmount: 56.36, cashAmount: 56.36 },
    { transactionType: 'Sale', createdAt: '2026-12-01T02:17:09.736Z', totalAmount: 200, cashAmount: 200 },
    { transactionType: 'Sale', createdAt: '2026-12-01T05:00:00.000Z', totalAmount: 100, cardAmount: 100 },
  ];
  assert.equal(reportDateKey(transactions[1].createdAt), '2026-11-30');
  assert.equal(reportDateKey(transactions[2].createdAt), '2026-12-01');
  const fetched = transactions.filter(tx => tx.createdAt >= bounds.from && tx.createdAt < bounds.until);
  const period = fetched.filter(tx => reportDateKey(tx.createdAt) >= start && reportDateKey(tx.createdAt) <= end);
  const report = buildAccountingReport(period, [], [], start, end);
  assert.equal(report.stats.count, 2);
  assert.equal(report.stats.sales, 256.36);
  assert.equal(report.stats.cardSales, 0);
});
