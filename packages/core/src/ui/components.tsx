import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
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

import type { Badge, IconName, Tone } from '../types';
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

/** Schermata dentro lo stack (con intestazione nativa e pulsante indietro). */
export function Screen(props: {
  title?: string;
  headerRight?: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const padding = { padding: space.lg, paddingBottom: space.xl + (props.footer ? 0 : insets.bottom), gap: space.md };
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <Stack.Screen options={{ title: props.title ?? '', headerRight: () => props.headerRight }} />
      {props.scroll === false ? (
        <View style={[{ flex: 1 }, padding]}>{props.children}</View>
      ) : (
        <ScrollView contentContainerStyle={padding} keyboardShouldPersistTaps="handled">
          {props.children}
        </ScrollView>
      )}
      {props.footer ? (
        <View
          style={{
            padding: space.lg,
            paddingBottom: space.lg + insets.bottom,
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
  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginBottom: space.sm }}>
      <View style={{ flex: 1 }}>
        {props.subtitle ? <Txt variant="label">{props.subtitle}</Txt> : null}
        <Txt variant="title">{props.title}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: space.xs }}>{props.right}</View>
    </View>
  );
  const padding = { paddingHorizontal: space.lg, paddingTop: insets.top + space.md };
  if (props.scroll === false) {
    return (
      <View style={[{ flex: 1, backgroundColor: theme.colors.bg }, padding]}>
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

export function Fab(props: { icon: IconName; onPress: () => void; label: string; color?: string; testID?: string }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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
export function Sheet(props: { visible: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={props.visible} transparent animationType="slide" onRequestClose={props.onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={props.onClose} />
      <View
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
    </Modal>
  );
}
