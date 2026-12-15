import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Button,
  Card,
  Choice,
  EmptyState,
  Icon,
  IconButton,
  QuickAddBar,
  Screen,
  Section,
  space,
  toneColor,
  Txt,
  useCollection,
  useCoreVersion,
  useModule,
  useTheme,
  type Doc,
  type ModuleScreen,
} from '@vibeplanner/core';

import { pantryApi, type PantryApi } from '../api';
import { expiryText, expiryTone } from '../format';
import { expiryOf } from '../logic/stock';
import { LOCATIONS, type Location, type Product } from '../logic/types';
import { LOCATION_ICONS, Qty } from './parts';

function ProductRow(props: { product: Doc<Product>; api: PantryApi; now: number; first: boolean }) {
  const { product, api, now } = props;
  const ctx = useModule();
  const theme = useTheme();
  const { status } = expiryOf(product, now, api.warnDays());
  const inList = product.qty === 0 && api.inShoppingList(product.id);
  const canList = product.qty === 0 && !inList && !!api.shopping();
  const details = [product.brand, product.qty > 0 ? expiryText(ctx, product, now) : inList ? ctx.t('low.inList') : ''].filter(Boolean).join(' · ');

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingVertical: space.sm,
        paddingHorizontal: space.md,
        borderTopWidth: props.first ? 0 : 1,
        borderTopColor: theme.colors.border,
      }}
    >
      <Pressable
        onPress={() => ctx.nav.open('edit', { id: product.id })}
        accessibilityRole="button"
        testID={`pantry-row-${product.name}`}
        style={({ pressed }) => ({ flex: 1, minHeight: 40, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      >
        <Txt numberOfLines={2} muted={product.qty === 0} style={{ fontWeight: '600' }}>
          {product.name}
        </Txt>
        {details ? (
          <Txt variant="small" numberOfLines={1} color={status === 'ok' || status === 'none' ? theme.colors.muted : toneColor(theme, expiryTone(status))}>
            {details}
          </Txt>
        ) : null}
      </Pressable>
      {canList ? <IconButton icon="cart-outline" label={ctx.t('low.add')} onPress={() => api.toShopping(product)} testID={`pantry-list-${product.name}`} /> : null}
      <Qty value={product.qty} onChange={(value) => api.change(product.id, value - product.qty)} testID={`pantry-qty-${product.name}`} />
    </View>
  );
}

/** Cosa c'è in casa: prima quello che scade, poi per posto. Più e meno direttamente sulla riga. */
export const HomeScreen: ModuleScreen = () => {
  const ctx = useModule();
  const api = pantryApi(ctx);
  useCoreVersion();
  const products = useCollection(api.products);
  const [filter, setFilter] = useState<Location | 'all'>('all');

  const now = Date.now();
  const shown = products.filter((p) => filter === 'all' || p.location === filter).sort((a, b) => a.name.localeCompare(b.name));
  const inHouse = shown.filter((p) => p.qty > 0);
  const isSoon = (p: Doc<Product>) => ['expired', 'today', 'soon'].includes(expiryOf(p, now, api.warnDays()).status);
  const soon = inHouse.filter(isSoon).sort((a, b) => (a.expiry ?? '').localeCompare(b.expiry ?? ''));
  const groups = [
    { id: 'soon', title: ctx.t('home.soon'), icon: 'hourglass-outline' as const, items: soon },
    ...LOCATIONS.map((id) => ({
      id,
      title: ctx.t(`location.${id}`),
      icon: LOCATION_ICONS[id],
      items: inHouse.filter((p) => p.location === id && !isSoon(p)),
    })),
    { id: 'out', title: ctx.t('home.out'), icon: 'close-circle-outline' as const, items: shown.filter((p) => p.qty === 0) },
  ].filter((g) => g.items.length);
  const count = products.filter((p) => p.qty > 0).length;

  return (
    <Screen
      title={ctx.t('name')}
      subtitle={products.length ? ctx.t('home.subtitle', { count }) : undefined}
      headerRight={
        <>
          <IconButton icon="barcode-outline" label={ctx.t('home.scan')} onPress={() => ctx.nav.openScanner()} testID="pantry-scan" />
          <IconButton icon="options-outline" label={ctx.t('home.settings')} onPress={() => ctx.nav.openSettings()} testID="pantry-settings" />
        </>
      }
    >
      <QuickAddBar
        placeholder={ctx.t('home.quickAdd')}
        onSubmit={(text) => void api.addText(text, filter === 'all' ? undefined : filter)}
        color={ctx.color}
        testID="pantry-quick"
      />

      {products.length === 0 ? (
        <EmptyState
          icon="nutrition-outline"
          title={ctx.t('home.emptyTitle')}
          text={ctx.t('home.emptyText')}
          action={<Button label={ctx.t('home.scan')} icon="barcode-outline" onPress={() => ctx.nav.openScanner()} color={ctx.color} testID="pantry-empty-scan" />}
        />
      ) : (
        <>
          <Choice
            value={filter}
            options={[
              { value: 'all' as const, label: ctx.t('location.all') },
              ...LOCATIONS.map((id) => ({ value: id, label: ctx.t(`location.${id}`), icon: LOCATION_ICONS[id] })),
            ]}
            onChange={setFilter}
            color={ctx.color}
            testID="pantry-filter"
          />
          {groups.length === 0 ? (
            <Txt muted style={{ textAlign: 'center', paddingVertical: space.xl }}>
              {ctx.t('home.nothingHere')}
            </Txt>
          ) : null}
          {groups.map((group) => (
            <Section key={group.id} title={`${group.title} · ${group.items.length}`} right={<Icon name={group.icon} size={16} color={ctx.color} />}>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                {group.items.map((product, index) => (
                  <ProductRow key={product.id} product={product} api={api} now={now} first={index === 0} />
                ))}
              </Card>
            </Section>
          ))}
        </>
      )}
    </Screen>
  );
};
