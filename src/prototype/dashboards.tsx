import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Badge, Button, Card, DataTable, SectionTitle } from './components';
import { formatCurrency, formatNumber, orderFixture, type PrototypeState } from './model';
import { ageingBuckets, calculateFamilyCost, costScope, operationTotals, reportBalances, reportingAsOf, resolveWorkflowTransactions, summarizeBalances, workflowReceivable, type CostFamily } from './dashboardLogic';
import { colors, radius } from './theme';

const formatCost = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

export type DashboardScreen = 'operations-calendar' | 'ar-ap' | 'barrel-costing';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';

function DashboardHeader({
  eyebrow,
  title,
  description,
  badge,
}: {
  eyebrow: string;
  title: string;
  description: string;
  badge: string;
}) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <View style={[styles.dashboardHeader, mobile && styles.dashboardHeaderMobile]}>
      <View style={styles.dashboardHeaderCopy}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text style={[styles.dashboardTitle, mobile && styles.dashboardTitleMobile]}>{title}</Text>
        <Text style={styles.dashboardDescription}>{description}</Text>
      </View>
      <Badge label={badge} tone="purple" />
    </View>
  );
}

function Crumb({ label, onPress }: { label: string; onPress?: () => void }) {
  return onPress ? (
    <Pressable onPress={onPress}><Text style={styles.crumbLink}>{label}</Text></Pressable>
  ) : <Text style={styles.crumb}>{label}</Text>;
}

function Breadcrumbs({ items }: { items: Array<{ label: string; onPress?: () => void }> }) {
  return (
    <View style={styles.breadcrumbs}>
      {items.map((item, index) => (
        <View key={`${item.label}-${index}`} style={styles.breadcrumbItem}>
          {index ? <Text style={styles.breadcrumbArrow}>›</Text> : null}
          <Crumb label={item.label} onPress={item.onPress} />
        </View>
      ))}
    </View>
  );
}

function MetricTile({
  label,
  value,
  detail,
  tone = 'info',
  onPress,
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: Tone;
  onPress?: () => void;
}) {
  const body = (
    <Card style={[
      styles.metricTile,
      tone === 'success' && styles.metricSuccess,
      tone === 'warning' && styles.metricWarning,
      tone === 'danger' && styles.metricDanger,
      tone === 'purple' && styles.metricPurple,
    ]}>
      <Text style={styles.metricTileLabel}>{label}</Text>
      <Text style={styles.metricTileValue}>{value}</Text>
      {detail ? <Text style={styles.metricTileDetail}>{detail}</Text> : null}
      {onPress ? <Text style={styles.metricTileLink}>Drill down →</Text> : null}
    </Card>
  );
  return onPress ? <Pressable style={styles.metricPressable} onPress={onPress}>{body}</Pressable> : body;
}

function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable onPress={onPress}><Text style={styles.linkText}>{label}</Text></Pressable>;
}

function StatusBadge({ status }: { status: string }) {
  const lower = status.toLowerCase();
  const tone: Tone = lower.includes('complete') || lower.includes('paid') || lower.includes('posted')
    ? 'success'
    : lower.includes('overdue') || lower.includes('blocked')
      ? 'danger'
      : lower.includes('progress') || lower.includes('partial') || lower.includes('due')
        ? 'warning'
        : 'info';
  return <Badge label={status} tone={tone} />;
}

function SimpleBars({
  values,
  labels,
  max,
  format = (value) => formatNumber(value),
}: {
  values: number[];
  labels: string[];
  max?: number;
  format?: (value: number) => string;
}) {
  const highest = max ?? Math.max(...values, 1);
  return (
    <View style={styles.barChart}>
      {values.map((value, index) => (
        <View key={`${labels[index]}-${index}`} style={styles.barColumn}>
          <Text style={styles.barValue}>{format(value)}</Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { height: `${Math.round((value / highest) * 100)}%` }]} />
          </View>
          <Text style={styles.barLabel}>{labels[index]}</Text>
        </View>
      ))}
    </View>
  );
}

// -----------------------------------------------------------------------------
// AT-17 Operations Calendar
// -----------------------------------------------------------------------------

type Shift = 'S1' | 'S2';
type OpsStatus = 'Planned' | 'In Progress' | 'Completed';

export type OpsOrder = {
  id: string;
  customer: string;
  customerPo: string;
  callUp: string;
  product: string;
  plannedQty: number;
  producedQty: number;
  date?: string;
  shift?: Shift;
  status: OpsStatus;
  productionOutput?: string;
};

export const initialOpsOrders: OpsOrder[] = [
  { id: 'WO-HIST-0101', customer: 'Demo Customer A', customerPo: 'CPO-HIST-0001', callUp: 'CALL-HIST-0001', product: '200L Tight Head Barrel', plannedQty: 2_000, producedQty: 1_850, date: '2026-09-29', shift: 'S1', status: 'In Progress', productionOutput: 'PROD-HIST-0101' },
  { id: 'WO-HIST-0102', customer: 'Demo Customer A', customerPo: 'CPO-HIST-0001', callUp: 'CALL-HIST-0001', product: '200L Tight Head Barrel', plannedQty: 2_000, producedQty: 2_000, date: '2026-09-29', shift: 'S2', status: 'Completed', productionOutput: 'PROD-HIST-0102' },
  { id: 'WO-HIST-0103', customer: 'Demo Customer B', customerPo: 'CPO-HIST-0002', callUp: 'CALL-HIST-0002', product: '210L Open Top Barrel', plannedQty: 1_500, producedQty: 900, date: '2026-09-30', shift: 'S1', status: 'In Progress', productionOutput: 'PROD-HIST-0103' },
  { id: 'WO-HIST-0104', customer: 'Demo Customer C', customerPo: 'CPO-HIST-0003', callUp: 'CALL-HIST-0003', product: '200L Tight Head Barrel', plannedQty: 2_500, producedQty: 0, date: '2026-09-30', shift: 'S2', status: 'Planned' },
  { id: 'WO-HIST-0105', customer: 'Demo Customer D', customerPo: 'CPO-HIST-0004', callUp: 'CALL-HIST-0004', product: '210L Open Top Barrel', plannedQty: 1_800, producedQty: 1_800, date: '2026-10-06', shift: 'S2', status: 'Completed', productionOutput: 'PROD-HIST-0105' },
  { id: 'WO-HIST-0106', customer: 'Demo Customer A', customerPo: 'CPO-HIST-0001', callUp: 'CALL-HIST-0001', product: '200L Tight Head Barrel', plannedQty: 2_000, producedQty: 0, date: '2026-10-19', shift: 'S2', status: 'Planned' },
  { id: 'WO-HIST-0107', customer: 'Demo Customer B', customerPo: 'CPO-HIST-0005', callUp: 'CALL-HIST-0005', product: '210L Open Top Barrel', plannedQty: 2_200, producedQty: 0, date: '2026-11-05', shift: 'S1', status: 'Planned' },
  { id: 'WO-HIST-0108', customer: 'Demo Customer E', customerPo: 'CPO-HIST-0006', callUp: 'CALL-HIST-0006', product: '200L Tight Head Barrel', plannedQty: 1_600, producedQty: 0, date: '2026-12-14', shift: 'S1', status: 'Planned' },
  { id: 'WO-HIST-0111', customer: 'Demo Customer C', customerPo: 'CPO-HIST-0003', callUp: 'CALL-HIST-0003', product: '200L Tight Head Barrel', plannedQty: 1_750, producedQty: 0, date: '2026-10-28', shift: 'S1', status: 'Planned' },
  { id: 'WO-HIST-0112', customer: 'Demo Customer D', customerPo: 'CPO-HIST-0004', callUp: 'CALL-HIST-0004', product: '210L Open Top Barrel', plannedQty: 2_400, producedQty: 0, date: '2026-11-17', shift: 'S2', status: 'Planned' },
  { id: 'WO-HIST-0113', customer: 'Demo Customer A', customerPo: 'CPO-HIST-0007', callUp: 'CALL-HIST-0007', product: '200L Tight Head Barrel', plannedQty: 2_100, producedQty: 0, date: '2026-12-02', shift: 'S1', status: 'Planned' },
  { id: 'WO-HIST-0114', customer: 'Demo Customer B', customerPo: 'CPO-HIST-0005', callUp: 'CALL-HIST-0005', product: '210L Open Top Barrel', plannedQty: 1_900, producedQty: 0, date: '2026-12-21', shift: 'S2', status: 'Planned' },
  { id: 'WO-HIST-0109', customer: 'Demo Customer A', customerPo: 'CPO-HIST-0007', callUp: 'CALL-HIST-0007', product: '200L Tight Head Barrel', plannedQty: 1_500, producedQty: 0, status: 'Planned' },
  { id: 'WO-HIST-0110', customer: 'Demo Customer C', customerPo: 'CPO-HIST-0008', callUp: 'CALL-HIST-0008', product: '210L Open Top Barrel', plannedQty: 1_250, producedQty: 0, status: 'Planned' },
];

