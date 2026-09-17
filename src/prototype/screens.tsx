import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  Field,
  FlowNode,
  MetricCard,
  ProgressBar,
  SectionTitle,
} from './components';
import {
  completionPercent,
  formatCurrency,
  formatNumber,
  initialMaterials,
  invoiceTotals,
  materialShortfall,
  orderFixture,
  type PrototypeState,
  type ReplenishmentPath,
  type WorkflowStep,
} from './model';
import { colors, radius } from './theme';
import {
  canConfirmDispatch,
  eligibleDispatchQuantity,
  remainingInvoiceQuantity,
} from './workflowLogic';

interface BaseScreenProps {
  state: PrototypeState;
  compact: boolean;
  mobile: boolean;
  navigate: (step: WorkflowStep) => void;
}

function ScreenHeader({
  eyebrow,
  title,
  description,
  badge,
  badgeTone = 'neutral',
}: {
  eyebrow: string;
  title: string;
  description: string;
  badge: string;
  badgeTone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';
}) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <View style={[styles.screenHeader, mobile && styles.screenHeaderMobile]}>
      <View style={[styles.screenHeaderCopy, mobile && styles.screenHeaderCopyMobile]}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text style={[styles.screenTitle, mobile && styles.screenTitleMobile]}>{title}</Text>
        <Text style={styles.screenDescription}>{description}</Text>
      </View>
      <Badge label={badge} tone={badgeTone} />
    </View>
  );
}

function ActionRow({ children }: { children: React.ReactNode }) {
  const mobile = useWindowDimensions().width < 768;
  return <View style={[styles.actionRow, mobile && styles.actionRowMobile]}>{children}</View>;
}

export function SalesOrderScreen({ state, compact, mobile, navigate }: BaseScreenProps) {
  const [showSpec, setShowSpec] = useState(false);
  const shortfall = state.requirementStatus === 'fulfilled' ? 0 : materialShortfall(state.sheetInventory.total);

  const crcaPosition = (() => {
    if (state.sheetInventory.postedConsumption > 0) return <Badge label="Consumption posted" tone="purple" />;
    if (state.sheetInventory.usedInProduction > 0) return <Badge label="Used in production" tone="warning" />;
    if (state.sheetInventory.allocated > 0) return <Badge label="Allocated" tone="info" />;
    if (state.sheetInventory.available >= orderFixture.quantity) return <Badge label="Sufficient" tone="success" />;
    return <Badge label={`Short ${formatNumber(materialShortfall(state.sheetInventory.available))}`} tone="warning" />;
  })();

  const materialRows = initialMaterials.map((material) => {
    const available = material.id === 'crca' ? state.sheetInventory.available : material.available;
    const gap = materialShortfall(available, material.required);
    return [
      <Text style={styles.tablePrimary}>{material.name}</Text>,
      `${formatNumber(material.required)} ${material.unit}`,
      `${formatNumber(available)} ${material.unit}`,
      material.id === 'crca' ? crcaPosition : gap > 0 ? <Badge label={`Short ${formatNumber(gap)}`} tone="warning" /> : <Badge label="Sufficient" tone="success" />,
    ];
  });

  return (
    <View style={styles.screen}>
      <ScreenHeader
        eyebrow="Sales order · First workflow"
        title={`${orderFixture.customerShort} · ${orderFixture.product}`}
        description="A realistic customer order that drives material planning, production, invoicing and dispatch."
        badge={shortfall > 0 ? 'Material check required' : 'Material ready'}
        badgeTone={shortfall > 0 ? 'warning' : 'success'}
      />

      <View style={styles.metricGrid}>
        <MetricCard label="Order quantity" value={formatNumber(orderFixture.quantity)} detail="Finished barrels" />
        <MetricCard label="Required delivery" value={orderFixture.deliveryDate} detail={orderFixture.shipTo} />
        <MetricCard
          label="Material position"
          value={state.sheetInventory.postedConsumption > 0 ? 'Posted' : state.sheetInventory.usedInProduction > 0 ? 'Used' : state.sheetInventory.allocated > 0 ? 'Allocated' : shortfall > 0 ? `${formatNumber(shortfall)} short` : 'Ready'}
          detail="CRCA Body Sheet state"
          tone={shortfall > 0 ? 'warning' : 'success'}
        />
      </View>

      <Card>
        <SectionTitle title="Order information" description="Illustrative order fields." />
        <View style={styles.fieldGrid}>
          <Field label="Sales order" value={orderFixture.id} />
          <Field label="Customer PO" value={orderFixture.customerPo} />
          <Field label="Customer" value={orderFixture.customer} />
          <Field label="Ship to" value={orderFixture.shipTo} />
          <Field label="Product" value={orderFixture.product} />
          <Field label="Quantity" value={`${formatNumber(orderFixture.quantity)} Nos`} />
          <Field label="Product specification" value={orderFixture.specification} />
          <Field label="BOM reference" value={orderFixture.bomReference} />
        </View>
        <ActionRow>
          <Button label={showSpec ? 'Hide BOM / specification' : 'View BOM / specification'} variant="secondary" onPress={() => setShowSpec((value) => !value)} />
          <Button label="Check material availability →" onPress={() => navigate('replenishment')} />
        </ActionRow>
      </Card>

      {showSpec ? (
        <Card tone="subtle">
          <SectionTitle title="Prototype BOM & specification" description="Fixture content intended to prompt correction—not an approved manufacturing recipe." />
          <View style={styles.fieldGrid}>
            <Field label="Body material" value="CRCA Body Sheet" />
            <Field label="Prototype usage" value="1 body sheet / barrel" />
            <Field label="Closure" value="Closed Mouth · 2 openings" />
            <Field label="Specification status" value="Stakeholder validation required" valueStyle={{ color: colors.purple }} />
          </View>
          <Alert title="Prototype assumption" tone="assumption">
            The material quantities and specification references are fictional manufacturing examples.
          </Alert>
        </Card>
      ) : null}

      <Card>
        <SectionTitle title="Material availability preview" description="Enough detail to make the shortage immediately understandable." />
        <ScrollView style={styles.horizontalTableScroll} horizontal={mobile} showsHorizontalScrollIndicator={mobile}>
          <View style={mobile ? styles.mobileTable : styles.tableFill}>
            <DataTable
              headers={compact ? ['Material', 'Required', 'Position'] : ['Material', 'Required', 'Available', 'Position']}
              widths={compact ? [1.5, 1, 1] : [1.6, 1, 1, 1]}
              rows={materialRows.map((row) => (compact ? [row[0], row[1], row[3]] : row))}
            />
          </View>
        </ScrollView>
        <View style={styles.alertGap}>
          {shortfall > 0 ? (
            <Alert title="Material shortage" tone="warning">
              {formatNumber(shortfall)} CRCA Body Sheets must become available before the full order can be released to production.
            </Alert>
          ) : (
            <Alert title="Material ready" tone="success">
              The prototype now shows sufficient material for the order quantity.
            </Alert>
          )}
        </View>
      </Card>
    </View>
  );
}

