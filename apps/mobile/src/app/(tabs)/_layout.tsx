import { Ionicons } from '@expo/vector-icons';
import { useCore, useCoreVersion, useT, useTheme, type IconName } from '@vibeplanner/core';
import { Redirect, Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
  };

export default function TabsLayout() {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  useCoreVersion();

  if (!core.onboarded) return <Redirect href="/onboarding" />;

  // Lista e Calendario compaiono solo se almeno un modulo installato li usa.
  const surfaces = core.surfaces();
  const hidden = { href: null };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: { backgroundColor: theme.colors.card, borderTopColor: theme.colors.border },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.now'), tabBarIcon: icon('flash-outline'), tabBarButtonTestID: 'tab-now' }} />
      <Tabs.Screen
        name="list"
        options={{ title: t('tabs.list'), tabBarIcon: icon('list-outline'), tabBarButtonTestID: 'tab-list', ...(surfaces.list ? {} : hidden) }}
      />
      <Tabs.Screen
        name="calendar"
        options={{ title: t('tabs.calendar'), tabBarIcon: icon('calendar-outline'), tabBarButtonTestID: 'tab-calendar', ...(surfaces.calendar ? {} : hidden) }}
      />
      <Tabs.Screen name="modules" options={{ title: t('tabs.modules'), tabBarIcon: icon('grid-outline'), tabBarButtonTestID: 'tab-modules' }} />
    </Tabs>
  );
}
