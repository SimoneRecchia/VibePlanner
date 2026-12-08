import { CoreProvider, useT, useTheme } from '@vibeplanner/core';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import '../background';
import { connectApp } from '../connect';
import { core } from '../core';

export default function RootLayout() {
  return (
    <CoreProvider core={core} onReady={connectApp}>
      <Shell />
    </CoreProvider>
  );
}

function Shell() {
  const theme = useTheme();
  const t = useT();
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.bg },
          headerTintColor: theme.colors.text,
          headerShadowVisible: false,
          headerBackTitle: t('common.back'),
          contentStyle: { backgroundColor: theme.colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
      </Stack>
    </>
  );
}