interface ReplenishmentProps extends BaseScreenProps {
  selectPath: (path: ReplenishmentPath) => void;
  raiseRequirement: () => void;
  openGrn: () => void;
  openCoilInventory: () => void;
}

export function ReplenishmentScreen({
  state,
  compact,
  navigate,
  selectPath,
  raiseRequirement,
  openGrn,
  openCoilInventory,
}: ReplenishmentProps) {
  const shortfall = state.requirementStatus === 'fulfilled' ? 0 : materialShortfall(state.sheetInventory.total);
  const ready = state.requirementStatus === 'fulfilled';
  const availableCoils = state.coils.filter((coil) => coil.status === 'AVAILABLE');
  const purchaseSourceCoil = state.coils.find((coil) => state.purchaseRequirementCoilIds.includes(coil.id));

  return (
    <View style={styles.screen}>
      <ScreenHeader
        eyebrow={`Material plan · ${orderFixture.id}`}
        title="Material availability & replenishment"
        description="Shows the shortage and preserves the distinction between using an available coil and purchasing a suitable coil."
        badge={ready ? 'Ready for production' : 'Shortfall'}
        badgeTone={ready ? 'success' : 'warning'}
      />

      <View style={styles.metricGrid}>
        <MetricCard label="Required CRCA sheets" value={formatNumber(orderFixture.quantity)} detail="Prototype BOM requirement" />
        <MetricCard
          label="Freely available sheets"
          value={formatNumber(state.sheetInventory.available)}
          detail={state.sheetInventory.usedInProduction > 0 ? `${formatNumber(state.sheetInventory.usedInProduction)} used in production` : state.sheetInventory.allocated > 0 ? `${formatNumber(state.sheetInventory.allocated)} allocated` : 'Before production allocation'}
          tone={state.sheetInventory.available > 0 ? 'success' : 'default'}
        />
        <MetricCard label="Shortfall" value={formatNumber(shortfall)} detail="CRCA Body Sheets" tone={ready ? 'success' : 'warning'} />
      </View>

      <Card>
        <SectionTitle title="How can the shortfall be replenished?" description="Choose a scenario to test the proposed terminology and flow." />
        <View style={[styles.pathGrid, compact && styles.pathGridCompact]}>
          <Pressable
            onPress={() => selectPath('existing-coil')}
            style={[styles.pathCard, state.replenishmentPath === 'existing-coil' && styles.pathCardSelected]}
          >
            <View style={styles.pathHeader}>
              <View style={styles.pathIcon}><Text style={styles.pathIconText}>A</Text></View>
              <Badge label="Suitable coil available" tone="success" />
            </View>
            <Text style={styles.pathTitle}>Use an available CR Coil</Text>
            <Text style={styles.pathDescription}>A coil matching the required grade and dimensions is already in Raw Material Inventory.</Text>
            <View style={styles.pathFlow}>
              <Text style={styles.pathFlowText}>CR Coil available</Text>
              <Text style={styles.pathArrow}>↓</Text>
              <Text style={styles.pathFlowText}>Decoiling</Text>
              <Text style={styles.pathArrow}>↓</Text>
              <Text style={styles.pathFlowText}>CRCA Sheets</Text>
            </View>
            <View style={styles.pathFacts}>
              <Field label="Available registered coils" value={formatNumber(availableCoils.length)} />
              <Field label="Expected output" value={`${formatNumber(shortfall)} Nos`} />
            </View>
          </Pressable>

          <Pressable
            onPress={() => selectPath('purchase-coil')}
            style={[styles.pathCard, state.replenishmentPath === 'purchase-coil' && styles.pathCardSelected]}
          >
            <View style={styles.pathHeader}>
              <View style={[styles.pathIcon, { backgroundColor: colors.amberSoft }]}><Text style={[styles.pathIconText, { color: colors.amber }]}>B</Text></View>
              <Badge label="Suitable coil unavailable" tone="warning" />
            </View>
            <Text style={styles.pathTitle}>Purchase and receive a suitable CR Coil</Text>
            <Text style={styles.pathDescription}>No compatible coil exists, so the material must be requested and received before decoiling.</Text>
            <View style={styles.pathFlow}>
              <Text style={styles.pathFlowText}>Purchase requirement / receipt</Text>
              <Text style={styles.pathArrow}>↓</Text>
              <Text style={styles.pathFlowText}>CR Coil</Text>
              <Text style={styles.pathArrow}>↓</Text>
              <Text style={styles.pathFlowText}>Decoiling → CRCA Sheets</Text>
            </View>
            <View style={styles.pathFacts}>
              <Field label="Requirement" value={state.requirementStatus === 'not-created' ? 'Not raised' : 'REQ-DEMO-0001'} />
              <Field label="Receipt / source coil" value={purchaseSourceCoil ? `${purchaseSourceCoil.grnId} · ${purchaseSourceCoil.id}` : 'Post in Inward GRN'} />
            </View>
          </Pressable>
        </View>

        {state.replenishmentPath ? (
          <View style={styles.selectedPathActions}>
            <Alert title="Traceable replenishment path" tone="assumption">
              {state.replenishmentPath === 'existing-coil'
                ? 'Select an available registered coil, verify its PO and GRN lineage, then process it in Decoiling.'
                : 'Raise the requirement, post the receipt in the implemented GRN screen, then select that newly registered coil for Decoiling.'}
            </Alert>
            <ActionRow>
              {state.replenishmentPath === 'purchase-coil' && state.requirementStatus === 'not-created' ? (
                <Button label="Create purchase requirement" variant="secondary" onPress={raiseRequirement} />
              ) : null}
              {state.replenishmentPath === 'existing-coil' ? (
                <Button label="Select registered coil →" onPress={openCoilInventory} disabled={ready} />
              ) : state.requirementStatus === 'raised' && state.purchaseRequirementCoilIds.length === 0 ? (
                <Button label="Open Inward GRN →" onPress={openGrn} />
              ) : state.requirementStatus === 'raised' ? (
                <Button label="Select received coil →" onPress={openCoilInventory} />
              ) : null}
            </ActionRow>
          </View>
        ) : (
          <Text style={styles.helperText}>Select either path to explore how the product should explain replenishment.</Text>
        )}
      </Card>

      <Card>
        <SectionTitle title="Material readiness" description="Visible state for the current sales order." />
        <View style={styles.flowGrid}>
          <FlowNode number={1} title="Demand identified" detail="8,000 sheets required" complete />
          <FlowNode number={2} title="Shortfall covered" detail={ready ? '3,000 sheets added' : 'Choose a replenishment path'} active={!ready} complete={ready} />
          <FlowNode number={3} title="Production ready" detail={ready ? 'Material available' : 'Waiting for sheets'} active={ready} />
        </View>
        <View style={styles.alertGap}>
          {ready ? (
            <Alert title="Material available" tone="success">
              CRCA Sheet Inventory now covers the prototype order from source coil {state.sheetInventory.sourceCoilIds.at(-1)}. Continue to the floor experience.
            </Alert>
          ) : (
            <Alert title="Production not yet ready" tone="warning">
              The full-order material shortage remains visible until one replenishment path is completed.
            </Alert>
          )}
        </View>
        <ActionRow>
          <Button label="← Back to sales order" variant="secondary" onPress={() => navigate('sales')} />
          <Button label="Continue to production →" disabled={!ready} onPress={() => navigate('production')} />
        </ActionRow>
      </Card>
    </View>
  );
}

