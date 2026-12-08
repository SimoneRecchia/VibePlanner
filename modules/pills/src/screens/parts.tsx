import { useState } from 'react';
import { View } from 'react-native';

import {
  BadgeView,
  Button,
  Card,
  Checkbox,
  Choice,
  Field,
  Input,
  ProgressBar,
  Row,
  Sheet,
  timeOf,
  Txt,
  useModule,
  useTheme,
  type Doc,
} from '@vibeplanner/core';

import { pillsApi, type DoseSlot } from '../api';
import type { Forecast } from '../logic/stock';
import type { Medicine } from '../logic/types';
import { parseExpiry } from '../scan';

/** Campo numerico che accetta anche la virgola. */
export function NumberInput(props: { value: string; onChange: (text: string) => void; placeholder?: string; testID?: string }) {
  return (
    <Input
      value={props.value}
      onChangeText={(text) => props.onChange(text.replace(/[^\d.,]/g, ''))}
      keyboardType="decimal-pad"
      placeholder={props.placeholder}
      testID={props.testID}
    />
  );
}

export function toNumber(text: string): number | undefined {
  if (!text.trim()) return undefined;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Una presa programmata: spunta per "presa", pulsante per "salta". */
export function DoseRow(props: { slot: DoseSlot; showName?: boolean }) {
  const ctx = useModule();
  const api = pillsApi(ctx);
  const theme = useTheme();
  const { slot } = props;
  const taken = slot.log?.status === 'taken';
  const skipped = slot.log?.status === 'skipped';
  return (
    <Row gap={12}>
      <Checkbox
        checked={taken}
        label={ctx.t('dose.take')}
        color={theme.colors.success}
        onToggle={() => (taken ? api.unlog(slot) : api.log(slot, 'taken', { silent: true }))}
      />
      <View style={{ flex: 1 }}>
        <Txt style={skipped ? { textDecorationLine: 'line-through' } : undefined}>
          {timeOf(slot.at)}
          {props.showName ? ` · ${slot.med.name}` : ''}
        </Txt>
        <Txt variant="small" muted>
          {skipped ? ctx.t('dose.skipped') : api.amount(slot.qty, slot.med.unit)}
        </Txt>
      </View>
      {skipped ? (
        <Button small variant="ghost" label={ctx.t('dose.undo')} onPress={() => api.unlog(slot)} />
      ) : taken ? null : (
        <Button small variant="ghost" label={ctx.t('dose.skip')} onPress={() => api.log(slot, 'skipped', { silent: true })} testID={`dose-skip-${slot.med.id}`} />
      )}
    </Row>
  );
}

/** Scheda riassuntiva di una medicina: scorta, previsione, avvisi. */
export function MedicineCard(props: { med: Doc<Medicine>; forecast: Forecast; onPress: () => void }) {
  const ctx = useModule();
  const api = pillsApi(ctx);
  const theme = useTheme();
  const { med, forecast: f } = props;
  const full = med.packageSize ?? Math.max(med.stock, f.stock, 1);
  const tone = med.paused ? 'normal' : api.tone(f.status);
  const exp = api.expiry(med, f);
  const expiryDays = ctx.settings.get<number>('expiryDays');
  return (
    <Card onPress={props.onPress} accent={tone === 'danger' ? theme.colors.danger : tone === 'warning' ? theme.colors.warning : undefined} testID={`med-${med.id}`}>
      <Row>
        <View style={{ flex: 1 }}>
          <Txt variant="h3">{med.name}</Txt>
          {med.detail ? (
            <Txt variant="small" muted numberOfLines={1}>
              {med.detail}
            </Txt>
          ) : null}
        </View>
        {med.paused ? <BadgeView badge={{ label: ctx.t('status.paused') }} /> : f.status !== 'ok' ? <BadgeView badge={{ label: ctx.t(`status.${f.status}`), tone }} /> : null}
      </Row>
      <ProgressBar fraction={f.stock / full} tone={tone === 'normal' ? 'info' : tone} />
      <Txt variant="small" muted>
        {api.stockLine(med, f)}
      </Txt>
      <Row wrap>
        {api.isShort(med) ? <BadgeView badge={{ label: ctx.t('status.shortage'), tone: 'warning', icon: 'warning-outline' }} /> : null}
        {exp && exp.days <= expiryDays ? (
          <BadgeView
            badge={{
              label: ctx.t(exp.days < 0 ? 'status.expired' : 'status.expires', { day: exp.batch.date.slice(5, 7) + '/' + exp.batch.date.slice(0, 4) }),
              tone: exp.days < 0 ? 'danger' : 'warning',
              icon: 'hourglass-outline',
            }}
          />
        ) : null}
      </Row>
    </Card>
  );
}

/** Pannello per aggiungere una confezione o correggere il conteggio. */
export function StockSheet(props: { med: Doc<Medicine>; visible: boolean; onClose: () => void }) {
  const ctx = useModule();
  const api = pillsApi(ctx);
  const { med } = props;
  const [mode, setMode] = useState<'add' | 'set'>('add');
  const [amount, setAmount] = useState(med.packageSize ? String(med.packageSize) : '');
  const [expiry, setExpiry] = useState('');
  const value = toNumber(amount);
  return (
    <Sheet visible={props.visible} onClose={props.onClose} title={ctx.t('med.update')}>
      <Choice
        value={mode}
        options={[
          { value: 'add', label: ctx.t('med.modeAdd') },
          { value: 'set', label: ctx.t('med.modeSet') },
        ]}
        onChange={setMode}
      />
      <Field label={`${ctx.t('med.amount')} (${ctx.t(`units.${med.unit}`, { count: 2 })})`}>
        <NumberInput value={amount} onChange={setAmount} testID="stock-amount" />
      </Field>
      {mode === 'add' ? (
        <Field label={ctx.t('med.expiry')} hint={ctx.t('med.expiryHint')}>
          <Input value={expiry} onChangeText={setExpiry} placeholder="06/2028" keyboardType="numbers-and-punctuation" />
        </Field>
      ) : null}
      <Button
        label={ctx.t('scan.add')}
        disabled={value === undefined || (mode === 'add' && value === 0)}
        testID="stock-save"
        onPress={() => {
          if (value === undefined) return;
          if (mode === 'add') {
            const date = parseExpiry(expiry);
            api.addStock(med.id, value, date ? { date } : undefined);
          } else api.setStock(med.id, value);
          props.onClose();
        }}
      />
    </Sheet>
  );
}
