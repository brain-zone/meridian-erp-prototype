import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, invoiceTotals, materialShortfall } from './model.ts';
import {
  canConfirmDispatch,
  confirmDispatchState,
  processCoilState,
  setDraftInvoiceQuantity,
} from './workflowLogic.ts';

const fresh = () => structuredClone(initialState);

test('generated invoice quantity cannot be changed', () => {
  const state = fresh();
  state.invoice.status = 'ready';
  state.invoice.reference = 'INV-DEMO-0001';
  assert.equal(setDraftInvoiceQuantity(state, 1), state);
  assert.equal(state.invoice.quantity, 8_000);
});

test('zero quantity and missing invoice block dispatch', () => {
  const state = fresh();
  state.finishedGoodsAvailable = 8_000;
  state.dispatch.quantity = 1_000;
  state.dispatch.transporter = 'Pioneer Logistics';
  state.dispatch.vehicleNumber = 'VEH-DEMO-0002';
  state.dispatch.waybill = 'LR-DEMO-0001';
  assert.equal(canConfirmDispatch(state), false);
  state.invoice.status = 'ready';
  state.invoice.quantity = 0;
  assert.equal(canConfirmDispatch(state), false);
  state.invoice.quantity = 8_000;
  state.finishedGoodsAvailable = 0;
  assert.equal(canConfirmDispatch(state), false);
});

test('partial then final dispatch preserves completion boundary', () => {
  const state = fresh();
  state.invoice.status = 'ready';
  state.finishedGoodsAvailable = 8_000;
  state.sheetInventory.usedInProduction = 8_000;
  state.dispatch = {
    ...state.dispatch,
    quantity: 3_000,
    transporter: 'Pioneer Logistics',
    vehicleNumber: 'VEH-DEMO-0002',
    waybill: 'LR-DEMO-0001',
  };

  const partial = confirmDispatchState(state);
  assert.equal(partial.finishedGoodsAvailable, 5_000);
  assert.equal(partial.dispatch.dispatchedQuantity, 3_000);
  assert.equal(partial.dispatch.quantity, 5_000);
  assert.equal(partial.dispatch.status, 'preparing');
  assert.equal(partial.completedSteps.includes('dispatch'), false);

  const complete = confirmDispatchState(partial);
  assert.equal(complete.finishedGoodsAvailable, 0);
  assert.equal(complete.dispatch.dispatchedQuantity, 8_000);
  assert.equal(complete.dispatch.status, 'dispatched');
  assert.equal(complete.completedSteps.includes('dispatch'), true);
});

test('registered coil produces sheets once and retains lineage', () => {
  const state = fresh();
  state.replenishmentPath = 'existing-coil';
  const processed = processCoilState(state, 'COIL-DEMO-0001');
  assert.equal(processed.sheetInventory.available, 8_000);
  assert.deepEqual(processed.sheetInventory.sourceCoilIds, ['COIL-DEMO-0001']);
  assert.equal(processed.coils[0].status, 'PROCESSED');
  assert.equal(processed.requirementStatus, 'fulfilled');
  assert.equal(processCoilState(processed, 'COIL-DEMO-0001'), processed);
  assert.match(processed.timeline.at(-1).detail, /PO-DEMO-0002.*GRN-DEMO-0001.*COIL-DEMO-0001/);
});

test('purchase path accepts only a coil registered for the raised requirement', () => {
  const state = fresh();
  const receivedCoil = { ...state.coils[0], id: 'COIL-DEMO-0002', grnId: 'GRN-DEMO-0002' };
  state.coils.push(receivedCoil);
  state.replenishmentPath = 'purchase-coil';
  state.requirementStatus = 'raised';
  state.purchaseRequirementCoilIds = [receivedCoil.id];

  assert.equal(processCoilState(state, 'COIL-DEMO-0001'), state);
  const processed = processCoilState(state, receivedCoil.id);
  assert.equal(processed.coils.find((coil) => coil.id === receivedCoil.id).status, 'PROCESSED');
  assert.deepEqual(processed.sheetInventory.sourceCoilIds, [receivedCoil.id]);
});

test('existing order shortage and invoice arithmetic do not regress', () => {
  assert.equal(materialShortfall(initialState.sheetInventory.available), 3_000);
  assert.deepEqual(invoiceTotals(8_000, 1_850, 0.18), {
    subtotal: 14_800_000,
    tax: 2_664_000,
    total: 17_464_000,
  });
});
