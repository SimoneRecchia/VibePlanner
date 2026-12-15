import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Badge, IconName, ListItem, ListSection, Tone } from '../types';
import { alpha, radius, space, toneColor, useTheme } from './theme';

// --- testo -------------------------------------------------------------------

type TxtVariant = 'title' | 'h2' | 'h3' | 'body' | 'small' | 'label';

const txtStyles: Record<TxtVariant, TextStyle> = {
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  h2: { fontSize: 20, fontWeight: '700' },
  h3: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
};

export function Txt(props: {
  variant?: TxtVariant;
  color?: string;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  testID?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  const variant = props.variant ?? 'body';
  const color =
    props.color ?? (props.muted || variant === 'label' ? theme.colors.muted : theme.colors.text);
  return (
    <Text style={[txtStyles[variant], { color }, props.style]} numberOfLines={props.numberOfLines} testID={props.testID}>
      {props.children}
    </Text>
  );
}

export function Icon(props: { name: IconName; size?: number; color?: string }) {
  const theme = useTheme();
  return <Ionicons name={props.name} size={props.size ?? 20} color={props.color ?? theme.colors.text} />;
}

// --- contenitori ---------------------------------------------------------------

/** Vero quando la schermata di un modulo è mostrata come scheda della barra in basso. */
export const TabRootContext = createContext(false);

function BigHeader(props: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginBottom: space.xs }}>
      <View style={{ flex: 1 }}>
        {props.subtitle ? <Txt variant="label">{props.subtitle}</Txt> : null}
        <Txt variant="title">{props.title}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: space.xs }}>{props.right}</View>
    </View>
  );
}

/**
 * Schermata di un modulo. Dentro lo stack ha l'intestazione nativa con il pulsante indietro;
 * se è la scheda di un modulo nella barra in basso mostra invece il titolo grande.
 */
export function Screen(props: {
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const asTab = useContext(TabRootContext);
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const padding = {
    padding: space.lg,
    paddingTop: asTab ? insets.top + space.md : space.lg,
    paddingBottom: props.footer ? space.lg : asTab ? space.xl : space.xl + insets.bottom,
    gap: space.md,
  };
  const header = asTab ? <BigHeader title={props.title ?? ''} subtitle={props.subtitle} right={props.headerRight} /> : null;
  return (
    // Android non ridimensiona più la finestra per la tastiera: senza "padding" i campi in basso restano coperti.
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={asTab ? 0 : headerHeight}
    >
      {asTab ? null : <Stack.Screen options={{ title: props.title ?? '', headerRight: () => props.headerRight }} />}
      {props.scroll === false ? (
        <View style={[{ flex: 1 }, padding]}>
          {header}
          {props.children}
        </View>
      ) : (
        <ScrollView contentContainerStyle={padding} keyboardShouldPersistTaps="handled">
          {header}
          {props.children}
        </ScrollView>
      )}
      {props.footer ? (
        <View
          style={{
            padding: space.lg,
            paddingVertical: space.md,
            paddingBottom: space.md + (asTab ? 0 : insets.bottom),
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.card,
            gap: space.sm,
          }}
        >
          {props.footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** Schermata principale di una scheda: titolo grande e azioni a destra. */
export function TabScreen(props: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  scroll?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const header = <BigHeader title={props.title} subtitle={props.subtitle} right={props.right} />;
  const padding = { paddingHorizontal: space.lg, paddingTop: insets.top + space.md };
  if (props.scroll === false) {
    return (
      <View style={[{ flex: 1, backgroundColor: theme.colors.bg, gap: space.md }, padding]}>
        {header}
        {props.children}
      </View>
    );
  }
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      contentContainerStyle={[padding, { paddingBottom: space.xl * 2, gap: space.md }]}
      keyboardShouldPersistTaps="handled"
    >
      {header}
      {props.children}
    </ScrollView>
  );
}

export function Card(props: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accent?: string;
  testID?: string;
}) {
  const theme = useTheme();
  const style: StyleProp<ViewStyle> = [
    {
      backgroundColor: theme.colors.card,
      borderRadius: radius.md,
      padding: space.lg,
      gap: space.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors.border,
    },
    props.accent ? { borderLeftWidth: 4, borderLeftColor: props.accent } : null,
    props.style,
  ];
  if (!props.onPress) {
    return (
      <View style={style} testID={props.testID}>
        {props.children}
      </View>
    );
  }
  return (
    <Pressable
      onPress={props.onPress}
      testID={props.testID}
      style={({ pressed }) => [style, pressed ? { opacity: 0.75 } : null]}
    >
      {props.children}
    </Pressable>
  );
}

export function Section(props: { title?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      {props.title || props.right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm }}>
          <Txt variant="label" style={{ flex: 1 }}>
            {props.title ?? ''}
          </Txt>
          {props.right}
        </View>
      ) : null}
      {props.children}
    </View>
  );
}

export function Row(props: { children: ReactNode; gap?: number; wrap?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: props.gap ?? space.sm },
        props.wrap ? { flexWrap: 'wrap' } : null,
        props.style,
      ]}
    >
      {props.children}
    </View>
  );
}

