import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ageingBucket,
  calculateFamilyCost,
  costScope,
  demoInvoiceDate,
  operationTotals,
  reportBalances,
  reportingAsOf,
  resolveWorkflowTransactions,
  summarizeBalances,
  workflowReceivable,
} from './dashboardLogic.ts';
import { initialState } from './model.ts';
import { confirmDispatchState } from './workflowLogic.ts';

test('reporting includes transactions on the cutoff and excludes future postings', () => {
  const row = { id: 'boundary', date: reportingAsOf, due: reportingAsOf, amount: 100, outstanding: 100 };
  const rows = reportBalances([row, { ...row, id: 'future', date: '01 Jan 2027' }], {});
  assert.deepEqual(rows.map(({ id, status, age }) => ({ id, status, age })), [
    { id: 'boundary', status: 'Open', age: 'Current' },
  ]);
  assert.equal(ageingBucket('01 Dec 2026'), '1–30');
  assert.equal(ageingBucket('30 Nov 2026'), '31–60');
  assert.equal(ageingBucket('01 Nov 2026'), '31–60');
  assert.equal(ageingBucket('31 Oct 2026'), '61–90');
  assert.equal(ageingBucket('01 Oct 2026'), '>90');
});

test('settlements update paid-to-date, ageing totals, and overdue eligibility together', () => {
  const base = { date: '01 Nov 2026', due: '30 Nov 2026', amount: 100 };
  const rows = reportBalances([
    { ...base, id: 'partial', outstanding: 70 },
    { ...base, id: 'cleared', outstanding: 90 },
    { ...base, id: 'previously-paid', outstanding: 0 },
    { ...base, id: 'current', outstanding: 20, due: '01 Jan 2027' },
  ], { partial: 20, cleared: 90 });
  assert.deepEqual(rows.map(({ paid, outstanding, status }) => [paid, outstanding, status]), [
    [50, 50, 'Overdue'], [100, 0, 'Paid'], [100, 0, 'Paid'], [80, 20, 'Open'],
  ]);
  const summary = summarizeBalances(rows);
  assert.equal(summary.total, 70);
  assert.equal(summary.overdueTotal, 50);
  assert.deepEqual(summary.overdue.map(({ id }) => id), ['partial']);
  assert.deepEqual(summary.ageing, [20, 0, 50, 0, 0]);
});

test('operations measures scheduled quantity separately from output', () => {
  assert.deepEqual(operationTotals([
    { plannedQty: 2_000, producedQty: 1_850, status: 'In Progress' },
    { plannedQty: 2_000, producedQty: 2_000, status: 'Completed' },
    { plannedQty: 1_500, producedQty: 0, status: 'Planned' },
  ]), { scheduled: 5_500, produced: 3_850, activeScheduled: 2_000 });
});

test('family-specific drill-downs reconcile to allocated units and prior-period trend', () => {
  const open = calculateFamilyCost({
    units: 100, materialBreakdown: [['Steel', 10_000]], overheadBreakdown: [['Power', 1_500]],
  }, 500, [90, 103, 0]);
  const closed = calculateFamilyCost({
    units: 200, materialBreakdown: [['Steel', 40_000]], overheadBreakdown: [['Power', 4_000]],
  }, 0, [190, 211, 0]);
  const families = { 'Open Top': open, 'Closed Mouth': closed };
  const scoped = costScope(families, 'material', 'Open Top');
  assert.equal(scoped.categories.get('Steel'), 10_000);
  assert.equal(scoped.categories.get('Controlled demo adjustment'), 500);
  assert.equal(scoped.units, 100);
  assert.equal(scoped.total, open.materialTotal);
  assert.equal((scoped.total / scoped.units) * scoped.units, scoped.total);
  assert.equal(costScope(families, 'overhead', 'Closed Mouth').total, 4_000);
  assert.equal(costScope(families, 'material').categories.get('Steel'), 50_000);
  assert.equal(open.average, 120);
  assert.deepEqual(open.trend, [90, open.previous, open.average]);
  assert.equal(open.previous, 103);
});

test('workflow sources resolve actual references and do not substitute a missing PO', () => {
  const state = structuredClone(initialState);
  const receipt = state.grns[0];
  state.grns.push({ ...receipt, id: 'GRN-DEMO-NEW', purchaseOrderId: 'PO-DEMO-0001' });
  state.grns.push({ ...receipt, id: 'GRN-DEMO-MISSING', purchaseOrderId: 'missing' });
  state.sheetInventory.sourceCoilIds = [state.coils[0].id, 'missing-coil'];
  const sources = resolveWorkflowTransactions(state);
  assert.equal(sources.invoice, undefined);
  assert.equal(sources.dispatch.status, 'preparing');
  assert.equal(sources.production.produced, 0);
  assert.deepEqual(sources.sourceCoils, [state.coils[0]]);
  assert.deepEqual(sources.receiptSources.map(({ receipt, purchaseOrder }) => [receipt.id, purchaseOrder?.id]), [
    [receipt.id, receipt.purchaseOrderId], ['GRN-DEMO-NEW', 'PO-DEMO-0001'], ['GRN-DEMO-MISSING', undefined],
  ]);
});

test('generated workflow invoice supplies the receivable and dispatch stays independent of settlement', () => {
  const state = structuredClone(initialState);
  state.production = { status: 'completed', target: 8_000, produced: 8_000 };
  state.finishedGoodsAvailable = 8_000;
  state.invoice = { ...state.invoice, status: 'ready', reference: 'INV-DEMO-TEST', issuedOn: demoInvoiceDate, quantity: 100 };
  state.dispatch = { ...state.dispatch, quantity: 100, transporter: 'Demo Carrier', vehicleNumber: 'VEH-DEMO-TEST', waybill: 'WAY-DEMO-TEST' };
  const dispatched = resolveWorkflowTransactions(confirmDispatchState(state));
  const receivable = workflowReceivable(dispatched.invoice);
  assert.equal(receivable.id, state.invoice.reference);
  assert.equal(receivable.amount, 218_300);
  assert.equal(dispatched.dispatch.status, 'dispatched');
  assert.equal(dispatched.dispatch.dispatchedQuantity, 100);
  assert.equal(dispatched.dispatch.waybill, 'WAY-DEMO-TEST');
  assert.equal(reportBalances([receivable], {})[0].status, 'Overdue');
  assert.equal(reportBalances([receivable], { [receivable.id]: receivable.amount })[0].status, 'Paid');
});
