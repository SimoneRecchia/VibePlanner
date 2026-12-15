import { View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  IconButton,
  Row,
  Screen,
  Section,
  Txt,
  useCollection,
  useCoreVersion,
  useModule,
  type ModuleScreen,
} from '@vibeplanner/core';

import { pillsApi } from '../api';
import { DoseRow, MedicineCard } from './parts';

const RANK = { out: 0, urgent: 1, soon: 2, ok: 3 };

export const HomeScreen: ModuleScreen = () => {
  const ctx = useModule();
  const api = pillsApi(ctx);
  useCoreVersion(); // l'ora che passa cambia scorte e prese
  const meds = useCollection(api.meds);
  useCollection(api.logs);
  const now = Date.now();

  const rows = meds
    .map((med) => ({ med, f: api.forecast(med, now) }))
    .sort((a, b) => Number(!!a.med.paused) - Number(!!b.med.paused) || RANK[a.f.status] - RANK[b.f.status] || a.med.name.localeCompare(b.med.name));
  const today = api.dosesOn(now).filter((s) => s.med.remindIntake || s.log);

  const actions = (
    <Row>
      <View style={{ flex: 1 }}>
        <Button label={ctx.t('home.scan')} icon="barcode-outline" onPress={() => ctx.nav.openScanner()} testID="pills-scan" />
      </View>
      <View style={{ flex: 1 }}>
        <Button label={ctx.t('home.add')} icon="add" variant="secondary" onPress={() => ctx.nav.open('edit')} testID="pills-add" />
      </View>
    </Row>
  );

  return (
    <Screen
      title={ctx.t('name')}
      footer={actions}
      headerRight={<IconButton icon="options-outline" label={ctx.t('home.settings')} onPress={() => ctx.nav.openSettings()} testID="pills-settings" />}
    >
      {meds.length === 0 ? <EmptyState icon="medkit-outline" title={ctx.t('home.emptyTitle')} text={ctx.t('home.emptyText')} /> : null}

      {today.length ? (
        <Section title={ctx.t('home.today')}>
          <Card>
            {today.map((slot) => (
              <DoseRow key={`${slot.med.id}:${slot.at}`} slot={slot} showName />
            ))}
          </Card>
        </Section>
      ) : null}

      {rows.length ? (
        <Section title={ctx.t('home.medicines')}>
          {rows.map(({ med, f }) => (
            <MedicineCard key={med.id} med={med} forecast={f} onPress={() => ctx.nav.open('med', { id: med.id })} />
          ))}
        </Section>
      ) : null}

      <Txt variant="small" muted style={{ textAlign: 'center' }}>
        {ctx.t('home.attribution')}
      </Txt>
    </Screen>
  );
};
