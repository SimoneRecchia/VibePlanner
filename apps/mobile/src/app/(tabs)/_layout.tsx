import { Ionicons } from '@expo/vector-icons';
import { useCore, useCoreVersion, useT, useTheme, type IconName } from '@vibeplanner/core';
import { Redirect, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
  };

/** Quante schede sono riservate ai moduli (file slot1…slotN). */
const SLOTS = [0, 1, 2];

export default function TabsLayout() {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  useCoreVersion();

  if (!core.onboarded) return <Redirect href="/onboarding" />;

  // Barra in basso: Oggi, una scheda per ciascuno dei primi moduli installati, Altro.
  const tabs = core.tabModules(SLOTS.length);
  const now = new Date();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: { backgroundColor: theme.colors.card, borderTopColor: theme.colors.border },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.today'), tabBarIcon: icon('today-outline'), tabBarButtonTestID: 'tab-today' }} />
      {SLOTS.map((slot) => {
        const def = tabs[slot];
        if (!def) return <Tabs.Screen key={slot} name={`slot${slot + 1}`} options={{ href: null }} />;
        const { id, color } = def.manifest;
        const badge = core.summaryOf(id, now)?.badge;
        return (
          <Tabs.Screen
            key={slot}
            name={`slot${slot + 1}`}
            options={{
              title: core.moduleName(id),
              tabBarIcon: icon(def.manifest.icon),
              tabBarActiveTintColor: color,
              tabBarBadge: badge ? (badge > 99 ? '99+' : badge) : undefined,
              tabBarBadgeStyle: { backgroundColor: color, color: '#FFFFFF', fontSize: 11 },
              tabBarButtonTestID: `tab-${id}`,
            }}
          />
        );
      })}
      <Tabs.Screen name="more" options={{ title: t('tabs.more'), tabBarIcon: icon('grid-outline'), tabBarButtonTestID: 'tab-more' }} />
    </Tabs>
  );
}
