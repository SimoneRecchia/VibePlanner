# VibePlanner

App per organizzarsi, fatta a moduli: installi solo quelli che ti servono e ognuno funziona da solo.
Android e iOS, in italiano e in inglese, senza server: i dati restano sul telefono e, se vuoi,
in una cartella privata del tuo Google Drive.

## Moduli

Ogni servizio ha la sua scheda in basso; **Oggi** li mette insieme (cosa fare adesso, la settimana,
un pulsante "+" che aggiunge a qualsiasi modulo) e **Altro** contiene calendario, lettore di codici,
catalogo e ordine dei moduli.

| Modulo | A cosa serve |
| --- | --- |
| **Impegni** | Quello che devi fare, in ordine di cosa conviene iniziare (tempo che serve davvero, scadenza, importanza), con un consiglio alla volta e la sua fonte. |
| **Spesa** | La lista della spesa: scrivi "latte, 2 pane", si ordina per reparto, spunti al supermercato (anche col codice a barre) e chiudi con "Spesa finita". Puoi scegliere il giorno della spesa, anche ogni settimana. |
| **Medicine** | Scorte di medicine e integratori, avviso prima che finiscano, promemoria di assunzione, confezioni dal codice a barre (banca dati AIFA). |
| **Dispensa** | Cosa c'è in casa e quando scade: prodotti a mano, col codice a barre (Open Food Facts) o caricati dalla spesa appena fatta. |
| **Scadenze** | Bollette, documenti, abbonamenti, garanzie, ricorrenze: avvisi in anticipo e rinnovi che si ripetono. |
| **Abitudini** | Poche abitudini da spuntare ogni giorno, con la serie di giorni e un promemoria. |

Nessun modulo dipende da un altro, ma quelli installati si aiutano:

- una medicina che sta finendo entra nella lista della spesa (reparto Farmacia) o, senza Spesa, diventa
  un impegno; a "Spesa finita" la scorta si aggiorna;
- un prodotto finito in dispensa entra nella lista della spesa; a "Spesa finita" l'app chiede cosa
  caricare in dispensa (si sceglie, si corregge, si aggiunge altro);
- il giorno della spesa diventa un impegno "Fare la spesa" e compare sul calendario; un impegno che
  parla di spesa, farmacia o bollette porta con un tocco al modulo giusto;
- chi usa un modulo propone quello che lo completa, e si può dire "non ora".

Come scrivere un modulo e quali servizi offrono quelli esistenti: [`docs/moduli.md`](docs/moduli.md).

## Com'è fatto

```
apps/mobile        l'app Expo: navigazione, widget, accesso a Google, catalogo dei moduli
packages/core      il nucleo: dati, sincronizzazione, notifiche, traduzioni, schermate condivise
modules/<nome>     un modulo per cartella: tasks, shopping, pills, pantry, deadlines, habits
docs/moduli.md     come si scrive un modulo, servizi ed eventi di quelli esistenti
tools/drugdb       costruisce la banca dati dei farmaci dagli open data AIFA
tests              i pochi test che contano (logica di ordinamento, scorte, codici a barre, sync)
```

Il nucleo non conosce i moduli. Ogni modulo riceve un contesto (`ModuleContext`) con cui:

- salva i suoi dati in raccolte separate (`ctx.collection`), sincronizzate senza che debba pensarci;
- programma notifiche (`ctx.notifications`) e legge le sue impostazioni (`ctx.settings`);
- ha la sua scheda e contribuisce alle **parti comuni**: *Oggi* (riepilogo, cose da fare adesso,
  aggiunta rapida), calendario, lettore di codici, widget. Una parte comune compare solo se almeno
  un modulo installato la usa;
- parla con gli altri moduli solo attraverso servizi ed eventi (`ctx.services`, `ctx.events`):
  `ctx.services.get('tasks')` restituisce `undefined` se Impegni non è installato, e l'integrazione
  semplicemente non si attiva;
- può suggerire l'installazione di un altro modulo (`ctx.contributeSuggestions`) o dichiararlo
  obbligatorio (`requires` nel manifest, per i moduli che sono estensioni di un altro).

### Aggiungere un modulo

1. Crea `modules/<nome>` copiando la struttura di un modulo esistente: un `index.ts` che esporta un
   `ModuleDefinition` (manifest, traduzioni it/en, `setup(ctx)`).
2. Aggiungilo all'elenco in `apps/mobile/src/modules.ts` e alle dipendenze di `apps/mobile/package.json`.
3. Pubblica: se il modulo è solo JavaScript basta un aggiornamento OTA (vedi sotto) e chi ha già
   l'app lo trova in *Altro → Aggiungi moduli* senza passare dagli store. Serve una nuova versione sugli
   store solo quando cambia il codice nativo (nuove librerie native, nuovi widget, permessi).

I moduli sono dentro l'app e non scaricati come codice esterno a piacere: è il modo in cui funziona
su entrambi gli store (Apple e Google vietano di scaricare codice che cambia lo scopo dell'app, ma
ammettono gli aggiornamenti del codice JavaScript già previsto).

## Sviluppo

```bash
npm install
npm run web        # anteprima nel browser (senza fotocamera, notifiche e widget)
npm run typecheck
npm test
```

Per provare su un telefono serve una build (qui sotto): l'app usa widget e altre parti native, quindi
non gira dentro Expo Go.

## Build

Il workflow **Build app** (scheda *Actions* → *Run workflow*, oppure un tag `v*`) compila:

- **Android**: un APK installabile (`VibePlanner-android`), firmato con la chiave di prova. Con un tag,
  o spuntando *release* nell'avvio manuale, viene anche allegato a una release su GitHub: l'ultimo si
  scarica direttamente dal telefono da `…/releases/latest/download/VibePlanner.apk`.
- **iOS**: l'app per il simulatore (`VibePlanner-ios-simulator`). Per installarla su un iPhone e per
  pubblicarla serve l'Apple Developer Program: finché non c'è, il workflow verifica solo che compili.

Le PR fanno girare solo il controllo dei tipi e i test.

### Aggiornamenti senza store (OTA)

Il workflow **Aggiornamento OTA** pubblica il codice JavaScript alle app già installate con la stessa
versione. Richiede il segreto `EXPO_TOKEN` del repository (un *access token* creato su expo.dev).

### Banca dati dei farmaci

Il workflow **Banca dati farmaci** scarica ogni settimana gli open data dell'AIFA, li divide in
piccoli file e li pubblica sul ramo `drugdb`; l'app scarica solo il pezzetto che le serve e lo tiene
in memoria per quando non c'è rete. La prima pubblicazione parte da sola quando questo codice arriva
su `main`. Per rigenerarla a mano: `npm run drugdb -- <cartella>`.

### Google Drive

La sincronizzazione è già scritta ma resta spenta finché non esistono le credenziali Google:
i passi sono in [docs/google-drive.md](docs/google-drive.md).

## Dati e avvertenze

- Farmaci: [open data AIFA](https://www.aifa.gov.it/dati-aperti), licenza CC-BY 4.0.
- Integratori e altri prodotti con codice a barre: [Open Food Facts](https://world.openfoodfacts.org), licenza ODbL.
- VibePlanner è un promemoria: non dà indicazioni mediche e non sostituisce il medico o il farmacista.
