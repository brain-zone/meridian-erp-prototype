import { useState } from 'react';
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Alert, Badge, Button, Card } from './components';
import {
  DispatchScreen,
  InvoiceScreen,
  ProductionScreen,
  ReplenishmentScreen,
  SalesOrderScreen,
} from './screens';
import {
  CoilInventoryScreen,
  DecoilingHandoffScreen,
  InwardGrnScreen,
  type GrnPostPayload,
} from './rawMaterialScreens';
import { materializeCoils, nextGrnId, validateGrnDraft } from './grnLogic';
import {
  ArApDashboard,
  BarrelCostingDashboard,
  OperationsCalendarDashboard,
  initialOpsOrders,
  type DashboardScreen,
} from './dashboards';
import { demoInvoiceDate, type CostFamily } from './dashboardLogic';
import {
  initialState,
  materialShortfall,
  orderFixture,
  workflowSteps,
  type PrototypeState,
  type ReplenishmentPath,
  type WorkflowStep,
} from './model';
import { colors, radius, shadow } from './theme';
import {
  confirmDispatchState,
  processCoilState,
  setDraftInvoiceQuantity,
} from './workflowLogic';

const futureModules = [
  'CRCA Sheet Inventory',
  'Purchase Indents',
  'Contracts & Call-ups',
  'Yield & Reconciliation',
];

type RawMaterialScreen = 'grn' | 'coil-inventory' | 'decoiling';

const rawMaterialScreens: Array<{ id: RawMaterialScreen; label: string; number: string }> = [
  { id: 'grn', label: 'GRN & Receipts', number: 'R1' },
  { id: 'coil-inventory', label: 'CR Coil Inventory', number: 'R2' },
  { id: 'decoiling', label: 'Decoiling', number: 'R3' },
];

const rawMaterialTabs: Array<{ id: RawMaterialScreen | 'crca-sheet-inventory'; label: string }> = [
  ...rawMaterialScreens.map(({ id, label }) => ({ id, label })),
  { id: 'crca-sheet-inventory', label: 'CRCA Sheet Inventory' },
];

const dashboardScreens: Array<{ id: DashboardScreen; label: string; number: string }> = [
  { id: 'operations-calendar', label: 'Operations Calendar', number: 'D1' },
  { id: 'ar-ap', label: 'AR / AP', number: 'D2' },
  { id: 'barrel-costing', label: 'Cost per Barrel', number: 'D3' },
];

const screenMeta: Record<WorkflowStep, { title: string; number: string }> = {
  sales: { title: 'Sales Order', number: '01' },
  replenishment: { title: 'Material Replenishment', number: '02' },
  production: { title: 'Production Floor', number: '03' },
  invoice: { title: 'Invoice', number: '04' },
  dispatch: { title: 'Dispatch', number: '05' },
};

function freshDashboardState() {
  return {
    orders: initialOpsOrders,
    payments: {} as Record<string, number>,
    materialAdjustments: { 'Open Top': 0, 'Closed Mouth': 0 },
  };
}

function freshState(): PrototypeState {
  return {
    ...initialState,
    completedSteps: [],
    sheetInventory: {
      ...initialState.sheetInventory,
      sourceCoilIds: [...initialState.sheetInventory.sourceCoilIds],
    },
    production: { ...initialState.production },
    invoice: { ...initialState.invoice },
    dispatch: { ...initialState.dispatch },
    purchaseOrders: initialState.purchaseOrders.map((po) => ({
      ...po,
      specification: { ...po.specification },
    })),
    grns: initialState.grns.map((grn) => ({ ...grn, coilIds: [...grn.coilIds] })),
    coils: initialState.coils.map((coil) => ({ ...coil })),
    selectedCoilForDecoiling: undefined,
    purchaseRequirementCoilIds: [],
    timeline: initialState.timeline.map((event) => ({ ...event })),
  };
}

function addCompleted(steps: WorkflowStep[], step: WorkflowStep) {
  return steps.includes(step) ? steps : [...steps, step];
}

function addTimeline(state: PrototypeState, event: PrototypeState['timeline'][number]) {
  return state.timeline.some((item) => item.id === event.id) ? state.timeline : [...state.timeline, event];
}

