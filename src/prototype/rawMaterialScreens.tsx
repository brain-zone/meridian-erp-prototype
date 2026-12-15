import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert, Badge, Button, Card, DataTable, Field, FlowNode, MetricCard, SectionTitle } from './components';
import {
  materializeCoils,
  validateGrnDraft,
  type CoilRegistrationDraft,
  type GrnDraft,
} from './grnLogic';
import { formatNumber, type CoilInventoryLot, type GrnRecord, type PurchaseOrderFixture, type ReplenishmentPath } from './model';
import { colors, radius } from './theme';

export interface GrnPostPayload {
  draft: GrnDraft;
  po: PurchaseOrderFixture;
}

interface InwardGrnProps {
  purchaseOrders: PurchaseOrderFixture[];
  grns: GrnRecord[];
  coils: CoilInventoryLot[];
  compact: boolean;
  mobile: boolean;
  postGrn: (payload: GrnPostPayload) => string | null;
  openCoilInventory: () => void;
}

const formatMt = (value: number) => `${value.toFixed(3)} MT`;

function nextCoilNumber(coils: CoilInventoryLot[], offset = 1) {
  const highest = coils.reduce((current, coil) => {
    const match = coil.id.match(/(\d+)$/);
    return Math.max(current, match ? Number(match[1]) : 0);
  }, 0);
  return `COIL-DEMO-${String(highest + offset).padStart(4, '0')}`;
}

function createCoilDraft(
  rowId: string,
  coilId: string,
  po: PurchaseOrderFixture,
  weight = '4.000',
): CoilRegistrationDraft {
  return {
    rowId,
    coilId,
    weight,
    grade: po.specification.grade,
    thickness: String(po.specification.thickness),
    width: String(po.specification.width),
    length: '679.406',
    gsm: po.specification.gsm ? String(po.specification.gsm) : '',
    supplierCoilReference: `SCOIL-DEMO-${coilId.split('-').at(-1)}`,
    heatBatchNumber: 'HEAT-DEMO-0002',
  };
}

function emptyDraft(po: PurchaseOrderFixture, coils: CoilInventoryLot[]): GrnDraft {
  return {
    purchaseOrderId: po.id,
    deliveryChallan: 'DC-DEMO-0002',
    supplierInvoice: 'SINV-DEMO-0002',
    vehicleNumber: 'VEH-DEMO-0002',
    receiptDate: '30 Sep 2026',
    receiptQuantity: '8.000',
    coils: [createCoilDraft('coil-row-1', nextCoilNumber(coils), po)],
  };
}

function LabeledInput({
  label,
  value,
  onChangeText,
  placeholder,
  numeric = false,
  compact = false,
  mobile = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  numeric?: boolean;
  compact?: boolean;
  mobile?: boolean;
}) {
  return (
    <View style={[styles.inputGroup, compact && styles.inputGroupCompact, mobile && styles.inputGroupMobile]}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.subtle}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        style={styles.input}
      />
    </View>
  );
}

