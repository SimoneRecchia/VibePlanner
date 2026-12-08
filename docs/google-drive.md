# Sincronizzazione con Google Drive

L'app salva una copia dei dati nella cartella nascosta che Google Drive riserva a ogni app
(`appDataFolder`): non vede gli altri file dell'utente e non serve nessun server.
Il codice c'è già; mancano solo le credenziali, che vanno create una volta.

## 1. Progetto Google Cloud

1. Vai su <https://console.cloud.google.com>, crea un progetto (es. "VibePlanner").
2. *API e servizi → Libreria*: abilita **Google Drive API**.
3. *Google Auth Platform → Branding*: nome dell'app ed email di supporto.
4. *Pubblico*: tipo **Esterno**. Finché l'app è "In fase di test" aggiungi il tuo account tra gli
   utenti di test.
5. *Accesso ai dati*: aggiungi l'ambito `https://www.googleapis.com/auth/drive.appdata`.
   Non è un ambito sensibile, quindi per pubblicare l'app non serve la verifica di sicurezza.

## 2. Client OAuth

In *Client → Crea client* creane due:

**Android**

- Nome del pacchetto: `com.simonerecchia.vibeplanner`
- Impronta SHA-1: quella della chiave con cui è firmato l'APK. Le build di prova di GitHub usano la
  chiave di debug standard:
  `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`.
  Quando pubblicherai su Google Play aggiungi un secondo client con l'impronta della chiave di Play.
- Dopo averlo creato, aprilo e in *Impostazioni avanzate* attiva **Schema URI personalizzato**
  (di default è spento e l'accesso fallirebbe).

**iOS**

- ID pacchetto: `com.simonerecchia.vibeplanner`

## 3. Dai gli ID all'app

Gli ID client non sono segreti. Su GitHub: *Settings → Secrets and variables → Actions → Variables*:

| Variabile | Valore |
| --- | --- |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | ID del client Android |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | ID del client iOS |

In locale, gli stessi nomi in `apps/mobile/.env` (vedi `.env.example`).

Poi rifai la build (o pubblica un aggiornamento OTA): in *Impostazioni → Sincronizzazione* compare
"Accedi con Google".

## Come funziona

- Accesso dal browser di sistema con OAuth 2 + PKCE; il token resta nel portachiavi del telefono.
- A ogni modifica (e all'apertura) l'app unisce i dati locali con la copia su Drive: per ogni elemento
  vince la modifica più recente, cancellazioni comprese. Si può usare su più dispositivi.
- Se non accedi, tutto resta solo sul telefono.

Questa parte è stata scritta senza poterla provare contro un progetto Google reale: alla prima
configurazione conviene verificare accesso, prima sincronizzazione e ripristino su un secondo dispositivo.
