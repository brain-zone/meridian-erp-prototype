export type WorkflowStep =
  | 'sales'
  | 'replenishment'
  | 'production'
  | 'invoice'
  | 'dispatch';

export type ReplenishmentPath = 'existing-coil' | 'purchase-coil' | null;
export type RequirementStatus = 'not-created' | 'raised' | 'fulfilled';
export type ProductionStatus = 'planned' | 'in-progress' | 'completed';
export type InvoiceStatus = 'draft' | 'ready';
export type DispatchStatus = 'preparing' | 'dispatched';
export type PurchaseOrderStatus = 'APPROVED' | 'PARTIALLY RECEIVED' | 'RECEIVED';
export type CoilStatus = 'AVAILABLE' | 'PROCESSED';

export interface MaterialRow {
  id: string;
  name: string;
  unit: string;
  required: number;
  available: number;
}

export interface TimelineEvent {
  id: string;
  title: string;
  detail: string;
  tone: 'neutral' | 'success' | 'warning';
}

export interface PurchaseOrderFixture {
  id: string;
  vendor: string;
  poDate: string;
  materialCode: string;
  materialName: string;
  specificationRef: string;
  specification: {
    grade: string;
    thickness: number;
    width: number;
    gsm?: number;
  };
  orderedQuantity: number;
  receivedQuantity: number;
  status: PurchaseOrderStatus;
}

export interface GrnRecord {
  id: string;
  purchaseOrderId: string;
  vendor: string;
  deliveryChallan: string;
  supplierInvoice: string;
  vehicleNumber: string;
  receiptDate: string;
  receiptQuantity: number;
  coilIds: string[];
  status: 'POSTED';
}

export interface CoilInventoryLot {
  id: string;
  grnId: string;
  purchaseOrderId: string;
  vendor: string;
  weight: number;
  grade: string;
  thickness: number;
  width: number;
  length: number;
  gsm?: number;
  supplierCoilReference: string;
  heatBatchNumber: string;
  specificationRef: string;
  status: CoilStatus;
}

export interface PrototypeState {
  currentStep: WorkflowStep;
  completedSteps: WorkflowStep[];
  requirementStatus: RequirementStatus;
  replenishmentPath: ReplenishmentPath;
  sheetInventory: {
    total: number;
    available: number;
    allocated: number;
    usedInProduction: number;
    postedConsumption: number;
    sourceCoilIds: string[];
  };
  production: {
    status: ProductionStatus;
    target: number;
    produced: number;
    startedAt?: string;
    completedAt?: string;
  };
  finishedGoodsAvailable: number;
  invoice: {
    status: InvoiceStatus;
    reference?: string;
    issuedOn?: string;
    quantity: number;
    unitRate: number;
    gstRate: number;
  };
  dispatch: {
    status: DispatchStatus;
    quantity: number;
    dispatchedQuantity: number;
    transporter: string;
    vehicleNumber: string;
    waybill: string;
    dispatchedAt?: string;
  };
  purchaseOrders: PurchaseOrderFixture[];
  grns: GrnRecord[];
  coils: CoilInventoryLot[];
  selectedCoilForDecoiling?: string;
  purchaseRequirementCoilIds: string[];
  timeline: TimelineEvent[];
}

export const workflowSteps: Array<{
  id: WorkflowStep;
  label: string;
  shortLabel: string;
}> = [
  { id: 'sales', label: 'Sales Order', shortLabel: 'Order' },
  { id: 'replenishment', label: 'Material Replenishment', shortLabel: 'Material' },
  { id: 'production', label: 'Production', shortLabel: 'Production' },
  { id: 'invoice', label: 'Invoice', shortLabel: 'Invoice' },
  { id: 'dispatch', label: 'Dispatch', shortLabel: 'Dispatch' },
];

// Fictional manufacturing scenario; quantities and commercial values are synthetic.
export const orderFixture = {
  manufacturer: 'Meridian Engineering Works',
  id: 'SO-DEMO-0001',
  customerPo: 'CPO-DEMO-0001',
  customer: 'Northstar Industrial Products',
  customerShort: 'Northstar',
  product: '200L Tight Head Barrel',
  quantity: 8_000,
  deliveryDate: '15 Dec 2026',
  shipTo: 'Northstar Receiving Yard · 14 Foundry Lane, Example Industrial District (fictional)',
  specification: 'SPEC-DEMO-0001',
  bomReference: 'BOM-DEMO-0001',
};

export const initialMaterials: MaterialRow[] = [
  { id: 'crca', name: 'CRCA Body Sheets', unit: 'Nos', required: 8_000, available: 5_000 },
  { id: 'bungs', name: 'Bungs', unit: 'Nos', required: 16_000, available: 20_000 },
  { id: 'flanges', name: 'Flanges', unit: 'Nos', required: 16_000, available: 18_500 },
  { id: 'compound', name: 'Seaming Compound', unit: 'Kg', required: 192, available: 280 },
];

