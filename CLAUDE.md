# VibePlanner – note di lavoro

App Expo (Android + iOS) fatta a moduli: vedi `README.md` per l'architettura e per come aggiungere un modulo.

## Accordi con il proprietario

Indicazioni date dal proprietario l'8 dicembre 2026 («tutto questo repo lo gestirò tramite AI… Non
chiedermi di mergiare, mergiala»):

- Il repository è gestito tramite AI: lavora in autonomia, senza chiedere conferma a ogni passo.
- Le PR aperte dall'AI si uniscono a `main` senza chiedere, quando i controlli sono verdi e non ci
  sono conflitti.
- L'app si prova installando l'APK: dopo un merge che cambia l'app, avvia **Build app** su `main` con
  `release` attivo e dai il link diretto (`…/releases/latest/download/VibePlanner.apk`).

Cautele decise dall'AI (non dal proprietario), valide finché lui non dice altro: chiedere prima di
cancellare dati, rami o release, di riscrivere la storia di `main` e di usare servizi a pagamento
(build e simulatori cloud di Expo). Segreti e credenziali li inserisce il proprietario, mai in chat
né nel repository.

Le impostazioni di GitHub (regole dei rami, collaboratori, Actions) non si possono cambiare da una
sessione: quelle previste sono descritte in `docs/regole-repository.md`.

Il proprietario scrive in italiano: rispondi in italiano.

## Comandi

```bash
npm ci
npm run typecheck   # tsc su tutto il monorepo
npm test            # vitest, solo logica pura
npm run web         # anteprima nel browser
```

Per provare l'interfaccia: `cd apps/mobile && npx expo export -p web`, poi servi `dist` e guidala con
Playwright. Il codice nativo si compila solo su GitHub Actions (workflow **Build app**).

## Regole del progetto

- I moduli (`modules/*`) non si importano mai tra loro: si parlano solo con `ctx.services` e
  `ctx.events` del core, e ogni integrazione deve funzionare anche se l'altro modulo manca.
- Come si scrive un modulo, dove compare nell'app e quali servizi/eventi offrono quelli esistenti:
  `docs/moduli.md`. Navigazione: Oggi, una scheda per ciascuno dei primi tre moduli, Altro.
- La logica sta in `modules/<nome>/src/logic`, senza React Native, così si può testare.
- Pochi test, solo quelli che servono. Le PR fanno girare solo tipi e test; il workflow di build non
  fa controlli.
- Ogni testo dell'app esiste in italiano e in inglese (un test confronta le chiavi).
- Niente server: dati sul telefono e, se l'utente accede, nella cartella privata dell'app su Google Drive.
- Se cambia solo JavaScript basta un aggiornamento OTA; serve una nuova build quando cambiano le parti
  native (librerie, widget, permessi, `app.json`).