export function InwardGrnScreen({
  purchaseOrders,
  grns,
  coils,
  compact,
  mobile,
  postGrn,
  openCoilInventory,
}: InwardGrnProps) {
  const [selectedPoId, setSelectedPoId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GrnDraft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [coilErrors, setCoilErrors] = useState<Record<string, string[]>>({});
  const [postedGrnId, setPostedGrnId] = useState<string | null>(null);

  const selectedPo = purchaseOrders.find((po) => po.id === selectedPoId);
  const remaining = selectedPo ? Math.max(selectedPo.orderedQuantity - selectedPo.receivedQuantity, 0) : 0;
  const receiptQuantity = Number(draft?.receiptQuantity) || 0;
  const coilTotal = draft?.coils.reduce((sum, coil) => sum + (Number(coil.weight) || 0), 0) ?? 0;
  const overReceipt = Boolean(selectedPo && receiptQuantity > remaining);
  const weightMatches = receiptQuantity > 0 && Math.abs(coilTotal - receiptQuantity) <= 0.01;

  const choosePo = (po: PurchaseOrderFixture) => {
    setSelectedPoId(po.id);
    setDraft(emptyDraft(po, coils));
    setErrors([]);
    setCoilErrors({});
    setPostedGrnId(null);
  };

  const updateDraft = <K extends keyof GrnDraft>(field: K, value: GrnDraft[K]) => {
    setDraft((current) => current ? { ...current, [field]: value } : current);
    setErrors([]);
  };

  const updateCoil = (rowId: string, field: keyof CoilRegistrationDraft, value: string) => {
    setDraft((current) => current ? {
      ...current,
      coils: current.coils.map((coil) => coil.rowId === rowId ? { ...coil, [field]: value } : coil),
    } : current);
    setCoilErrors((current) => ({ ...current, [rowId]: [] }));
  };

  const addCoil = () => {
    if (!draft || !selectedPo) return;
    const offset = draft.coils.length + 1;
    const remainingForRows = Math.max(receiptQuantity - coilTotal, 0);
    const suggestedWeight = remainingForRows > 0 ? remainingForRows.toFixed(3) : '4.000';
    updateDraft('coils', [
      ...draft.coils,
      createCoilDraft(`coil-row-${Date.now()}`, nextCoilNumber([...coils, ...materializeCoils('DRAFT', selectedPo, draft.coils)], offset - draft.coils.length), selectedPo, suggestedWeight),
    ]);
  };

  const removeCoil = (rowId: string) => {
    if (!draft) return;
    updateDraft('coils', draft.coils.filter((coil) => coil.rowId !== rowId));
  };

  const submit = () => {
    if (!draft) return;
    const result = validateGrnDraft(draft, selectedPo, coils.map((coil) => coil.id));
    setErrors(result.errors);
    setCoilErrors(result.coilErrors);
    if (!result.valid || !selectedPo) return;

    const grnId = postGrn({ draft, po: selectedPo });
    if (grnId) setPostedGrnId(grnId);
  };

  const poRows = purchaseOrders.map((po) => {
    const poRemaining = Math.max(po.orderedQuantity - po.receivedQuantity, 0);
    return [
      <View><Text style={styles.tablePrimary}>{po.id}</Text><Text style={styles.tableSecondary}>{po.poDate}</Text></View>,
      <View><Text style={styles.tablePrimary}>{po.vendor}</Text><Text style={styles.tableSecondary}>{po.materialName}</Text></View>,
      formatMt(po.orderedQuantity),
      formatMt(po.receivedQuantity),
      formatMt(poRemaining),
      <Badge label={po.status} tone={po.status === 'RECEIVED' ? 'neutral' : po.status === 'PARTIALLY RECEIVED' ? 'warning' : 'success'} />,
      <Button label={po.id === selectedPoId ? 'Selected' : 'Select PO'} compact variant={po.id === selectedPoId ? 'primary' : 'secondary'} disabled={po.status === 'RECEIVED'} onPress={() => choosePo(po)} />,
    ];
  });

  if (postedGrnId && selectedPo) {
    const postedGrn = grns.find((grn) => grn.id === postedGrnId);
    const postedCoils = coils.filter((coil) => coil.grnId === postedGrnId);
    const refreshedPo = purchaseOrders.find((po) => po.id === selectedPo.id) ?? selectedPo;
    return (
      <View style={styles.screen}>
        <View style={[styles.screenHeader, mobile && styles.screenHeaderMobile]}>
          <View><Text style={styles.eyebrow}>Raw material flow · Inward GRN</Text><Text style={[styles.screenTitle, mobile && styles.screenTitleMobile]}>{postedGrnId} posted</Text><Text style={styles.screenDescription}>The delivery is registered and each physical coil is now visible as an available inventory lot.</Text></View>
          <Badge label="Posted" tone="success" />
        </View>
        <Card style={styles.successCard}>
          <View style={styles.successIcon}><Text style={styles.successIconText}>✓</Text></View>
          <Text style={styles.successTitle}>{formatMt(postedGrn?.receiptQuantity ?? receiptQuantity)} received</Text>
          <Text style={styles.successDetail}>{postedCoils.length} CR Coils registered against {selectedPo.id}</Text>
          <View style={styles.metricGrid}>
            <MetricCard label="PO ordered" value={formatMt(refreshedPo.orderedQuantity)} />
            <MetricCard label="PO received" value={formatMt(refreshedPo.receivedQuantity)} tone="success" />
            <MetricCard label="PO remaining" value={formatMt(Math.max(refreshedPo.orderedQuantity - refreshedPo.receivedQuantity, 0))} tone="warning" />
          </View>
          <View style={styles.lineageBox}>
            <Text style={styles.lineageTitle}>Visible lineage</Text>
            <Text style={styles.lineageNode}>{selectedPo.id}</Text>
            <Text style={styles.lineageArrow}>↓</Text>
            <Text style={styles.lineageNode}>{postedGrnId}</Text>
            <Text style={styles.lineageArrow}>↓</Text>
            <View style={styles.coilChips}>{postedCoils.map((coil) => <Badge key={coil.id} label={`${coil.id} · ${coil.weight.toFixed(3)} MT`} tone="success" />)}</View>
          </View>
          <View style={[styles.actionRow, mobile && styles.actionRowMobile]}>
            <Button label="View CR Coil Inventory →" style={mobile && styles.buttonMobile} onPress={openCoilInventory} />
          </View>
        </Card>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.screenHeader, mobile && styles.screenHeaderMobile]}>
        <View><Text style={styles.eyebrow}>Raw material flow · Entry point</Text><Text style={[styles.screenTitle, mobile && styles.screenTitleMobile]}>Inward GRN</Text><Text style={styles.screenDescription}>Select an approved Purchase Order, record the partial delivery, and register every physical CR Coil on the truck.</Text></View>
        <Badge label="Interactive prototype" tone="purple" />
      </View>

      <Card>
        <SectionTitle title="Approved Purchase Orders" description="Seeded steel Purchase Orders available for workflow validation." />
        <ScrollView style={styles.horizontalTableScroll} horizontal showsHorizontalScrollIndicator={mobile}>
          <View style={{ minWidth: compact ? 920 : '100%' }}>
            <DataTable headers={['Purchase Order', 'Vendor / Material', 'Ordered', 'Received', 'Remaining', 'Status', '']} widths={[1.5, 1.4, 0.9, 0.9, 0.9, 1.1, 0.9]} rows={poRows} />
          </View>
        </ScrollView>
      </Card>

      {selectedPo && draft ? (
        <>
          <Card>
            <SectionTitle title={`Receive against ${selectedPo.id}`} description="Purchase Order information remains visible while the inward details are captured." />
            <View style={styles.fieldGrid}>
              <Field label="PO Number" value={selectedPo.id} />
              <Field label="Vendor" value={selectedPo.vendor} />
              <Field label="PO Date" value={selectedPo.poDate} />
              <Field label="Material" value={`${selectedPo.materialName} · ${selectedPo.materialCode}`} />
              <Field label="Ordered Quantity" value={formatMt(selectedPo.orderedQuantity)} />
              <Field label="Previously Received" value={formatMt(selectedPo.receivedQuantity)} />
              <Field label="Remaining Quantity" value={formatMt(remaining)} valueStyle={{ color: colors.amber }} />
              <Field label="PO Status" value={selectedPo.status} valueStyle={{ color: colors.green }} />
            </View>
            <View style={[styles.specCard, mobile && styles.specCardMobile]}>
              <View><Text style={styles.specLabel}>SELECTED ITEM / MATERIAL SPECIFICATION</Text><Text style={styles.specValue}>{selectedPo.specificationRef}</Text></View>
              <Badge label="Reference for coil registration" tone="info" />
            </View>
          </Card>

          <Card>
            <SectionTitle title="Delivery & receipt" description="The current receipt is intentionally partial for this walkthrough." />
            <View style={[styles.formGrid, mobile && styles.formGridMobile]}>
              <LabeledInput mobile={mobile} label="Delivery Challan" value={draft.deliveryChallan} onChangeText={(value) => updateDraft('deliveryChallan', value)} />
              <LabeledInput mobile={mobile} label="Supplier Invoice" value={draft.supplierInvoice} onChangeText={(value) => updateDraft('supplierInvoice', value)} />
              <LabeledInput mobile={mobile} label="Vehicle Number" value={draft.vehicleNumber} onChangeText={(value) => updateDraft('vehicleNumber', value)} />
              <LabeledInput mobile={mobile} label="Receipt Date" value={draft.receiptDate} onChangeText={(value) => updateDraft('receiptDate', value)} />
            </View>
            <View style={[styles.partialGrid, mobile && styles.partialGridMobile]}>
              <MetricCard label="PO Quantity" value={formatMt(selectedPo.orderedQuantity)} />
              <MetricCard label="Previously Received" value={formatMt(selectedPo.receivedQuantity)} />
              <View style={[styles.receiptInputCard, mobile && styles.receiptInputCardMobile]}>
                <Text style={styles.inputLabel}>CURRENT RECEIPT · MT</Text>
                <TextInput value={draft.receiptQuantity} onChangeText={(value) => updateDraft('receiptQuantity', value)} keyboardType="decimal-pad" style={styles.receiptInput} />
                <Text style={styles.receiptHint}>Maximum {remaining.toFixed(3)} MT</Text>
              </View>
              <MetricCard label="Remaining After Receipt" value={formatMt(Math.max(remaining - receiptQuantity, 0))} tone={overReceipt ? 'warning' : 'info'} />
            </View>
            {overReceipt ? <Alert title="Over-receipt blocked" tone="danger">Current receipt cannot exceed the Purchase Order remaining quantity of {remaining.toFixed(3)} MT.</Alert> : null}
          </Card>

          <Card>
            <SectionTitle title="Physical coils in this delivery" description="One GRN may register multiple coil inventory lots." action={<Button label="+ Add another coil" compact variant="secondary" onPress={addCoil} />} />
            <View style={styles.coilList}>
              {draft.coils.map((coil, index) => (
                <View key={coil.rowId} style={[styles.coilEditor, coilErrors[coil.rowId]?.length > 0 && styles.coilEditorError]}>
                  <View style={[styles.coilEditorHeader, mobile && styles.coilEditorHeaderMobile]}>
                    <View><Text style={styles.coilNumber}>PHYSICAL COIL {String(index + 1).padStart(2, '0')}</Text><Text style={styles.coilSpecRef}>{selectedPo.specificationRef}</Text></View>
                    {draft.coils.length > 1 ? <Button label="Remove" compact variant="quiet" onPress={() => removeCoil(coil.rowId)} /> : null}
                  </View>
                  <View style={[styles.formGrid, mobile && styles.formGridMobile]}>
                    <LabeledInput mobile={mobile} compact label="Coil ID *" value={coil.coilId} onChangeText={(value) => updateCoil(coil.rowId, 'coilId', value)} />
                    <LabeledInput mobile={mobile} compact numeric label="Weight / Tonnage · MT *" value={coil.weight} onChangeText={(value) => updateCoil(coil.rowId, 'weight', value)} />
                    <View style={[styles.inputGroup, styles.inputGroupCompact, mobile && styles.inputGroupMobile]}>
                      <Text style={styles.inputLabel}>Grade · Item specification *</Text>
                      <View style={styles.gradeSelector}>
                        {[selectedPo.specification.grade, 'IS 513 DD'].map((grade) => (
                          <Pressable key={grade} onPress={() => updateCoil(coil.rowId, 'grade', grade)} style={[styles.gradeOption, coil.grade === grade && styles.gradeOptionSelected]}><Text style={[styles.gradeText, coil.grade === grade && styles.gradeTextSelected]}>{grade}</Text></Pressable>
                        ))}
                      </View>
                    </View>
                    <LabeledInput mobile={mobile} compact numeric label={`Thickness · mm * (Spec ${selectedPo.specification.thickness})`} value={coil.thickness} onChangeText={(value) => updateCoil(coil.rowId, 'thickness', value)} />
                    <LabeledInput mobile={mobile} compact numeric label={`Width · mm * (Spec ${selectedPo.specification.width})`} value={coil.width} onChangeText={(value) => updateCoil(coil.rowId, 'width', value)} />
                    <LabeledInput mobile={mobile} compact numeric label="Coil Length · m * (Prototype)" value={coil.length} onChangeText={(value) => updateCoil(coil.rowId, 'length', value)} />
                    <LabeledInput mobile={mobile} compact numeric label="GSM · Where applicable" value={coil.gsm} onChangeText={(value) => updateCoil(coil.rowId, 'gsm', value)} placeholder="Not applicable" />
                    <LabeledInput mobile={mobile} compact label="Supplier Coil Reference" value={coil.supplierCoilReference} onChangeText={(value) => updateCoil(coil.rowId, 'supplierCoilReference', value)} />
                    <LabeledInput mobile={mobile} compact label="Heat / Batch Number" value={coil.heatBatchNumber} onChangeText={(value) => updateCoil(coil.rowId, 'heatBatchNumber', value)} />
                  </View>
                  {coilErrors[coil.rowId]?.length > 0 ? (
                    <View style={styles.rowErrors}>{coilErrors[coil.rowId].map((error) => <Text key={error} style={styles.errorText}>• {error}</Text>)}</View>
                  ) : null}
                </View>
              ))}
            </View>

            <View style={[styles.reconciliationBar, mobile && styles.reconciliationBarMobile]}>
              <View><Text style={styles.reconciliationLabel}>CURRENT RECEIPT</Text><Text style={styles.reconciliationValue}>{receiptQuantity.toFixed(3)} MT</Text></View>
              <Text style={styles.reconciliationSymbol}>↔</Text>
              <View><Text style={styles.reconciliationLabel}>REGISTERED COILS</Text><Text style={styles.reconciliationValue}>{coilTotal.toFixed(3)} MT</Text></View>
              <Badge label={weightMatches ? 'Weights correspond' : 'Check total'} tone={weightMatches ? 'success' : 'warning'} />
            </View>

            {errors.length > 0 ? (
              <Alert title="GRN cannot be posted" tone="danger">{errors.join(' ')}</Alert>
            ) : null}

            <Alert title="Prototype validation" tone="assumption">Receipt quantity cannot exceed PO remaining quantity. Coil IDs and positive dimensions are required. Registered coil weight must match the receipt within ±0.010 MT.</Alert>
            <View style={[styles.actionRow, mobile && styles.actionRowMobile]}>
              <Button label="Post Prototype GRN" style={mobile && styles.buttonMobile} onPress={submit} />
            </View>
          </Card>
        </>
      ) : (
        <Alert title="Select a Purchase Order" tone="info">Choose an approved steel PO above to begin the Inward GRN experience.</Alert>
      )}
    </View>
  );
}

