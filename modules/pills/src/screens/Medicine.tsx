import { useState } from 'react';
import { View } from 'react-native';

import {
  BadgeView,
  Button,
  Card,
  EmptyState,
  formatDate,
  formatDay,
  fromDateKey,
  IconButton,
  ListRow,
  ProgressBar,
  Row,
  Screen,
  Section,
  todayKey,
  Txt,
  useCollection,
  useCoreVersion,
  useModule,
  useTheme,
  type ModuleScreen,
} from '@vibeplanner/core';

import { pillsApi } from '../api';
import { leafletUrl } from '../logic/drugdb';
import { activeBatches } from '../logic/stock';
import { DoseRow, StockSheet } from './parts';

export const MedicineScreen: ModuleScreen = ({ params }) => {
  const ctx = useModule();
  const api = pillsApi(ctx);
  const theme = useTheme();
  useCoreVersion();
  useCollection(api.meds);
  useCollection(api.logs);
  const [sheet, setSheet] = useState(params.update === '1');
  const med = params.id ? api.meds.get(params.id) : undefined;

  if (!med) {
    return (
      <Screen title={ctx.t('name')}>
        <EmptyState icon="medkit-outline" title={ctx.t('med.notFound')} />
      </Screen>
    );
  }

  const now = Date.now();
  const lang = ctx.lang();
  const f = api.forecast(med, now);
  const tone = med.paused ? 'info' : api.tone(f.status);
  const full = med.packageSize ?? Math.max(med.stock, f.stock, 1);
  const today = api.dosesOn(now).filter((s) => s.med.id === med.id);
  const batches = activeBatches(med.batches, f.stock);
  const exp = api.expiry(med, f, now);
  const expiresEarly = exp && f.runOutAt && fromDateKey(exp.batch.date).getTime() < f.runOutAt && exp.days >= 0;
  const reorder =
    med.paused || f.reorderOn === undefined
      ? undefined
      : f.reorderOn <= todayKey(now)
        ? ctx.t('status.reorderNow')
        : ctx.t('status.reorderOn', { day: formatDay(fromDateKey(f.reorderOn), lang, now).toLowerCase() });

  return (
    <Screen
      title={med.name}
      headerRight={<IconButton icon="create-outline" label={ctx.t('med.edit')} onPress={() => ctx.nav.open('edit', { id: med.id })} testID="med-edit" />}
    >
      <Card accent={tone === 'danger' ? theme.colors.danger : tone === 'warning' ? theme.colors.warning : undefined}>
        <Row>
          <View style={{ flex: 1 }}>
            <Txt variant="label">{ctx.t('med.stock')}</Txt>
            <Txt variant="title" testID="med-stock">
              {api.amount(f.stock, med.unit)}
            </Txt>
          </View>
          {med.paused ? <BadgeView badge={{ label: ctx.t('status.paused') }} /> : <BadgeView badge={{ label: ctx.t(`status.${f.status}`), tone }} />}
        </Row>
        <ProgressBar fraction={f.stock / full} tone={tone} />
        <Txt>{api.statusLine(med, f, now)}</Txt>
        {reorder ? (
          <Txt variant="small" muted>
            {reorder}
          </Txt>
        ) : null}
        {f.runOutAt === undefined && f.status === 'ok' && med.schedule.kind === 'asNeeded' && med.schedule.perWeek === 0 ? (
          <Txt variant="small" muted>
            {ctx.t('status.noForecast')}
          </Txt>
        ) : null}
        {expiresEarly ? (
          <Txt variant="small" color={theme.colors.warning}>
            {ctx.t('status.expiresBefore', { day: formatDate(fromDateKey(exp.batch.date), lang, 'd MMM yyyy') })}
          </Txt>
        ) : null}
        <Row wrap>
          {med.packageSize ? (
            <Button small label={ctx.t('med.addPack')} icon="add" onPress={() => api.addStock(med.id, med.packageSize!)} testID="med-add-pack" />
          ) : null}
          <Button small variant="secondary" label={ctx.t('med.update')} icon="create-outline" onPress={() => setSheet(true)} testID="med-update" />
          <Button small variant="ghost" label={ctx.t('home.scan')} icon="barcode-outline" onPress={() => ctx.nav.openScanner()} />
        </Row>
      </Card>

      {med.shortage ? (
        <Card accent={theme.colors.warning}>
          <Txt variant="h3">{ctx.t('med.shortageTitle')}</Txt>
          <Txt variant="small">
            {ctx.t('med.shortageText', {
              period: med.shortage.until ? ctx.t('med.shortageUntil', { day: formatDate(fromDateKey(med.shortage.until), lang, 'd MMM yyyy') }) : '',
            })}
            {med.shortage.equivalent ? ` ${ctx.t('med.shortageEquivalent')}` : ''}
          </Txt>
        </Card>
      ) : null}

      {med.schedule.kind === 'asNeeded' ? (
        <Button variant="secondary" label={ctx.t('dose.takeNow')} icon="checkmark" onPress={() => api.takeNow(med)} testID="med-take-now" />
      ) : today.length ? (
        <Section title={ctx.t('med.today')}>
          <Card>
            {today.map((slot) => (
              <DoseRow key={slot.at} slot={slot} />
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title={ctx.t('med.howTitle')}>
        <Card>
          <Txt>{api.scheduleText(med.schedule)}</Txt>
          {med.paused ? null : (
            <Txt variant="small" muted>
              {ctx.t(f.autoLead ? 'med.leadAuto' : 'med.leadManual', { count: f.leadDays })}
            </Txt>
          )}
          {med.notes ? <Txt variant="small">{med.notes}</Txt> : null}
        </Card>
      </Section>

      {batches.length ? (
        <Section title={ctx.t('med.batches')}>
          <Card>
            {batches.map((b) => (
              <Txt key={b.date + (b.lot ?? '')} variant="small">
                {ctx.t('med.batchUnits', { amount: api.amount(b.units, med.unit), day: formatDate(fromDateKey(b.date), lang, 'd MMM yyyy') })}
                {b.lot ? ` · ${ctx.t('med.lot', { lot: b.lot })}` : ''}
              </Txt>
            ))}
          </Card>
        </Section>
      ) : null}

      {med.detail || med.ingredient || med.holder || med.supply || med.aic ? (
        <Section title={ctx.t('med.infoTitle')}>
          <Card>
            {med.detail ? <Txt>{med.detail}</Txt> : null}
            {med.ingredient ? <Info label={ctx.t('med.ingredient')} value={med.ingredient} /> : null}
            {med.holder ? <Info label={ctx.t('med.holder')} value={med.holder} /> : null}
            {med.supply && med.supply !== 'unknown' ? <Info label={ctx.t('med.supply')} value={ctx.t(`supply.${med.supply}`)} /> : null}
            {med.aic ? (
              <Txt variant="small" muted>
                {ctx.t('med.aic', { aic: med.aic })}
              </Txt>
            ) : null}
            {med.aic && med.holderCode ? (
              <ListRow
                icon="document-text-outline"
                title={ctx.t('med.leaflet')}
                subtitle={ctx.t('med.leafletHint')}
                onPress={() => ctx.nav.openUrl(leafletUrl(med.holderCode!, med.aic!))}
                testID="med-leaflet"
              />
            ) : null}
          </Card>
        </Section>
      ) : null}

      <StockSheet med={med} visible={sheet} onClose={() => setSheet(false)} />
    </Screen>
  );
};

function Info(props: { label: string; value: string }) {
  return (
    <View>
      <Txt variant="label">{props.label}</Txt>
      <Txt variant="small">{props.value}</Txt>
    </View>
  );
}
