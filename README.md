# VibePlanner

App per organizzarsi, fatta a moduli: installi solo quelli che ti servono e ognuno funziona da solo.
Android e iOS, in italiano e in inglese, senza server: i dati restano sul telefono e, se vuoi,
in una cartella privata del tuo Google Drive.

## Moduli

**Impegni** – ci metti dentro quello che devi fare (scadenza, quanto tempo richiede, importanza,
passi) e l'app ti dice da cosa partire e perché. L'ordine non è una semplice lista per data: tiene
conto del tempo che serve davvero (stima + 50% di margine, perché le stime sono quasi sempre
ottimistiche), calcola entro quando *iniziare*, non solo quando finire, e ti propone un consiglio
alla volta con la fonte da cui viene (Steel 2007, Gollwitzer e Sheeran 2006, Buehler e altri 1994…).
La guida completa è dentro al modulo.

**Medicine** – tiene il conto delle scorte di medicine e integratori e ti avvisa prima che finiscano;
se vuoi ti ricorda anche di prenderle. L'anticipo dell'avviso è calcolato da quanto ne usi, da quanto
dura una confezione e da quanto è difficile procurarsela (ricetta, farmaco carente), e si può cambiare.
Le confezioni si aggiungono inquadrando il codice a barre: l'app riconosce il farmaco e quante unità
contiene, e di default chiede conferma (utile per le confezioni già aperte).

I due moduli non dipendono l'uno dall'altro. Se sono installati entrambi, una medicina che sta finendo
diventa anche un impegno ("Compra …") che si chiude da solo quando aggiorni la scorta.

## Com'è fatto

```
apps/mobile        l'app Expo: navigazione, widget, accesso a Google, catalogo dei moduli
packages/core      il nucleo: dati, sincronizzazione, notifiche, traduzioni, schermate condivise
modules/tasks      modulo Impegni
modules/pills      modulo Medicine
tools/drugdb       costruisce la banca dati dei farmaci dagli open data AIFA
tests              i pochi test che contano (logica di ordinamento, scorte, codici a barre, sync)
```

Il nucleo non conosce i moduli. Ogni modulo riceve un contesto (`ModuleContext`) con cui:

- salva i suoi dati in raccolte separate (`ctx.collection`), sincronizzate senza che debba pensarci;
- programma notifiche (`ctx.notifications`) e legge le sue impostazioni (`ctx.settings`);
- contribuisce alle **schermate condivise**: *Adesso*, *Lista*, *Calendario*, lettore di codici,
  widget. Una schermata condivisa compare solo se almeno un modulo installato la usa;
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
   l'app lo trova nella scheda *Moduli* senza passare dagli store. Serve una nuova versione sugli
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
