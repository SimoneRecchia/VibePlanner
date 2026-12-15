import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import {
  Button,
  Card,
  Checklist,
  Chip,
  Choice,
  DateField,
  daysBetween,
  EmptyState,
  Field,
  formatDay,
  fromDateKey,
  Icon,
  IconButton,
  Input,
  QuickAddBar,
  Row,
  Screen,
  Sheet,
  space,
  Stepper,
  SwitchRow,
  TimeField,
  Txt,
  useCollection,
  useCore,
  useCoreVersion,
  useModule,
  useTheme,
  type Badge,
  type Doc,
  type IconName,
  type ListItem,
  type ListSection,
  type ModuleScreen,
} from '@vibeplanner/core';

import { shoppingApi, type ShoppingApi } from '../api';
import { suggest } from '../logic/list';
import { CATEGORY_IDS, type CategoryId, type ShoppingItem } from '../logic/types';

const ICONS: Record<CategoryId, IconName> = {
  produce: 'leaf-outline',
  bakery: 'pizza-outline',
  dairy: 'egg-outline',
  meat: 'fish-outline',
  pantry: 'file-tray-stacked-outline',
  frozen: 'snow-outline',
  drinks: 'wine-outline',
  home: 'home-outline',
  care: 'body-outline',
  pharmacy: 'medkit-outline',
  other: 'pricetag-outline',
};

/** Modifica di una voce: quantità, reparto, "mi serve entro". */
function ItemEditor(props: { item: Doc<ShoppingItem>; api: ShoppingApi; onClose: () => void }) {
  const { item, api } = props;
  const ctx = useModule();
  const theme = useTheme();
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(item.qty);
  const [category, setCategory] = useState<CategoryId>(item.category);
  const [due, setDue] = useState(item.due);
  const [onCalendar, setOnCalendar] = useState(item.onCalendar ?? !item.external);
  const [note, setNote] = useState(item.note ?? '');

  const save = () => {
    api.items.update(item.id, {
      name: name.trim() || item.name,
      qty,
      category,
      due,
      onCalendar: due ? onCalendar : undefined,
      note: note.trim() || undefined,
    });
    props.onClose();
  };

  return (
    <>
      <Field label={ctx.t('item.name')}>
        <Input value={name} onChangeText={setName} testID="shopping-item-name" />
      </Field>
      <Field label={ctx.t('item.qty')}>
        <Stepper value={qty} onChange={setQty} min={1} max={99} testID="shopping-item-qty" />
      </Field>
      <Field label={ctx.t('item.due')}>
        <DateField value={due} onChange={setDue} placeholder={ctx.t('item.noDue')} testID="shopping-item-due" />
      </Field>
      {due ? <SwitchRow label={ctx.t('item.onCalendar')} value={onCalendar} onChange={setOnCalendar} testID="shopping-item-calendar" /> : null}
      <Field label={ctx.t('item.category')}>
        <Choice
          value={category}
          options={CATEGORY_IDS.map((id) => ({ value: id, label: ctx.t(`category.${id}`), icon: ICONS[id] }))}
          onChange={setCategory}
          color={ctx.color}
          testID="shopping-item-category"
        />
      </Field>
      <Field label={ctx.t('item.note')}>
        <Input value={note} onChangeText={setNote} placeholder={ctx.t('item.notePlaceholder')} testID="shopping-item-note" />
      </Field>
      <Button label={ctx.t('item.save')} onPress={save} color={ctx.color} testID="shopping-item-save" />
      <Button
        label={ctx.t('item.delete')}
        icon="trash-outline"
        variant="ghost"
        color={theme.colors.danger}
        onPress={() => {
          props.onClose();
          api.remove(item.id);
        }}
        testID="shopping-item-delete"
      />
    </>
  );
}