interface ProductionProps extends BaseScreenProps {
  startProduction: () => void;
  updateProduction: (quantity: number) => void;
}

export function ProductionScreen({ state, mobile, navigate, startProduction, updateProduction }: ProductionProps) {
  const [showUpdate, setShowUpdate] = useState(false);
  const [quantityText, setQuantityText] = useState(String(state.production.produced || 5_400));
  const production = state.production;
  const percent = completionPercent(production.produced, production.target);
  const remaining = Math.max(production.target - production.produced, 0);
  const materialReady = state.sheetInventory.total >= production.target || production.status !== 'planned';

  const submitUpdate = () => {
    const value = Math.max(0, Math.min(Number(quantityText.replace(/,/g, '')) || 0, production.target));
    updateProduction(value);
    setShowUpdate(false);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        eyebrow="Factory floor · Day shift · 07:00–15:00"
        title={`${orderFixture.customerShort} · ${orderFixture.product}`}
        description="A high-visibility floor view focused on target, progress, remaining work and material state."
        badge={production.status}
        badgeTone={production.status === 'completed' ? 'success' : production.status === 'in-progress' ? 'info' : 'neutral'}
      />

      {!materialReady ? (
        <Alert title="Material shortage" tone="warning">
          The planned quantity cannot start. Return to Material Replenishment to cover the CRCA Sheet shortfall.
        </Alert>
      ) : null}

      <Card tone="dark">
        <View style={[styles.floorHeader, mobile && styles.floorHeaderMobile]}>
          <View>
            <Text style={styles.floorEyebrow}>DAY SHIFT · CELL M1</Text>
            <Text style={styles.floorTitle}>200L Tight Head Barrel</Text>
            <Text style={styles.floorCustomer}>Northstar · {orderFixture.id}</Text>
          </View>
          <Badge label={production.status} tone={production.status === 'completed' ? 'success' : 'info'} />
        </View>
        <View style={[styles.floorMetrics, mobile && styles.floorMetricsMobile]}>
          <View style={[styles.floorMetric, mobile && styles.floorMetricMobile]}><Text style={styles.floorMetricLabel}>TARGET</Text><Text style={styles.floorMetricValue}>{formatNumber(production.target)}</Text></View>
          <View style={[styles.floorMetric, mobile && styles.floorMetricMobile]}><Text style={styles.floorMetricLabel}>PRODUCED</Text><Text style={styles.floorMetricValue}>{formatNumber(production.produced)}</Text></View>
          <View style={[styles.floorMetric, mobile && styles.floorMetricMobile]}><Text style={styles.floorMetricLabel}>REMAINING</Text><Text style={styles.floorMetricValue}>{formatNumber(remaining)}</Text></View>
          <View style={[styles.floorMetric, mobile && styles.floorMetricMobile]}><Text style={styles.floorMetricLabel}>COMPLETE</Text><Text style={styles.floorMetricValue}>{percent}%</Text></View>
        </View>
        <ProgressBar value={percent} />
        <View style={[styles.floorActions, mobile && styles.floorActionsMobile]}>
          {production.status === 'planned' ? (
            <Button label="Start production" disabled={!materialReady} onPress={startProduction} />
          ) : production.status === 'in-progress' ? (
            <>
              <Button label="Update production" onPress={() => { setQuantityText(String(production.produced || 5_400)); setShowUpdate(true); }} />
              <Button label="Complete remaining quantity" variant="secondary" onPress={() => updateProduction(production.target)} />
            </>
          ) : (
            <Button label="Create invoice →" onPress={() => navigate('invoice')} />
          )}
        </View>
      </Card>

      {showUpdate ? (
        <Card style={styles.inlineEditor}>
          <SectionTitle title="Update produced quantity" description="Enter the cumulative good output for this prototype shift." />
          <Text style={styles.inputLabel}>Produced quantity</Text>
          <TextInput
            accessibilityLabel="Produced quantity"
            keyboardType="numeric"
            value={quantityText}
            onChangeText={setQuantityText}
            style={styles.input}
          />
          <ActionRow>
            <Button label="Cancel" variant="secondary" onPress={() => setShowUpdate(false)} />
            <Button label="Save production update" onPress={submitUpdate} />
          </ActionRow>
        </Card>
      ) : null}

      <Card>
        <SectionTitle title="CRCA Sheet material state" description="Display-only state progression; this is not a production inventory engine." />
        <View style={styles.metricGrid}>
          <MetricCard label="Available" value={formatNumber(state.sheetInventory.available)} detail="Free for another plan" tone={state.sheetInventory.available > 0 ? 'success' : 'default'} />
          <MetricCard label="Allocated" value={formatNumber(state.sheetInventory.allocated)} detail="Reserved for this shift" tone={state.sheetInventory.allocated > 0 ? 'info' : 'default'} />
          <MetricCard label="Used in production" value={formatNumber(state.sheetInventory.usedInProduction)} detail="Awaiting posting trigger" tone={state.sheetInventory.usedInProduction > 0 ? 'warning' : 'default'} />
          <MetricCard label="Posted consumption" value={formatNumber(state.sheetInventory.postedConsumption)} detail="After prototype closure" />
        </View>
        <View style={styles.alertGap}>
          <Alert title="Prototype assumption" tone="assumption">
            Used CRCA sheets are not shown as freely available after production. Prototype simulation posts their consumption at operational closure. Consumption posting at dispatch is a demo assumption.
          </Alert>
        </View>
      </Card>

      <Card>
        <SectionTitle title="Production context" description="The minimum information proposed for a floor terminal." />
        <View style={styles.fieldGrid}>
          <Field label="Customer" value={orderFixture.customerShort} />
          <Field label="Product" value={orderFixture.product} />
          <Field label="Specification" value={orderFixture.specification} />
          <Field label="BOM reference" value={orderFixture.bomReference} />
          <Field label="Material" value={materialReady ? 'Available / allocated' : 'Shortfall'} valueStyle={{ color: materialReady ? colors.green : colors.amber }} />
          <Field label="Prototype line" value="Cell M1 · Barrel assembly" />
        </View>
        <ActionRow>
          <Button label="← Material replenishment" variant="secondary" onPress={() => navigate('replenishment')} />
          <Button label="Continue to invoice →" disabled={production.status !== 'completed'} onPress={() => navigate('invoice')} />
        </ActionRow>
      </Card>
    </View>
  );
}