interface CoilInventoryProps {
  coils: CoilInventoryLot[];
  grns: GrnRecord[];
  replenishmentPath: ReplenishmentPath;
  purchaseRequirementCoilIds: string[];
  compact: boolean;
  mobile: boolean;
  startDecoiling: (coilId: string) => void;
  openGrn: () => void;
}

export function CoilInventoryScreen({ coils, grns, replenishmentPath, purchaseRequirementCoilIds, compact, mobile, startDecoiling, openGrn }: CoilInventoryProps) {
  const [lineageCoilId, setLineageCoilId] = useState<string | null>(coils.at(-1)?.id ?? null);
  const lineageCoil = coils.find((coil) => coil.id === lineageCoilId);
  const totalWeight = coils.reduce((sum, coil) => sum + coil.weight, 0);
  const availableCount = coils.filter((coil) => coil.status === 'AVAILABLE').length;

  const rows = coils.map((coil) => {
    const eligibleForPath = replenishmentPath !== 'purchase-coil' || purchaseRequirementCoilIds.includes(coil.id);
    return [
    <View><Text style={styles.tablePrimary}>{coil.id}</Text><Button label="Lineage" compact variant="quiet" onPress={() => setLineageCoilId(coil.id)} /></View>,
    <View><Text style={styles.tablePrimary}>{coil.grnId}</Text><Text style={styles.tableSecondary}>{coil.purchaseOrderId}</Text></View>,
    coil.vendor,
    formatMt(coil.weight),
    <View><Text style={styles.tablePrimary}>{coil.grade}</Text><Text style={styles.tableSecondary}>{coil.thickness}mm × {coil.width}mm</Text></View>,
    <Badge label={coil.status} tone={coil.status === 'AVAILABLE' ? 'success' : 'info'} />,
    <Button label={coil.status === 'PROCESSED' ? 'Processed' : 'Decoil'} compact disabled={coil.status !== 'AVAILABLE' || !eligibleForPath} onPress={() => startDecoiling(coil.id)} />,
  ];
  });

  return (
    <View style={styles.screen}>
      <View style={[styles.screenHeader, mobile && styles.screenHeaderMobile]}>
        <View><Text style={styles.eyebrow}>Raw Material Inventory</Text><Text style={[styles.screenTitle, mobile && styles.screenTitleMobile]}>CR Coil Inventory</Text><Text style={styles.screenDescription}>Every physical coil registered through Inward GRN appears as an independently selectable inventory lot.</Text></View>
        <Button label="+ Create Inward GRN" style={mobile && styles.buttonMobile} variant="secondary" onPress={openGrn} />
      </View>
      <View style={styles.metricGrid}>
        <MetricCard label="Physical coils" value={formatNumber(coils.length)} detail="Individual inventory lots" />
        <MetricCard label="Available" value={formatNumber(availableCount)} detail="Selectable for decoiling" tone="success" />
        <MetricCard label="Registered weight" value={formatMt(totalWeight)} detail="Prototype total" tone="info" />
      </View>
      <Card>
        <SectionTitle title="Registered CR Coils" description="New coils appear immediately after a GRN is posted." />
        <ScrollView style={styles.horizontalTableScroll} horizontal showsHorizontalScrollIndicator={mobile}>
          <View style={{ minWidth: compact ? 960 : '100%' }}>
            <DataTable headers={['Coil ID', 'GRN / PO', 'Vendor', 'Weight', 'Specification', 'Status', '']} widths={[1, 1.25, 1, 0.8, 1.25, 1.2, 0.75]} rows={rows} />
          </View>
        </ScrollView>
      </Card>
      {replenishmentPath === 'purchase-coil' ? (
        <Alert title="Purchase-path coil selection" tone="info">Only coils registered by the GRN posted after REQ-DEMO-0001 can be selected for this replenishment path.</Alert>
      ) : null}
      {lineageCoil ? (
        <Card>
          <SectionTitle title={`Traceability · ${lineageCoil.id}`} description="The proposed visible lineage for a physical coil." />
          <View style={styles.flowGrid}>
            <FlowNode number={1} title={lineageCoil.purchaseOrderId} detail={lineageCoil.vendor} complete />
            <FlowNode number={2} title={lineageCoil.grnId} detail={`${formatMt(grns.find((grn) => grn.id === lineageCoil.grnId)?.receiptQuantity ?? 0)} received`} complete />
            <FlowNode number={3} title={lineageCoil.id} detail={`${formatMt(lineageCoil.weight)} · ${lineageCoil.status}`} active />
            <FlowNode number={4} title="Decoiling Run" detail="Next workflow hand-off" />
            <FlowNode number={5} title="CRCA Sheet Lot" detail="Created after decoiling" />
          </View>
          <View style={[styles.actionRow, mobile && styles.actionRowMobile]}><Button label={lineageCoil.status === 'PROCESSED' ? `${lineageCoil.id} processed` : `Decoil ${lineageCoil.id} →`} style={mobile && styles.buttonMobile} disabled={lineageCoil.status !== 'AVAILABLE' || (replenishmentPath === 'purchase-coil' && !purchaseRequirementCoilIds.includes(lineageCoil.id))} onPress={() => startDecoiling(lineageCoil.id)} /></View>
        </Card>
      ) : null}
    </View>
  );
}

