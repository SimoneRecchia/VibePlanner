import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { Owned } from '../core';
import { useCore, useCoreVersion, useT } from '../react';
import type { QuickAdd } from '../types';
import { Button, Choice, Icon, Input, Row, Sheet, Txt } from '../ui/components';
import { space, useTheme } from '../ui/theme';

const keyOf = (q: Owned<QuickAdd>) => `${q.moduleId}:${q.id}`;

/** L'ultima destinazione usata resta selezionata alla prossima apertura. */
let lastTarget: string | null = null;

/** Aggiunta rapida comune: si sceglie il servizio, si scrive una riga, invio. */
export function QuickAddSheet(props: { visible: boolean; onClose: () => void }) {
  const core = useCore();
  const t = useT();
  const theme = useTheme();
  useCoreVersion();
  const targets = core.quickAdds();
  const [selected, setSelected] = useState(lastTarget);
  const [text, setText] = useState('');
  const [added, setAdded] = useState<{ text: string; where: string } | null>(null);
  const target = targets.find((q) => keyOf(q) === selected) ?? targets[0];
  if (!target) return null;

  const close = () => {
    setAdded(null);
    setText('');
    props.onClose();
  };
  const openForm = () => {
    const value = text.trim();
    close();
    target.form?.(value);
  };
  const submit = () => {
    const value = text.trim();
    if (!value) return;
    // Chi non sa creare da una riga sola (es. una medicina) prosegue nella sua scheda.
    if (!target.add) return openForm();
    target.add(value);
    setAdded({ text: value, where: core.moduleName(target.moduleId) });
    setText('');
  };

  return (
    <Sheet visible={props.visible} onClose={close} title={t('quickAdd.title')} testID="quick-add-sheet">
      {targets.length > 1 ? (
        <Choice
          value={keyOf(target)}
          options={targets.map((q) => ({ value: keyOf(q), label: q.label, icon: q.icon }))}
          onChange={(value) => {
            lastTarget = value;
            setSelected(value);
          }}
          color={target.color}
          testID="quick-target"
        />
      ) : null}
      <Input
        value={text}
        onChangeText={setText}
        autoFocus
        placeholder={target.placeholder ?? t('quickAdd.placeholder')}
        onSubmitEditing={submit}
        returnKeyType="done"
        submitBehavior="submit"
        testID="quick-text"
      />
      {added ? (
        <Row gap={6}>
          <Icon name="checkmark-circle" size={16} color={theme.colors.success} />
          <Txt variant="small" muted style={{ flex: 1 }} testID="quick-added">
            {t('quickAdd.added', added)}
          </Txt>
        </Row>
      ) : null}
      <Row gap={space.sm}>
        <View style={{ flex: 1 }}>
          <Button
            label={t(target.add ? 'common.add' : 'quickAdd.next')}
            icon={target.add ? 'add' : 'arrow-forward'}
            onPress={submit}
            disabled={!text.trim()}
            color={target.color}
            testID="quick-submit"
          />
        </View>
        {target.add && target.form ? (
          <Button label={t('quickAdd.details')} variant="secondary" color={target.color} onPress={openForm} testID="quick-details" />
        ) : null}
      </Row>
      {core.surfaces().scanner ? (
        <Button
          label={t('quickAdd.scan')}
          icon="barcode-outline"
          variant="ghost"
          onPress={() => {
            close();
            router.push('/scanner');
          }}
          testID="quick-scan"
        />
      ) : null}
    </Sheet>
  );
}