export const initialPurchaseOrders: PurchaseOrderFixture[] = [
  {
    id: 'PO-DEMO-0001',
    vendor: 'Apex Steel Industries',
    poDate: '28 Sep 2026',
    materialCode: 'MAT-DEMO-0001',
    materialName: 'CR Coil',
    specificationRef: 'SPEC-DEMO-0002 · CRCA 0.75 × 1000 · IS 513 D',
    specification: { grade: 'IS 513 D', thickness: 0.75, width: 1000, gsm: 0 },
    orderedQuantity: 20,
    receivedQuantity: 0,
    status: 'APPROVED',
  },
  {
    id: 'PO-DEMO-0002',
    vendor: 'Summit Metals',
    poDate: '26 Sep 2026',
    materialCode: 'MAT-DEMO-0002',
    materialName: 'CR Coil',
    specificationRef: 'SPEC-DEMO-0003 · CRCA 0.85 × 1050 · IS 513 D',
    specification: { grade: 'IS 513 D', thickness: 0.85, width: 1050 },
    orderedQuantity: 16,
    receivedQuantity: 8,
    status: 'PARTIALLY RECEIVED',
  },
  {
    id: 'PO-DEMO-0003',
    vendor: 'Orion Flat Products',
    poDate: '24 Sep 2026',
    materialCode: 'MAT-DEMO-0001',
    materialName: 'CR Coil',
    specificationRef: 'SPEC-DEMO-0002 · CRCA 0.75 × 1000 · IS 513 D',
    specification: { grade: 'IS 513 D', thickness: 0.75, width: 1000 },
    orderedQuantity: 10,
    receivedQuantity: 10,
    status: 'RECEIVED',
  },
];

export const initialGrns: GrnRecord[] = [
  {
    id: 'GRN-DEMO-0001',
    purchaseOrderId: 'PO-DEMO-0002',
    vendor: 'Summit Metals',
    deliveryChallan: 'DC-DEMO-0001',
    supplierInvoice: 'SINV-DEMO-0001',
    vehicleNumber: 'VEH-DEMO-0001',
    receiptDate: '29 Sep 2026',
    receiptQuantity: 8,
    coilIds: ['COIL-DEMO-0001'],
    status: 'POSTED',
  },
];

export const initialCoils: CoilInventoryLot[] = [
  {
    id: 'COIL-DEMO-0001',
    grnId: 'GRN-DEMO-0001',
    purchaseOrderId: 'PO-DEMO-0002',
    vendor: 'Summit Metals',
    weight: 8,
    grade: 'IS 513 D',
    thickness: 0.85,
    width: 1050,
    length: 1141.889,
    supplierCoilReference: 'SCOIL-DEMO-0001',
    heatBatchNumber: 'HEAT-DEMO-0001',
    specificationRef: 'SPEC-DEMO-0003 · CRCA 0.85 × 1050 · IS 513 D',
    status: 'AVAILABLE',
  },
];

export const initialState: PrototypeState = {
  currentStep: 'sales',
  completedSteps: [],
  requirementStatus: 'not-created',
  replenishmentPath: null,
  sheetInventory: {
    total: 5_000,
    available: 5_000,
    allocated: 0,
    usedInProduction: 0,
    postedConsumption: 0,
    sourceCoilIds: [],
  },
  production: {
    status: 'planned',
    target: 8_000,
    produced: 0,
  },
  finishedGoodsAvailable: 0,
  invoice: {
    status: 'draft',
    quantity: 8_000,
    unitRate: 1_850,
    gstRate: 0.18,
  },
  dispatch: {
    status: 'preparing',
    quantity: 0,
    dispatchedQuantity: 0,
    transporter: '',
    vehicleNumber: '',
    waybill: '',
  },
  purchaseOrders: initialPurchaseOrders,
  grns: initialGrns,
  coils: initialCoils,
  purchaseRequirementCoilIds: [],
  timeline: [
    {
      id: 'order-received',
      title: 'Customer order received',
      detail: 'Northstar · 8,000 Tight Head Barrels',
      tone: 'neutral',
    },
  ],
};

export const formatNumber = (value: number) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);

export const materialShortfall = (available: number, required = orderFixture.quantity) =>
  Math.max(required - available, 0);

export const completionPercent = (produced: number, target: number) =>
  target === 0 ? 0 : Math.min(Math.round((produced / target) * 100), 100);

export const invoiceTotals = (quantity: number, unitRate: number, gstRate: number) => {
  const subtotal = quantity * unitRate;
  const tax = subtotal * gstRate;
  return { subtotal, tax, total: subtotal + tax };
};