interface InvoiceProps extends BaseScreenProps {
  setInvoiceQuantity: (quantity: number) => void;
  generateInvoice: () => void;
}

export function InvoiceScreen({ state, mobile, navigate, setInvoiceQuantity, generateInvoice }: InvoiceProps) {
  const [quantityText, setQuantityText] = useState(String(state.invoice.quantity));
  const invoiceLocked = state.invoice.status === 'ready';
  const totals = useMemo(
    () => invoiceTotals(state.invoice.quantity, state.invoice.unitRate, state.invoice.gstRate),
    [state.invoice],
  );
  const eligible = state.finishedGoodsAvailable > 0 && state.invoice.quantity <= state.finishedGoodsAvailable;

  const applyQuantity = () => {
    if (invoiceLocked) return;
    const value = Math.max(0, Math.min(Number(quantityText.replace(/,/g, '')) || 0, state.finishedGoodsAvailable));
    setInvoiceQuantity(value);
    setQuantityText(String(value));
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        eyebrow={`Commercial document · ${orderFixture.id}`}
        title={state.invoice.reference ?? 'Prototype invoice draft'}
        description="Enough invoice detail to validate the hand-off from completed production to dispatch."
        badge={state.invoice.status === 'ready' ? 'Ready for dispatch' : 'Draft'}
        badgeTone={state.invoice.status === 'ready' ? 'success' : 'warning'}
      />

      <View style={styles.metricGrid}>
        <MetricCard label="Finished goods available" value={formatNumber(state.finishedGoodsAvailable)} detail="200L Tight Head Barrels" tone={state.finishedGoodsAvailable > 0 ? 'success' : 'warning'} />
        <MetricCard label="Invoice quantity" value={formatNumber(state.invoice.quantity)} detail="Dispatch proposal" />
        <MetricCard label="Prototype total" value={formatCurrency(totals.total)} detail="Includes GST placeholder" tone="info" />
      </View>

      <Card>
        <SectionTitle title="Invoice references" description="Illustrative invoice references." />
        <View style={styles.fieldGrid}>
          <Field label="Customer" value={orderFixture.customer} />
          <Field label="Sales order" value={orderFixture.id} />
          <Field label="Customer PO" value={orderFixture.customerPo} />
          <Field label="Ship to" value={orderFixture.shipTo} />
          <Field label="Product" value={orderFixture.product} />
          <Field label="BOM / specification" value={orderFixture.bomReference} />
        </View>
      </Card>

      <Card>
        <SectionTitle title="Invoice lines" description="Prototype calculation only—not tax or accounting certified." />
        <ScrollView style={styles.horizontalTableScroll} horizontal={mobile} showsHorizontalScrollIndicator={mobile}>
          <View style={mobile ? styles.invoiceMobileTable : styles.tableFill}>
            <DataTable
              headers={['Product', 'Quantity', 'Unit rate', 'Amount']}
              widths={[2, 0.8, 1, 1.2]}
              rows={[[
                <View><Text style={styles.tablePrimary}>{orderFixture.product}</Text><Text style={styles.tableSecondary}>Prototype HSN / tax classification</Text></View>,
                `${formatNumber(state.invoice.quantity)} Nos`,
                formatCurrency(state.invoice.unitRate),
                formatCurrency(totals.subtotal),
              ]]}
            />
          </View>
        </ScrollView>
        <View style={[styles.invoiceBottom, mobile && styles.invoiceBottomMobile]}>
          <View style={[styles.invoiceQuantityEditor, mobile && styles.invoiceQuantityEditorMobile]}>
            <Text style={styles.inputLabel}>{invoiceLocked ? 'Generated invoice quantity' : 'Adjust invoice quantity'}</Text>
            <View style={[styles.inlineInputRow, mobile && styles.inlineInputRowMobile]}>
              <TextInput editable={!invoiceLocked} keyboardType="numeric" value={quantityText} onChangeText={setQuantityText} style={[styles.input, styles.inputGrow]} />
              <Button label="Apply" compact variant="secondary" disabled={invoiceLocked} onPress={applyQuantity} />
            </View>
            <Text style={styles.helperText}>{invoiceLocked ? 'Quantity and amount are locked for this generated invoice.' : `Maximum: ${formatNumber(state.finishedGoodsAvailable)} finished goods.`}</Text>
          </View>
          <View style={[styles.totalsBox, mobile && styles.totalsBoxMobile]}>
            <View style={styles.totalRow}><Text style={styles.totalLabel}>Subtotal</Text><Text style={styles.totalValue}>{formatCurrency(totals.subtotal)}</Text></View>
            <View style={styles.totalRow}><Text style={styles.totalLabel}>GST placeholder · 18%</Text><Text style={styles.totalValue}>{formatCurrency(totals.tax)}</Text></View>
            <View style={[styles.totalRow, styles.grandTotalRow]}><Text style={styles.grandTotalLabel}>Total</Text><Text style={styles.grandTotalValue}>{formatCurrency(totals.total)}</Text></View>
          </View>
        </View>
      </Card>

      <Alert title="Prototype simulation" tone="assumption">
        CRCA consumption is shown at operational closure in this walkthrough. Consumption posting at dispatch is a demo assumption. Invoice/backflush never consumes CR Coil inventory because the coil ceased to exist during decoiling.
      </Alert>

      <ActionRow>
        <Button label="← Production floor" variant="secondary" onPress={() => navigate('production')} />
        {state.invoice.status === 'draft' ? (
          <Button label="Generate prototype invoice" disabled={!eligible} onPress={generateInvoice} />
        ) : (
          <Button label="Prepare dispatch →" onPress={() => navigate('dispatch')} />
        )}
      </ActionRow>
    </View>
  );
}

