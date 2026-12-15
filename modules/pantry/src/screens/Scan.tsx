import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import {
  Button,
  Choice,
  DateField,
  Field,
  Input,
  Row,
  Screen,
  Stepper,
  Txt,
  useModule,
  type DateKey,
  type ModuleScreen,
} from '@vibeplanner/core';

import { pantryApi } from '../api';
import { guessLocation } from '../logic/stock';
import { LOCATIONS, type Location } from '../logic/types';
import { LOCATION_ICONS } from './parts';

/** Dopo la lettura di un codice: il prodotto già riconosciuto, con quantità, posto e scadenza. */
export const ScanScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const api = pantryApi(ctx);
  const code = params.code ?? '';
  const [known] = useState(() => (code ? api.products.all().find((p) => p.barcode === code) : undefined));

  const [loading, setLoading] = useState(!known && !!code);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState(known?.name ?? '');
  const [brand, setBrand] = useState(known?.brand);
  const [qty, setQty] = useState(1);
  const [location, setLocation] = useState<Location | undefined>(known?.location);
  const [expiry, setExpiry] = useState<DateKey | undefined>();

  useEffect(() => {
    if (known || !code) return;
    let alive = true;
    void ctx.products.lookup(code).then((product) => {
      if (!alive) return;
      if (product) {
        setName(product.name);
        setBrand(product.brand);
      } else setNotFound(true);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [code, known, ctx]);

  const place = location ?? guessLocation(name);
  const add = () => {
    const doc = api.load({ name: name.trim(), brand, barcode: code || undefined, qty, location: place, expiry });
    ctx.toast(ctx.t('scan.added', { name: doc.name }));
    ctx.nav.back();
  };

  return (
    <Screen
      title={ctx.t('scan.title')}
      footer={<Button label={ctx.t('scan.add')} icon="add" onPress={add} disabled={loading || !name.trim()} color={ctx.color} testID="pantry-scan-add" />}
    >
      {loading ? (
        <Row>
          <ActivityIndicator color={ctx.color} />
          <Txt muted>{ctx.t('scan.searching')}</Txt>
        </Row>
      ) : (
        <>
          {notFound || !code ? (
            <Txt variant="small" muted>
              {ctx.t(code ? 'scan.notFound' : 'scan.noCode')}
            </Txt>
          ) : null}
          <Field label={ctx.t('edit.name')} hint={known && known.qty > 0 ? ctx.t('scan.have', { count: known.qty }) : brand}>
            <Input value={name} onChangeText={setName} placeholder={ctx.t('edit.namePlaceholder')} autoFocus={!name} testID="pantry-scan-name" />
          </Field>
          <Field label={ctx.t('edit.qty')}>
            <Stepper value={qty} onChange={setQty} min={1} max={99} testID="pantry-scan-qty" />
          </Field>
          <Field label={ctx.t('edit.location')}>
            <Choice
              value={place}
              options={LOCATIONS.map((id) => ({ value: id, label: ctx.t(`location.${id}`), icon: LOCATION_ICONS[id] }))}
              onChange={setLocation}
              color={ctx.color}
              testID="pantry-scan-location"
            />
          </Field>
          <Field label={ctx.t('edit.expiry')}>
            <DateField value={expiry} onChange={setExpiry} placeholder={ctx.t('edit.noExpiry')} clearable testID="pantry-scan-expiry" />
          </Field>
        </>
      )}
    </Screen>
  );
};
