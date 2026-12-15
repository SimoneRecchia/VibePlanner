# Scrivere un modulo

Un modulo è una cartella `modules/<id>` che esporta un `ModuleDefinition`. Può importare **solo**
`@vibeplanner/core` (mai un altro modulo): con gli altri moduli parla tramite servizi ed eventi, e
ogni integrazione deve funzionare anche quando l'altro modulo non è installato.

I moduli esistenti sono l'esempio da copiare: `modules/tasks` è il più semplice da leggere.

## Struttura

```
modules/<id>/package.json      { "name": "@vibeplanner/module-<id>", "version": "0.1.0", "private": true,
                                 "main": "src/index.ts", "types": "src/index.ts" }
modules/<id>/src/index.ts      il ModuleDefinition: manifest, traduzioni, setup(ctx)
modules/<id>/src/i18n.ts       testi in italiano e in inglese (stesse chiavi; servono almeno name e description)
modules/<id>/src/api.ts        accesso ai dati e operazioni, una istanza per contesto (vedi tasksApi)
modules/<id>/src/logic/*.ts    logica pura, senza React Native: è quella che si testa
modules/<id>/src/screens/*.tsx schermate
tests/<id>.test.ts             pochi test, solo sulla logica che conta
```

La logica in `logic/` può importare da `@vibeplanner/core` soltanto tipi e le funzioni di `time.ts`
(nei test il core è sostituito da `tests/core-pure.ts`, che non contiene l'interfaccia).

Per registrarlo: aggiungilo a `apps/mobile/src/modules.ts`, alle dipendenze di
`apps/mobile/package.json` e all'elenco del test di parità delle traduzioni in `tests/core.test.ts`.

## Il contesto (`ModuleContext`)

Tutta l'API è in `packages/core/src/types.ts`. In breve:

| Cosa | Come |
| --- | --- |
| Dati | `ctx.collection<T>('nome')` → `all/get/insert/put/update/remove/subscribe`. Sincronizzati da soli. Niente `undefined` da "cancellare": si usa `update(id, { campo: undefined })`. |
| Impostazioni | `ctx.settings.define([...])` (boolean, select, number, time; `visible` per quelle legate a un altro modulo) e `ctx.settings.get('chiave')`. La schermata la disegna il core. |
| Testi | `ctx.t('chiave', { parametri })`; plurali con `chiave_one` / `chiave_other` e il parametro `count`. `ctx.lang()`. |
| Schermate | `ctx.registerScreens({ home: Home, edit: Edit }, 'home')`; si aprono con `ctx.nav.open('edit', { id })`, `ctx.nav.back()`. I parametri arrivano come stringhe in `props.params`. |
| Notifiche | `ctx.notifications.sync(specs)` dentro `ctx.onRefresh`: si passa ogni volta l'elenco completo, il core programma le differenze. Azioni: `defineCategory` + `onResponse(({ actionId, data }) => …)`. |
| Aggiornamento | `ctx.onRefresh(handler)`: eseguito a ogni modifica dei dati, ogni minuto e quando l'app torna in primo piano. Deve essere idempotente. |
| Messaggi | `ctx.toast('testo', { label: 'Annulla', run })`. Ogni azione distruttiva o automatica offre l'annullamento. |
| Prodotti | `ctx.products.lookup(codice)` → nome, marca, formato da Open Food Facts (o `undefined`). |
| Altri moduli | `ctx.services.provide/get`, `ctx.events.emit/on`, `ctx.modules.isInstalled(id)`, `ctx.related(testo)`. |

### Dove compare il modulo

- **La sua scheda.** La schermata `home` è il servizio stesso (non un riepilogo): l'elenco, con
  l'aggiunta rapida in alto. I primi tre moduli installati hanno una scheda nella barra in basso, gli
  altri si aprono da *Oggi* e da *Altro*. Il componente `Screen` si adatta da solo ai due casi.
- **Oggi.** `ctx.contributeSummary` (due parole di stato accanto al nome: "3 per oggi"; `badge` è il
  numero sulla scheda) e `ctx.contributeNow` (cose da fare adesso, con `score` 0–100: 85–100 urgente o
  in ritardo, 60–85 oggi, 30–60 presto, sotto 30 informativo; `primary` è l'azione a un tocco).
- **Aggiunta rapida.** `ctx.contributeQuickAdd({ label, placeholder, add, form })`: una riga di testo
  diventa un elemento. Se serve per forza una scheda (es. una medicina) si fornisce solo `form`.
- **Calendario.** `ctx.contributeCalendar((from, to) => eventi)`.
- **Lettore di codici.** `ctx.contributeScanner({ match, handle })`: `match` dà un punteggio (0 = non
  mio), vince il più alto; se il lettore è aperto dal modulo (`ctx.nav.openScanner()`) ha la precedenza.
- **Consigli, widget, suggerimenti.** `contributeTips`, `contributeLevels`, `contributeSuggestions`
  (propone di installare un altro modulo; l'utente può dire "non ora").
- **Collegamenti.** `ctx.contributeRelated((testo) => azioni)`: azioni offerte quando un altro modulo
  ha un testo che ci riguarda (un impegno "fare la spesa" → "Apri la lista").

### Interfaccia

Si usano i componenti del core (`packages/core/src/ui`), così l'app resta coerente:

`Screen` (con `title`, `subtitle`, `headerRight`, `footer`), `Card`, `Section`, `Row`, `Txt`, `Button`,
`IconButton`, `Fab`, `Chip`, `Choice`, `BadgeView`, `Checkbox`, `Checklist` (sezioni di voci a spunta),
`QuickAddBar`, `Disclosure` ("Altre opzioni"), `Field`, `Input`, `SwitchRow`, `Stepper`, `ListRow`,
`IconTile`, `ProgressBar`, `EmptyState`, `Sheet`, `DateField`, `TimeField`, `MonthGrid`.
Hook: `useModule()`, `useCollection(col)`, `useCoreVersion()`, `useSetting`, `useTheme()`.

Regole di comodità:

- la cosa più frequente si fa con un tocco o scrivendo una riga; i campi rari stanno in `Disclosure`;
- una schermata vuota spiega cosa fare e offre esempi già pronti da toccare;
- ogni elemento interattivo ha un `testID`;
- il colore del modulo è `ctx.color`; per stati e avvisi si usano i toni (`success`, `warning`, `danger`, `info`).

## Servizi ed eventi tra moduli

Chi usa un servizio ne dichiara l'interfaccia a mano nel proprio modulo (l'altro può non esserci) e
controlla sempre che `ctx.services.get(...)` non sia `undefined`.

### `tasks` (modulo Impegni)

```ts
upsertExternal({ source, key, title, due?, start?, priority?: 1 | 2 | 3, duration?: 'xs' | 's' | 'm' | 'l' | 'xl', notes? }): string
completeExternal(source, key): void
removeExternal(source, key): void
```

Evento `tasks.completed` → `{ id, title, external?: { source, key } }` quando l'utente spunta un impegno.

### `shopping` (modulo Spesa)

```ts
upsertExternal({ source, key, name, qty?, category?, due?, note?, barcode? }): string  // una voce per source+key
removeExternal(source, key): void    // la toglie se non è già stata comprata
hasExternal(source, key): boolean    // è in lista, non ancora comprata
add({ name, qty?, category?, barcode? }): string   // non duplica una voce aperta con lo stesso nome
```

Categorie: `produce` `bakery` `dairy` `meat` `pantry` `frozen` `drinks` `home` `care` `pharmacy` `other`
(se manca viene dedotta dal nome).

Evento `shopping.bought` → `{ items: { name, qty, category, barcode?, external?: { source, key } }[] }`
quando l'utente chiude la spesa: chi aveva chiesto una voce (`external.source`) aggiorna i propri dati.

### `pantry` (modulo Dispensa)

```ts
openImport(items: { name, qty?, barcode?, category? }[]): void   // schermata "Carica in dispensa"
addProducts(items: { name, qty?, barcode?, category? }[]): void  // aggiunge subito (somma se c'è già)
has({ name?, barcode? }): boolean
```

## Verifica

```bash
npm run typecheck
npm test
```

Per l'interfaccia: `cd apps/mobile && npx expo export -p web`, servi `dist` e guidala con Playwright.
