import { Column, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, fillMaxWidth, height, paddingAll, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { LevelsWidgetProps } from './types';

const LevelsWidget = (props: LevelsWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const colors = dark ? { bg: '#17171C', text: '#F4F4F6', muted: '#A1A1AA', track: '#2A2A33' } : { bg: '#FFFFFF', text: '#16161D', muted: '#6B7280', track: '#E7E7EC' };
  const tones: Record<string, string> = { danger: '#E5484D', warning: '#D97706', info: '#3B82F6', success: '#16A34A', normal: '#5B5BD6' };
  const items = props.items.slice(0, 3);
  return (
    <Column modifiers={[fillMaxSize(), background(colors.bg), paddingAll(14)]} verticalArrangement={{ spacedBy: 6 }}>
      <Text color="#0E9F8E" style={{ fontSize: 12, fontWeight: 'bold' }}>
        {props.title.toUpperCase()}
      </Text>
      {items.length === 0 ? (
        <Text color={colors.muted} style={{ fontSize: 14 }}>
          {props.empty}
        </Text>
      ) : null}
      {items.map((item, i) => (
        <Column key={i} verticalArrangement={{ spacedBy: 2 }}>
          <Row verticalAlignment="center">
            <Text color={colors.text} maxLines={1} style={{ fontSize: 14, fontWeight: '600' }}>
              {item.label}
            </Text>
            <Spacer modifiers={[width(8)]} />
            <Text color={tones[item.tone] ?? tones.normal} maxLines={1} style={{ fontSize: 12 }}>
              {item.value}
            </Text>
          </Row>
          <LinearProgressIndicator progress={item.fraction} color={tones[item.tone] ?? tones.normal} trackColor={colors.track} modifiers={[fillMaxWidth(), height(4)]} />
        </Column>
      ))}
    </Column>
  );
};

export default createWidget('LevelsWidget', LevelsWidget, { title: 'Scorte', empty: 'Nessuna scorta da tenere d’occhio.', items: [] });
