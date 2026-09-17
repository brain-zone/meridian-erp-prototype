import type {
  CoilInventoryLot,
  GrnRecord,
  PurchaseOrderFixture,
} from './model';

export interface CoilRegistrationDraft {
  rowId: string;
  coilId: string;
  weight: string;
  grade: string;
  thickness: string;
  width: string;
  length: string;
  gsm: string;
  supplierCoilReference: string;
  heatBatchNumber: string;
}

export interface GrnDraft {
  purchaseOrderId: string;
  deliveryChallan: string;
  supplierInvoice: string;
  vehicleNumber: string;
  receiptDate: string;
  receiptQuantity: string;
  coils: CoilRegistrationDraft[];
}

export interface GrnValidationResult {
  valid: boolean;
  errors: string[];
  coilErrors: Record<string, string[]>;
  receiptQuantity: number;
  coilWeightTotal: number;
}

const positiveNumber = (value: string) => Number(value) > 0;

export function validateGrnDraft(
  draft: GrnDraft,
  purchaseOrder: PurchaseOrderFixture | undefined,
  existingCoilIds: string[],
  // Demo assumption: receipt and coil weights may differ by up to 0.01 MT.
  toleranceMt = 0.01,
): GrnValidationResult {
  const errors: string[] = [];
  const coilErrors: Record<string, string[]> = {};
  const receiptQuantity = Number(draft.receiptQuantity) || 0;
  const remaining = purchaseOrder
    ? Math.max(purchaseOrder.orderedQuantity - purchaseOrder.receivedQuantity, 0)
    : 0;

  if (!purchaseOrder) errors.push('Select an approved Purchase Order.');
  if (purchaseOrder?.status === 'RECEIVED') errors.push('This Purchase Order has no remaining quantity.');
  if (receiptQuantity <= 0) errors.push('Current receipt quantity must be greater than zero.');
  if (purchaseOrder && receiptQuantity > remaining) {
    errors.push(`Current receipt cannot exceed the remaining ${remaining.toFixed(3)} MT.`);
  }
  // Demo assumption: these delivery references are mandatory at receipt.
  if (!draft.deliveryChallan.trim()) errors.push('Delivery Challan is required for this prototype.');
  if (!draft.supplierInvoice.trim()) errors.push('Supplier Invoice is required for this prototype.');
  if (!draft.vehicleNumber.trim()) errors.push('Vehicle Number is required for this prototype.');
  if (!draft.receiptDate.trim()) errors.push('Receipt Date is required.');
  if (draft.coils.length === 0) errors.push('Add at least one physical coil.');

  const seenIds = new Set(existingCoilIds.map((id) => id.toUpperCase()));
  let coilWeightTotal = 0;

  draft.coils.forEach((coil) => {
    const rowErrors: string[] = [];
    const normalizedId = coil.coilId.trim().toUpperCase();
    const weight = Number(coil.weight) || 0;
    coilWeightTotal += weight;

    if (!normalizedId) rowErrors.push('Coil ID is required.');
    else if (seenIds.has(normalizedId)) rowErrors.push('Coil ID must be unique.');
    else seenIds.add(normalizedId);
    if (!positiveNumber(coil.weight)) rowErrors.push('Weight must be greater than zero.');
    if (!positiveNumber(coil.thickness)) rowErrors.push('Thickness must be greater than zero.');
    if (!positiveNumber(coil.width)) rowErrors.push('Width must be greater than zero.');
    if (!positiveNumber(coil.length)) rowErrors.push('Length must be greater than zero.');
    if (!coil.grade.trim()) rowErrors.push('Select a grade from the material specification.');

    if (rowErrors.length > 0) coilErrors[coil.rowId] = rowErrors;
  });

  if (receiptQuantity > 0 && Math.abs(coilWeightTotal - receiptQuantity) > toleranceMt) {
    errors.push(
      `Registered coil weight (${coilWeightTotal.toFixed(3)} MT) must match the receipt quantity (${receiptQuantity.toFixed(3)} MT) within ±${toleranceMt.toFixed(3)} MT.`,
    );
  }

  return {
    valid: errors.length === 0 && Object.keys(coilErrors).length === 0,
    errors,
    coilErrors,
    receiptQuantity,
    coilWeightTotal,
  };
}

export function nextGrnId(grns: GrnRecord[]) {
  const nextNumber = grns.reduce((highest, grn) => {
    const suffix = Number(grn.id.split('-').at(-1)) || 0;
    return Math.max(highest, suffix);
  }, 0) + 1;
  return `GRN-DEMO-${String(nextNumber).padStart(4, '0')}`;
}

export function materializeCoils(
  grnId: string,
  po: PurchaseOrderFixture,
  drafts: CoilRegistrationDraft[],
): CoilInventoryLot[] {
  return drafts.map((coil) => ({
    id: coil.coilId.trim().toUpperCase(),
    grnId,
    purchaseOrderId: po.id,
    vendor: po.vendor,
    weight: Number(coil.weight),
    grade: coil.grade,
    thickness: Number(coil.thickness),
    width: Number(coil.width),
    length: Number(coil.length),
    gsm: coil.gsm ? Number(coil.gsm) : undefined,
    supplierCoilReference: coil.supplierCoilReference.trim(),
    heatBatchNumber: coil.heatBatchNumber.trim(),
    specificationRef: po.specificationRef,
    status: 'AVAILABLE',
  }));
}