type OpsDetailKind = 'work-order' | 'customer-po' | 'call-up' | 'product' | 'production-output' | 'customer';

type OpsView =
  | { type: 'month' }
  | { type: 'day'; date: string }
  | { type: 'detail'; date: string; kind: OpsDetailKind; id: string; workOrderId: string };

function isoDate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function displayDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function monthLabel(date: Date) {
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function calendarCells(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const first = new Date(year, month, 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - mondayOffset);
  return Array.from({ length: 42 }, (_, index) => {
    const cell = new Date(start);
    cell.setDate(start.getDate() + index);
    return {
      date: isoDate(cell.getFullYear(), cell.getMonth(), cell.getDate()),
      day: cell.getDate(),
      inMonth: cell.getMonth() === month,
    };
  });
}

export function OperationsCalendarDashboard({ state, orders, scheduleOrder, openProduction }: {
  state: PrototypeState;
  orders: OpsOrder[];
  scheduleOrder: (id: string, date: string, shift: Shift) => void;
  openProduction: () => void;
}) {
  const { width } = useWindowDimensions();
  const mobile = width < 768;
  const [month, setMonth] = useState(() => new Date(2026, 8, 1));
  const [view, setView] = useState<OpsView>({ type: 'month' });
  const cells = useMemo(() => calendarCells(month), [month]);

  const monthOrders = orders.filter((order) => order.date?.startsWith(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`));
  const monthTotals = operationTotals(monthOrders);
  const { production, sourceCoils } = resolveWorkflowTransactions(state);

  const openDetail = (date: string, kind: OpsDetailKind, id: string, workOrderId: string) => setView({ type: 'detail', date, kind, id, workOrderId });

  if (view.type === 'detail') {
    const order = orders.find((item) => item.id === view.workOrderId);
    if (!order) return null;
    const detailTitle: Record<OpsDetailKind, string> = {
      'work-order': `Work Order ${order.id}`,
      'customer-po': `Customer PO ${order.customerPo}`,
      'call-up': `Call-up ${order.callUp}`,
      product: order.product,
      'production-output': order.productionOutput ?? 'Production Output',
      customer: order.customer,
    };
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[
          { label: 'Operations Calendar', onPress: () => setView({ type: 'month' }) },
          { label: displayDate(view.date), onPress: () => setView({ type: 'day', date: view.date }) },
          { label: detailTitle[view.kind] },
        ]} />
        <DashboardHeader eyebrow="AT-17 · TRANSACTION DRILL-THROUGH" title={detailTitle[view.kind]} description="Historical demo fixture for the selected work order." badge="Anonymised demo data" />
        <Card>
          <SectionTitle title="Transaction context" description="References within the synthetic historical schedule." />
          <View style={styles.fieldGrid}>
            {[
              ['Customer', order.customer],
              ['Customer PO', order.customerPo],
              ['Call-up', order.callUp],
              ['Work Order', order.id],
              ['Product', order.product],
              ['Scheduled date', order.date ? displayDate(order.date) : 'Unscheduled'],
              ['Shift', order.shift ?? 'Not assigned'],
              ['Scheduled quantity', formatNumber(order.plannedQty)],
              ['Produced quantity', formatNumber(order.producedQty)],
              ['Balance', formatNumber(Math.max(order.plannedQty - order.producedQty, 0))],
              ['Status', order.status],
              ['Production output', order.productionOutput ?? 'Not posted'],
            ].map(([label, value]) => (
              <View key={label} style={styles.fieldBox}><Text style={styles.fieldLabel}>{label}</Text><Text style={styles.fieldValue}>{value}</Text></View>
            ))}
          </View>
        </Card>
        <Card>
          <SectionTitle title="Clickable lineage" description="Explore the references attached to this sample work order." />
          <View style={styles.lineageWrap}>
            <LinkText label={order.customerPo} onPress={() => openDetail(view.date, 'customer-po', order.customerPo, order.id)} />
            <Text style={styles.lineageArrow}>→</Text>
            <LinkText label={order.callUp} onPress={() => openDetail(view.date, 'call-up', order.callUp, order.id)} />
            <Text style={styles.lineageArrow}>→</Text>
            <LinkText label={order.id} onPress={() => openDetail(view.date, 'work-order', order.id, order.id)} />
            <Text style={styles.lineageArrow}>→</Text>
            <LinkText label={order.product} onPress={() => openDetail(view.date, 'product', order.product, order.id)} />
            <Text style={styles.lineageArrow}>→</Text>
            {order.productionOutput ? <LinkText label={order.productionOutput} onPress={() => openDetail(view.date, 'production-output', order.productionOutput!, order.id)} /> : <Text style={styles.mutedText}>Production output pending</Text>}
          </View>
        </Card>
        <View style={styles.actionRow}><Button label="Back to day schedule" variant="secondary" onPress={() => setView({ type: 'day', date: view.date })} /></View>
      </View>
    );
  }

  if (view.type === 'day') {
    const dayOrders = orders.filter((order) => order.date === view.date);
    const unscheduled = orders.filter((order) => !order.date);
    const { scheduled, produced } = operationTotals(dayOrders);
    const shift1 = dayOrders.filter((order) => order.shift === 'S1').reduce((sum, order) => sum + order.plannedQty, 0);
    const shift2 = dayOrders.filter((order) => order.shift === 'S2').reduce((sum, order) => sum + order.plannedQty, 0);
    const schedule = (orderId: string, shift: Shift) => scheduleOrder(orderId, view.date, shift);
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[{ label: 'Operations Calendar', onPress: () => setView({ type: 'month' }) }, { label: displayDate(view.date) }]} />
        <DashboardHeader eyebrow="AT-17 · DAY / SHIFT PLAN" title={`Operations · ${displayDate(view.date)}`} description="Shift-wise production commitments with direct drill-through to customer demand and execution records." badge="Functional prototype" />
        <View style={styles.metricRow}>
          <MetricTile label="Scheduled" value={formatNumber(scheduled)} detail={`${dayOrders.length} work orders`} />
          <MetricTile label="Produced" value={formatNumber(produced)} detail={`${scheduled ? Math.round((produced / scheduled) * 100) : 0}% of scheduled`} tone="success" />
          <MetricTile label="Shift 1" value={formatNumber(shift1)} detail="Scheduled quantity" tone="purple" />
          <MetricTile label="Shift 2" value={formatNumber(shift2)} detail="Scheduled quantity" tone="warning" />
        </View>
        <Card>
          <SectionTitle title="Scheduled work orders" description="Commercial demand stays in Customer PO / Call-up; this screen schedules execution objects." />
          <ScrollView horizontal showsHorizontalScrollIndicator={mobile}>
            <View style={styles.tableWide}>
              <DataTable
                headers={['Shift', 'Work Order', 'Customer', 'Customer PO', 'Call-up', 'Product', 'Qty', 'Produced', 'Status']}
                widths={[0.5, 1.15, 1.55, 1.05, 1.05, 1.55, 0.8, 0.8, 0.9]}
                rows={dayOrders.map((order) => [
                  order.shift ?? '-',
                  <LinkText label={order.id} onPress={() => openDetail(view.date, 'work-order', order.id, order.id)} />,
                  <LinkText label={order.customer} onPress={() => openDetail(view.date, 'customer', order.customer, order.id)} />,
                  <LinkText label={order.customerPo} onPress={() => openDetail(view.date, 'customer-po', order.customerPo, order.id)} />,
                  <LinkText label={order.callUp} onPress={() => openDetail(view.date, 'call-up', order.callUp, order.id)} />,
                  <LinkText label={order.product} onPress={() => openDetail(view.date, 'product', order.product, order.id)} />,
                  formatNumber(order.plannedQty),
                  order.productionOutput ? <LinkText label={formatNumber(order.producedQty)} onPress={() => openDetail(view.date, 'production-output', order.productionOutput!, order.id)} /> : formatNumber(order.producedQty),
                  <StatusBadge status={order.status} />,
                ])}
              />
            </View>
          </ScrollView>
        </Card>
        <Card>
          <SectionTitle title="Unscheduled work orders" description="Schedule directly into this date; the month/day summaries update immediately." />
          {unscheduled.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={mobile}>
              <View style={styles.tableWide}>
                <DataTable
                  headers={['Work Order', 'Customer', 'Call-up', 'Product', 'Pending Qty', 'Schedule']}
                  widths={[1.1, 1.5, 1.05, 1.5, 0.85, 1.4]}
                  rows={unscheduled.map((order) => [
                    <LinkText label={order.id} onPress={() => openDetail(view.date, 'work-order', order.id, order.id)} />,
                    order.customer,
                    <LinkText label={order.callUp} onPress={() => openDetail(view.date, 'call-up', order.callUp, order.id)} />,
                    order.product,
                    formatNumber(order.plannedQty),
                    <View style={styles.inlineButtons}><Button compact label="S1" onPress={() => schedule(order.id, 'S1')} /><Button compact variant="secondary" label="S2" onPress={() => schedule(order.id, 'S2')} /></View>,
                  ])}
                />
              </View>
            </ScrollView>
          ) : <Text style={styles.emptyText}>All demo work orders have been scheduled.</Text>}
        </Card>
        <View style={styles.actionRow}><Button label="Back to month" variant="secondary" onPress={() => setView({ type: 'month' })} /></View>
      </View>
    );
  }

  return (
    <View style={styles.dashboardRoot}>
      <DashboardHeader eyebrow="AT-17 · OPERATIONS PLANNING" title="Operations Calendar" description="Synthetic historical schedule. Select a date to explore its shift plan. The interactive order is shown separately." badge="Anonymised portfolio module" />
      <Card>
        <SectionTitle title="Interactive workflow production" description={`${orderFixture.id} · ${orderFixture.customerPo} · ${orderFixture.product}`} action={<Button compact variant="secondary" label="Open production" onPress={openProduction} />} />
        <Text style={styles.mutedText}>{production.status} · {formatNumber(production.produced)} / {formatNumber(production.target)} produced</Text>
        {sourceCoils.length ? <Text style={styles.mutedText}>Source coils: {sourceCoils.map((coil) => coil.id).join(', ')}</Text> : null}
      </Card>
      <View style={styles.metricRow}>
        <MetricTile label="Month scheduled" value={formatNumber(monthTotals.scheduled)} detail={`${monthOrders.length} work orders`} />
        <MetricTile label="Completed" value={formatNumber(monthOrders.filter((order) => order.status === 'Completed').reduce((sum, order) => sum + order.plannedQty, 0))} detail="Scheduled quantity completed" tone="success" />
        <MetricTile label="Scheduled on in-progress orders" value={formatNumber(monthTotals.activeScheduled)} tone="warning" />
        <MetricTile label="Unscheduled" value={String(orders.filter((order) => !order.date).length)} detail="Work orders awaiting a slot" tone="purple" />
      </View>
      <Card>
        <View style={[styles.calendarHeader, mobile && styles.calendarHeaderMobile]}>
          <Button compact variant="secondary" label="‹" onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} />
          <View style={styles.calendarTitleWrap}><Text style={styles.calendarTitle}>{monthLabel(month)}</Text><Text style={styles.mutedText}>Click a date to drill down</Text></View>
          <View style={styles.inlineButtons}><Button compact variant="secondary" label="Sep" onPress={() => setMonth(new Date(2026, 8, 1))} /><Button compact variant="secondary" label="Oct" onPress={() => setMonth(new Date(2026, 9, 1))} /><Button compact variant="secondary" label="Nov" onPress={() => setMonth(new Date(2026, 10, 1))} /><Button compact variant="secondary" label="Dec" onPress={() => setMonth(new Date(2026, 11, 1))} /><Button compact variant="secondary" label="›" onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} /></View>
        </View>
        <View style={styles.weekHeader}>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day) => <Text key={day} style={styles.weekHeaderText}>{day}</Text>)}</View>
        <View style={styles.calendarGrid}>
          {cells.map((cell) => {
            const dayOrders = orders.filter((order) => order.date === cell.date);
            const qty = dayOrders.reduce((sum, order) => sum + order.plannedQty, 0);
            const inProgress = dayOrders.some((order) => order.status === 'In Progress');
            const complete = dayOrders.length > 0 && dayOrders.every((order) => order.status === 'Completed');
            return (
              <Pressable key={cell.date} onPress={() => setView({ type: 'day', date: cell.date })} style={({ pressed }: { pressed: boolean }) => [styles.calendarCell, mobile && styles.calendarCellMobile, !cell.inMonth && styles.calendarCellOutside, pressed && styles.calendarCellPressed]}>
                <Text style={[styles.calendarDay, !cell.inMonth && styles.calendarDayOutside]}>{cell.day}</Text>
                {dayOrders.length ? <>
                  <Text style={[styles.calendarQty, mobile && styles.calendarQtyMobile]}>{formatNumber(qty)}</Text>
                  <Text style={styles.calendarMeta}>{dayOrders.length} WO · {dayOrders.map((order) => order.shift).filter(Boolean).join('/')}</Text>
                  <View style={[styles.statusDot, complete ? styles.statusDotGreen : inProgress ? styles.statusDotAmber : styles.statusDotBlue]} />
                </> : <Text style={styles.calendarEmpty}>—</Text>}
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Card tone="subtle"><Text style={styles.noteText}><Text style={styles.noteStrong}>Model:</Text> HIST work orders are fictional planning examples. Scheduling them changes only the historical demo calendar.</Text></Card>
    </View>
  );
}

// -----------------------------------------------------------------------------
// AR / AP Dashboard
// -----------------------------------------------------------------------------

type ArInvoice = { id: string; customer: string; date: string; due: string; amount: number; outstanding: number; customerPo: string; callUp?: string; dispatch?: string; workflow?: boolean };
type ApBill = { id: string; supplier: string; date: string; due: string; amount: number; outstanding: number; purchaseOrder: string; grn: string };

const arInvoices: ArInvoice[] = [
  { id: 'INV-HIST-0182', customer: 'Demo Customer A', date: '10 Sep 2026', due: '25 Sep 2026', amount: 5_000_000, outstanding: 5_000_000, customerPo: 'CPO-HIST-0001', callUp: 'CALL-HIST-0001', dispatch: 'DSP-HIST-0045' },
  { id: 'INV-HIST-0194', customer: 'Demo Customer A', date: '29 Sep 2026', due: '29 Oct 2026', amount: 3_500_000, outstanding: 3_500_000, customerPo: 'CPO-HIST-0007', callUp: 'CALL-HIST-0007', dispatch: 'DSP-HIST-0051' },
  { id: 'INV-HIST-0197', customer: 'Demo Customer B', date: '30 Sep 2026', due: '30 Oct 2026', amount: 4_200_000, outstanding: 4_200_000, customerPo: 'CPO-HIST-0002', callUp: 'CALL-HIST-0002', dispatch: 'DSP-HIST-0054' },
  { id: 'INV-HIST-0201', customer: 'Demo Customer C', date: '05 Oct 2026', due: '04 Nov 2026', amount: 6_700_000, outstanding: 6_700_000, customerPo: 'CPO-HIST-0003', callUp: 'CALL-HIST-0003', dispatch: 'DSP-HIST-0058' },
  { id: 'INV-HIST-0205', customer: 'Demo Customer D', date: '03 Nov 2026', due: '03 Dec 2026', amount: 2_900_000, outstanding: 2_900_000, customerPo: 'CPO-HIST-0004', callUp: 'CALL-HIST-0004', dispatch: 'DSP-HIST-0062' },
  { id: 'INV-HIST-0210', customer: 'Demo Customer E', date: '01 Dec 2026', due: '28 Dec 2026', amount: 3_600_000, outstanding: 3_600_000, customerPo: 'CPO-HIST-0006', callUp: 'CALL-HIST-0006', dispatch: 'DSP-HIST-0068' },
  { id: 'INV-HIST-0175', customer: 'Demo Customer D', date: '20 Aug 2026', due: '19 Sep 2026', amount: 2_500_000, outstanding: 0, customerPo: 'CPO-HIST-0004', callUp: 'CALL-HIST-0004', dispatch: 'DSP-HIST-0033' },
  { id: 'INV-HIST-0169', customer: 'Demo Customer E', date: '25 Aug 2026', due: '24 Sep 2026', amount: 3_100_000, outstanding: 2_400_000, customerPo: 'CPO-HIST-0006', callUp: 'CALL-HIST-0006', dispatch: 'DSP-HIST-0030' },
];

const apBills: ApBill[] = [
  { id: 'BILL-HIST-0765', supplier: 'Demo Supplier A', date: '10 Sep 2026', due: '25 Sep 2026', amount: 6_000_000, outstanding: 6_000_000, purchaseOrder: 'PO-HIST-0001', grn: 'GRN-HIST-0010' },
  { id: 'BILL-HIST-0711', supplier: 'Demo Supplier B', date: '29 Sep 2026', due: '29 Oct 2026', amount: 4_500_000, outstanding: 4_500_000, purchaseOrder: 'PO-HIST-0002', grn: 'GRN-HIST-0001' },
  { id: 'BILL-HIST-0790', supplier: 'Demo Supplier C', date: '15 Oct 2026', due: '14 Nov 2026', amount: 3_400_000, outstanding: 3_400_000, purchaseOrder: 'PO-HIST-0003', grn: 'GRN-HIST-0014' },
  { id: 'BILL-HIST-0798', supplier: 'Demo Supplier D', date: '20 Nov 2026', due: '20 Dec 2026', amount: 2_500_000, outstanding: 2_500_000, purchaseOrder: 'PO-HIST-0011', grn: 'GRN-HIST-0016' },
  { id: 'BILL-HIST-0804', supplier: 'Demo Supplier E', date: '01 Dec 2026', due: '28 Dec 2026', amount: 1_850_000, outstanding: 1_850_000, purchaseOrder: 'PO-HIST-0014', grn: 'GRN-HIST-0020' },
];

type FinanceView =
  | { type: 'overview' }
  | { type: 'ar-list'; filter?: 'all' | 'overdue' }
  | { type: 'customer'; customer: string }
  | { type: 'invoice'; invoiceId: string }
  | { type: 'invoice-payments'; invoiceId: string }
  | { type: 'ap-list'; filter?: 'all' | 'overdue' }
  | { type: 'supplier'; supplier: string }
  | { type: 'bill'; billId: string }
  | { type: 'bill-payments'; billId: string }
  | { type: 'source'; sourceKind: 'Customer PO' | 'Call-up' | 'Dispatch' | 'Purchase Order' | 'GRN'; sourceId: string; context: 'ar' | 'ap'; parentId: string };

export function ArApDashboard({ state, payments, allocate, openInvoice, openDispatch, openReceipts }: {
  state: PrototypeState;
  payments: Record<string, number>;
  allocate: (id: string, amount: number, limit: number) => void;
  openInvoice: () => void;
  openDispatch: () => void;
  openReceipts: () => void;
}) {
  const { width } = useWindowDimensions();
  const mobile = width < 768;
  const [view, setView] = useState<FinanceView>({ type: 'overview' });
  const workflow = resolveWorkflowTransactions(state);
  const interactiveInvoice = workflowReceivable(workflow.invoice);
  const receivables = reportBalances<ArInvoice>(interactiveInvoice ? [...arInvoices, interactiveInvoice] : arInvoices, payments);
  const payables = reportBalances(apBills, {});
  const ar = summarizeBalances(receivables);
  const ap = summarizeBalances(payables);

  const customerTotals = Array.from(new Set(receivables.map((invoice) => invoice.customer))).map((customer) => {
    const invoices = receivables.filter((invoice) => invoice.customer === customer);
    return { customer, outstanding: invoices.reduce((sum, invoice) => sum + invoice.outstanding, 0), invoices: invoices.length };
  }).sort((a, b) => b.outstanding - a.outstanding);
  const supplierTotals = Array.from(new Set(payables.map((bill) => bill.supplier))).map((supplier) => {
    const bills = payables.filter((bill) => bill.supplier === supplier);
    return { supplier, outstanding: bills.reduce((sum, bill) => sum + bill.outstanding, 0), bills: bills.length };
  }).sort((a, b) => b.outstanding - a.outstanding);

  const financeHeader = <DashboardHeader eyebrow="AT-25 / AT-26 · FINANCIAL VISIBILITY" title="Accounts Receivable / Accounts Payable" description={`As of ${reportingAsOf}. Historical sample balances use HIST references. Workflow invoices use DEMO references.`} badge="Anonymised demo data" />;

  if (view.type === 'source') {
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[
          { label: 'AR / AP', onPress: () => setView({ type: 'overview' }) },
          { label: view.parentId, onPress: () => view.context === 'ar' ? setView({ type: 'invoice', invoiceId: view.parentId }) : setView({ type: 'bill', billId: view.parentId }) },
          { label: `${view.sourceKind} ${view.sourceId}` },
        ]} />
        {financeHeader}
        <Card>
          <SectionTitle title={`${view.sourceKind} ${view.sourceId}`} description="Reference carried by a synthetic historical entry. No source transaction is loaded." />
          <View style={styles.fieldGrid}>
            {[
              ['Record type', view.sourceKind],
              ['Reference', view.sourceId],
              ['Linked financial record', view.parentId],
              ['Context', view.context === 'ar' ? 'Customer receivable' : 'Supplier payable'],
            ].map(([label, value]) => <View key={label} style={styles.fieldBox}><Text style={styles.fieldLabel}>{label}</Text><Text style={styles.fieldValue}>{value}</Text></View>)}
          </View>
        </Card>
        <View style={styles.actionRow}><Button label={`Back to ${view.parentId}`} variant="secondary" onPress={() => view.context === 'ar' ? setView({ type: 'invoice', invoiceId: view.parentId }) : setView({ type: 'bill', billId: view.parentId })} /></View>
      </View>
    );
  }

  if (view.type === 'invoice' || view.type === 'invoice-payments') {
    const invoice = receivables.find((item) => item.id === view.invoiceId);
    if (!invoice) return null;
    const outstanding = invoice.outstanding;
    const payment = invoice.paid;
    const allocationLimit = outstanding + (payments[invoice.id] ?? 0);
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[{ label: 'AR / AP', onPress: () => setView({ type: 'overview' }) }, { label: invoice.customer, onPress: () => setView({ type: 'customer', customer: invoice.customer }) }, { label: invoice.id, onPress: () => setView({ type: 'invoice', invoiceId: invoice.id }) }, ...(view.type === 'invoice-payments' ? [{ label: 'Payments' }] : [])]} />
        {financeHeader}
        <Card>
          <SectionTitle title={`Invoice ${invoice.id}`} description={invoice.workflow ? 'Invoice and dispatch from the interactive workflow.' : 'Synthetic historical invoice and its fixture references.'} action={<StatusBadge status={invoice.status} />} />
          <View style={styles.fieldGrid}>
            {[['Customer', invoice.customer], ['Invoice date', invoice.date], ['Due date', invoice.due], ['Amount', formatCurrency(invoice.amount)], ['Paid to date', formatCurrency(payment)], ['Outstanding', formatCurrency(outstanding)], ['Customer PO', invoice.customerPo], ['Call-up', invoice.callUp ?? 'No call-up recorded'], ['Dispatch', invoice.workflow ? `${workflow.dispatch.status} · ${formatNumber(workflow.dispatch.dispatchedQuantity)} dispatched` : invoice.dispatch ?? 'No reference']].map(([label, value]) => <View key={label} style={styles.fieldBox}><Text style={styles.fieldLabel}>{label}</Text><Text style={styles.fieldValue}>{value}</Text></View>)}
          </View>
          <View style={styles.lineageWrap}>
            {invoice.workflow ? <>
              <LinkText label="Open workflow invoice" onPress={openInvoice} />
              <LinkText label="Open workflow dispatch" onPress={openDispatch} />
              {workflow.dispatch.waybill ? <Text style={styles.mutedText}>Waybill: {workflow.dispatch.waybill}</Text> : null}
            </> : <>
              <LinkText label={invoice.customerPo} onPress={() => setView({ type: 'source', sourceKind: 'Customer PO', sourceId: invoice.customerPo, context: 'ar', parentId: invoice.id })} />
              {invoice.callUp ? <LinkText label={invoice.callUp} onPress={() => setView({ type: 'source', sourceKind: 'Call-up', sourceId: invoice.callUp!, context: 'ar', parentId: invoice.id })} /> : null}
              {invoice.dispatch ? <LinkText label={invoice.dispatch} onPress={() => setView({ type: 'source', sourceKind: 'Dispatch', sourceId: invoice.dispatch!, context: 'ar', parentId: invoice.id })} /> : null}
            </>}
          </View>
        </Card>
        {view.type === 'invoice-payments' ? (
          <Card>
            <SectionTitle title="Payments / allocations" description="Prototype allocation updates the dashboard outstanding immediately." />
            <View style={styles.metricRow}><MetricTile label="Invoice" value={formatCurrency(invoice.amount)} /><MetricTile label="Paid to date" value={formatCurrency(payment)} tone="success" /><MetricTile label="Outstanding" value={formatCurrency(outstanding)} tone={outstanding ? 'danger' : 'success'} /></View>
            <View style={styles.actionRow}>
              <Button label="Allocate ₹5,00,000" disabled={outstanding === 0} onPress={() => allocate(invoice.id, 500_000, allocationLimit)} />
              <Button label="Clear outstanding" variant="secondary" disabled={outstanding === 0} onPress={() => allocate(invoice.id, outstanding, allocationLimit)} />
            </View>
          </Card>
        ) : <View style={styles.actionRow}><Button label="View payments / allocate" onPress={() => setView({ type: 'invoice-payments', invoiceId: invoice.id })} /></View>}
      </View>
    );
  }

  if (view.type === 'bill' || view.type === 'bill-payments') {
    const bill = payables.find((item) => item.id === view.billId);
    if (!bill) return null;
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[{ label: 'AR / AP', onPress: () => setView({ type: 'overview' }) }, { label: bill.supplier, onPress: () => setView({ type: 'supplier', supplier: bill.supplier }) }, { label: bill.id, onPress: () => setView({ type: 'bill', billId: bill.id }) }, ...(view.type === 'bill-payments' ? [{ label: 'Payments' }] : [])]} />
        {financeHeader}
        <Card>
          <SectionTitle title={`Supplier Bill ${bill.id}`} description="Synthetic historical bill and its fixture references." action={<StatusBadge status={bill.status} />} />
          <View style={styles.fieldGrid}>
            {[['Supplier', bill.supplier], ['Bill date', bill.date], ['Due date', bill.due], ['Bill amount', formatCurrency(bill.amount)], ['Outstanding', formatCurrency(bill.outstanding)], ['Purchase Order', bill.purchaseOrder], ['GRN', bill.grn], ['Age bucket', bill.age]].map(([label, value]) => <View key={label} style={styles.fieldBox}><Text style={styles.fieldLabel}>{label}</Text><Text style={styles.fieldValue}>{value}</Text></View>)}
          </View>
          <View style={styles.lineageWrap}><Text style={styles.mutedText}>Lineage:</Text><LinkText label={bill.purchaseOrder} onPress={() => setView({ type: 'source', sourceKind: 'Purchase Order', sourceId: bill.purchaseOrder, context: 'ap', parentId: bill.id })} /><Text style={styles.lineageArrow}>→</Text><LinkText label={bill.grn} onPress={() => setView({ type: 'source', sourceKind: 'GRN', sourceId: bill.grn, context: 'ap', parentId: bill.id })} /><Text style={styles.lineageArrow}>→</Text><LinkText label={bill.id} onPress={() => setView({ type: 'bill', billId: bill.id })} /><Text style={styles.lineageArrow}>→</Text><LinkText label="Supplier payment" onPress={() => setView({ type: 'bill-payments', billId: bill.id })} /></View>
        </Card>
        {view.type === 'bill-payments' ? <Card><SectionTitle title="Supplier payments" description="Payment execution is represented as a separate accounting action in this prototype." /><Text style={styles.emptyText}>No demo supplier payment has been posted against this bill.</Text></Card> : <View style={styles.actionRow}><Button label="View supplier payments" onPress={() => setView({ type: 'bill-payments', billId: bill.id })} /></View>}
      </View>
    );
  }

  if (view.type === 'customer' || view.type === 'ar-list') {
    const invoices = view.type === 'customer'
      ? receivables.filter((invoice) => invoice.customer === view.customer)
      : view.filter === 'overdue' ? ar.overdue : receivables;
    const title = view.type === 'customer' ? view.customer : view.filter === 'overdue' ? 'Overdue Receivables' : 'Accounts Receivable';
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[{ label: 'AR / AP', onPress: () => setView({ type: 'overview' }) }, { label: title }]} />
        {financeHeader}
        <Card>
          <SectionTitle title={title} description="Select an invoice to continue to invoice, dispatch and payment detail." />
          <ScrollView horizontal showsHorizontalScrollIndicator={mobile}><View style={styles.tableWide}><DataTable headers={['Invoice', 'Customer', 'Invoice Date', 'Due Date', 'Amount', 'Outstanding', 'Age', 'Status']} widths={[1,1.55,0.9,0.9,1,1,0.7,0.8]} rows={invoices.map((invoice) => [<LinkText label={invoice.id} onPress={() => setView({ type: 'invoice', invoiceId: invoice.id })} />, <LinkText label={invoice.customer} onPress={() => setView({ type: 'customer', customer: invoice.customer })} />, invoice.date, invoice.due, formatCurrency(invoice.amount), formatCurrency(invoice.outstanding), invoice.age, <StatusBadge status={invoice.status} />])} /></View></ScrollView>
        </Card>
      </View>
    );
  }

  if (view.type === 'supplier' || view.type === 'ap-list') {
    const bills = view.type === 'supplier'
      ? payables.filter((bill) => bill.supplier === view.supplier)
      : view.filter === 'overdue' ? ap.overdue : payables;
    const title = view.type === 'supplier' ? view.supplier : view.filter === 'overdue' ? 'Overdue Payables' : 'Accounts Payable';
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[{ label: 'AR / AP', onPress: () => setView({ type: 'overview' }) }, { label: title }]} />
        {financeHeader}
        <Card>
          <SectionTitle title={title} description="Select a bill to continue to supplier, PO, GRN and payment context." />
          <ScrollView horizontal showsHorizontalScrollIndicator={mobile}><View style={styles.tableWide}><DataTable headers={['Bill', 'Supplier', 'Bill Date', 'Due Date', 'Amount', 'Outstanding', 'Age', 'Status']} widths={[1,1.55,0.9,0.9,1,1,0.7,0.8]} rows={bills.map((bill) => [<LinkText label={bill.id} onPress={() => setView({ type: 'bill', billId: bill.id })} />, <LinkText label={bill.supplier} onPress={() => setView({ type: 'supplier', supplier: bill.supplier })} />, bill.date, bill.due, formatCurrency(bill.amount), formatCurrency(bill.outstanding), bill.age, <StatusBadge status={bill.status} />])} /></View></ScrollView>
        </Card>
      </View>
    );
  }

  return (
    <View style={styles.dashboardRoot}>
      {financeHeader}
      <View style={styles.metricRow}>
        <MetricTile label="Total Accounts Receivable" value={formatCurrency(ar.total)} detail={`${receivables.filter((invoice) => invoice.outstanding > 0).length} open invoices`} onPress={() => setView({ type: 'ar-list', filter: 'all' })} />
        <MetricTile label="Overdue Receivables" value={formatCurrency(ar.overdueTotal)} detail="Requires collection action" tone="danger" onPress={() => setView({ type: 'ar-list', filter: 'overdue' })} />
        <MetricTile label="Total Accounts Payable" value={formatCurrency(ap.total)} detail={`${payables.filter((bill) => bill.outstanding > 0).length} open bills`} tone="purple" onPress={() => setView({ type: 'ap-list', filter: 'all' })} />
        <MetricTile label="Overdue Payables" value={formatCurrency(ap.overdueTotal)} detail="Supplier obligations past due" tone="warning" onPress={() => setView({ type: 'ap-list', filter: 'overdue' })} />
      </View>
      <View style={[styles.twoColumns, mobile && styles.twoColumnsMobile]}>
        <Card style={styles.flexCard}><SectionTitle title="AR ageing" description="Outstanding customer invoices by ageing bucket." /><SimpleBars values={ar.ageing} labels={[...ageingBuckets]} format={(value) => `${Math.round(value/100_000)}L`} /></Card>
        <Card style={styles.flexCard}><SectionTitle title="AP ageing" description="Outstanding supplier bills by ageing bucket." /><SimpleBars values={ap.ageing} labels={[...ageingBuckets]} format={(value) => `${Math.round(value/100_000)}L`} /></Card>
      </View>
      <View style={[styles.twoColumns, mobile && styles.twoColumnsMobile]}>
        <Card style={styles.flexCard}><SectionTitle title="Customers by outstanding" description="Click a customer to drill into invoice-level receivables." /><DataTable headers={['Customer','Outstanding','Invoices']} widths={[1.8,1,0.6]} rows={customerTotals.map((row) => [<LinkText label={row.customer} onPress={() => setView({ type: 'customer', customer: row.customer })} />, formatCurrency(row.outstanding), String(row.invoices)])} /></Card>
        <Card style={styles.flexCard}><SectionTitle title="Suppliers by outstanding" description="Click a supplier to drill into bill-level payables." /><DataTable headers={['Supplier','Outstanding','Bills']} widths={[1.8,1,0.6]} rows={supplierTotals.map((row) => [<LinkText label={row.supplier} onPress={() => setView({ type: 'supplier', supplier: row.supplier })} />, formatCurrency(row.outstanding), String(row.bills)])} /></Card>
      </View>
      <Card>
        <SectionTitle title="Interactive workflow receipts" description="Posted receipts and their purchase orders. The workflow does not create payable balances." action={<Button compact variant="secondary" label="Open receipts" onPress={openReceipts} />} />
        {workflow.receiptSources.map(({ receipt, purchaseOrder }) => (
          <Text key={receipt.id} style={styles.mutedText}>{receipt.id} · {receipt.status} · {receipt.vendor} · {purchaseOrder ? `${purchaseOrder.id} (${purchaseOrder.status})` : 'Purchase order unavailable'}</Text>
        ))}
      </Card>
    </View>
  );
}

// -----------------------------------------------------------------------------
// Average Cost per Barrel Dashboard
// -----------------------------------------------------------------------------

type CostView =
  | { type: 'overview' }
  | { type: 'family'; family: CostFamily }
  | { type: 'breakdown'; kind: 'material' | 'overhead'; family?: CostFamily; category?: string }
  | { type: 'trend' };

const costData = {
  'Open Top': {
    units: 24_580,
    materialBreakdown: [
      ['CRCA Sheet', 14_256_277], ['Paint & Coating', 2_631_928], ['Lids & Fittings', 1_973_946], ['Packing Materials', 1_315_964], ['Consumables', 877_309], ['Other Materials', 877_310],
    ] as Array<[string, number]>,
    overheadBreakdown: [
      ['Direct Labour', 2_987_797], ['Power & Utilities', 2_434_502], ['Machine Running', 1_659_887], ['Maintenance', 1_438_569], ['Factory Overheads', 1_327_910], ['Scrap Impact', 1_217_251],
    ] as Array<[string, number]>,
  },
  'Closed Mouth': {
    units: 23_670,
    materialBreakdown: [
      ['CRCA Sheet', 14_380_945], ['Paint & Coating', 4_553_966], ['Bungs & Flanges', 1_917_459], ['Packing Materials', 1_198_412], ['Consumables', 958_730], ['Other Materials', 958_730],
    ] as Array<[string, number]>,
    overheadBreakdown: [
      ['Direct Labour', 3_036_956], ['Power & Utilities', 2_474_556], ['Machine Running', 1_687_198], ['Maintenance', 1_462_238], ['Factory Overheads', 1_349_758], ['Scrap Impact', 1_237_278],
    ] as Array<[string, number]>,
  },
};

const trendPeriods = ['Jul 2026','Aug 2026','Sep 2026','Oct 2026','Nov 2026','Dec 2026'];
const openTrend = [1268, 1295, 1318, 1230, 1341, 1342.5] as const;
const closedTrend = [1412, 1439, 1452, 1469, 1441, 1487.8] as const;

export function BarrelCostingDashboard({ materialAdjustments, adjustMaterial }: {
  materialAdjustments: Record<CostFamily, number>;
  adjustMaterial: (family: CostFamily, amount: number | null) => void;
}) {
  const { width } = useWindowDimensions();
  const mobile = width < 768;
  const [view, setView] = useState<CostView>({ type: 'overview' });
  const metrics = {
    'Open Top': calculateFamilyCost(costData['Open Top'], materialAdjustments['Open Top'], openTrend),
    'Closed Mouth': calculateFamilyCost(costData['Closed Mouth'], materialAdjustments['Closed Mouth'], closedTrend),
  };
  const openMetrics = metrics['Open Top'];
  const closedMetrics = metrics['Closed Mouth'];
  const totalUnits = openMetrics.units + closedMetrics.units;
  const totalMaterial = openMetrics.materialTotal + closedMetrics.materialTotal;
  const totalOverhead = openMetrics.overheadTotal + closedMetrics.overheadTotal;
  const effectiveOpenTrend = openMetrics.trend;
  const effectiveClosedTrend = closedMetrics.trend;

  const costHeader = <DashboardHeader eyebrow="AT-27 · MANAGEMENT COSTING" title="Average Cost per Barrel" description="December 2026 synthetic costing scenario for Open Top and Closed Mouth barrels." badge="Prototype costing model" />;

  if (view.type === 'family') {
    const data = metrics[view.family];
    const materialTotal = data.materialTotal;
    const overheadTotal = data.overheadTotal;
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[{ label: 'Average Cost per Barrel', onPress: () => setView({ type: 'overview' }) }, { label: view.family }]} />
        {costHeader}
        <View style={styles.metricRow}><MetricTile label={`${view.family} Avg Cost / Barrel`} value={formatCost(data.average)} detail={`Previous period ${formatCost(data.previous)}`} /><MetricTile label="Material / Barrel" value={formatCost(data.material)} onPress={() => setView({ type: 'breakdown', kind: 'material', family: view.family })} /><MetricTile label="Processing / Barrel" value={formatCost(data.overhead)} tone="purple" onPress={() => setView({ type: 'breakdown', kind: 'overhead', family: view.family })} /><MetricTile label="Production Units" value={formatNumber(data.units)} tone="success" /></View>
        <Card tone="subtle"><SectionTitle title="Controlled current-input test" description="AT-27 requires the displayed average to respond to a current operational input rather than a hard-coded number." action={<View style={styles.inlineButtons}><Button compact label="Add ₹50,000 material input" onPress={() => adjustMaterial(view.family, 50_000)} /><Button compact variant="secondary" label="Reset input" disabled={materialAdjustments[view.family] === 0} onPress={() => adjustMaterial(view.family, null)} /></View>} /><Text style={styles.noteText}>Current controlled adjustment: <Text style={styles.noteStrong}>{formatCurrency(materialAdjustments[view.family])}</Text>. The material-per-barrel and average-cost figures above recalculate immediately.</Text></Card>
        <View style={[styles.twoColumns, mobile && styles.twoColumnsMobile]}>
          <Card style={styles.flexCard}><SectionTitle title="Material cost breakdown" description="Explore the synthetic material inputs and unit-cost allocation." /><DataTable headers={['Material / Input','Amount','Cost / Barrel','% of Material']} widths={[1.6,1,1,0.8]} rows={data.materialBreakdown.map(([category, amount]) => [<LinkText label={category} onPress={() => setView({ type: 'breakdown', kind: 'material', family: view.family, category })} />, formatCurrency(amount), formatCost(amount/data.units), `${Math.round((amount/materialTotal)*100)}%`])} /></Card>
          <Card style={styles.flexCard}><SectionTitle title="Processing overhead breakdown" description="Explore the synthetic overhead inputs and unit-cost allocation." /><DataTable headers={['Overhead','Amount','Cost / Barrel','% of OH']} widths={[1.6,1,1,0.8]} rows={data.overheadBreakdown.map(([category, amount]) => [<LinkText label={category} onPress={() => setView({ type: 'breakdown', kind: 'overhead', family: view.family, category })} />, formatCurrency(amount), formatCost(amount/data.units), `${Math.round((amount/overheadTotal)*100)}%`])} /></Card>
        </View>
      </View>
    );
  }

  if (view.type === 'breakdown') {
    const { kind, family, category } = view;
    const title = kind === 'material' ? 'Material Cost' : 'Processing Overhead';
    const { categories, units, total } = costScope(metrics, kind, family);
    const rows = [...categories.entries()].sort((a, b) => b[1] - a[1]);
    const amount = category ? categories.get(category) : undefined;
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[
          { label: 'Average Cost per Barrel', onPress: () => setView({ type: 'overview' }) },
          ...(family ? [{ label: family, onPress: () => setView({ type: 'family', family }) }] : []),
          { label: title, onPress: category ? () => setView({ type: 'breakdown', kind, family }) : undefined },
          ...(category ? [{ label: category }] : []),
        ]} />
        {costHeader}
        <Card>
          <SectionTitle title={category ?? title} description={`${family ?? 'Both families'} · December 2026`} />
          {amount !== undefined ? <>
            <Text style={styles.noteText}>The synthetic category total is allocated evenly over the {formatNumber(units)} barrels in this scope. The displayed rate is rounded to two decimals. The extended amount uses the unrounded rate.</Text>
            <DataTable headers={['Barrels', 'Allocated / Barrel', 'Extended Amount']} widths={[1, 1.3, 1.3]}
              rows={[[formatNumber(units), formatCost(amount / units), formatCurrency(amount)]]} />
          </> : <DataTable headers={['Category', 'Amount', 'Cost / Barrel', '% of Total']} widths={[1.7, 1, 1, 0.8]}
            rows={rows.map(([name, value]) => [
              <LinkText label={name} onPress={() => setView({ type: 'breakdown', kind, family, category: name })} />,
              formatCurrency(value), formatCost(value / units), `${Math.round((value / total) * 100)}%`,
            ])} />}
        </Card>
      </View>
    );
  }

  if (view.type === 'trend') {
    return (
      <View style={styles.dashboardRoot}>
        <Breadcrumbs items={[{ label: 'Average Cost per Barrel', onPress: () => setView({ type: 'overview' }) }, { label: 'Trend / Period Comparison' }]} />
        {costHeader}
        <Card><SectionTitle title="Trend / Period Comparison" description="Period movement stays explainable against material, overhead and production-unit changes." /><View style={[styles.twoColumns, mobile && styles.twoColumnsMobile]}><View style={styles.flexCard}><Text style={styles.chartTitle}>Open Top</Text><SimpleBars values={effectiveOpenTrend} labels={trendPeriods} format={(value) => `₹${Math.round(value)}`} /></View><View style={styles.flexCard}><Text style={styles.chartTitle}>Closed Mouth</Text><SimpleBars values={effectiveClosedTrend} labels={trendPeriods} format={(value) => `₹${Math.round(value)}`} /></View></View><DataTable headers={['Period','Open Top','Closed Mouth','OT Change','CM Change']} widths={[1,1,1,0.8,0.8]} rows={trendPeriods.map((period,index) => [period, formatCost(effectiveOpenTrend[index]), formatCost(effectiveClosedTrend[index]), index ? `${(((effectiveOpenTrend[index]-effectiveOpenTrend[index-1])/effectiveOpenTrend[index-1])*100).toFixed(1)}%` : '—', index ? `${(((effectiveClosedTrend[index]-effectiveClosedTrend[index-1])/effectiveClosedTrend[index-1])*100).toFixed(1)}%` : '—'])} /></Card>
      </View>
    );
  }

  return (
    <View style={styles.dashboardRoot}>
      {costHeader}
      <View style={styles.metricRow}>
        <MetricTile label="Open Top Avg Cost / Barrel" value={formatCost(openMetrics.average)} detail={`vs previous ${formatCost(openMetrics.previous)}`} onPress={() => setView({ type: 'family', family: 'Open Top' })} />
        <MetricTile label="Closed Mouth Avg Cost / Barrel" value={formatCost(closedMetrics.average)} detail={`vs previous ${formatCost(closedMetrics.previous)}`} tone="success" onPress={() => setView({ type: 'family', family: 'Closed Mouth' })} />
        <MetricTile label="Production Units" value={formatNumber(totalUnits)} detail="Current period" tone="warning" />
        <MetricTile label="Material Cost" value={formatCurrency(totalMaterial)} detail={`${formatCost(totalMaterial/totalUnits)} / barrel`} tone="danger" onPress={() => setView({ type: 'breakdown', kind: 'material' })} />
        <MetricTile label="Processing Overhead" value={formatCurrency(totalOverhead)} detail={`${formatCost(totalOverhead/totalUnits)} / barrel`} tone="purple" onPress={() => setView({ type: 'breakdown', kind: 'overhead' })} />
      </View>
      <View style={[styles.twoColumns, mobile && styles.twoColumnsMobile]}>
        <Card style={styles.flexCard}><SectionTitle title="Average cost by product family" description="Current versus prior-period cost per barrel." /><DataTable headers={['Product Family','Current','Previous','Change']} widths={[1.4,1,1,0.8]} rows={(Object.keys(costData) as CostFamily[]).map((family) => { const data=metrics[family]; return [<LinkText label={family} onPress={() => setView({ type: 'family', family })} />, formatCost(data.average), formatCost(data.previous), `${(((data.average-data.previous)/data.previous)*100).toFixed(1)}%`]; })} /></Card>
        <Card style={styles.flexCard}><SectionTitle title="Six-period unit-cost trend" description="Click through to period comparison and variance detail." action={<Button compact variant="secondary" label="View trend" onPress={() => setView({ type: 'trend' })} />} /><SimpleBars values={effectiveOpenTrend} labels={trendPeriods} format={(value) => `₹${Math.round(value)}`} /></Card>
      </View>
      <Card tone="subtle"><Text style={styles.noteText}><Text style={styles.noteStrong}>Formula:</Text> Average Cost / Barrel = (Material Cost + Processing Overhead) / Production Units. Category totals are synthetic inputs. Unit costs allocate those totals across production units for the selected scope.</Text></Card>
    </View>
  );
}

const styles = StyleSheet.create({
  dashboardRoot: { width: '100%', gap: 16 },
  dashboardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 18 },
  dashboardHeaderMobile: { flexDirection: 'column' },
  dashboardHeaderCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: colors.blue, fontSize: 10, fontWeight: '900', letterSpacing: 1.1, marginBottom: 6 },
  dashboardTitle: { color: colors.ink, fontSize: 30, lineHeight: 36, fontWeight: '900' },
  dashboardTitleMobile: { fontSize: 24, lineHeight: 30 },
  dashboardDescription: { color: colors.muted, fontSize: 13, lineHeight: 20, maxWidth: 900, marginTop: 5 },
  breadcrumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, alignItems: 'center' },
  breadcrumbItem: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  breadcrumbArrow: { color: colors.subtle, fontSize: 13 },
  crumb: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  crumbLink: { color: colors.blue, fontSize: 12, fontWeight: '700' },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metricPressable: { flex: 1, minWidth: 190 },
  metricTile: { flex: 1, minWidth: 190, minHeight: 126 },
  metricSuccess: { backgroundColor: '#F4FBF6', borderColor: '#C7E8D2' },
  metricWarning: { backgroundColor: '#FFFAF1', borderColor: '#F1D6A2' },
  metricDanger: { backgroundColor: '#FFF6F6', borderColor: '#F3C8C8' },
  metricPurple: { backgroundColor: '#F8F5FF', borderColor: '#DCCFF8' },
  metricTileLabel: { color: colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '800', textTransform: 'uppercase' },
  metricTileValue: { color: colors.ink, fontSize: 23, lineHeight: 29, fontWeight: '900', marginTop: 8 },
  metricTileDetail: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  metricTileLink: { color: colors.blue, fontSize: 11, fontWeight: '800', marginTop: 8 },
  twoColumns: { flexDirection: 'row', gap: 16, alignItems: 'stretch' },
  twoColumnsMobile: { flexDirection: 'column' },
  flexCard: { flex: 1, minWidth: 0 },
  linkText: { color: colors.blue, fontSize: 12, lineHeight: 17, fontWeight: '800', textDecorationLine: 'underline' },
  mutedText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  emptyText: { color: colors.muted, fontSize: 13, lineHeight: 20, paddingVertical: 14 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' },
  inlineButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tableWide: { minWidth: 1040, width: '100%' },
  fieldGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fieldBox: { minWidth: 180, flexBasis: '23%', flexGrow: 1, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: 12 },
  fieldLabel: { color: colors.muted, fontSize: 10, fontWeight: '800', textTransform: 'uppercase', marginBottom: 4 },
  fieldValue: { color: colors.ink, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  lineageWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  lineageArrow: { color: colors.subtle, fontSize: 16, fontWeight: '800' },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 },
  calendarHeaderMobile: { flexWrap: 'wrap' },
  calendarTitleWrap: { alignItems: 'center', flex: 1 },
  calendarTitle: { color: colors.ink, fontSize: 20, fontWeight: '900' },
  weekHeader: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt },
  weekHeaderText: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '800', paddingVertical: 8 },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', borderLeftWidth: 1, borderColor: colors.border },
  calendarCell: { width: `${100/7}%`, minHeight: 105, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.border, padding: 9, backgroundColor: colors.surface, position: 'relative' },
  calendarCellMobile: { paddingHorizontal: 2 },
  calendarQtyMobile: { fontSize: 10 },
  calendarCellOutside: { backgroundColor: '#FAFBFC' },
  calendarCellPressed: { backgroundColor: colors.blueSoft },
  calendarDay: { color: colors.ink, fontSize: 12, fontWeight: '900' },
  calendarDayOutside: { color: colors.subtle },
  calendarQty: { color: colors.blue, fontSize: 14, fontWeight: '900', marginTop: 12 },
  calendarMeta: { color: colors.muted, fontSize: 9, lineHeight: 13, marginTop: 3 },
  calendarEmpty: { color: colors.subtle, fontSize: 12, marginTop: 15 },
  statusDot: { position: 'absolute', right: 8, top: 8, width: 8, height: 8, borderRadius: 999 },
  statusDotBlue: { backgroundColor: colors.blue },
  statusDotAmber: { backgroundColor: colors.amber },
  statusDotGreen: { backgroundColor: colors.green },
  noteText: { color: colors.muted, fontSize: 12, lineHeight: 19 },
  noteStrong: { color: colors.ink, fontWeight: '900' },
  barChart: { minHeight: 210, flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 14 },
  barColumn: { flex: 1, alignItems: 'center', minWidth: 0 },
  barValue: { color: colors.muted, fontSize: 9, fontWeight: '700', marginBottom: 6, textAlign: 'center' },
  barTrack: { width: '72%', maxWidth: 42, height: 140, backgroundColor: colors.blueSoft, borderRadius: 7, overflow: 'hidden', justifyContent: 'flex-end' },
  barFill: { width: '100%', backgroundColor: colors.blue, borderRadius: 7 },
  barLabel: { color: colors.muted, fontSize: 9, lineHeight: 12, textAlign: 'center', marginTop: 6 },
  chartTitle: { color: colors.ink, fontSize: 14, fontWeight: '800', marginBottom: 4 },
});