// --- azioni -----------------------------------------------------------------------

export function Button(props: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  small?: boolean;
  disabled?: boolean;
  color?: string;
  testID?: string;
}) {
  const theme = useTheme();
  const variant = props.variant ?? 'primary';
  const main = props.color ?? (variant === 'danger' ? theme.colors.danger : theme.colors.primary);
  const filled = variant === 'primary';
  const bg = filled ? main : variant === 'ghost' ? 'transparent' : alpha(main, 0.12);
  const fg = filled ? theme.colors.onPrimary : main;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs + 2,
        backgroundColor: bg,
        borderRadius: radius.md,
        paddingVertical: props.small ? 8 : 13,
        paddingHorizontal: props.small ? 12 : 18,
        opacity: props.disabled ? 0.4 : pressed ? 0.75 : 1,
      })}
    >
      {props.icon ? <Ionicons name={props.icon} size={props.small ? 16 : 18} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: '700', fontSize: props.small ? 14 : 16 }}>{props.label}</Text>
    </Pressable>
  );
}

export function IconButton(props: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  filled?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  const color = props.color ?? theme.colors.text;
  return (
    <Pressable
      onPress={props.onPress}
      hitSlop={8}
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: props.filled ? theme.colors.card : 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={props.icon} size={22} color={color} />
    </Pressable>
  );
}

export function Fab(props: { icon: IconName; onPress: () => void; label: string; color?: string; testID?: string; inTab?: boolean }) {
  const theme = useTheme();
  const safe = useSafeAreaInsets();
  const asTab = useContext(TabRootContext) || props.inTab;
  // Sopra la barra in basso lo spazio di sicurezza è già occupato dalla barra.
  const insets = { bottom: asTab ? 0 : safe.bottom };
  return (
    <Pressable
      onPress={props.onPress}
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => ({
        position: 'absolute',
        right: space.lg,
        bottom: space.lg + insets.bottom,
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: props.color ?? theme.colors.primary,
        opacity: pressed ? 0.8 : 1,
        elevation: 4,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      })}
    >
      <Ionicons name={props.icon} size={28} color={theme.colors.onPrimary} />
    </Pressable>
  );
}

export function Chip(props: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  color?: string;
  testID?: string;
}) {
  const theme = useTheme();
  const main = props.color ?? theme.colors.primary;
  const fg = props.selected ? theme.colors.onPrimary : theme.colors.text;
  return (
    <Pressable
      onPress={props.onPress}
      testID={props.testID}
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: radius.pill,
        backgroundColor: props.selected ? main : theme.colors.cardAlt,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {props.icon ? <Ionicons name={props.icon} size={14} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 14, fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  );
}

/** Scelta singola tra poche opzioni, mostrata come gruppo di chip. */
export function Choice<V extends string | number>(props: {
  value: V;
  options: { value: V; label: string; icon?: IconName }[];
  onChange: (value: V) => void;
  color?: string;
  testID?: string;
}) {
  return (
    <Row wrap>
      {props.options.map((o) => (
        <Chip
          key={String(o.value)}
          label={o.label}
          icon={o.icon}
          color={props.color}
          selected={o.value === props.value}
          onPress={() => props.onChange(o.value)}
          testID={props.testID ? `${props.testID}-${o.value}` : undefined}
        />
      ))}
    </Row>
  );
}

export function BadgeView(props: { badge: Badge }) {
  const theme = useTheme();
  const color = toneColor(theme, props.badge.tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: alpha(color, 0.14),
        borderRadius: radius.sm,
        paddingHorizontal: 7,
        paddingVertical: 3,
      }}
    >
      {props.badge.icon ? <Ionicons name={props.badge.icon} size={12} color={color} /> : null}
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{props.badge.label}</Text>
    </View>
  );
}

export function Checkbox(props: { checked: boolean; onToggle: () => void; color?: string; label: string }) {
  const theme = useTheme();
  const color = props.color ?? theme.colors.primary;
  return (
    <Pressable
      onPress={props.onToggle}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.checked }}
      accessibilityLabel={props.label}
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        borderWidth: 2,
        borderColor: props.checked ? color : theme.colors.faint,
        backgroundColor: props.checked ? color : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {props.checked ? <Ionicons name="checkmark" size={17} color={theme.colors.onPrimary} /> : null}
    </Pressable>
  );
}

