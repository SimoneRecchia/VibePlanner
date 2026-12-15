import { View } from 'react-native';

import {
  Checklist,
  Chip,
  EmptyState,
  Fab,
  IconButton,
  QuickAddBar,
  Row,
  Screen,
  useCollection,
  useCoreVersion,
  useModule,
  type ModuleScreen,
} from '@vibeplanner/core';

import { deadlinesApi } from '../api';
import { buildSections, buildSummary } from '../list';
import { parseQuickAdd } from '../logic/quickAdd';
import { fromPreset, presetOf, type Kind } from '../logic/types';

/** Esempi pronti per chi parte da zero: aprono la scheda già compilata, manca solo la data. */
const TEMPLATES: { key: string; kind: Kind }[] = [
  { key: 'carTax', kind: 'vehicle' },
  { key: 'carInsurance', kind: 'vehicle' },
  { key: 'carInspection', kind: 'vehicle' },
  { key: 'idCard', kind: 'document' },
  { key: 'passport', kind: 'document' },
  { key: 'licence', kind: 'document' },
  { key: 'bill', kind: 'bill' },
  { key: 'subscription', kind: 'subscription' },
  { key: 'birthday', kind: 'birthday' },
  { key: 'checkup', kind: 'health' },
];

/** La schermata delle scadenze: si scrive in alto, si spunta nell'elenco. */
export const HomeScreen: ModuleScreen = () => {
  const ctx = useModule();
  const api = deadlinesApi(ctx);
  useCoreVersion(); // i giorni che passano spostano le scadenze tra le sezioni
  const items = useCollection(api.col);
  const now = new Date();
  const sections = buildSections(ctx, api, now);
  const open = items.filter((d) => !d.done).length;
  const color = ctx.color;

  const quickAdd = (text: string) => {
    const parsed = parseQuickAdd(text, Date.now());
    // Senza data non è una scadenza: si finisce nella scheda, con quello che si è capito.
    if (!parsed.date || !parsed.title) {
      ctx.nav.open('edit', { title: parsed.title, date: parsed.date, kind: parsed.kind });
      return;
    }
    const preset = fromPreset(parsed.title, parsed.date, parsed.kind);
    const item = api.add({ ...preset, amount: parsed.amount, repeat: parsed.repeat ?? preset.repeat });
    // Mostra com'è stato capito il testo e permette di correggerlo subito.
    ctx.toast(ctx.t('added', { title: item.title, day: api.dayText(item.date) }), {
      label: ctx.t('actions.edit'),
      run: () => ctx.nav.open('edit', { id: item.id }),
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title={ctx.t('name')}
        subtitle={open ? ctx.t('home.subtitle', { count: open, state: buildSummary(ctx, api, now).text }) : undefined}
        headerRight={
          <IconButton icon="options-outline" label={ctx.t('home.settings')} onPress={() => ctx.nav.openSettings()} testID="deadlines-settings" />
        }
      >
        <QuickAddBar placeholder={ctx.t('list.quickAdd')} onSubmit={quickAdd} color={color} testID="deadlines-quick" />
        {items.length === 0 ? (
          <EmptyState
            icon="alarm-outline"
            title={ctx.t('home.emptyTitle')}
            text={ctx.t('home.emptyText')}
            action={
              <Row wrap style={{ justifyContent: 'center' }}>
                {TEMPLATES.map(({ key, kind }) => (
                  <Chip
                    key={key}
                    label={ctx.t(`templates.${key}`)}
                    icon={presetOf(kind).icon}
                    onPress={() => ctx.nav.open('edit', { title: ctx.t(`templates.${key}`), kind })}
                    testID={`deadlines-template-${key}`}
                  />
                ))}
              </Row>
            }
          />
        ) : (
          <Checklist sections={sections} color={color} />
        )}
        <View style={{ height: 64 }} />
      </Screen>
      <Fab icon="add" label={ctx.t('home.add')} onPress={() => ctx.nav.open('edit')} color={color} testID="deadlines-add" />
    </View>
  );
};
