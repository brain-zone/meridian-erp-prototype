import type { PropsWithChildren, ReactNode } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, shadow } from './theme';

export function Card({
  children,
  style,
  tone = 'default',
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; tone?: 'default' | 'subtle' | 'dark' }>) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <View
      style={[
        styles.card,
        mobile && styles.cardMobile,
        tone === 'subtle' && styles.cardSubtle,
        tone === 'dark' && styles.cardDark,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <View style={[styles.sectionHeading, mobile && styles.sectionHeadingMobile]}>
      <View style={styles.sectionHeadingCopy}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {description ? <Text style={styles.sectionDescription}>{description}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        mobile && compact && styles.buttonCompactMobile,
        variant === 'secondary' && styles.buttonSecondary,
        variant === 'quiet' && styles.buttonQuiet,
        variant === 'danger' && styles.buttonDanger,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
        style,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          variant === 'secondary' && styles.buttonSecondaryText,
          variant === 'quiet' && styles.buttonQuietText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'purple';
}) {
  return (
    <View
      style={[
        styles.badge,
        tone === 'info' && styles.badgeInfo,
        tone === 'success' && styles.badgeSuccess,
        tone === 'warning' && styles.badgeWarning,
        tone === 'danger' && styles.badgeDanger,
        tone === 'purple' && styles.badgePurple,
      ]}
    >
      <Text
        style={[
          styles.badgeText,
          tone === 'info' && styles.badgeInfoText,
          tone === 'success' && styles.badgeSuccessText,
          tone === 'warning' && styles.badgeWarningText,
          tone === 'danger' && styles.badgeDangerText,
          tone === 'purple' && styles.badgePurpleText,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  tone = 'default',
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: 'default' | 'success' | 'warning' | 'info';
}) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <Card
      style={[
        styles.metric,
        mobile && styles.metricMobile,
        tone === 'success' && styles.metricSuccess,
        tone === 'warning' && styles.metricWarning,
        tone === 'info' && styles.metricInfo,
      ]}
    >
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      {detail ? <Text style={styles.metricDetail}>{detail}</Text> : null}
    </Card>
  );
}

export function Alert({
  title,
  children,
  tone = 'info',
}: PropsWithChildren<{
  title: string;
  tone?: 'info' | 'success' | 'warning' | 'danger' | 'assumption';
}>) {
  return (
    <View
      style={[
        styles.alert,
        tone === 'success' && styles.alertSuccess,
        tone === 'warning' && styles.alertWarning,
        tone === 'danger' && styles.alertDanger,
        tone === 'assumption' && styles.alertAssumption,
      ]}
    >
      <View
        style={[
          styles.alertMark,
          tone === 'success' && { backgroundColor: colors.green },
          tone === 'warning' && { backgroundColor: colors.amber },
          tone === 'danger' && { backgroundColor: colors.red },
          tone === 'assumption' && { backgroundColor: colors.purple },
        ]}
      />
      <View style={styles.alertCopy}>
        <Text style={styles.alertTitle}>{title}</Text>
        <Text style={styles.alertText}>{children}</Text>
      </View>
    </View>
  );
}

export function Field({ label, value, valueStyle }: { label: string; value: string; valueStyle?: StyleProp<TextStyle> }) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <View style={[styles.field, mobile && styles.fieldMobile]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={[styles.fieldValue, valueStyle]}>{value}</Text>
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(value, 100))}%` }]} />
    </View>
  );
}

export function DataTable({
  headers,
  rows,
  widths,
}: {
  headers: string[];
  rows: Array<Array<ReactNode>>;
  widths?: number[];
}) {
  return (
    <View style={styles.table}>
      <View style={[styles.tableRow, styles.tableHeader]}>
        {headers.map((header, index) => (
          <Text key={header} style={[styles.tableHeaderText, { flex: widths?.[index] ?? 1 }]}>
            {header}
          </Text>
        ))}
      </View>
      {rows.map((row, rowIndex) => (
        <View key={`row-${rowIndex}`} style={[styles.tableRow, rowIndex === rows.length - 1 && styles.tableLastRow]}>
          {row.map((cell, cellIndex) => (
            <View key={`cell-${cellIndex}`} style={{ flex: widths?.[cellIndex] ?? 1 }}>
              {typeof cell === 'string' || typeof cell === 'number' ? (
                <Text style={styles.tableCellText}>{cell}</Text>
              ) : (
                cell
              )}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function FlowNode({
  number,
  title,
  detail,
  active = false,
  complete = false,
}: {
  number: number;
  title: string;
  detail: string;
  active?: boolean;
  complete?: boolean;
}) {
  const mobile = useWindowDimensions().width < 768;
  return (
    <View style={[styles.flowNode, mobile && styles.flowNodeMobile, active && styles.flowNodeActive, complete && styles.flowNodeComplete]}>
      <View style={[styles.flowNumber, active && styles.flowNumberActive, complete && styles.flowNumberComplete]}>
        <Text style={[styles.flowNumberText, (active || complete) && styles.flowNumberTextActive]}>
          {complete ? '✓' : number}
        </Text>
      </View>
      <View style={styles.flowCopy}>
        <Text style={styles.flowTitle}>{title}</Text>
        <Text style={styles.flowDetail}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 20,
    ...shadow,
  },
  cardMobile: { padding: 15 },
  cardSubtle: { backgroundColor: colors.surfaceAlt, shadowOpacity: 0 },
  cardDark: { backgroundColor: colors.navyDark, borderColor: colors.navyDark },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
    marginBottom: 14,
  },
  sectionHeadingCopy: { flex: 1 },
  sectionHeadingMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  sectionTitle: { color: colors.ink, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  sectionDescription: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  button: {
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: radius.sm,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.blue,
  },
  buttonCompact: { minHeight: 36, paddingHorizontal: 12, paddingVertical: 7 },
  buttonCompactMobile: { minHeight: 44, paddingVertical: 10 },
  buttonSecondary: { backgroundColor: colors.surface, borderColor: colors.borderStrong },
  buttonQuiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
  buttonDanger: { backgroundColor: colors.red, borderColor: colors.red },
  buttonDisabled: { opacity: 0.42 },
  buttonPressed: { opacity: 0.82 },
  buttonText: { color: '#FFFFFF', fontSize: 13, lineHeight: 18, fontWeight: '700' },
  buttonSecondaryText: { color: colors.ink },
  buttonQuietText: { color: colors.blue },
  badge: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#EEF1F5',
  },
  badgeText: { color: colors.muted, fontSize: 11, lineHeight: 14, fontWeight: '700', textTransform: 'uppercase', flexShrink: 1 },
  badgeInfo: { backgroundColor: colors.blueSoft },
  badgeInfoText: { color: colors.blue },
  badgeSuccess: { backgroundColor: colors.greenSoft },
  badgeSuccessText: { color: colors.green },
  badgeWarning: { backgroundColor: colors.amberSoft },
  badgeWarningText: { color: colors.amber },
  badgeDanger: { backgroundColor: colors.redSoft },
  badgeDangerText: { color: colors.red },
  badgePurple: { backgroundColor: colors.purpleSoft },
  badgePurpleText: { color: colors.purple },
  metric: { flex: 1, minWidth: 170, minHeight: 116 },
  metricMobile: { width: '100%', flexBasis: 'auto', flexGrow: 0, flexShrink: 0, minWidth: 0, minHeight: 104 },
  metricSuccess: { backgroundColor: '#F5FCF7', borderColor: '#BCE3C9' },
  metricWarning: { backgroundColor: '#FFFAF0', borderColor: '#F2D39C' },
  metricInfo: { backgroundColor: '#F5F8FF', borderColor: '#C8D8FF' },
  metricLabel: { color: colors.muted, fontSize: 12, lineHeight: 16, fontWeight: '600', textTransform: 'uppercase' },
  metricValue: { color: colors.ink, fontSize: 26, lineHeight: 32, fontWeight: '800', marginTop: 8 },
  metricDetail: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  alert: {
    flexDirection: 'row',
    borderRadius: radius.sm,
    backgroundColor: colors.blueSoft,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D2DFFF',
  },
  alertSuccess: { backgroundColor: colors.greenSoft, borderColor: '#C2E6CF' },
  alertWarning: { backgroundColor: colors.amberSoft, borderColor: '#F1D49E' },
  alertDanger: { backgroundColor: colors.redSoft, borderColor: '#F2C1C1' },
  alertAssumption: { backgroundColor: colors.purpleSoft, borderColor: '#DCCCFB' },
  alertMark: { width: 4, backgroundColor: colors.blue },
  alertCopy: { flex: 1, padding: 14 },
  alertTitle: { color: colors.ink, fontSize: 13, lineHeight: 18, fontWeight: '700' },
  alertText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  field: { minWidth: 140, flex: 1, gap: 4 },
  fieldMobile: { flexBasis: '100%', minWidth: 0 },
  fieldLabel: { color: colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '600', textTransform: 'uppercase' },
  fieldValue: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  progressTrack: { height: 10, borderRadius: 999, backgroundColor: '#E6EAF0', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.teal },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, overflow: 'hidden' },
  tableRow: {
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  tableLastRow: { borderBottomWidth: 0 },
  tableHeader: { minHeight: 40, backgroundColor: colors.surfaceAlt },
  tableHeaderText: { color: colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '700', textTransform: 'uppercase', minWidth: 0 },
  tableCellText: { color: colors.ink, fontSize: 13, lineHeight: 18 },
  flowNode: {
    flex: 1,
    minWidth: 190,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: 14,
  },
  flowNodeMobile: { flexBasis: '100%', minWidth: 0 },
  flowNodeActive: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
  flowNodeComplete: { borderColor: '#B7DDC5', backgroundColor: colors.greenSoft },
  flowNumber: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EEF1F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowNumberActive: { backgroundColor: colors.blue },
  flowNumberComplete: { backgroundColor: colors.green },
  flowNumberText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  flowNumberTextActive: { color: '#FFFFFF' },
  flowCopy: { flex: 1, minWidth: 0 },
  flowTitle: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  flowDetail: { color: colors.muted, fontSize: 11, lineHeight: 15, marginTop: 2 },
});