interface DispatchProps extends BaseScreenProps {
  updateDispatch: (field: 'transporter' | 'vehicleNumber' | 'waybill', value: string) => void;
  updateDispatchQuantity: (quantity: number) => void;
  confirmDispatch: () => void;
  reset: () => void;
}

export function DispatchScreen({ state, mobile, navigate, updateDispatch, updateDispatchQuantity, confirmDispatch, reset }: DispatchProps) {
  const dispatch = state.dispatch;
  const complete = dispatch.status === 'dispatched';
  const formReady = Boolean(dispatch.transporter.trim() && dispatch.vehicleNumber.trim() && dispatch.waybill.trim());
  const invoiceRemaining = remainingInvoiceQuantity(state);
  const eligibleQuantity = eligibleDispatchQuantity(state);
  const canDispatch = canConfirmDispatch(state);

  return (
    <View style={styles.screen}>
      <ScreenHeader
        eyebrow={`Operational closure · ${state.invoice.reference ?? 'Invoice pending'}`}
        title={complete ? 'Gate-out confirmed' : 'Prepare dispatch'}
        description="Captures the visible operational hand-off and closes the prototype order journey."
        badge={complete ? 'Dispatched' : 'Preparing'}
        badgeTone={complete ? 'success' : 'warning'}
      />

      {complete ? (
        <Alert title="Workflow complete" tone="success">
          Northstar order {orderFixture.id} has reached prototype operational closure. Review the journey below or reset the experience.
        </Alert>
      ) : dispatch.dispatchedQuantity > 0 ? (
        <Alert title="Partial dispatch recorded" tone="success">
          {formatNumber(dispatch.dispatchedQuantity)} units have been dispatched. {formatNumber(invoiceRemaining)} remain against the generated invoice.
        </Alert>
      ) : null}

      <View style={styles.metricGrid}>
        <MetricCard label="Current dispatch" value={formatNumber(dispatch.quantity)} detail="Finished barrels" />
        <MetricCard label="FG available" value={formatNumber(state.finishedGoodsAvailable)} detail={complete ? 'After dispatch' : 'Before gate-out'} tone={complete ? 'default' : 'success'} />
        <MetricCard label="Invoice remaining" value={formatNumber(invoiceRemaining)} detail={complete ? 'Fully dispatched' : 'Eligible for dispatch'} tone={complete ? 'success' : 'warning'} />
      </View>

      <Card>
        <SectionTitle title="Dispatch details" description="Proposed operational fields—not connected to logistics services." />
        <View style={styles.fieldGrid}>
          <Field label="Invoice" value={state.invoice.reference ?? 'Not generated'} />
          <Field label="Customer" value={orderFixture.customerShort} />
          <Field label="Product" value={orderFixture.product} />
          <Field label="Ship to" value={orderFixture.shipTo} />
          <Field label="Dispatched against invoice" value={`${formatNumber(dispatch.dispatchedQuantity)} Nos`} />
          <Field label="Invoice status" value={state.invoice.status === 'ready' ? 'Ready for Dispatch' : 'Draft'} />
        </View>
        <View style={[styles.formGrid, mobile && styles.formGridMobile]}>
          <View style={[styles.inputGroup, mobile && styles.inputGroupMobile]}>
            <Text style={styles.inputLabel}>Current dispatch quantity</Text>
            <TextInput
              editable={!complete}
              keyboardType="numeric"
              value={String(dispatch.quantity)}
              onChangeText={(value) => updateDispatchQuantity(Math.max(Number(value.replace(/,/g, '')) || 0, 0))}
              style={styles.input}
            />
            <Text style={styles.helperText}>Maximum eligible now: {formatNumber(eligibleQuantity)}</Text>
          </View>
          <View style={[styles.inputGroup, mobile && styles.inputGroupMobile]}>
            <Text style={styles.inputLabel}>Transporter</Text>
            <TextInput editable={!complete} placeholder="e.g. Pioneer Logistics" placeholderTextColor={colors.subtle} value={dispatch.transporter} onChangeText={(value) => updateDispatch('transporter', value)} style={styles.input} />
          </View>
          <View style={[styles.inputGroup, mobile && styles.inputGroupMobile]}>
            <Text style={styles.inputLabel}>Vehicle number</Text>
            <TextInput editable={!complete} autoCapitalize="characters" placeholder="VEH-DEMO-0002" placeholderTextColor={colors.subtle} value={dispatch.vehicleNumber} onChangeText={(value) => updateDispatch('vehicleNumber', value)} style={styles.input} />
          </View>
          <View style={[styles.inputGroup, mobile && styles.inputGroupMobile]}>
            <Text style={styles.inputLabel}>LR / Waybill number</Text>
            <TextInput editable={!complete} placeholder="LR-DEMO-0001" placeholderTextColor={colors.subtle} value={dispatch.waybill} onChangeText={(value) => updateDispatch('waybill', value)} style={styles.input} />
          </View>
        </View>
      </Card>

      <Card>
        <SectionTitle title="Inventory state at operational closure" description="A visible inventory simulation." />
        <View style={[styles.stateTransition, mobile && styles.stateTransitionMobile]}>
          <View style={[styles.stateBlock, mobile && styles.stateBlockMobile]}><Text style={styles.stateLabel}>FINISHED GOODS</Text><Text style={styles.stateValue}>{formatNumber(state.finishedGoodsAvailable)}</Text><Text style={styles.stateDetail}>{complete ? 'Remaining after dispatch' : 'Available to dispatch'}</Text></View>
          <Text style={[styles.stateArrow, mobile && styles.stateArrowMobile]}>→</Text>
          <View style={[styles.stateBlock, mobile && styles.stateBlockMobile]}><Text style={styles.stateLabel}>CRCA SHEETS</Text><Text style={styles.stateValue}>{complete ? formatNumber(state.sheetInventory.postedConsumption) : formatNumber(state.sheetInventory.usedInProduction)}</Text><Text style={styles.stateDetail}>{complete ? 'Posted consumption' : 'Used · posting pending'}</Text></View>
          <Text style={[styles.stateArrow, mobile && styles.stateArrowMobile]}>→</Text>
          <View style={[styles.stateBlock, mobile && styles.stateBlockMobile]}><Text style={styles.stateLabel}>CR COIL</Text><Text style={styles.stateValue}>No change</Text><Text style={styles.stateDetail}>Already transformed at decoiling</Text></View>
        </View>
        <View style={styles.alertGap}>
          <Alert title="Prototype assumption" tone="assumption">
            Prototype simulation: CRCA consumption shown at operational closure. Consumption posting at dispatch is a demo assumption.
          </Alert>
        </View>
      </Card>

      {complete ? (
        <Card>
          <SectionTitle title="Completed order journey" description="Every item below is an in-memory prototype event." />
          <View style={styles.timeline}>
            {state.timeline.map((event, index) => (
              <View key={event.id} style={styles.timelineRow}>
                <View style={[styles.timelineDot, event.tone === 'success' && { backgroundColor: colors.green }, event.tone === 'warning' && { backgroundColor: colors.amber }]} />
                {index < state.timeline.length - 1 ? <View style={styles.timelineLine} /> : null}
                <View style={styles.timelineCopy}>
                  <Text style={styles.timelineTitle}>{event.title}</Text>
                  <Text style={styles.timelineDetail}>{event.detail}</Text>
                </View>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      <ActionRow>
        <Button label="← Invoice" variant="secondary" onPress={() => navigate('invoice')} />
        {complete ? (
          <Button label="Reset prototype" onPress={reset} />
        ) : (
          <Button label="Confirm dispatch" disabled={!canDispatch} onPress={confirmDispatch} />
        )}
      </ActionRow>
      {!complete && !formReady ? <Text style={styles.helperText}>Transporter, vehicle number and LR/Waybill are required for this prototype interaction.</Text> : null}
      {!complete && state.invoice.status !== 'ready' ? <Alert title="Dispatch unavailable" tone="warning">Generate an invoice before confirming dispatch.</Alert> : null}
      {!complete && state.invoice.status === 'ready' && state.invoice.quantity <= 0 ? <Alert title="Dispatch unavailable" tone="warning">The generated invoice must have a positive quantity.</Alert> : null}
      {!complete && state.invoice.status === 'ready' && eligibleQuantity <= 0 ? <Alert title="Dispatch unavailable" tone="warning">No invoiced finished goods are eligible for dispatch.</Alert> : null}
      {!complete && dispatch.quantity > eligibleQuantity ? <Alert title="Dispatch quantity exceeds eligibility" tone="warning">Reduce the current dispatch quantity to the eligible maximum.</Alert> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { width: '100%', maxWidth: '100%', minWidth: 0, gap: 18, paddingBottom: 40 },
  screenHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 20 },
  screenHeaderMobile: { flexDirection: 'column', gap: 10 },
  screenHeaderCopy: { flex: 1, minWidth: 0 },
  screenHeaderCopyMobile: { width: '100%' },
  eyebrow: { color: colors.blue, fontSize: 11, lineHeight: 15, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  screenTitle: { color: colors.ink, fontSize: 28, lineHeight: 35, fontWeight: '800', marginTop: 5 },
  screenTitleMobile: { fontSize: 23, lineHeight: 29 },
  screenDescription: { color: colors.muted, fontSize: 14, lineHeight: 21, marginTop: 6, maxWidth: 760 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  fieldGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, marginBottom: 18 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 18 },
  actionRowMobile: { flexDirection: 'column', alignItems: 'stretch' },
  alertGap: { marginTop: 14 },
  tablePrimary: { color: colors.ink, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  tableSecondary: { color: colors.muted, fontSize: 11, lineHeight: 15, marginTop: 2 },
  helperText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 10 },
  tableFill: { width: '100%' },
  horizontalTableScroll: { width: '100%', maxWidth: '100%' },
  mobileTable: { minWidth: 560 },
  invoiceMobileTable: { minWidth: 650 },
  pathGrid: { flexDirection: 'row', gap: 14 },
  pathGridCompact: { flexDirection: 'column' },
  pathCard: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 18, backgroundColor: colors.surfaceAlt },
  pathCardSelected: { borderColor: colors.blue, borderWidth: 2, padding: 17, backgroundColor: colors.blueSoft },
  pathHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  pathIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tealSoft },
  pathIconText: { color: colors.teal, fontWeight: '800' },
  pathTitle: { color: colors.ink, fontSize: 17, lineHeight: 23, fontWeight: '800', marginTop: 15 },
  pathDescription: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  pathFlow: { backgroundColor: colors.surface, borderRadius: radius.sm, padding: 12, alignItems: 'center', gap: 2, marginTop: 14 },
  pathFlowText: { color: colors.ink, fontSize: 12, lineHeight: 17, fontWeight: '700', textAlign: 'center' },
  pathArrow: { color: colors.blue, fontSize: 14, fontWeight: '800' },
  pathFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  selectedPathActions: { marginTop: 16 },
  flowGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  floorHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20 },
  floorHeaderMobile: { flexDirection: 'column', gap: 10 },
  floorEyebrow: { color: '#8EC5E8', fontSize: 11, lineHeight: 15, fontWeight: '800', letterSpacing: 0.8 },
  floorTitle: { color: '#FFFFFF', fontSize: 24, lineHeight: 31, fontWeight: '800', marginTop: 5 },
  floorCustomer: { color: '#B8C9D5', fontSize: 13, lineHeight: 18, marginTop: 3 },
  floorMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 24 },
  floorMetricsMobile: { flexDirection: 'column', flexWrap: 'nowrap' },
  floorMetric: { flex: 1, minWidth: 130, borderLeftWidth: 2, borderLeftColor: '#315C79', paddingLeft: 12 },
  floorMetricMobile: { minWidth: 0, width: '100%' },
  floorMetricLabel: { color: '#8FA8BA', fontSize: 10, lineHeight: 14, fontWeight: '700' },
  floorMetricValue: { color: '#FFFFFF', fontSize: 27, lineHeight: 34, fontWeight: '800', marginTop: 5 },
  floorActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  floorActionsMobile: { flexDirection: 'column', alignItems: 'stretch' },
  inlineEditor: { borderColor: colors.blue },
  inputLabel: { color: colors.ink, fontSize: 12, lineHeight: 16, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink, backgroundColor: colors.surface, fontSize: 14 },
  inputGrow: { flex: 1 },
  invoiceBottom: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 24, marginTop: 18 },
  invoiceBottomMobile: { flexDirection: 'column', alignItems: 'stretch' },
  invoiceQuantityEditor: { flex: 1, minWidth: 250 },
  invoiceQuantityEditorMobile: { minWidth: 0, width: '100%' },
  inlineInputRow: { flexDirection: 'row', gap: 8 },
  inlineInputRowMobile: { flexDirection: 'column' },
  totalsBox: { width: 330, maxWidth: '100%', gap: 10 },
  totalsBoxMobile: { width: '100%' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 20 },
  totalLabel: { color: colors.muted, fontSize: 13 },
  totalValue: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  grandTotalRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 2 },
  grandTotalLabel: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  grandTotalValue: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 18 },
  formGridMobile: { flexDirection: 'column', flexWrap: 'nowrap' },
  inputGroup: { flex: 1, minWidth: 220 },
  inputGroupMobile: { minWidth: 0, width: '100%' },
  stateTransition: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  stateTransitionMobile: { flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch' },
  stateBlock: { flex: 1, minWidth: 170, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: 14, borderWidth: 1, borderColor: colors.border },
  stateBlockMobile: { minWidth: 0, width: '100%' },
  stateLabel: { color: colors.muted, fontSize: 10, lineHeight: 14, fontWeight: '700' },
  stateValue: { color: colors.ink, fontSize: 20, lineHeight: 27, fontWeight: '800', marginTop: 5 },
  stateDetail: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  stateArrow: { color: colors.blue, fontSize: 22, fontWeight: '800' },
  stateArrowMobile: { alignSelf: 'center', transform: [{ rotate: '90deg' }] },
  timeline: { gap: 0 },
  timelineRow: { minHeight: 60, flexDirection: 'row', position: 'relative' },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.blue, marginTop: 4, zIndex: 2 },
  timelineLine: { position: 'absolute', left: 5, top: 16, bottom: -4, width: 2, backgroundColor: colors.border },
  timelineCopy: { flex: 1, paddingLeft: 14, paddingBottom: 18 },
  timelineTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  timelineDetail: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
});
