import { Box, Column, Row, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, paddingAll, size } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { NowWidgetProps } from './types';

// Tutto ciò che serve al widget deve stare dentro la funzione: gira in un ambiente separato dall'app.
const NowWidget = (props: NowWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const colors = dark ? { bg: '#17171C', text: '#F4F4F6', muted: '#A1A1AA' } : { bg: '#FFFFFF', text: '#16161D', muted: '#6B7280' };
  const tones: Record<string, string> = { danger: '#E5484D', warning: '#D97706', info: '#3B82F6', success: '#16A34A', normal: '#5B5BD6' };
  const items = props.items.slice(0, 3);
  return (
    <Column modifiers={[fillMaxSize(), background(colors.bg), paddingAll(14)]} verticalArrangement={{ spacedBy: 6 }}>
      <Text color="#5B5BD6" style={{ fontSize: 12, fontWeight: 'bold' }}>
        {props.title.toUpperCase()}
      </Text>
      {items.length === 0 ? (
        <Text color={colors.muted} style={{ fontSize: 14 }}>
          {props.empty}
        </Text>
      ) : null}
      {items.map((item, i) => (
        <Row key={i} verticalAlignment="center" horizontalArrangement={{ spacedBy: 8 }}>
          <Box modifiers={[size(8, 8), background(tones[item.tone] ?? tones.normal), cornerRadius(4)]} />
          <Column>
            <Text color={colors.text} maxLines={1} style={{ fontSize: 15, fontWeight: '600' }}>
              {item.title}
            </Text>
            {item.reason ? (
              <Text color={colors.muted} maxLines={1} style={{ fontSize: 12 }}>
                {item.reason}
              </Text>
            ) : null}
          </Column>
        </Row>
      ))}
    </Column>
  );
};

export default createWidget('NowWidget', NowWidget, { title: 'Adesso', empty: 'Apri VibePlanner per iniziare.', items: [] });
