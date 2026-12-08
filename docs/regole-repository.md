# Regole del repository

Il repository è gestito tramite AI: il lavoro passa sempre da una PR, che viene unita quando i
controlli sono verdi. Queste regole rendono impossibile rovinare `main` per sbaglio e non tolgono
nulla a quel modo di lavorare.

Le impostazioni di GitHub non si possono cambiare da una sessione AI: vanno applicate una volta dal
proprietario.

## Protezione di `main`

Cosa fa la regola `.github/rulesets/main.json`:

- `main` non si può cancellare né riscrivere (niente force push);
- si arriva su `main` solo con una PR, senza approvazioni obbligatorie (il proprietario è uno solo);
- la PR si può unire solo se il controllo **Tipi e test** è verde.

Non tocca il ramo `drugdb` (riscritto ogni settimana dal workflow) né i tag delle release.

**Con l'importazione**: scarica `.github/rulesets/main.json`, poi *Settings → Rules → Rulesets →
New ruleset → Import a ruleset*, scegli il file e conferma con *Create*.

**A mano**, se l'importazione non lo accetta: *Settings → Rules → Rulesets → New ruleset → New branch
ruleset* (o il pulsante *Protect this branch* nella pagina del repository):

1. Nome `Proteggi main`, *Enforcement status*: **Active**.
2. *Target branches → Add target → Include default branch*.
3. Spunta: **Restrict deletions**, **Block force pushes**, **Require a pull request before merging**
   (approvazioni richieste: 0), **Require status checks to pass** e aggiungi `Tipi e test`.
4. *Bypass list*: lasciala vuota. Se un giorno servisse intervenire direttamente, si aggiunge
   *Repository admin* e poi si toglie.

## Cosa possono fare gli altri

Il repository è pubblico e personale: può scriverci solo chi è tra i collaboratori
(*Settings → Collaborators*: deve esserci solo il proprietario). Chiunque altro può soltanto leggere
il codice, farne una copia e aprire segnalazioni o PR, che non entrano in `main` se nessuno le unisce.

Per chiudere anche questo:

- *Settings → General → Features*: togli **Issues**, **Wiki**, **Projects** e **Discussions** se non
  li usi.
- *Settings → Actions → General → Approval for running fork pull request workflows*: scegli
  **Require approval for all external contributors**, così una PR esterna non fa partire nulla da sola.
- *Settings → Actions → General → Workflow permissions*: lascia **Read repository contents**; i
  workflow che devono scrivere (release, banca dati) lo dichiarano già da soli.

### Perché non renderlo privato

Si può, ma oggi costerebbe due cose: l'app scarica la banca dati dei farmaci dal ramo `drugdb` con un
indirizzo pubblico, che smetterebbe di funzionare, e i minuti di GitHub Actions (soprattutto la build
iOS su macOS) non sarebbero più gratuiti. Se un giorno servisse, la banca dati va prima spostata
altrove.