export function ProgressBar(props: { fraction: number; tone?: Tone; color?: string }) {
  const theme = useTheme();
  const color = props.color ?? (props.tone ? toneColor(theme, props.tone) : theme.colors.primary);
  const pct = Math.max(0, Math.min(1, props.fraction)) * 100;
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.cardAlt, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

// --- moduli di inserimento -----------------------------------------------------------

export function Field(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="label">{props.label}</Txt>
      {props.children}
      {props.hint ? (
        <Txt variant="small" muted>
          {props.hint}
        </Txt>
      ) : null}
    </View>
  );
}

export function Input(props: TextInputProps & { multiline?: boolean }) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.colors.faint}
      {...props}
      style={[
        {
          backgroundColor: theme.colors.card,
          borderRadius: radius.md,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.colors.border,
          paddingHorizontal: space.md,
          paddingVertical: 12,
          fontSize: 16,
          color: theme.colors.text,
          minHeight: props.multiline ? 84 : undefined,
          textAlignVertical: props.multiline ? 'top' : 'center',
        },
        props.style,
      ]}
    />
  );
}

export function SwitchRow(props: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID?: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt>{props.label}</Txt>
        {props.description ? (
          <Txt variant="small" muted>
            {props.description}
          </Txt>
        ) : null}
      </View>
      <Switch
        value={props.value}
        onValueChange={props.onChange}
        testID={props.testID}
        trackColor={{ true: theme.colors.primary, false: theme.colors.cardAlt }}
      />
    </View>
  );
}

export function Stepper(props: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  testID?: string;
}) {
  const theme = useTheme();
  const step = props.step ?? 1;
  const clamp = (v: number) =>
    Math.round(Math.max(props.min ?? -Infinity, Math.min(props.max ?? Infinity, v)) * 100) / 100;
  const btn = (icon: IconName, delta: number, id: string) => (
    <Pressable
      onPress={() => props.onChange(clamp(props.value + delta))}
      testID={props.testID ? `${props.testID}-${id}` : undefined}
      accessibilityRole="button"
      accessibilityLabel={id}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.cardAlt,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={20} color={theme.colors.text} />
    </Pressable>
  );
  return (
    <Row gap={space.md}>
      {btn('remove', -step, 'minus')}
      <Txt variant="h2" style={{ minWidth: 56, textAlign: 'center' }}>
        {props.format ? props.format(props.value) : String(props.value)}
      </Txt>
      {btn('add', step, 'plus')}
    </Row>
  );
}

/** Riga cliccabile con icona, titolo e freccia: per elenchi di impostazioni e menu. */
export function ListRow(props: {
  icon?: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  const theme = useTheme();
  const color = props.iconColor ?? theme.colors.primary;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={!props.onPress}
      testID={props.testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: space.sm,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {props.icon ? (
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: alpha(color, 0.14),
          }}
        >
          <Ionicons name={props.icon} size={20} color={color} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 1 }}>
        <Txt>{props.title}</Txt>
        {props.subtitle ? (
          <Txt variant="small" muted>
            {props.subtitle}
          </Txt>
        ) : null}
      </View>
      {props.right ?? (props.onPress ? <Ionicons name="chevron-forward" size={18} color={theme.colors.faint} /> : null)}
    </Pressable>
  );
}

export function EmptyState(props: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xl * 1.5, paddingHorizontal: space.lg }}>
      <Ionicons name={props.icon} size={44} color={theme.colors.faint} />
      <Txt variant="h3" style={{ textAlign: 'center' }}>
        {props.title}
      </Txt>
      {props.text ? (
        <Txt muted style={{ textAlign: 'center' }}>
          {props.text}
        </Txt>
      ) : null}
      {props.action}
    </View>
  );
}

/** Pannello che sale dal basso. */
export function Sheet(props: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; testID?: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={props.onClose} />
        <View
          testID={props.testID}
          style={{
            backgroundColor: theme.colors.bg,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            padding: space.lg,
            paddingBottom: space.lg + insets.bottom,
            gap: space.md,
            maxHeight: '88%',
          }}
        >
          <Row>
            <Txt variant="h2" style={{ flex: 1 }}>
              {props.title ?? ''}
            </Txt>
            <IconButton icon="close" onPress={props.onClose} label="Chiudi" />
          </Row>
          <ScrollView contentContainerStyle={{ gap: space.md }} keyboardShouldPersistTaps="handled">
            {props.children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// --- pezzi riusabili dai moduli ---------------------------------------------------------

/** Icona su fondo tenue: il "marchio" di un modulo o di una voce. */
export function IconTile(props: { icon: IconName; color?: string; size?: number }) {
  const theme = useTheme();
  const size = props.size ?? 38;
  const color = props.color ?? theme.colors.primary;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3.4,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: alpha(color, 0.15),
      }}
    >
      <Ionicons name={props.icon} size={size * 0.54} color={color} />
    </View>
  );
}

