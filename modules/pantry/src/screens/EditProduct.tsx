import { useState } from 'react';

import {
  Button,
  Choice,
  DateField,
  Disclosure,
  Field,
  IconButton,
  Input,
  Screen,
  Stepper,
  Txt,
  useCoreVersion,
  useModule,
  useTheme,
  type ModuleScreen,
} from '@vibeplanner/core';

import { pantryApi } from '../api';
import { guessLocation, isLow } from '../logic/stock';
import { LOCATIONS, type Location } from '../logic/types';
import { LOCATION_ICONS } from './parts';

export const EditProductScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const theme = useTheme();
  const api = pantryApi(ctx);
  useCoreVersion();
  const [existing] = useState(() => (params.id ? api.products.get(params.id) : undefined));

  const [name, setName] = useState(existing?.name ?? params.name ?? '');
  const [qty, setQty] = useState(existing?.qty ?? 1);
  const [location, setLocation] = useState<Location | undefined>(existing?.location);
  const [expiry, setExpiry] = useState(existing?.expiry);
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [min, setMin] = useState(existing?.min ?? 0);
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState(false);

  const place = location ?? guessLocation(name);
  const shopping = api.shopping();
  const inList = existing ? api.inShoppingList(existing.id) : false;

  const save = () => {
    const clean = name.trim();
    if (!clean) {
      setError(true);
      return;
    }
    const extra = { brand: brand.trim() || undefined, min: min || undefined, note: note.trim() || undefined };
    if (existing) {
      const next = api.products.update(existing.id, { name: clean, qty, location: place, expiry: qty > 0 ? expiry : undefined, ...extra });
      if (next && !isLow(next)) shopping?.removeExternal('pantry', next.id);
      else if (next && !isLow(existing) && ctx.settings.get<boolean>('autoShopping')) api.toShopping(next);
    } else {
      const doc = api.load({ name: clean, qty, location: place, expiry });
      api.products.update(doc.id, extra);
    }
    ctx.nav.back();
  };

  return (
    <Screen
      title={ctx.t(existing ? 'edit.editTitle' : 'edit.newTitle')}
      footer={<Button label={ctx.t('edit.save')} onPress={save} color={ctx.color} testID="pantry-save" />}
      headerRight={
        existing ? (
          <IconButton
            icon="trash-outline"
            label={ctx.t('edit.delete')}
            color={theme.colors.danger}
            onPress={() => {
              api.remove(existing.id);
              ctx.nav.back();
            }}
            testID="pantry-delete"
          />
        ) : undefined
      }
    >
      <Field label={ctx.t('edit.name')} hint={error && !name.trim() ? ctx.t('edit.missingName') : undefined}>
        <Input value={name} onChangeText={setName} placeholder={ctx.t('edit.namePlaceholder')} autoFocus={!existing && !name} testID="pantry-name" />
      </Field>
      <Field label={ctx.t('edit.qty')}>
        <Stepper value={qty} onChange={setQty} min={existing ? 0 : 1} max={99} testID="pantry-qty" />
      </Field>
      <Field label={ctx.t('edit.location')}>
        <Choice
          value={place}
          options={LOCATIONS.map((id) => ({ value: id, label: ctx.t(`location.${id}`), icon: LOCATION_ICONS[id] }))}
          onChange={setLocation}
          color={ctx.color}
          testID="pantry-location"
        />
      </Field>
      <Field label={ctx.t('edit.expiry')}>
        <DateField value={expiry} onChange={setExpiry} placeholder={ctx.t('edit.noExpiry')} clearable testID="pantry-expiry" />
      </Field>

      {existing && shopping ? (
        inList ? (
          <Txt variant="small" muted>
            {ctx.t('low.inList')}
          </Txt>
        ) : (
          <Button
            label={ctx.t('edit.toShopping')}
            icon="cart-outline"
            variant="secondary"
            color={ctx.color}
            onPress={() => {
              api.toShopping(existing);
              ctx.toast(ctx.t('edit.addedToShopping', { name: existing.name }));
            }}
            testID="pantry-to-shopping"
          />
        )
      ) : null}

      <Disclosure title={ctx.t('edit.more')} summary={ctx.t('edit.moreHint')} initiallyOpen={!!(existing?.brand || existing?.min || existing?.note)} testID="pantry-more">
        <Field label={ctx.t('edit.brand')}>
          <Input value={brand} onChangeText={setBrand} testID="pantry-brand" />
        </Field>
        <Field label={ctx.t('edit.min')} hint={ctx.t('edit.minHint')}>
          <Stepper value={min} onChange={setMin} min={0} max={20} testID="pantry-min" />
        </Field>
        <Field label={ctx.t('edit.note')}>
          <Input value={note} onChangeText={setNote} multiline testID="pantry-note" />
        </Field>
        {existing?.barcode ? (
          <Txt variant="small" muted>
            {ctx.t('edit.barcode', { code: existing.barcode })}
          </Txt>
        ) : null}
      </Disclosure>
    </Screen>
  );
};
