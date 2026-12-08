import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useCore, useCoreVersion, useT } from '../react';
import type { ListItem, ListSection } from '../types';
import { BadgeView, Card, Checkbox, Choice, EmptyState, Fab, Icon, IconButton, Input, Row, TabScreen, Txt } from '../ui/components';
import { space, useTheme } from '../ui/theme';

function ItemRow(props: { item: ListItem; color: string }) {
  const { item } = props;
  const theme = useTheme();
  return (
    <Card style={{ paddingVertical: space.md }} testID={`list-item-${item.id}`}>
      <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ paddingTop: 1 }}>
          <Checkbox checked={item.checked} onToggle={item.onToggle} color={props.color} label={item.title} />
        </View>
        <Pressable style={{ flex: 1, gap: 4 }} onPress={item.onPress}>
          <Txt
            color={item.checked ? theme.colors.faint : theme.colors.text}
            style={item.checked ? { textDecorationLine: 'line-through' } : undefined}
          >
            {item.title}
          </Txt>
          {item.subtitle ? (
            <Txt variant="small" muted>
              {item.subtitle}
            </Txt>
          ) : null}
          {item.badges?.length ? (
            <Row wrap gap={6}>
              {item.badges.map((b) => (
                <BadgeView key={b.label} badge={b} />
              ))}
            </Row>
          ) : null}
        </Pressable>
      </Row>
    </Card>
  );
}

function SectionBlock(props: { section: ListSection; color: string }) {
  const { section } = props;
  const theme = useTheme();
  const [collapsed, setCollapsed] = useState(section.collapsed ?? false);
  return (
    <View style={{ gap: space.sm }}>
      <Pressable onPress={() => setCollapsed(!collapsed)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm }}>
        <Txt variant="label">
          {section.title} · {section.items.length}
        </Txt>
        <Icon name={collapsed ? 'chevron-forward' : 'chevron-down'} size={14} color={theme.colors.faint} />
      </Pressable>
      {collapsed ? null : section.items.map((item) => <ItemRow key={item.id} item={item} color={props.color} />)}
    </View>
  );
}

/** Lista a spunte condivisa: ogni modulo può portare la propria (impegni oggi, spesa domani). */
export function ListScreen() {
  const core = useCore();
  const t = useT();
  useCoreVersion();
  const sources = core.listSources();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const source = sources.find((s) => `${s.moduleId}:${s.id}` === selectedId) ?? sources[0];

  if (!source) {
    return (
      <TabScreen title={t('list.title')}>
        <EmptyState icon="list-outline" title={t('list.noSources')} />
      </TabScreen>
    );
  }

  const sections = source.sections(new Date()).filter((s) => s.items.length > 0);
  const submit = () => {
    const text = draft.trim();
    if (!text || !source.quickAdd) return;
    source.quickAdd(text);
    setDraft('');
  };

  return (
    <View style={{ flex: 1 }}>
      <TabScreen title={source.title} scroll={false}>
        {sources.length > 1 ? (
          <Choice
            value={`${source.moduleId}:${source.id}`}
            options={sources.map((s) => ({ value: `${s.moduleId}:${s.id}`, label: s.title, icon: s.icon }))}
            onChange={setSelectedId}
          />
        ) : null}
        {source.quickAdd ? (
          <Row style={{ marginVertical: space.sm }}>
            <Input
              style={{ flex: 1 }}
              value={draft}
              onChangeText={setDraft}
              placeholder={source.quickAddPlaceholder ?? t('list.quickAdd')}
              onSubmitEditing={submit}
              returnKeyType="done"
              submitBehavior="submit"
              testID="quick-add"
            />
            <IconButton icon="arrow-up-circle" label={t('common.add')} onPress={submit} color={source.color} testID="quick-add-submit" />
          </Row>
        ) : null}
        <ScrollView contentContainerStyle={{ gap: space.sm, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {sections.length === 0 ? (
            <EmptyState icon="checkmark-circle-outline" title={source.emptyText ?? t('list.empty')} />
          ) : (
            sections.map((s) => <SectionBlock key={s.id} section={s} color={source.color} />)
          )}
        </ScrollView>
      </TabScreen>
      {source.onAdd ? <Fab icon="add" label={t('common.add')} onPress={source.onAdd} color={source.color} testID="list-add" /> : null}
    </View>
  );
}
