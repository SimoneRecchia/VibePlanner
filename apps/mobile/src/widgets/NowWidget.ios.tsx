import { Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, frame, lineLimit, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';

import type { NowWidgetProps } from './types';

// Tutto ciò che serve al widget deve stare dentro la funzione: gira in un ambiente separato dall'app.
const NowWidget = (props: NowWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const tones: Record<string, string> = { danger: '#E5484D', warning: '#D97706', info: '#3B82F6', success: '#16A34A', normal: '#5B5BD6' };
  const family = environment.widgetFamily ?? 'systemMedium';
  const small = family === 'systemSmall';
  const items = props.items.slice(0, small ? 2 : family === 'systemLarge' ? 7 : 3);
  return (
    <VStack
      alignment="leading"
      spacing={small ? 6 : 5}
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(PlatformColor('systemBackground'), 'widget'),
        widgetURL('vibeplanner://'),
      ]}
    >
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle('#5B5BD6')]}>{props.title.toUpperCase()}</Text>
      {items.length === 0 ? (
        <Text modifiers={[font({ size: 14 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>{props.empty}</Text>
      ) : null}
      {items.map((item, i) => (
        <VStack key={i} alignment="leading" spacing={1}>
          <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(tones[item.tone] && item.tone !== 'normal' ? tones[item.tone] : { type: 'hierarchical', style: 'primary' }), lineLimit(small ? 2 : 1)]}>
            {item.title}
          </Text>
          {!small && item.reason ? (
            <Text modifiers={[font({ size: 12 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1)]}>{item.reason}</Text>
          ) : null}
        </VStack>
      ))}
      <Spacer />
    </VStack>
  );
};

export default createWidget('NowWidget', NowWidget, { title: 'Adesso', empty: 'Apri VibePlanner per iniziare.', items: [] });
