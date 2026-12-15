import { Pressable } from 'react-native';

import { Icon, Row, Txt, useModule, useTheme, type IconName } from '@vibeplanner/core';

import type { Location } from '../logic/types';

export const LOCATION_ICONS: Record<Location, IconName> = {
  pantry: 'file-tray-stacked-outline',
  fridge: 'thermometer-outline',
  freezer: 'snow-outline',
};

/** Meno / quantità / più, abbastanza piccolo da stare in una riga dell'elenco. */
export function Qty(props: { value: number; onChange: (value: number) => void; min?: number; testID: string }) {
  const ctx = useModule();
  const theme = useTheme();
  const min = props.min ?? 0;
  const button = (icon: IconName, delta: number, label: string) => {
    const disabled = props.value + delta < min;
    return (
      <Pressable
        onPress={() => props.onChange(props.value + delta)}
        disabled={disabled}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={`${props.testID}-${delta > 0 ? 'plus' : 'minus'}`}
        style={({ pressed }) => ({
          width: 34,
          height: 34,
          borderRadius: 17,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.cardAlt,
          opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
        })}
      >
        <Icon name={icon} size={18} color={theme.colors.text} />
      </Pressable>
    );
  };
  return (
    <Row gap={6}>
      {button('remove', -1, ctx.t('actions.less'))}
      <Txt style={{ minWidth: 24, textAlign: 'center', fontWeight: '700' }} testID={`${props.testID}-value`}>
        {props.value}
      </Txt>
      {button('add', 1, ctx.t('actions.more'))}
    </Row>
  );
}