/** La lista della spesa: si scrive in alto, si spunta al supermercato, si chiude con "Spesa finita". */
export const HomeScreen: ModuleScreen = () => {
  const ctx = useModule();
  const core = useCore();
  const theme = useTheme();
  const api = shoppingApi(ctx);
  useCoreVersion();
  const items = useCollection(api.items);
  const history = useCollection(api.history);
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);

  const now = Date.now();
  const open = items.filter((i) => !i.checked);
  const cart = items.filter((i) => i.checked);
  const plan = api.plan();
  const editing = editingId ? api.items.get(editingId) : undefined;
  const day = (key: string) => formatDay(fromDateKey(key), ctx.lang(), now).toLowerCase();

  const toListItem = (item: Doc<ShoppingItem>): ListItem => {
    const badges: Badge[] = [];
    if (item.due && !item.checked) {
      const days = daysBetween(now, fromDateKey(item.due));
      badges.push({ label: ctx.t('due.badge', { day: day(item.due) }), icon: 'flag-outline', tone: days < 0 ? 'danger' : days <= 1 ? 'warning' : 'normal' });
    }
    // Chi l'ha messa in lista, se non è stato l'utente (es. "Da Medicine").
    if (item.external && core.isAvailable(item.external.source)) {
      badges.push({ label: ctx.t('item.from', { name: core.moduleName(item.external.source) }), tone: 'info' });
    }
    return {
      id: item.id,
      title: item.qty > 1 ? `${item.name} × ${item.qty}` : item.name,
      subtitle: item.note,
      checked: item.checked,
      badges,
      onToggle: () => api.toggle(item.id),
      action: { label: ctx.t('item.edit'), icon: 'ellipsis-horizontal', run: () => setEditingId(item.id) },
    };
  };

  const sections: ListSection[] = CATEGORY_IDS.map((id) => ({
    id,
    title: ctx.t(`category.${id}`),
    icon: ICONS[id],
    items: open
      .filter((i) => i.category === id)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(toListItem),
  }));
  sections.push({
    id: 'cart',
    title: ctx.t('home.cart'),
    icon: 'cart-outline',
    items: cart.sort((a, b) => (b.checkedAt ?? 0) - (a.checkedAt ?? 0)).map(toListItem),
  });

  const often = suggest(history, open, draft, 8);
  const examples = items.length === 0 && history.length === 0 ? ctx.t('home.examples').split(',').map((s) => s.trim()) : [];
  const planText = plan.date
    ? ctx.t('plan.on', { day: day(plan.date) }) + (plan.time ? ctx.t('plan.at', { time: plan.time }) : '') + (plan.weekly ? ` · ${ctx.t('plan.weekly')}` : '')
    : ctx.t('plan.ask');

  return (
    <>
      <Screen
        title={ctx.t('name')}
        subtitle={items.length ? ctx.t('home.subtitle', { open: open.length, cart: cart.length }) : undefined}
        headerRight={
          <>
            <IconButton icon="barcode-outline" label={ctx.t('home.scan')} onPress={() => ctx.nav.openScanner()} testID="shopping-scan" />
            <IconButton icon="options-outline" label={ctx.t('home.settings')} onPress={() => ctx.nav.openSettings()} testID="shopping-settings" />
          </>
        }
        footer={
          cart.length ? (
            <Button
              label={ctx.t('home.finish', { count: cart.length })}
              icon="checkmark-done"
              onPress={() => api.finish()}
              color={ctx.color}
              testID="shopping-finish"
            />
          ) : undefined
        }
      >
        <QuickAddBar
          placeholder={ctx.t('home.quickAdd')}
          onSubmit={(text) => void api.addText(text)}
          onChangeText={setDraft}
          color={ctx.color}
          testID="shopping-quick"
        />

        {often.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ marginHorizontal: -space.lg, flexGrow: 0 }}
            contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm, alignItems: 'center' }}
          >
            {draft ? null : (
              <Txt variant="small" muted>
                {ctx.t('home.often')}
              </Txt>
            )}
            {often.map((h) => (
              <Chip
                key={h.id}
                label={h.name}
                icon="add"
                onPress={() => void api.add({ name: h.name, category: h.category, barcode: h.barcode })}
                testID={`shopping-often-${h.id}`}
              />
            ))}
          </ScrollView>
        ) : null}

        <Card onPress={() => setPlanning(true)} style={{ paddingVertical: space.md }} testID="shopping-plan">
          <Row gap={space.md}>
            <Icon name="calendar-outline" color={plan.date ? ctx.color : theme.colors.muted} />
            <Txt style={{ flex: 1 }} muted={!plan.date}>
              {planText}
            </Txt>
            <Icon name="chevron-forward" size={16} color={theme.colors.faint} />
          </Row>
        </Card>

        {items.length === 0 ? (
          <EmptyState
            icon="cart-outline"
            title={ctx.t('home.emptyTitle')}
            text={ctx.t('home.emptyText')}
            action={
              examples.length ? (
                <Row wrap style={{ justifyContent: 'center' }}>
                  {examples.map((name) => (
                    <Chip key={name} label={name} icon="add" onPress={() => void api.add({ name })} testID={`shopping-example-${name}`} />
                  ))}
                </Row>
              ) : undefined
            }
          />
        ) : (
          <Checklist sections={sections} color={ctx.color} />
        )}
      </Screen>

      <Sheet visible={!!editing} onClose={() => setEditingId(null)} title={ctx.t('item.title')} testID="shopping-item-sheet">
        {editing ? <ItemEditor key={editing.id} item={editing} api={api} onClose={() => setEditingId(null)} /> : <View />}
      </Sheet>

      <Sheet visible={planning} onClose={() => setPlanning(false)} title={ctx.t('plan.title')} testID="shopping-plan-sheet">
        <Field label={ctx.t('plan.day')}>
          <DateField
            value={plan.date}
            onChange={(date) => api.setPlan({ ...plan, date, time: date ? plan.time : undefined, doneFor: undefined })}
            placeholder={ctx.t('plan.noDay')}
            testID="shopping-plan-day"
          />
        </Field>
        {plan.date ? (
          <>
            <Field label={ctx.t('plan.time')}>
              <TimeField value={plan.time} onChange={(time) => api.setPlan({ ...plan, time })} clearable testID="shopping-plan-time" />
            </Field>
            <SwitchRow
              label={ctx.t('plan.repeat')}
              description={ctx.t('plan.repeatHint')}
              value={!!plan.weekly}
              onChange={(weekly) => api.setPlan({ ...plan, weekly })}
              testID="shopping-plan-weekly"
            />
          </>
        ) : null}
        <Txt variant="small" muted>
          {ctx.t(api.tasks() && ctx.settings.get<boolean>('createTask') ? 'plan.hintTasks' : 'plan.hintCalendar')}
        </Txt>
        <Button label={ctx.t('plan.done')} onPress={() => setPlanning(false)} color={ctx.color} testID="shopping-plan-done" />
      </Sheet>
    </>
  );
};
