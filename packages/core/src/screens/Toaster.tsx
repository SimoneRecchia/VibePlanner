import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ToastMessage } from '../core';
import { useCore } from '../react';
import { radius, space, useTheme } from '../ui/theme';

/** Messaggi brevi in basso (con eventuale "Annulla"). */
export function Toaster() {
  const core = useCore();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => core.onToast(setToast), [core]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast((t) => (t?.id === toast.id ? null : t)), toast.action ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 136, alignItems: 'center' }}>
      <View
        testID="toast"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          maxWidth: 520,
          marginHorizontal: space.lg,
          backgroundColor: theme.dark ? '#F2F2F5' : '#22222A',
          borderRadius: radius.md,
          paddingVertical: 12,
          paddingHorizontal: space.lg,
        }}
      >
        <Text style={{ flexShrink: 1, color: theme.dark ? '#17171C' : '#FFFFFF', fontSize: 15 }}>{toast.message}</Text>
        {toast.action ? (
          <Pressable
            hitSlop={10}
            onPress={() => {
              toast.action?.run();
              setToast(null);
            }}
          >
            <Text style={{ color: theme.dark ? '#5B5BD6' : '#B4B4FF', fontWeight: '700', fontSize: 15 }}>{toast.action.label}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
