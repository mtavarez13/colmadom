import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPaymentSalesReport, firstPaymentSaleDate } from '../src/lib/payment-sales-report';

test('desglosa efectivo, tarjeta y ventas mixtas sin sumar dos veces la factura', () => {
  const report = buildPaymentSalesReport([
    { id: 'cash', transactionType: 'Sale', createdAt: '2026-11-01T12:00:00', totalAmount: 100, paymentMethod: 'Efectivo' },
    { id: 'card', transactionType: 'Sale', createdAt: '2026-11-02T12:00:00', totalAmount: 50, paymentMethod: 'Tarjeta', cardAmount: 50 },
    { id: 'mixed', transactionType: 'BarSale', createdAt: '2026-11-03T12:00:00', totalAmount: 80, paymentMethod: 'Mixto', cashAmount: 30, cardAmount: 50 },
    { id: 'credit', transactionType: 'Sale', createdAt: '2026-11-04T12:00:00', totalAmount: 70, paymentMethod: 'Mixto', cashAmount: 20, cardAmount: 10, fiadoAmount: 40 },
  ], '2026-11-01', '2026-11-30');
  assert.deepEqual(report.totals, { cash: 150, card: 110, other: 40, sales: 300, count: 4 });
  assert.equal(report.rows.find(row => row.id === 'mixed')?.totalAmount, 80);
});

test('excluye anulaciones, abonos, fiado puro y fechas fuera del rango', () => {
  const report = buildPaymentSalesReport([
    { id: 'included', transactionType: 'OrderDelivery', createdAt: '2026-11-30T14:00:00', totalAmount: 25, cashAmount: 25 },
    { id: 'annulled', transactionType: 'Sale', createdAt: '2026-11-10', totalAmount: 50, cashAmount: 50, isAnnulled: true },
    { id: 'payment', transactionType: 'FiadoPayment', createdAt: '2026-11-10', totalAmount: 30, paymentMethod: 'Efectivo' },
    { id: 'credit', transactionType: 'Sale', createdAt: '2026-11-10', totalAmount: 20, paymentMethod: 'Fiado' },
    { id: 'outside', transactionType: 'Sale', createdAt: '2026-12-01', totalAmount: 10, cashAmount: 10 },
  ], '2026-11-01', '2026-11-30');
  assert.deepEqual(report.rows.map(row => row.id), ['included']);
  assert.equal(report.totals.sales, 25);
});

test('conserva los artículos de facturas con tarjeta, incluso pagos mixtos', () => {
  const report = buildPaymentSalesReport([
    { id: 'card', transactionType: 'Sale', createdAt: '2026-11-05', totalAmount: 75, cardAmount: 75,
      items: [{ name: 'Arroz', quantity: 2, price: 25 }, { productName: 'Aceite', quantity: 1, lineTotal: 25 }] },
    { id: 'mixed', transactionType: 'Sale', createdAt: '2026-11-06', totalAmount: 60, cashAmount: 20, cardAmount: 40,
      items: [{ name: 'Huevos', quantity: 6, amountInDop: 60 }] },
    { id: 'old', transactionType: 'BarSale', createdAt: '2026-11-07', totalAmount: 10, paymentMethod: 'Tarjeta' },
  ], '2026-11-01', '2026-11-30');
  assert.deepEqual(report.rows[0].items, [
    { name: 'Arroz', quantity: 2, unitType: '', lineTotal: 50 },
    { name: 'Aceite', quantity: 1, unitType: '', lineTotal: 25 },
  ]);
  assert.equal(report.rows[1].items[0].name, 'Huevos');
  assert.equal(report.rows[1].items[0].lineTotal, 60);
  assert.deepEqual(report.rows[2].items, []);
  assert.equal(report.totals.card, 125);
});

test('filtra por medio de pago y suma solo el importe cobrado por el medio elegido', () => {
  const sales = [
    { id: 'cash', transactionType: 'Sale', createdAt: '2026-11-01', totalAmount: 100, paymentMethod: 'Efectivo', items: [{ name: 'Pan', quantity: 2, price: 50 }] },
    { id: 'card', transactionType: 'Sale', createdAt: '2026-11-02', totalAmount: 50, paymentMethod: 'Tarjeta', items: [{ name: 'Leche', quantity: 1, price: 50 }] },
    { id: 'mixed', transactionType: 'Sale', createdAt: '2026-11-03', totalAmount: 80, paymentMethod: 'Mixto', cashAmount: 30, cardAmount: 50, items: [{ name: 'Arroz', quantity: 1, price: 80 }] },
  ];
  const cash = buildPaymentSalesReport(sales, '2026-11-01', '2026-11-30', 'cash');
  const card = buildPaymentSalesReport(sales, '2026-11-01', '2026-11-30', 'card');

  assert.deepEqual(cash.rows.map(row => row.id), ['cash', 'mixed']);
  assert.deepEqual(cash.totals, { cash: 130, card: 0, other: 0, sales: 130, count: 2 });
  assert.deepEqual(card.rows.map(row => row.id), ['card', 'mixed']);
  assert.deepEqual(card.totals, { cash: 0, card: 100, other: 0, sales: 100, count: 2 });
  assert.equal(cash.rows[1].items[0].name, 'Arroz');
  assert.equal(card.rows[1].items[0].name, 'Arroz');
});

test('abre el historial desde el primer cobro registrado, aunque sea anterior al período general', () => {
  const sales = [
    { transactionType: 'Sale', createdAt: '2026-11-30', totalAmount: 20, cashAmount: 20 },
    { transactionType: 'Sale', createdAt: '2026-09-19', totalAmount: 30, cardAmount: 30 },
    { transactionType: 'Sale', createdAt: '2026-08-01', totalAmount: 80, paymentMethod: 'Fiado' },
    { transactionType: 'Sale', createdAt: '2026-07-01', totalAmount: 50, paymentMethod: 'Tarjeta', isAnnulled: true },
  ];
  const firstDate = firstPaymentSaleDate(sales);
  assert.equal(firstDate, '2026-09-19');
  assert.deepEqual(buildPaymentSalesReport(sales, firstDate, '2026-11-30', 'card').totals,
    { cash: 0, card: 30, other: 0, sales: 30, count: 1 });
});
