import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, frame, lineLimit, tint, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';

import type { LevelsWidgetProps } from './types';

const LevelsWidget = (props: LevelsWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const tones: Record<string, string> = { danger: '#E5484D', warning: '#D97706', info: '#3B82F6', success: '#16A34A', normal: '#5B5BD6' };
  const small = environment.widgetFamily === 'systemSmall';
  const items = props.items.slice(0, small ? 2 : 3);
  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(PlatformColor('systemBackground'), 'widget'),
        widgetURL('vibeplanner://'),
      ]}
    >
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle('#0E9F8E')]}>{props.title.toUpperCase()}</Text>
      {items.length === 0 ? (
        <Text modifiers={[font({ size: 14 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>{props.empty}</Text>
      ) : null}
      {items.map((item, i) => (
        <VStack key={i} alignment="leading" spacing={2}>
          <HStack>
            <Text modifiers={[font({ size: 14, weight: 'semibold' }), lineLimit(1)]}>{item.label}</Text>
            <Spacer />
            {small ? null : <Text modifiers={[font({ size: 12 }), foregroundStyle(tones[item.tone] ?? tones.normal)]}>{item.value}</Text>}
          </HStack>
          <ProgressView value={item.fraction} modifiers={[tint(tones[item.tone] ?? tones.normal)]} />
          {small ? <Text modifiers={[font({ size: 11 }), foregroundStyle(tones[item.tone] ?? tones.normal)]}>{item.value}</Text> : null}
        </VStack>
      ))}
      <Spacer />
    </VStack>
  );
};

export default createWidget('LevelsWidget', LevelsWidget, { title: 'Scorte', empty: 'Nessuna scorta da tenere d’occhio.', items: [] });
