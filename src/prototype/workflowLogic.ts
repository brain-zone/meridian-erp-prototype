import {
  materialShortfall,
  orderFixture,
  workflowSteps,
  type PrototypeState,
} from './model.ts';

function addTimeline(state: PrototypeState, event: PrototypeState['timeline'][number]) {
  return state.timeline.some((item) => item.id === event.id)
    ? state.timeline
    : [...state.timeline, event];
}

export function setDraftInvoiceQuantity(state: PrototypeState, quantity: number): PrototypeState {
  if (state.invoice.status !== 'draft') return state;
  return { ...state, invoice: { ...state.invoice, quantity } };
}

export function remainingInvoiceQuantity(state: PrototypeState) {
  return Math.max(state.invoice.quantity - state.dispatch.dispatchedQuantity, 0);
}

export function eligibleDispatchQuantity(state: PrototypeState) {
  return Math.min(remainingInvoiceQuantity(state), state.finishedGoodsAvailable);
}

export function canConfirmDispatch(state: PrototypeState) {
  const eligible = eligibleDispatchQuantity(state);
  return state.invoice.status === 'ready'
    && state.invoice.quantity > 0
    && eligible > 0
    && state.dispatch.status !== 'dispatched'
    && state.dispatch.quantity > 0
    && state.dispatch.quantity <= eligible
    && Boolean(
      state.dispatch.transporter.trim()
      && state.dispatch.vehicleNumber.trim()
      && state.dispatch.waybill.trim(),
    );
}

export function confirmDispatchState(state: PrototypeState): PrototypeState {
  if (!canConfirmDispatch(state)) return state;

  const quantity = state.dispatch.quantity;
  const nextDispatchedQuantity = state.dispatch.dispatchedQuantity + quantity;
  const remaining = Math.max(state.invoice.quantity - nextDispatchedQuantity, 0);
  const nextFinishedGoods = state.finishedGoodsAvailable - quantity;
  const complete = remaining === 0;
  // Demo assumption retained: dispatch posts the corresponding sheet consumption.
  const postedSheets = Math.min(quantity, state.sheetInventory.usedInProduction);

  return {
    ...state,
    dispatch: {
      ...state.dispatch,
      status: complete ? 'dispatched' : 'preparing',
      quantity: complete ? 0 : Math.min(remaining, nextFinishedGoods),
      dispatchedQuantity: nextDispatchedQuantity,
      dispatchedAt: complete ? '02 Oct 2026 · 15:30' : undefined,
    },
    finishedGoodsAvailable: nextFinishedGoods,
    sheetInventory: {
      ...state.sheetInventory,
      usedInProduction: state.sheetInventory.usedInProduction - postedSheets,
      postedConsumption: state.sheetInventory.postedConsumption + postedSheets,
    },
    completedSteps: complete ? workflowSteps.map((step) => step.id) : state.completedSteps,
    timeline: addTimeline(state, {
      id: `dispatch-${nextDispatchedQuantity}`,
      title: complete ? 'Gate-out confirmed' : 'Partial dispatch confirmed',
      detail: complete
        ? `${quantity.toLocaleString('en-IN')} barrels · ${state.dispatch.vehicleNumber} · Prototype operational closure`
        : `${quantity.toLocaleString('en-IN')} barrels · ${remaining.toLocaleString('en-IN')} remaining against invoice`,
      tone: 'success',
    }),
  };
}

export function canProcessCoil(state: PrototypeState, coilId: string) {
  const coil = state.coils.find((item) => item.id === coilId);
  if (!coil || coil.status !== 'AVAILABLE' || materialShortfall(state.sheetInventory.total) === 0) return false;
  if (state.replenishmentPath === 'purchase-coil') {
    return state.requirementStatus === 'raised'
      && state.purchaseRequirementCoilIds.includes(coilId);
  }
  return true;
}

export function processCoilState(state: PrototypeState, coilId: string): PrototypeState {
  if (!canProcessCoil(state, coilId)) return state;

  const coil = state.coils.find((item) => item.id === coilId)!;
  const output = materialShortfall(state.sheetInventory.total);
  const nextTotal = state.sheetInventory.total + output;

  return {
    ...state,
    requirementStatus: nextTotal >= orderFixture.quantity ? 'fulfilled' : state.requirementStatus,
    sheetInventory: {
      ...state.sheetInventory,
      total: nextTotal,
      available: state.sheetInventory.available + output,
      sourceCoilIds: state.sheetInventory.sourceCoilIds.includes(coilId)
        ? state.sheetInventory.sourceCoilIds
        : [...state.sheetInventory.sourceCoilIds, coilId],
    },
    coils: state.coils.map((item) => item.id === coilId ? { ...item, status: 'PROCESSED' } : item),
    timeline: addTimeline(state, {
      id: `decoiling-${coilId}`,
      title: `${coilId} processed`,
      detail: `${coil.purchaseOrderId} → ${coil.grnId} → ${coil.id} → ${output.toLocaleString('en-IN')} CRCA sheets`,
      tone: 'success',
    }),
  };
}