interface DecoilingHandoffProps {
  coil?: CoilInventoryLot;
  grn?: GrnRecord;
  sheetOutput: number;
  mobile: boolean;
  processCoil: () => void;
  backToInventory: () => void;
  backToReplenishment: () => void;
}

export function DecoilingHandoffScreen({ coil, grn, sheetOutput, mobile, processCoil, backToInventory, backToReplenishment }: DecoilingHandoffProps) {
  if (!coil) {
    return (
      <View style={styles.screen}>
        <View style={[styles.screenHeader, mobile && styles.screenHeaderMobile]}><View><Text style={styles.eyebrow}>Raw material transformation</Text><Text style={[styles.screenTitle, mobile && styles.screenTitleMobile]}>Decoiling</Text><Text style={styles.screenDescription}>Select an available physical coil from CR Coil Inventory to begin.</Text></View><Badge label="Select a coil" tone="purple" /></View>
        <Alert title="No coil selected" tone="info">Choose a registered coil from inventory and press DECOIL.</Alert>
        <View style={[styles.actionRow, mobile && styles.actionRowMobile]}><Button label="Open CR Coil Inventory" style={mobile && styles.buttonMobile} onPress={backToInventory} /></View>
      </View>
    );
  }

  const processed = coil.status === 'PROCESSED';

  return (
    <View style={styles.screen}>
      <View style={[styles.screenHeader, mobile && styles.screenHeaderMobile]}>
        <View><Text style={styles.eyebrow}>Raw material transformation</Text><Text style={[styles.screenTitle, mobile && styles.screenTitleMobile]}>Decoiling · {coil.id}</Text><Text style={styles.screenDescription}>The selected physical coil retains its Purchase Order and GRN lineage through processing.</Text></View>
        <Badge label={processed ? 'Processed' : 'Ready to process'} tone="success" />
      </View>
      <Card tone="dark">
        <Text style={styles.darkEyebrow}>SELECTED CR COIL</Text>
        <Text style={styles.darkTitle}>{coil.id}</Text>
        <Text style={styles.darkDescription}>{coil.vendor} · {formatMt(coil.weight)} · {coil.grade}</Text>
        <View style={styles.darkFields}>
          <Field label="GRN" value={coil.grnId} valueStyle={{ color: '#FFFFFF' }} />
          <Field label="Purchase Order" value={coil.purchaseOrderId} valueStyle={{ color: '#FFFFFF' }} />
          <Field label="Dimensions" value={`${coil.thickness}mm × ${coil.width}mm`} valueStyle={{ color: '#FFFFFF' }} />
          <Field label="Prototype Length" value={`${coil.length} m`} valueStyle={{ color: '#FFFFFF' }} />
        </View>
      </Card>
      <Card>
        <SectionTitle title="Material lineage" description="The simplified sheet output remains linked to its registered source coil." />
        <View style={styles.flowGrid}>
          <FlowNode number={1} title={coil.purchaseOrderId} detail={coil.vendor} complete />
          <FlowNode number={2} title={coil.grnId} detail={`${formatMt(grn?.receiptQuantity ?? 0)} receipt`} complete />
          <FlowNode number={3} title={coil.id} detail={`${formatMt(coil.weight)} · ${coil.status}`} complete />
          <FlowNode number={4} title="Decoiling Run" detail={processed ? 'Processing complete' : 'Coil selected'} active={!processed} complete={processed} />
          <FlowNode number={5} title="CRCA Sheet Lot" detail={processed ? 'Output added to availability' : `${formatNumber(sheetOutput)} sheets expected`} complete={processed} />
        </View>
      </Card>
      <Alert title="Simplified demo assumption" tone="assumption">This transition covers the current sheet shortfall from one whole coil. It does not calculate theoretical yield, scrap, variance or partial coil consumption.</Alert>
      <View style={[styles.actionRow, mobile && styles.actionRowMobile]}>
        <Button label="← Back to CR Coil Inventory" style={mobile && styles.buttonMobile} variant="secondary" onPress={backToInventory} />
        {processed ? (
          <Button label="Return to material replenishment →" style={mobile && styles.buttonMobile} onPress={backToReplenishment} />
        ) : (
          <Button label={`Process coil · add ${formatNumber(sheetOutput)} sheets`} style={mobile && styles.buttonMobile} disabled={sheetOutput <= 0} onPress={processCoil} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { width: '100%', maxWidth: '100%', minWidth: 0, gap: 18, paddingBottom: 40 },
  screenHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 },
  screenHeaderMobile: { flexDirection: 'column', gap: 10 },
  eyebrow: { color: colors.blue, fontSize: 11, lineHeight: 15, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  screenTitle: { color: colors.ink, fontSize: 28, lineHeight: 35, fontWeight: '800', marginTop: 5 },
  screenTitleMobile: { fontSize: 23, lineHeight: 29 },
  screenDescription: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 6, maxWidth: 780 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fieldGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 20 },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  formGridMobile: { flexDirection: 'column', flexWrap: 'nowrap' },
  inputGroup: { flex: 1, minWidth: 220 },
  inputGroupCompact: { minWidth: 180 },
  inputGroupMobile: { minWidth: 0, width: '100%' },
  inputLabel: { color: colors.ink, fontSize: 11, lineHeight: 15, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 43, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, paddingHorizontal: 11, paddingVertical: 9, color: colors.ink, backgroundColor: colors.surface, fontSize: 13 },
  tablePrimary: { color: colors.ink, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  tableSecondary: { color: colors.muted, fontSize: 11, lineHeight: 15, marginTop: 2 },
  horizontalTableScroll: { width: '100%', maxWidth: '100%' },
  specCard: { marginTop: 18, backgroundColor: colors.blueSoft, borderColor: '#C8D8FF', borderWidth: 1, borderRadius: radius.sm, padding: 14, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  specCardMobile: { flexDirection: 'column', alignItems: 'flex-start' },
  specLabel: { color: colors.blue, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  specValue: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '700', marginTop: 3 },
  partialGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 18 },
  partialGridMobile: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  receiptInputCard: { flex: 1, minWidth: 170, minHeight: 116, padding: 18, borderRadius: radius.md, borderWidth: 2, borderColor: colors.blue, backgroundColor: colors.blueSoft },
  receiptInputCardMobile: { flexGrow: 0, flexShrink: 0, minWidth: 0, width: '100%' },
  receiptInput: { color: colors.ink, fontSize: 25, lineHeight: 31, fontWeight: '800', borderBottomWidth: 1, borderBottomColor: '#9CB7F7', paddingVertical: 4 },
  receiptHint: { color: colors.muted, fontSize: 11, marginTop: 5 },
  coilList: { gap: 12 },
  coilEditor: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 16, backgroundColor: colors.surfaceAlt },
  coilEditorError: { borderColor: colors.red, backgroundColor: '#FFF9F9' },
  coilEditorHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
  coilEditorHeaderMobile: { flexDirection: 'column' },
  coilNumber: { color: colors.ink, fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  coilSpecRef: { color: colors.blue, fontSize: 10, lineHeight: 14, marginTop: 3 },
  gradeSelector: { minHeight: 43, flexDirection: 'row', padding: 3, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, backgroundColor: colors.surface },
  gradeOption: { flex: 1, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  gradeOptionSelected: { backgroundColor: colors.blueSoft },
  gradeText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  gradeTextSelected: { color: colors.blue, fontWeight: '800' },
  rowErrors: { marginTop: 10, padding: 10, borderRadius: radius.sm, backgroundColor: colors.redSoft },
  errorText: { color: colors.red, fontSize: 11, lineHeight: 17 },
  reconciliationBar: { marginVertical: 16, padding: 16, borderRadius: radius.sm, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  reconciliationBarMobile: { flexDirection: 'column', alignItems: 'stretch' },
  reconciliationLabel: { color: colors.muted, fontSize: 9, fontWeight: '800' },
  reconciliationValue: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 3 },
  reconciliationSymbol: { color: colors.blue, fontSize: 21, fontWeight: '800' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  actionRowMobile: { flexDirection: 'column', alignItems: 'stretch' },
  buttonMobile: { width: '100%' },
  successCard: { alignItems: 'center', paddingVertical: 30 },
  successIcon: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  successIconText: { color: colors.green, fontSize: 27, fontWeight: '900' },
  successTitle: { color: colors.ink, fontSize: 26, fontWeight: '800', marginTop: 15 },
  successDetail: { color: colors.muted, fontSize: 14, marginTop: 5, marginBottom: 22 },
  lineageBox: { width: '100%', marginTop: 20, padding: 18, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignItems: 'center' },
  lineageTitle: { color: colors.muted, fontSize: 10, fontWeight: '800', marginBottom: 10 },
  lineageNode: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  lineageArrow: { color: colors.blue, fontSize: 18, fontWeight: '800', marginVertical: 2 },
  coilChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  flowGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  darkEyebrow: { color: '#8EC5E8', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  darkTitle: { color: '#FFFFFF', fontSize: 30, fontWeight: '800', marginTop: 6 },
  darkDescription: { color: '#B8C9D5', fontSize: 14, marginTop: 4 },
  darkFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, marginTop: 22 },
});