/** Campo "scrivi e invia" in cima a un elenco: resta aperto per aggiungere più cose di fila. */
export function QuickAddBar(props: {
  placeholder: string;
  onSubmit: (text: string) => void;
  /** Per chi vuole mostrare suggerimenti mentre si scrive. */
  onChangeText?: (text: string) => void;
  color?: string;
  right?: ReactNode;
  testID?: string;
}) {
  const theme = useTheme();
  const [draft, setDraft] = useState('');
  const change = (text: string) => {
    setDraft(text);
    props.onChangeText?.(text);
  };
  const submit = () => {
    const text = draft.trim();
    if (!text) return;
    props.onSubmit(text);
    change('');
  };
  return (
    <Row>
      <Input
        style={{ flex: 1 }}
        value={draft}
        onChangeText={change}
        placeholder={props.placeholder}
        onSubmitEditing={submit}
        returnKeyType="done"
        submitBehavior="submit"
        testID={props.testID ?? 'quick-add'}
      />
      {draft.trim() ? (
        <IconButton
          icon="arrow-up-circle"
          label="OK"
          onPress={submit}
          color={props.color ?? theme.colors.primary}
          testID={`${props.testID ?? 'quick-add'}-submit`}
        />
      ) : (
        props.right
      )}
    </Row>
  );
}

function ChecklistRow(props: { item: ListItem; color: string; first: boolean }) {
  const { item } = props;
  const theme = useTheme();
  return (
    <View
      testID={`list-item-${item.id}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: 11,
        borderTopWidth: props.first ? 0 : StyleSheet.hairlineWidth,
        borderTopColor: theme.colors.border,
      }}
    >
      <Checkbox checked={item.checked} onToggle={item.onToggle} color={props.color} label={item.title} />
      <Pressable style={{ flex: 1, gap: 3 }} onPress={item.onPress ?? item.onToggle}>
        <Txt
          color={item.checked ? theme.colors.faint : theme.colors.text}
          style={item.checked ? { textDecorationLine: 'line-through' } : undefined}
        >
          {item.title}
        </Txt>
        {item.subtitle ? (
          <Txt variant="small" muted>
            {item.subtitle}
          </Txt>
        ) : null}
        {item.badges?.length ? (
          <Row wrap gap={6}>
            {item.badges.map((b) => (
              <BadgeView key={b.label} badge={b} />
            ))}
          </Row>
        ) : null}
      </Pressable>
      {item.action ? (
        <IconButton icon={item.action.icon ?? 'ellipsis-horizontal'} label={item.action.label} onPress={item.action.run} color={theme.colors.muted} />
      ) : null}
    </View>
  );
}

function ChecklistSection(props: { section: ListSection; color: string }) {
  const { section } = props;
  const theme = useTheme();
  const [collapsed, setCollapsed] = useState(section.collapsed ?? false);
  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        onPress={() => setCollapsed(!collapsed)}
        hitSlop={6}
        testID={`list-section-${section.id}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.xs }}
      >
        {section.icon ? <Ionicons name={section.icon} size={14} color={theme.colors.muted} /> : null}
        <Txt variant="label">
          {section.title} · {section.items.length}
        </Txt>
        <Ionicons name={collapsed ? 'chevron-forward' : 'chevron-down'} size={14} color={theme.colors.faint} />
      </Pressable>
      {collapsed ? null : (
        <Card style={{ paddingVertical: 2, gap: 0 }}>
          {section.items.map((item, i) => (
            <ChecklistRow key={item.id} item={item} color={props.color} first={i === 0} />
          ))}
        </Card>
      )}
    </View>
  );
}

/** Elenco a spunte diviso in sezioni richiudibili: lo usano i moduli nelle loro schermate. */
export function Checklist(props: { sections: ListSection[]; color?: string }) {
  const theme = useTheme();
  const color = props.color ?? theme.colors.primary;
  return (
    <>
      {props.sections
        .filter((s) => s.items.length > 0)
        .map((s) => (
          <ChecklistSection key={s.id} section={s} color={color} />
        ))}
    </>
  );
}

/** "Altre opzioni": tiene nascosti i campi che servono di rado. */
export function Disclosure(props: { title: string; summary?: string; initiallyOpen?: boolean; children: ReactNode; testID?: string }) {
  const theme = useTheme();
  const [open, setOpen] = useState(props.initiallyOpen ?? false);
  return (
    <View style={{ gap: space.md }}>
      <Pressable
        onPress={() => setOpen(!open)}
        testID={props.testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm, opacity: pressed ? 0.6 : 1 })}
      >
        <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={18} color={theme.colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.colors.primary, fontWeight: '700', fontSize: 15 }}>{props.title}</Text>
          {!open && props.summary ? (
            <Txt variant="small" muted numberOfLines={1}>
              {props.summary}
            </Txt>
          ) : null}
        </View>
      </Pressable>
      {open ? props.children : null}
    </View>
  );
}
