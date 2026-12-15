import { invoiceTotals, orderFixture, type PrototypeState } from './model.ts';

export const reportingAsOf = '31 Dec 2026';
export const demoInvoiceDate = '02 Oct 2026';
export const demoInvoiceDue = '01 Nov 2026';
export const ageingBuckets = ['Current', '1–30', '31–60', '61–90', '>90'] as const;

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dayNumber(date: string) {
  const [day, month, year] = date.split(' ');
  return Date.UTC(Number(year), months.indexOf(month), Number(day)) / 86_400_000;
}

export function ageingBucket(due: string, asOf = reportingAsOf) {
  const days = dayNumber(asOf) - dayNumber(due);
  return ageingBuckets[days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4];
}

export function reportBalances<T extends { id: string; date: string; due: string; amount: number; outstanding: number }>(
  records: readonly T[],
  payments: Readonly<Record<string, number>>,
  asOf = reportingAsOf,
) {
  return records.filter((record) => dayNumber(record.date) <= dayNumber(asOf)).map((record) => {
    const outstanding = Math.max(0, record.outstanding - (payments[record.id] ?? 0));
    const age = ageingBucket(record.due, asOf);
    const status = outstanding === 0 ? 'Paid' : age === 'Current' ? 'Open' : 'Overdue';
    return { ...record, outstanding, paid: record.amount - outstanding, age, status };
  });
}

export function resolveWorkflowTransactions(state: PrototypeState) {
  const receiptSources = state.grns.map((receipt) => ({
    receipt,
    purchaseOrder: state.purchaseOrders.find((po) => po.id === receipt.purchaseOrderId),
  }));
  const { invoice, dispatch, production, sheetInventory } = state;
  return {
    receiptSources,
    production,
    sourceCoils: sheetInventory.sourceCoilIds.flatMap((id) => state.coils.filter((coil) => coil.id === id)),
    invoice: invoice.status === 'ready' && invoice.reference ? { ...invoice, reference: invoice.reference } : undefined,
    dispatch,
  };
}

export function workflowReceivable(invoice: ReturnType<typeof resolveWorkflowTransactions>['invoice']) {
  if (!invoice?.issuedOn) return undefined;
  const { total } = invoiceTotals(invoice.quantity, invoice.unitRate, invoice.gstRate);
  return {
    id: invoice.reference,
    customer: orderFixture.customer,
    customerPo: orderFixture.customerPo,
    date: invoice.issuedOn,
    due: demoInvoiceDue,
    amount: total,
    outstanding: total,
    workflow: true,
  };
}

export function summarizeBalances<T extends { outstanding: number; age: typeof ageingBuckets[number]; status: string }>(rows: T[]) {
  const overdue = rows.filter((row) => row.status === 'Overdue');
  const sum = (entries: readonly T[]) => entries.reduce((total, row) => total + row.outstanding, 0);
  return {
    total: sum(rows),
    overdue,
    overdueTotal: sum(overdue),
    ageing: ageingBuckets.map((bucket) => sum(rows.filter((row) => row.age === bucket))),
  };
}

export function operationTotals(orders: readonly { plannedQty: number; producedQty: number; status: string }[]) {
  return {
    scheduled: orders.reduce((sum, order) => sum + order.plannedQty, 0),
    produced: orders.reduce((sum, order) => sum + order.producedQty, 0),
    activeScheduled: orders.filter((order) => order.status === 'In Progress').reduce((sum, order) => sum + order.plannedQty, 0),
  };
}

export type CostFamily = 'Open Top' | 'Closed Mouth';
export type CostLine = [string, number];

export function calculateFamilyCost(
  base: { units: number; materialBreakdown: CostLine[]; overheadBreakdown: CostLine[] },
  adjustment: number,
  trend: readonly [number, number, ...number[]],
) {
  const materialBreakdown: CostLine[] = adjustment
    ? [...base.materialBreakdown, ['Controlled demo adjustment', adjustment]]
    : base.materialBreakdown;
  const materialTotal = materialBreakdown.reduce((sum, [, amount]) => sum + amount, 0);
  const overheadTotal = base.overheadBreakdown.reduce((sum, [, amount]) => sum + amount, 0);
  const average = (materialTotal + overheadTotal) / base.units;
  return {
    ...base,
    materialBreakdown,
    materialTotal,
    overheadTotal,
    material: materialTotal / base.units,
    overhead: overheadTotal / base.units,
    average,
    previous: trend.at(-2)!,
    trend: [...trend.slice(0, -1), average],
  };
}

export function costScope(
  families: Record<CostFamily, ReturnType<typeof calculateFamilyCost>>,
  kind: 'material' | 'overhead',
  family?: CostFamily,
) {
  const selected = family ? [families[family]] : Object.values(families);
  const categories = new Map<string, number>();
  for (const metrics of selected) {
    const lines = kind === 'material' ? metrics.materialBreakdown : metrics.overheadBreakdown;
    for (const [category, amount] of lines) {
      categories.set(category, (categories.get(category) ?? 0) + amount);
    }
  }
  return {
    categories,
    units: selected.reduce((sum, metrics) => sum + metrics.units, 0),
    total: [...categories.values()].reduce((sum, amount) => sum + amount, 0),
  };
}
