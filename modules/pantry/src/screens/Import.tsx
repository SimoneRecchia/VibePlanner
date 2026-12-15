import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Button,
  Card,
  Checkbox,
  Choice,
  DateField,
  EmptyState,
  Field,
  formatDay,
  fromDateKey,
  Icon,
  newId,
  parseNamedQuantities,
  QuickAddBar,
  Row,
  Screen,
  space,
  Txt,
  useModule,
  useTheme,
  type DateKey,
  type ModuleScreen,
} from '@vibeplanner/core';

import { pantryApi } from '../api';
import { findExisting, guessLocation } from '../logic/stock';
import { LOCATIONS, type Incoming, type Location } from '../logic/types';
import { LOCATION_ICONS, Qty } from './parts';

interface Line {
  key: string;
  selected: boolean;
  name: string;
  qty: number;
  location: Location;
  expiry?: DateKey;
  barcode?: string;
  category?: string;
}

/** "Carica in dispensa": la spesa appena fatta, da confermare in un tocco o da sistemare riga per riga. */
export const ImportScreen: ModuleScreen = () => {
  const ctx = useModule();
  const theme = useTheme();
  const api = pantryApi(ctx);

  const toLine = (item: Incoming): Line => ({
    key: newId(),
    selected: true,
    name: item.name,
    qty: Math.max(1, item.qty ?? 1),
    // Se il prodotto c'è già, resta dove lo tieni di solito.
    location: item.location ?? findExisting(api.products.all(), item)?.location ?? guessLocation(item.name, item.category),
    expiry: item.expiry,
    barcode: item.barcode,
    category: item.category,
  });
  const [lines, setLines] = useState<Line[]>(() => api.pending.map(toLine));
  const [openKey, setOpenKey] = useState<string | null>(null);

  const patch = (key: string, change: Partial<Line>) => setLines((list) => list.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const chosen = lines.filter((l) => l.selected);
  const close = () => {
    api.pending = [];
    ctx.nav.back();
  };
  const confirm = () => {
    for (const { key: _key, selected: _selected, ...item } of chosen) api.load(item);
    ctx.toast(ctx.t('import.done', { count: chosen.length }));
    close();
  };

  return (
    <Screen
      title={ctx.t('import.title')}
      footer={
        <View style={{ gap: space.sm }}>
          <Button
            label={ctx.t('import.confirm', { count: chosen.length })}
            icon="checkmark-done"
            onPress={confirm}
            disabled={!chosen.length}
            color={ctx.color}
            testID="pantry-import-confirm"
          />
          <Button label={ctx.t('import.skip')} variant="ghost" onPress={close} testID="pantry-import-skip" />
        </View>
      }
    >
      <Txt muted>{ctx.t('import.text')}</Txt>
      <QuickAddBar
        placeholder={ctx.t('import.addOther')}
        onSubmit={(text) => setLines((list) => [...list, ...parseNamedQuantities(text).map(toLine)])}
        color={ctx.color}
        testID="pantry-import-quick"
      />

      {lines.length === 0 ? (
        <EmptyState icon="nutrition-outline" title={ctx.t('import.empty')} />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {lines.map((line, index) => {
            const open = openKey === line.key;
            const summary = [
              ctx.t(`location.${line.location}`),
              line.expiry ? ctx.t('expiry.expires', { day: formatDay(fromDateKey(line.expiry), ctx.lang()).toLowerCase() }) : ctx.t('edit.noExpiry'),
            ].join(' · ');
            return (
              <View
                key={line.key}
                style={{
                  paddingVertical: space.sm,
                  paddingHorizontal: space.md,
                  gap: space.sm,
                  borderTopWidth: index ? 1 : 0,
                  borderTopColor: theme.colors.border,
                  opacity: line.selected ? 1 : 0.5,
                }}
              >
                <Row gap={space.sm}>
                  <Checkbox checked={line.selected} onToggle={() => patch(line.key, { selected: !line.selected })} color={ctx.color} label={line.name} />
                  <Pressable
                    onPress={() => setOpenKey(open ? null : line.key)}
                    accessibilityRole="button"
                    testID={`pantry-import-row-${line.name}`}
                    style={{ flex: 1, minHeight: 40, justifyContent: 'center' }}
                  >
                    <Txt numberOfLines={2} style={{ fontWeight: '600' }}>
                      {line.name}
                    </Txt>
                    <Row gap={4}>
                      <Txt variant="small" muted numberOfLines={1}>
                        {summary}
                      </Txt>
                      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={12} color={theme.colors.muted} />
                    </Row>
                  </Pressable>
                  <Qty value={line.qty} onChange={(qty) => patch(line.key, { qty })} min={1} testID={`pantry-import-qty-${line.name}`} />
                </Row>
                {open ? (
                  <>
                    <Choice
                      value={line.location}
                      options={LOCATIONS.map((id) => ({ value: id, label: ctx.t(`location.${id}`), icon: LOCATION_ICONS[id] }))}
                      onChange={(location) => patch(line.key, { location })}
                      color={ctx.color}
                      testID={`pantry-import-location-${line.name}`}
                    />
                    <Field label={ctx.t('import.expiry')}>
                      <DateField
                        value={line.expiry}
                        onChange={(expiry) => patch(line.key, { expiry })}
                        placeholder={ctx.t('edit.noExpiry')}
                        clearable
                        testID={`pantry-import-expiry-${line.name}`}
                      />
                    </Field>
                  </>
                ) : null}
              </View>
            );
          })}
        </Card>
      )}
    </Screen>
  );
};