export function PrototypeApp() {
  const { width } = useWindowDimensions();
  const desktop = width >= 1024;
  const mobile = width < 768;
  const tablet = !desktop && !mobile;
  const compact = !desktop;
  const [state, setState] = useState<PrototypeState>(() => freshState());
  const [dashboard, setDashboard] = useState(freshDashboardState);
  const [futureModule, setFutureModule] = useState<string | null>(null);
  const [rawMaterialScreen, setRawMaterialScreen] = useState<RawMaterialScreen | null>(null);
  const [dashboardScreen, setDashboardScreen] = useState<DashboardScreen | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prototypeScopeOpen, setPrototypeScopeOpen] = useState(false);
  const activeRawMaterial = rawMaterialScreens.find((item) => item.id === rawMaterialScreen);
  const activeDashboard = dashboardScreens.find((item) => item.id === dashboardScreen);
  const workflowIndex = workflowSteps.findIndex((step) => step.id === state.currentStep);
  const rawMaterialIndex = rawMaterialScreen ? rawMaterialScreens.findIndex((item) => item.id === rawMaterialScreen) : -1;

  const navigate = (step: WorkflowStep) => {
    setMobileMenuOpen(false);
    setRawMaterialScreen(null);
    setDashboardScreen(null);
    setState((current) => {
      let completed = current.completedSteps;
      if (current.currentStep === 'sales' && step === 'replenishment') completed = addCompleted(completed, 'sales');
      if (current.currentStep === 'replenishment' && step === 'production' && current.requirementStatus === 'fulfilled') completed = addCompleted(completed, 'replenishment');
      if (current.currentStep === 'production' && step === 'invoice' && current.production.status === 'completed') completed = addCompleted(completed, 'production');
      if (current.currentStep === 'invoice' && step === 'dispatch' && current.invoice.status === 'ready') completed = addCompleted(completed, 'invoice');
      return { ...current, currentStep: step, completedSteps: completed };
    });
  };

  const navigateRawMaterial = (screen: RawMaterialScreen) => {
    setMobileMenuOpen(false);
    setDashboardScreen(null);
    setRawMaterialScreen(screen);
  };

  const navigateDashboard = (screen: DashboardScreen) => {
    setMobileMenuOpen(false);
    setRawMaterialScreen(null);
    setDashboardScreen(screen);
  };

  const navigateRawTab = (id: RawMaterialScreen | 'crca-sheet-inventory') => {
    if (id === 'crca-sheet-inventory') {
      setMobileMenuOpen(false);
      setFutureModule('CRCA Sheet Inventory');
      return;
    }
    navigateRawMaterial(id);
  };

  const postGrn = ({ draft, po }: GrnPostPayload) => {
    const currentPo = state.purchaseOrders.find((purchaseOrder) => purchaseOrder.id === po.id);
    const validation = validateGrnDraft(draft, currentPo, state.coils.map((coil) => coil.id));
    if (!validation.valid || !currentPo) return null;

    const grnId = nextGrnId(state.grns);
    const registeredCoils = materializeCoils(grnId, currentPo, draft.coils);
    const nextReceived = currentPo.receivedQuantity + validation.receiptQuantity;
    // Demo assumption: PO completion allows a 0.001 MT rounding tolerance.
    const nextStatus = nextReceived >= currentPo.orderedQuantity - 0.001 ? 'RECEIVED' : 'PARTIALLY RECEIVED';

    setState((current) => ({
      ...current,
      purchaseOrders: current.purchaseOrders.map((purchaseOrder) => purchaseOrder.id === currentPo.id ? {
        ...purchaseOrder,
        receivedQuantity: nextReceived,
        status: nextStatus,
      } : purchaseOrder),
      grns: [
        ...current.grns,
        {
          id: grnId,
          purchaseOrderId: currentPo.id,
          vendor: currentPo.vendor,
          deliveryChallan: draft.deliveryChallan.trim(),
          supplierInvoice: draft.supplierInvoice.trim(),
          vehicleNumber: draft.vehicleNumber.trim().toUpperCase(),
          receiptDate: draft.receiptDate.trim(),
          receiptQuantity: validation.receiptQuantity,
          coilIds: registeredCoils.map((coil) => coil.id),
          status: 'POSTED',
        },
      ],
      coils: [...current.coils, ...registeredCoils],
      purchaseRequirementCoilIds:
        current.replenishmentPath === 'purchase-coil' && current.requirementStatus === 'raised'
          ? [...current.purchaseRequirementCoilIds, ...registeredCoils.map((coil) => coil.id)]
          : current.purchaseRequirementCoilIds,
      timeline: addTimeline(current, {
        id: `grn-${grnId}`,
        title: `${grnId} posted`,
        detail: `${validation.receiptQuantity.toFixed(3)} MT · ${registeredCoils.length} physical coils registered`,
        tone: 'success',
      }),
    }));

    return grnId;
  };

  const startCoilDecoiling = (coilId: string) => {
    const coil = state.coils.find((item) => item.id === coilId);
    const eligibleForPurchasePath = state.replenishmentPath !== 'purchase-coil'
      || state.purchaseRequirementCoilIds.includes(coilId);
    if (!coil || coil.status !== 'AVAILABLE' || !eligibleForPurchasePath) return;
    setState((current) => ({ ...current, selectedCoilForDecoiling: coilId }));
    setRawMaterialScreen('decoiling');
  };

  const processSelectedCoil = () => {
    setState((current) => current.selectedCoilForDecoiling
      ? processCoilState(current, current.selectedCoilForDecoiling)
      : current);
  };

  const selectPath = (path: ReplenishmentPath) => {
    setState((current) => ({
      ...current,
      replenishmentPath: path,
      requirementStatus: path === 'existing-coil' ? 'not-created' : current.requirementStatus,
    }));
  };

  const raiseRequirement = () => {
    setState((current) => ({
      ...current,
      requirementStatus: 'raised',
      timeline: addTimeline(current, {
        id: 'requirement-raised',
        title: 'Purchase requirement raised',
        detail: 'REQ-DEMO-0001 · Suitable CR Coil required',
        tone: 'warning',
      }),
    }));
  };

  // Demo assumptions: full-order allocation and one body sheet per finished barrel.
  const startProduction = () => {
    setState((current) => {
      const target = current.production.target;
      if (current.sheetInventory.available < target || current.production.status !== 'planned') return current;
      return {
        ...current,
        production: {
          ...current.production,
          status: 'in-progress',
          startedAt: 'Day shift · 07:15',
        },
        sheetInventory: {
          ...current.sheetInventory,
          available: current.sheetInventory.available - target,
          allocated: target,
        },
        timeline: addTimeline(current, {
          id: 'production-started',
          title: 'Production started',
          detail: 'Day shift · 8,000 CRCA sheets allocated',
          tone: 'neutral',
        }),
      };
    });
  };

  const updateProduction = (quantity: number) => {
    setState((current) => {
      if (current.production.status === 'planned') return current;
      const produced = Math.min(Math.max(quantity, 0), current.production.target);
      const completed = produced === current.production.target;
      const next: PrototypeState = {
        ...current,
        production: {
          ...current.production,
          status: completed ? 'completed' : 'in-progress',
          produced,
          completedAt: completed ? 'Day shift · 14:45' : undefined,
        },
        sheetInventory: {
          ...current.sheetInventory,
          allocated: current.production.target - produced,
          usedInProduction: produced,
        },
        // Demo assumption: finished goods become available only at full completion.
        finishedGoodsAvailable: completed ? produced : 0,
      };
      if (completed) {
        next.completedSteps = addCompleted(current.completedSteps, 'production');
        next.timeline = addTimeline(current, {
          id: 'production-completed',
          title: 'Production completed',
          detail: '8,000 finished barrels recorded · Sheet consumption posting pending',
          tone: 'success',
        });
      }
      return next;
    });
  };

  const setInvoiceQuantity = (quantity: number) => {
    setState((current) => setDraftInvoiceQuantity(current, quantity));
  };

  const generateInvoice = () => {
    setState((current) => {
      if (current.invoice.quantity <= 0 || current.invoice.quantity > current.finishedGoodsAvailable) return current;
      return {
        ...current,
        invoice: { ...current.invoice, status: 'ready', reference: 'INV-DEMO-0001', issuedOn: demoInvoiceDate },
        dispatch: {
          ...current.dispatch,
          status: 'preparing',
          quantity: current.invoice.quantity,
          dispatchedQuantity: 0,
          dispatchedAt: undefined,
        },
        completedSteps: addCompleted(current.completedSteps, 'invoice'),
        timeline: addTimeline(current, {
          id: 'invoice-generated',
          title: 'Prototype invoice generated',
          detail: `INV-DEMO-0001 · ${current.invoice.quantity.toLocaleString('en-IN')} barrels`,
          tone: 'success',
        }),
      };
    });
  };

  const updateDispatch = (field: 'transporter' | 'vehicleNumber' | 'waybill', value: string) => {
    setState((current) => ({ ...current, dispatch: { ...current.dispatch, [field]: value } }));
  };

  const updateDispatchQuantity = (quantity: number) => {
    setState((current) => ({ ...current, dispatch: { ...current.dispatch, quantity } }));
  };

  const confirmDispatch = () => {
    setState(confirmDispatchState);
  };

  const reset = () => {
    setState(freshState());
    setDashboard(freshDashboardState());
    setRawMaterialScreen(null);
    setDashboardScreen(null);
    setFutureModule(null);
    setMobileMenuOpen(false);
  };

  const showPortfolioIntroduction = !rawMaterialScreen && !dashboardScreen && state.currentStep === 'sales';

  const screen = (() => {
    if (dashboardScreen === 'operations-calendar') {
      return <OperationsCalendarDashboard state={state} orders={dashboard.orders} openProduction={() => navigate('production')}
        scheduleOrder={(id, date, shift) => setDashboard((current) => ({
          ...current,
          orders: current.orders.map((order) => order.id === id && !order.date ? { ...order, date, shift } : order),
        }))} />;
    }
    if (dashboardScreen === 'ar-ap') {
      return <ArApDashboard state={state} payments={dashboard.payments} openInvoice={() => navigate('invoice')}
        openDispatch={() => navigate('dispatch')} openReceipts={() => navigateRawMaterial('grn')}
        allocate={(id, amount, limit) => setDashboard((current) => ({
          ...current,
          payments: { ...current.payments, [id]: Math.min((current.payments[id] ?? 0) + amount, limit) },
        }))} />;
    }
    if (dashboardScreen === 'barrel-costing') {
      return <BarrelCostingDashboard materialAdjustments={dashboard.materialAdjustments}
        adjustMaterial={(family: CostFamily, amount) => setDashboard((current) => ({
          ...current,
          materialAdjustments: {
            ...current.materialAdjustments,
            [family]: amount === null ? 0 : current.materialAdjustments[family] + amount,
          },
        }))} />;
    }
    if (rawMaterialScreen === 'grn') {
      return <InwardGrnScreen purchaseOrders={state.purchaseOrders} grns={state.grns} coils={state.coils} compact={compact} mobile={mobile} postGrn={postGrn} openCoilInventory={() => navigateRawMaterial('coil-inventory')} />;
    }
    if (rawMaterialScreen === 'coil-inventory') {
      return <CoilInventoryScreen coils={state.coils} grns={state.grns} replenishmentPath={state.replenishmentPath} purchaseRequirementCoilIds={state.purchaseRequirementCoilIds} compact={compact} mobile={mobile} startDecoiling={startCoilDecoiling} openGrn={() => navigateRawMaterial('grn')} />;
    }
    if (rawMaterialScreen === 'decoiling') {
      const coil = state.coils.find((item) => item.id === state.selectedCoilForDecoiling);
      const grn = state.grns.find((item) => item.id === coil?.grnId);
      return <DecoilingHandoffScreen coil={coil} grn={grn} sheetOutput={materialShortfall(state.sheetInventory.total)} mobile={mobile} processCoil={processSelectedCoil} backToInventory={() => navigateRawMaterial('coil-inventory')} backToReplenishment={() => navigate('replenishment')} />;
    }
    switch (state.currentStep) {
      case 'sales':
        return <SalesOrderScreen state={state} compact={compact} mobile={mobile} navigate={navigate} />;
      case 'replenishment':
        return <ReplenishmentScreen state={state} compact={compact} mobile={mobile} navigate={navigate} selectPath={selectPath} raiseRequirement={raiseRequirement} openGrn={() => navigateRawMaterial('grn')} openCoilInventory={() => navigateRawMaterial('coil-inventory')} />;
      case 'production':
        return <ProductionScreen state={state} compact={compact} mobile={mobile} navigate={navigate} startProduction={startProduction} updateProduction={updateProduction} />;
      case 'invoice':
        return <InvoiceScreen state={state} compact={compact} mobile={mobile} navigate={navigate} setInvoiceQuantity={setInvoiceQuantity} generateInvoice={generateInvoice} />;
      case 'dispatch':
        return <DispatchScreen state={state} compact={compact} mobile={mobile} navigate={navigate} updateDispatch={updateDispatch} updateDispatchQuantity={updateDispatchQuantity} confirmDispatch={confirmDispatch} reset={reset} />;
    }
  })();

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.app}>
        {desktop ? (
          <ScrollView style={styles.sidebar} contentContainerStyle={styles.sidebarContent}>
            <View style={styles.brand}>
              <View style={styles.brandMark}><Text style={styles.brandMarkText}>M</Text></View>
              <View>
                <Text style={styles.brandName}>Meridian Engineering Works - Prototype</Text>
                <Text style={styles.brandMeta}>{orderFixture.manufacturer}</Text>
              </View>
            </View>

            <Text style={styles.navSectionLabel}>Order journey</Text>
            <View style={styles.navList}>
              {workflowSteps.map((step) => {
                  const active = !rawMaterialScreen && !dashboardScreen && step.id === state.currentStep;
                const completed = state.completedSteps.includes(step.id);
                return (
                  <Pressable key={step.id} onPress={() => navigate(step.id)} style={[styles.navItem, active && styles.navItemActive]}>
                    <View style={[styles.navIndex, active && styles.navIndexActive, completed && styles.navIndexComplete]}>
                      <Text style={[styles.navIndexText, (active || completed) && styles.navIndexTextActive]}>{completed ? '✓' : screenMeta[step.id].number}</Text>
                    </View>
                    <Text style={[styles.navItemText, active && styles.navItemTextActive]}>{screenMeta[step.id].title}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.navSectionLabel}>Raw material flow</Text>
            <View style={styles.navList}>
              {rawMaterialScreens.map((item) => {
                const active = rawMaterialScreen === item.id;
                return (
                  <Pressable key={item.id} onPress={() => navigateRawMaterial(item.id)} style={[styles.navItem, active && styles.navItemActive]}>
                    <View style={[styles.navIndex, active && styles.navIndexActive]}>
                      <Text style={[styles.navIndexText, active && styles.navIndexTextActive]}>{item.number}</Text>
                    </View>
                    <Text style={[styles.navItemText, active && styles.navItemTextActive]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.navSectionLabel}>Dashboards</Text>
            <View style={styles.navList}>
              {dashboardScreens.map((item) => {
                const active = dashboardScreen === item.id;
                return (
                  <Pressable key={item.id} onPress={() => navigateDashboard(item.id)} style={[styles.navItem, active && styles.navItemActive]}>
                    <View style={[styles.navIndex, active && styles.navIndexActive]}>
                      <Text style={[styles.navIndexText, active && styles.navIndexTextActive]}>{item.number}</Text>
                    </View>
                    <Text style={[styles.navItemText, active && styles.navItemTextActive]}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.navSectionLabel}>Explore later</Text>
            <View>
              {futureModules.map((module) => (
                <Pressable key={module} onPress={() => setFutureModule(module)} style={styles.futureItem}>
                  <Text style={styles.futureItemText}>{module}</Text>
                  <Text style={styles.futureArrow}>›</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.sidebarFoot}>
              <Text style={styles.sidebarFootTitle}>PROTOTYPE</Text>
              <Text style={styles.sidebarFootText}>Workflow & UX validation only</Text>
            </View>
          </ScrollView>
        ) : null}

        <View style={styles.main}>
          {mobile ? (
            <View style={styles.mobileHeader}>
              <View style={styles.mobileBrandRow}>
                <View style={styles.mobileBrand}>
                  <View style={styles.mobileBrandMark}><Text style={styles.brandMarkText}>M</Text></View>
                  <Text style={styles.mobileBrandName}>Meridian Engineering Works - Prototype</Text>
                </View>
                <Button label="Menu" compact variant="secondary" onPress={() => setMobileMenuOpen(true)} />
              </View>
              <View style={styles.mobileJourney}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.mobileJourneyValue}>{activeDashboard ? activeDashboard.label : activeRawMaterial ? activeRawMaterial.label : `${orderFixture.customerShort} · ${orderFixture.id}`}</Text>
                <Text style={styles.mobileJourneyLabel}>{activeDashboard ? 'Dashboard' : activeRawMaterial ? 'Raw material flow' : 'Active journey'}</Text>
              </View>
              <Badge label="Prototype · Not production certified" tone="purple" />
            </View>
          ) : (
            <View style={styles.topbar}>
              <View style={styles.topbarOrder}>
                <Text style={styles.topbarLabel}>{activeDashboard ? 'DASHBOARD' : activeRawMaterial ? 'RAW MATERIAL FLOW' : 'ACTIVE JOURNEY'}</Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.topbarValue}>{activeDashboard ? activeDashboard.label : activeRawMaterial ? activeRawMaterial.label : `${orderFixture.customerShort} · ${orderFixture.id}`}</Text>
              </View>
              <View style={styles.topbarActions}>
                <Badge label="Prototype · Not production certified" tone="purple" />
                <Button label="Reset" compact variant="quiet" onPress={reset} />
              </View>
            </View>
          )}

          {!dashboardScreen && mobile ? (
            <View style={styles.mobileProgress}>
              <View style={styles.mobileProgressCopy}>
                <Text style={styles.mobileProgressCount}>
                  {activeRawMaterial ? `Raw material ${rawMaterialIndex + 1} of ${rawMaterialScreens.length}` : `Step ${workflowIndex + 1} of ${workflowSteps.length}`}
                </Text>
                <Text numberOfLines={1} style={styles.mobileProgressTitle}>
                  {activeRawMaterial?.label ?? screenMeta[state.currentStep].title}
                </Text>
                <View style={styles.mobileDots}>
                  {(activeRawMaterial ? rawMaterialScreens : workflowSteps).map((item, index) => {
                    const currentIndex = activeRawMaterial ? rawMaterialIndex : workflowIndex;
                    return <View key={item.id} style={[styles.mobileDot, index <= currentIndex && styles.mobileDotReached, index === currentIndex && styles.mobileDotCurrent]} />;
                  })}
                </View>
              </View>
              <View style={styles.mobileProgressActions}>
                <Button
                  label="‹"
                  compact
                  variant="secondary"
                  disabled={(activeRawMaterial ? rawMaterialIndex : workflowIndex) <= 0}
                  onPress={() => activeRawMaterial ? navigateRawMaterial(rawMaterialScreens[rawMaterialIndex - 1].id) : navigate(workflowSteps[workflowIndex - 1].id)}
                />
                <Button
                  label="›"
                  compact
                  variant="secondary"
                  disabled={(activeRawMaterial ? rawMaterialIndex : workflowIndex) >= (activeRawMaterial ? rawMaterialScreens.length : workflowSteps.length) - 1}
                  onPress={() => activeRawMaterial ? navigateRawMaterial(rawMaterialScreens[rawMaterialIndex + 1].id) : navigate(workflowSteps[workflowIndex + 1].id)}
                />
              </View>
            </View>
          ) : !dashboardScreen ? (
            <View style={styles.stepperWrap}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.stepper, tablet && styles.stepperTablet]}>
                {workflowSteps.map((step, index) => {
                  const active = !rawMaterialScreen && !dashboardScreen && step.id === state.currentStep;
                  const completed = state.completedSteps.includes(step.id);
                  return (
                    <View key={step.id} style={styles.stepperSegment}>
                      <Pressable onPress={() => navigate(step.id)} style={[styles.step, tablet && styles.stepTablet, active && styles.stepActive]}>
                        <View style={[styles.stepDot, active && styles.stepDotActive, completed && styles.stepDotComplete]}>
                          <Text style={[styles.stepDotText, (active || completed) && styles.stepDotTextActive]}>{completed ? '✓' : index + 1}</Text>
                        </View>
                        <View style={styles.stepCopy}>
                          <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{step.label}</Text>
                          <Text style={styles.stepStatus}>{completed ? 'Complete' : active ? 'Current' : 'Explore'}</Text>
                        </View>
                      </Pressable>
                      {index < workflowSteps.length - 1 ? <View style={[styles.stepLine, completed && styles.stepLineComplete]} /> : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {!desktop && dashboardScreen ? (
            <View style={styles.rawTabsWrap}>
              <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.rawTabs}>
                <Text style={styles.rawTabsLabel}>DASHBOARDS</Text>
                {dashboardScreens.map((item) => (
                  <Pressable key={item.id} onPress={() => navigateDashboard(item.id)} style={[styles.rawTab, dashboardScreen === item.id && styles.rawTabActive]}>
                    <Text numberOfLines={1} style={[styles.rawTabText, dashboardScreen === item.id && styles.rawTabTextActive]}>{item.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {!desktop && !dashboardScreen ? (
            <View style={styles.rawTabsWrap}>
              <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.rawTabs}>
                <Text style={styles.rawTabsLabel}>RAW MATERIAL</Text>
                {rawMaterialTabs.map((item) => (
                  <Pressable key={item.id} onPress={() => navigateRawTab(item.id)} style={[styles.rawTab, rawMaterialScreen === item.id && styles.rawTabActive]}>
                    <Text numberOfLines={1} style={[styles.rawTabText, rawMaterialScreen === item.id && styles.rawTabTextActive]}>{item.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          <ScrollView style={styles.contentScroll} contentContainerStyle={[styles.content, tablet && styles.contentTablet, mobile && styles.contentMobile]} showsVerticalScrollIndicator={false}>
            {showPortfolioIntroduction ? (
              <Card tone="subtle" style={styles.portfolioIntro}>
                <View style={[styles.portfolioIntroHeader, mobile && styles.portfolioIntroHeaderMobile]}>
                  <View style={styles.portfolioIntroCopy}>
                    <Badge label="Anonymised portfolio prototype" tone="purple" />
                    <Text style={[styles.portfolioIntroTitle, mobile && styles.portfolioIntroTitleMobile]}>Meridian Engineering Works - Prototype</Text>
                    <Text style={styles.portfolioIntroText}>An anonymised interactive prototype demonstrating how a fragmented manufacturing workflow can be translated into a coherent operational flow from customer order and raw-material procurement through production, invoicing and dispatch.</Text>
                    <Text style={styles.portfolioIntroSupport}>It focuses on workflow clarity, traceability and implementation behaviour rather than attempting to model a full ERP system.</Text>
                  </View>
                  <View style={[styles.portfolioCapabilityPanel, mobile && styles.portfolioCapabilityPanelMobile]}>
                    <Text style={styles.portfolioSectionLabel}>WHAT THIS DEMONSTRATES</Text>
                    {[
                      'Translating business processes into working application flows',
                      'Connecting PO, GRN, coil and production traceability',
                      'Handling state and validation across production, invoice and dispatch',
                      'Working from business requirements through implementation detail',
                    ].map((item) => (
                      <View key={item} style={styles.portfolioPoint}>
                        <View style={styles.portfolioPointMark} />
                        <Text style={styles.portfolioPointText}>{item}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.portfolioWorkflow}>
                  <Text style={styles.portfolioSectionLabel}>IMPLEMENTED WORKFLOW</Text>
                  <Text style={styles.portfolioWorkflowText}>Customer Order → Material Requirement → Purchase Order → GRN → Coil Registration → Decoiling / Replenishment → Production → Invoice → Dispatch</Text>
                </View>

                <Alert title="Anonymisation" tone="info">This is an anonymised portfolio prototype based on consulting experience. Company names, organisations, transactions and identifying data are fictionalised. It contains no production client data.</Alert>

                <View style={styles.portfolioScopeToggle}>
                  <Button label={prototypeScopeOpen ? 'Hide prototype scope' : 'View prototype scope'} compact variant="secondary" onPress={() => setPrototypeScopeOpen((open) => !open)} />
                  <Text style={styles.portfolioRoleText}>Evidence of hands-on consulting and technical execution across workflow analysis, architecture, state, validation and implementation.</Text>
                </View>

                {prototypeScopeOpen ? (
                  <View style={styles.portfolioScopePanel}>
                    <Text style={styles.portfolioScopeTitle}>Prototype scope</Text>
                    <Text style={styles.portfolioScopeText}>This demonstration intentionally simplifies persistence, coil consumption and yield, scrap and variance, QC, inventory valuation, accounting integration, shipment history and invoice amendments. Its purpose is to demonstrate workflow and traceability, rather than ERP completeness.</Text>
                  </View>
                ) : null}
              </Card>
            ) : null}
            {screen}
          </ScrollView>
        </View>
      </View>

      <Modal transparent visible={mobileMenuOpen} animationType="fade" onRequestClose={() => setMobileMenuOpen(false)}>
        <Pressable style={styles.mobileMenuBackdrop} onPress={() => setMobileMenuOpen(false)}>
          <Pressable style={styles.mobileMenuPanel} onPress={(event) => event.stopPropagation()}>
            <View style={styles.mobileMenuHeader}>
              <View>
                <Text style={styles.mobileMenuEyebrow}>NAVIGATION</Text>
                <Text style={styles.mobileMenuTitle}>Meridian Engineering Works - Prototype</Text>
              </View>
              <Button label="Close" compact variant="quiet" onPress={() => setMobileMenuOpen(false)} />
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.mobileMenuSection}>Order journey</Text>
              {workflowSteps.map((step) => (
                <Pressable key={step.id} onPress={() => navigate(step.id)} style={[styles.mobileMenuItem, !rawMaterialScreen && !dashboardScreen && state.currentStep === step.id && styles.mobileMenuItemActive]}>
                  <Text style={styles.mobileMenuIndex}>{screenMeta[step.id].number}</Text>
                  <Text style={styles.mobileMenuItemText}>{screenMeta[step.id].title}</Text>
                </Pressable>
              ))}
              <Text style={styles.mobileMenuSection}>Raw material flow</Text>
              {rawMaterialTabs.map((item, index) => (
                <Pressable key={item.id} onPress={() => navigateRawTab(item.id)} style={[styles.mobileMenuItem, rawMaterialScreen === item.id && styles.mobileMenuItemActive]}>
                  <Text style={styles.mobileMenuIndex}>R{index + 1}</Text>
                  <Text style={styles.mobileMenuItemText}>{item.label}</Text>
                </Pressable>
              ))}
              <Text style={styles.mobileMenuSection}>Dashboards</Text>
              {dashboardScreens.map((item) => (
                <Pressable key={item.id} onPress={() => navigateDashboard(item.id)} style={[styles.mobileMenuItem, dashboardScreen === item.id && styles.mobileMenuItemActive]}>
                  <Text style={styles.mobileMenuIndex}>{item.number}</Text>
                  <Text style={styles.mobileMenuItemText}>{item.label}</Text>
                </Pressable>
              ))}
              <View style={styles.mobileMenuReset}>
                <Button label="Reset prototype" variant="secondary" onPress={reset} />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal transparent visible={Boolean(futureModule)} animationType="fade" onRequestClose={() => setFutureModule(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setFutureModule(null)}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            <Badge label="Future prototype module" tone="purple" />
            <Text style={styles.modalTitle}>{futureModule}</Text>
            <Text style={styles.modalText}>This capability appears in the proposed product context but is intentionally outside the first clickable Sales Order → Dispatch slice.</Text>
            <Card tone="subtle" style={styles.modalNote}>
              <Text style={styles.modalNoteTitle}>Why show it?</Text>
              <Text style={styles.modalNoteText}>To explore navigation and terminology without pretending the module has been implemented.</Text>
            </Card>
            <Button label="Back to workflow" onPress={() => setFutureModule(null)} />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  app: { width: '100%', maxWidth: '100%', minWidth: 0, flex: 1, flexDirection: 'row', minHeight: 0 },
  sidebar: { width: 258, flexGrow: 0, flexShrink: 0, backgroundColor: colors.navyDark },
  sidebarContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 22, paddingBottom: 18 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 30 },
  brandMark: { width: 38, height: 38, borderRadius: 10, backgroundColor: '#2B729E', alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  brandName: { color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '800' },
  brandMeta: { color: '#91A9BA', fontSize: 10, lineHeight: 14, marginTop: 1 },
  navSectionLabel: { color: '#7791A3', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 9, marginTop: 10 },
  navList: { gap: 5 },
  navItem: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: radius.sm },
  navItemActive: { backgroundColor: '#214961' },
  navIndex: { width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#24455A' },
  navIndexActive: { backgroundColor: '#4D9BCB' },
  navIndexComplete: { backgroundColor: colors.green },
  navIndexText: { color: '#9AB0BE', fontSize: 9, fontWeight: '800' },
  navIndexTextActive: { color: '#FFFFFF' },
  navItemText: { color: '#C1CFD8', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  navItemTextActive: { color: '#FFFFFF', fontWeight: '800' },
  futureItem: { minHeight: 35, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10 },
  futureItemText: { color: '#91A9BA', fontSize: 11, lineHeight: 16 },
  futureArrow: { color: '#628095', fontSize: 17 },
  sidebarFoot: { marginTop: 'auto', borderTopWidth: 1, borderTopColor: '#29495D', paddingTop: 15 },
  sidebarFootTitle: { color: '#B69CF5', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  sidebarFootText: { color: '#91A9BA', fontSize: 10, lineHeight: 15, marginTop: 4 },
  main: { width: '100%', maxWidth: '100%', flex: 1, minWidth: 0 },
  topbar: { minHeight: 64, paddingHorizontal: 24, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  topbarOrder: { flex: 1, minWidth: 0 },
  topbarLabel: { color: colors.subtle, fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 0.8 },
  topbarValue: { color: colors.ink, fontSize: 13, lineHeight: 18, fontWeight: '700', marginTop: 2 },
  topbarActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepperWrap: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  stepper: { paddingHorizontal: 20, paddingVertical: 13, minWidth: '100%' },
  stepperTablet: { paddingHorizontal: 12 },
  stepperSegment: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  step: { minWidth: 126, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 7, borderRadius: radius.sm },
  stepTablet: { minWidth: 118 },
  stepCopy: { minWidth: 0 },
  stepActive: { backgroundColor: colors.blueSoft },
  stepDot: { width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF1F5' },
  stepDotActive: { backgroundColor: colors.blue },
  stepDotComplete: { backgroundColor: colors.green },
  stepDotText: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  stepDotTextActive: { color: '#FFFFFF' },
  stepLabel: { color: colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  stepLabelActive: { color: colors.blue },
  stepStatus: { color: colors.subtle, fontSize: 9, lineHeight: 13, marginTop: 1 },
  stepLine: { flex: 1, minWidth: 15, height: 2, backgroundColor: colors.border, marginHorizontal: 3 },
  stepLineComplete: { backgroundColor: '#A6D7B8' },
  rawTabsWrap: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  rawTabs: { paddingHorizontal: 18, paddingVertical: 9, alignItems: 'center', gap: 8 },
  rawTabsLabel: { color: colors.subtle, fontSize: 9, fontWeight: '800', letterSpacing: 0.7, marginRight: 4 },
  rawTab: { minHeight: 44, flexShrink: 0, paddingHorizontal: 13, paddingVertical: 10, justifyContent: 'center', borderRadius: 999, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  rawTabActive: { backgroundColor: colors.blueSoft, borderColor: colors.blue },
  rawTabText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  rawTabTextActive: { color: colors.blue },
  contentScroll: { flex: 1 },
  content: { width: '100%', maxWidth: 1280, minWidth: 0, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 24 },
  contentTablet: { paddingHorizontal: 20, paddingTop: 20 },
  contentMobile: { paddingHorizontal: 14, paddingTop: 16 },
  mobileHeader: { flexShrink: 0, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 13, gap: 12 },
  mobileBrandRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  mobileBrand: { minWidth: 0, flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  mobileBrandMark: { width: 34, height: 34, flexShrink: 0, borderRadius: 9, backgroundColor: '#2B729E', alignItems: 'center', justifyContent: 'center' },
  mobileBrandName: { flexShrink: 1, color: colors.ink, fontSize: 16, lineHeight: 21, fontWeight: '800' },
  mobileJourney: { minWidth: 0 },
  mobileJourneyValue: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '800' },
  mobileJourneyLabel: { color: colors.subtle, fontSize: 10, lineHeight: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 2 },
  mobileProgress: { flexShrink: 0, minHeight: 96, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  mobileProgressCopy: { flex: 1, minWidth: 0 },
  mobileProgressCount: { color: colors.blue, fontSize: 10, lineHeight: 14, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  mobileProgressTitle: { color: colors.ink, fontSize: 17, lineHeight: 22, fontWeight: '800', marginTop: 2 },
  mobileDots: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  mobileDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#DCE2E8' },
  mobileDotReached: { backgroundColor: '#9EC4DC' },
  mobileDotCurrent: { width: 20, backgroundColor: colors.blue },
  mobileProgressActions: { flexShrink: 0, flexDirection: 'row', gap: 7 },
  mobileMenuBackdrop: { flex: 1, backgroundColor: 'rgba(16, 42, 61, 0.56)', alignItems: 'flex-end' },
  mobileMenuPanel: { width: 330, maxWidth: '88%', height: '100%', backgroundColor: colors.surface, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24, ...shadow },
  mobileMenuHeader: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 12 },
  mobileMenuEyebrow: { color: colors.blue, fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 0.8 },
  mobileMenuTitle: { color: colors.ink, fontSize: 19, lineHeight: 25, fontWeight: '800', marginTop: 2 },
  mobileMenuSection: { color: colors.subtle, fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 0.7, textTransform: 'uppercase', marginTop: 20, marginBottom: 7 },
  mobileMenuItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: radius.sm, paddingHorizontal: 11 },
  mobileMenuItemActive: { backgroundColor: colors.blueSoft },
  mobileMenuIndex: { width: 28, flexShrink: 0, color: colors.blue, fontSize: 10, fontWeight: '800' },
  mobileMenuItemText: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 14, lineHeight: 19, fontWeight: '700' },
  mobileMenuReset: { marginTop: 22, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.border },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(16, 42, 61, 0.56)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: 500, maxWidth: '100%', backgroundColor: colors.surface, borderRadius: radius.lg, padding: 24, ...shadow },
  modalTitle: { color: colors.ink, fontSize: 24, lineHeight: 31, fontWeight: '800', marginTop: 14 },
  modalText: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 8 },
  modalNote: { marginVertical: 18 },
  modalNoteTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  modalNoteText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  portfolioIntro: { gap: 16 },
  portfolioIntroHeader: { flexDirection: 'row', alignItems: 'stretch', gap: 24 },
  portfolioIntroHeaderMobile: { flexDirection: 'column', gap: 16 },
  portfolioIntroCopy: { flex: 1.35, minWidth: 0 },
  portfolioIntroTitle: { color: colors.ink, fontSize: 28, lineHeight: 35, fontWeight: '800', marginTop: 12 },
  portfolioIntroTitleMobile: { fontSize: 23, lineHeight: 29 },
  portfolioIntroText: { color: colors.ink, fontSize: 14, lineHeight: 21, marginTop: 9 },
  portfolioIntroSupport: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 7 },
  portfolioCapabilityPanel: { flex: 1, minWidth: 280, borderLeftWidth: 1, borderLeftColor: colors.border, paddingLeft: 22, gap: 9 },
  portfolioCapabilityPanelMobile: { minWidth: 0, borderLeftWidth: 0, borderTopWidth: 1, borderTopColor: colors.border, paddingLeft: 0, paddingTop: 15 },
  portfolioSectionLabel: { color: colors.blue, fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 0.7 },
  portfolioPoint: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  portfolioPointMark: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.teal, marginTop: 6 },
  portfolioPointText: { flex: 1, color: colors.ink, fontSize: 12, lineHeight: 18 },
  portfolioWorkflow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14, gap: 6 },
  portfolioWorkflowText: { color: colors.ink, fontSize: 12, lineHeight: 19, fontWeight: '600' },
  portfolioScopeToggle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  portfolioRoleText: { flex: 1, minWidth: 240, color: colors.muted, fontSize: 12, lineHeight: 18 },
  portfolioScopePanel: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 },
  portfolioScopeTitle: { color: colors.ink, fontSize: 14, lineHeight: 19, fontWeight: '700' },
  portfolioScopeText: { color: colors.muted, fontSize: 12, lineHeight: 19, marginTop: 4 },
});
