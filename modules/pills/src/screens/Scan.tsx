import { useEffect, useState } from 'react';

import { BadgeView, Button, Card, Choice, EmptyState, Field, Input, Row, Screen, Txt, useCollection, useModule, useTheme, type ModuleScreen } from '@vibeplanner/core';

import { pillsApi } from '../api';
import { packagingDetail, shortDetail } from '../logic/drugdb';
import { addToExisting, createFromScan, defaultUnits, formatExpiry, parseExpiry, resolveScan, titleCase, type ScanResolution } from '../scan';
import { NumberInput, toNumber } from './parts';

/** Conferma dopo la scansione: cosa ho letto, quante unità aggiungo e a quale medicina. */
export const ScanScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const api = pillsApi(ctx);
  const theme = useTheme();
  const meds = useCollection(api.meds);
  const [scan] = useState(() => api.lastScan ?? (params.data ? { type: params.type ?? 'manual', data: params.data } : undefined));
  // undefined = sto cercando, null = codice non valido
  const [res, setRes] = useState<ScanResolution | null | undefined>(undefined);
  const [units, setUnits] = useState('');
  const [expiry, setExpiry] = useState('');
  const [target, setTarget] = useState('new');

  useEffect(() => {
    if (!scan) {
      setRes(null);
      return;
    }
    let alive = true;
    void resolveScan(api, scan).then((found) => {
      if (!alive) return;
      setRes(found ?? null);
      if (!found) return;
      setUnits(String(defaultUnits(found)));
      setExpiry(formatExpiry(found.parsed.expiry));
      setTarget(found.existing?.id ?? 'new');
    });
    return () => {
      alive = false;
    };
  }, [api, scan]);

  if (res === undefined) {
    return (
      <Screen title={ctx.t('scan.title')}>
        <Txt muted>{ctx.t('scan.looking')}</Txt>
      </Screen>
    );
  }
  if (res === null) {
    return (
      <Screen title={ctx.t('scan.title')}>
        <EmptyState icon="barcode-outline" title={ctx.t('scan.unknownTitle')} />
      </Screen>
    );
  }

  const known = res.pkg ?? res.product;
  const amount = toNumber(units);
  const unit = res.pkg?.unit ?? res.product?.unit ?? res.existing?.unit ?? 'piece';

  const confirm = () => {
    if (!amount) return;
    const date = parseExpiry(expiry);
    const med = target === 'new' ? undefined : api.meds.get(target);
    if (med) {
      addToExisting(api, res, med, amount, date);
      ctx.nav.back();
    } else if (known) {
      const created = createFromScan(api, res, amount, date);
      if (created.aic) ctx.events.emit('pills.linked');
      ctx.nav.replace('edit', { id: created.id, fresh: '1' });
    } else {
      // Codice sconosciuto: la medicina nasce quando l'utente le dà un nome.
      ctx.nav.replace('edit', { barcode: res.code, stock: amount });
    }
    api.lastScan = undefined;
  };

  return (
    <Screen title={ctx.t('scan.title')} footer={<Button label={ctx.t('scan.add')} disabled={!amount} onPress={confirm} testID="scan-confirm" />}>
      {res.pkg ? (
        <Card accent={theme.colors.success} testID="scan-found">
          <Txt variant="label">{ctx.t(res.existing ? 'scan.known' : 'scan.found')}</Txt>
          <Txt variant="h2">{titleCase(res.pkg.name)}</Txt>
          <Txt variant="small">{[shortDetail(res.pkg.description), packagingDetail(res.pkg.description)].filter(Boolean).join(' · ')}</Txt>
          {res.pkg.ingredient ? (
            <Txt variant="small" muted>
              {titleCase(res.pkg.ingredient)} · {res.pkg.holder}
            </Txt>
          ) : null}
          <Row wrap>
            <BadgeView badge={{ label: api.amount(res.pkg.units, res.pkg.unit), icon: 'cube-outline', tone: 'info' }} />
            {res.pkg.supply !== 'unknown' ? <BadgeView badge={{ label: ctx.t(`supply.${res.pkg.supply}`), icon: 'document-text-outline' }} /> : null}
          </Row>
        </Card>
      ) : res.product ? (
        <Card accent={theme.colors.success} testID="scan-found">
          <Txt variant="label">{ctx.t('scan.foundProduct')}</Txt>
          <Txt variant="h2">{res.product.name}</Txt>
          {res.product.brand ? (
            <Txt variant="small" muted>
              {res.product.brand}
            </Txt>
          ) : null}
        </Card>
      ) : res.existing ? (
        <Card accent={theme.colors.success} testID="scan-found">
          <Txt variant="label">{ctx.t('scan.known')}</Txt>
          <Txt variant="h2">{res.existing.name}</Txt>
        </Card>
      ) : (
        <Card accent={theme.colors.warning} testID="scan-unknown">
          <Txt variant="h3">{ctx.t('scan.unknownTitle')}</Txt>
          <Txt variant="small">{ctx.t(res.unavailable ? 'scan.offlineText' : 'scan.unknownText', { code: res.code })}</Txt>
        </Card>
      )}

      <Field label={`${ctx.t('scan.units')} (${ctx.t(`units.${unit}`, { count: 2 })})`} hint={ctx.t('scan.unitsHint')}>
        <NumberInput value={units} onChange={setUnits} testID="scan-units" />
      </Field>

      <Field label={ctx.t('med.expiry')} hint={res.parsed.expiry ? ctx.t('scan.expiryRead') : ctx.t('med.expiryHint')}>
        <Input value={expiry} onChangeText={setExpiry} placeholder="06/2028" keyboardType="numbers-and-punctuation" />
      </Field>

      {res.existing ? null : meds.length ? (
        <Field label={ctx.t('scan.target')}>
          <Choice
            value={target}
            options={[{ value: 'new', label: ctx.t('scan.newMedicine'), icon: 'add' as const }, ...meds.map((m) => ({ value: m.id, label: m.name }))]}
            onChange={setTarget}
            testID="scan-target"
          />
        </Field>
      ) : null}

      <Txt variant="small" muted>
        {ctx.t('scan.code', { code: res.code })}
      </Txt>
    </Screen>
  );
};
