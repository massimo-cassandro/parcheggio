# Dove ho parcheggiato

PWA monopagina per salvare la posizione dell'auto e ritrovarla con la mappa. Funziona nel browser e può essere installata sulla schermata Home. Non richiede server, account né chiavi API: i dati restano nel dispositivo.

Ultimo aggiornamento: 13 dicembre 2026 (service worker `1.8`).

## Funzioni

- **Salva la posizione con il GPS** ("Sono qui, salva posizione"): anteprima sulla mappa con il cerchio di precisione, nota facoltativa, conferma.
- **Scegli sulla mappa**: pin fisso al centro, si sposta la mappa e non il dito. Parte dalla posizione attuale, se disponibile e se l'utente non ha ancora toccato la mappa.
- **Correggi sulla mappa**: dopo il GPS permette di spostare il punto trovato.
- **Posizione salvata**: titolo con il tempo trascorso ("Parcheggiata da 2 h 15 min", aggiornato ogni 30 secondi), indirizzo, data e ora, nota, coordinate con la precisione.
- **Indirizzo**: ricavato dalle coordinate con Nominatim (OpenStreetMap) dopo il salvataggio e memorizzato insieme alla posizione.
- **Link alle app mappe**: "Portami all'auto" (indicazioni a piedi in Google Maps), "Apri in Google Maps" e, solo su dispositivi Apple, "Apri in Apple Maps". Nessuna API: sono semplici link.
- **Aggiorna posizione** e **Cancella** (con conferma nella pagina, senza `confirm()` del browser).
- **Pulsante "Installa l'app"**, visibile solo nei browser basati su Chromium quando l'app è installabile.
- **Suggerimento per iOS** per aggiungere l'app alla schermata Home, solo su Apple e solo se non è già installata.
- **Funzionamento offline**: l'app si apre senza rete, la posizione salvata resta visibile e compare un avviso giallo.
- **Versione installata** in basso a destra nel pannello (es. `v1.8`): la comunica il service worker, quindi l'unica fonte resta `VERSION` in `sw.js`. Senza service worker attivo la riga non compare.
- **Tema chiaro e scuro** automatico, layout a colonna laterale oltre i 720 px di larghezza, rispetto di `prefers-reduced-motion` e delle aree sicure (`safe-area-inset`).

## Struttura dei file

```
parcheggio/
├── index.html
├── manifest.webmanifest
├── sw.js
├── README.md
├── css/app.css
├── js/
│   ├── app.js        interfaccia, viste e flusso
│   ├── storage.js    lettura e scrittura in localStorage
│   ├── geo.js        geolocalizzazione e messaggi d'errore
│   ├── map.js        Leaflet, marker, cerchio di precisione
│   └── address.js    indirizzo da coordinate (Nominatim)
├── icons/            icon-192, icon-512, icon-maskable-512, apple-touch-icon
└── vendor/leaflet/   leaflet.js e leaflet.css (versione 1.9.4)
```

## Dati salvati

Una sola chiave `parking` in `localStorage`, con un oggetto JSON:

| Campo | Tipo | Note |
|---|---|---|
| `lat`, `lng` | numero | coordinate |
| `accuracy` | numero o `null` | metri; `null` se il punto è stato scelto a mano |
| `ts` | numero | timestamp in millisecondi, identifica la posizione |
| `note` | stringa | facoltativa, massimo 120 caratteri |
| `address` | stringa | facoltativo, assente finché non viene trovato |

`load()` scarta i dati privi di `lat`, `lng` o `ts` validi. Lettura e scrittura sono sempre in `try/catch`. Dopo il salvataggio l'app chiama `navigator.storage.persist()` per chiedere uno storage più stabile. I campi facoltativi permettono di leggere senza problemi le posizioni salvate dalle versioni precedenti.

## Viste e stato

L'interfaccia ha quattro viste, alternate nel pannello inferiore: `empty`, `locating`, `draft` e `saved`. La vista corrente è in `body[data-view]`; nella vista `draft`, `body[data-mode]` vale `gps` o `pick`. Il pin centrale è mostrato dal CSS solo con `data-view="draft"` e `data-mode="pick"`.

Dettagli da conoscere:

- Una ricerca GPS annullata viene ignorata tramite un contatore (`locateId`).
- La ricerca dell'indirizzo avviene dopo il salvataggio, senza bloccare l'utente. Il risultato viene scartato se nel frattempo la posizione è stata cancellata o sostituita (confronto su `ts`).
- Se la rete manca, l'indirizzo viene richiesto alla riapertura o quando torna la connessione (evento `online`).
- Il pannello cambia altezza a ogni vista: un `ResizeObserver` chiama `invalidateSize()` su Leaflet.

## Mappa

- **Leaflet 1.9.4**, copiato da npm in `vendor/leaflet/` e caricato come script globale: l'app funziona senza build. Per includerlo nel bundle con webpack basta `import L from 'leaflet'` in `map.js` e togliere lo script da `index.html`.
- **Tile OpenStreetMap** (`tile.openstreetmap.org`), richiesti con `crossOrigin: true` perché le risposte opache occupano molto più spazio nella cache.
- **Marker** con `L.divIcon` e SVG (`<symbol id="pin">` in `index.html`), per evitare il problema delle icone predefinite di Leaflet con i bundler.

## Service worker (`sw.js`)

- **Guscio dell'app**: precache all'installazione dei file elencati in `SHELL_FILES`, scaricati con `cache: 'reload'` (scavalca la cache HTTP del browser, vedi sotto), con strategia *cache first* (`ignoreSearch`). In navigazione offline, se la pagina non è in cache, risponde con `index.html`.
- **Tile**: cache a runtime separata (`parcheggio-tiles`), limitata a 250 elementi con eliminazione dei più vecchi. Il nome è senza versione, quindi i tile sopravvivono agli aggiornamenti. Non c'è nessun prefetch massivo, per rispettare la policy di OSM.
- **Aggiornamenti**: `skipWaiting()` e `clients.claim()` attivano subito la nuova versione, e in `activate` vengono eliminate le cache vecchie del guscio. La pagina già aperta usa ancora i vecchi file: la nuova versione si vede alla riapertura successiva.
- Risponde al messaggio `get-version` (con `MessageChannel`) restituendo `VERSION`, che la pagina mostra in fondo al pannello. Dopo un aggiornamento, la versione mostrata è quella del service worker attivo: alla prima apertura può precedere di un passo i file visualizzati, che si allineano alla riapertura.
- Il service worker intercetta solo le richieste same-origin e quelle ai tile; le richieste a Nominatim passano senza cache.

### Cache HTTP del server

Il server (`www.mazx.it`, Apache dietro nginx) invia JS, CSS, manifest e icone con `cache-control: max-age=31536000` (un anno). Nella v6 il service worker scaricava i file del guscio passando per la cache HTTP e su Android salvava le copie vecchie: la nuova versione non compariva né nel browser né nell'app installata. Dalla v7:

- il precache usa `cache: 'reload'`, quindi prende sempre i file dal server;
- `app/.htaccess` imposta `Cache-Control: no-cache` per HTML, JS, CSS e manifest (il browser li ricontrolla a ogni richiesta, con risposta 304 se invariati). Richiede `mod_headers`; se il modulo manca, il file non ha effetto ma non genera errori.

### Come rilasciare una modifica

1. Modifica i file dell'app.
2. Incrementa `VERSION` in `sw.js` (ora `1.8`), nella forma `major.minor`: il numero minore per le modifiche ordinarie (es. `1.7` → `1.8`), il maggiore per i cambiamenti importanti (es. `1.9` → `2.0`). Senza questo passaggio i vecchi file restano serviti dalla cache.
3. Se aggiungi un file, inseriscilo in `SHELL_FILES`.
4. Pubblica e riapri l'app due volte per vedere la nuova versione.

## Installazione della PWA

- **Chromium (Chrome, Edge, Android)**: l'app intercetta `beforeinstallprompt`, blocca il banner automatico e mostra il proprio pulsante nella vista iniziale. Il pulsante sparisce dopo l'uso o con `appinstalled`, e non compare se l'app è già aperta in modalità standalone.
- **Safari (iOS, iPadOS, macOS)**: nessun evento disponibile. L'installazione è manuale con Condividi → "Aggiungi alla schermata Home" (su Mac, "Aggiungi al Dock").
- **Firefox**: su desktop non supporta l'installazione.

Requisiti soddisfatti: HTTPS (in produzione), manifest valido con icone 192, 512 e maskable, service worker con gestione di `fetch`.

## Icone

Le icone sono segnaposto: una "P" bianca su fondo blu `#1456a8` con una barra gialla `#f5c518`, sempre con lo stesso centro. Per sostituirle usa gli stessi nomi e dimensioni (192, 512, 512 maskable, 180 per Apple) e incrementa `VERSION` in `sw.js`.

**Proporzioni e splash screen su Android.** Una PWA installata con Chrome mostra due splash screen di seguito: prima quella di sistema, che usa l'icona `maskable` (la stessa del launcher), poi quella di Chrome, che usa un'icona `any` e la mostra più grande. Se il disegno ha le stesse proporzioni nelle due icone, la P "cresce" di colpo al passaggio. Per questo il disegno in `icon-192.png` e `icon-512.png` (`any`) è ridotto al **67%** rispetto a `icon-maskable-512.png` (P alta 115 px su 512 contro 171 px). Il rapporto è stato misurato su una registrazione dello schermo (Android con Chrome, dicembre 2026): P alta 41 px nello splash di sistema contro 62 px in quello di Chrome. Se si rifanno le icone, mantenere questo rapporto. Effetto collaterale: anche la favicon (`icon-192.png`) ha la P più piccola.

Su Android le icone di una PWA già installata si aggiornano con ritardo: spesso serve disinstallare e reinstallare per vederle nello splash.

## Cose notevoli e limiti

- **Geolocalizzazione**: funziona solo in HTTPS o su `localhost`. Sono gestiti permesso negato, timeout, GPS non disponibile, contesto non sicuro e browser senza supporto, sempre con l'alternativa della scelta sulla mappa.
- **Offline**: il GPS funziona senza rete, la mappa mostra solo i tile già visti, e senza tile restano coordinate, data, nota e link.
- **Policy di OpenStreetMap**: i tile e Nominatim vanno bene per un uso personale o leggero (Nominatim ammette 1 richiesta al secondo). Con molti utenti serve un provider con piano gratuito e chiave (MapTiler, Stadia Maps, LocationIQ ecc.). Controlla le condizioni attuali prima di pubblicare.
- **Indirizzo**: il numero civico può mancare o essere approssimato, perché dipende dai dati OpenStreetMap della zona.
- **iOS e dati**: Safari può cancellare i dati di un sito non usato per circa 7 giorni; le PWA aggiunte alla Home sono escluse. Per quanto ne so, la PWA installata ha uno spazio di archiviazione separato da quello di Safari: una posizione salvata prima dell'installazione può non comparire, quindi va salvata di nuovo (da verificare con un test reale).
- **Quando i dati possono sparire**: cambio di dominio, sottodominio o porta (`localStorage` è per origine), cancellazione dei dati del sito dalle impostazioni, disinstallazione con cancellazione dei dati.
- **Accessibilità**: titoli con focus programmato al cambio di vista, messaggi d'errore con `role="alert"`, avviso offline con `role="status"`, focus visibile, campo di testo a 16 px per evitare lo zoom su iOS.

## Collaudo

Eseguito su `localhost` con Playwright (viewport 390×780, geolocalizzazione simulata, risposta di Nominatim simulata e `beforeinstallprompt` simulato): salvataggio con GPS e nota, ricarica della pagina, scelta sulla mappa, cancellazione, recupero e salvataggio dell'indirizzo, comparsa e uso del pulsante di installazione, senza errori in console.

**Non ancora verificati**: tile reali, Nominatim reale, installazione reale, comportamento su iOS e Android, modalità aereo, permesso GPS negato su un telefono. I test reali indicati nelle linee guida originali restano da fare.

## Registro delle modifiche

Fino alla v7 la versione era un numero intero (`v1`…`v7`); dalla 1.7 è nella forma `major.minor` e le versioni precedenti corrispondono a 1.1…1.6.

- **1.1** (v1): versione iniziale (mappa Leaflet, salvataggio con GPS o scelta manuale, nota, link alle app mappe, offline con service worker).
- **1.2** (v2): indirizzo da coordinate (`js/address.js`) mostrato sopra la data e salvato nel campo `address`.
- **1.3** (v3): pulsante "Installa l'app" per i browser basati su Chromium.
- **1.4** (v4): icone rigenerate con proporzioni coerenti in tutte le versioni (correzione dello scatto del logo nello splash screen).
- **1.5** (v5): disegno delle icone `any` (192 e 512) ridotto al 67%, per avere la P della stessa grandezza nello splash di sistema e in quello di Chrome su Android. Effetto di pressione dei pulsanti: velatura interna al posto di `transform: scale()`, che faceva tremolare il pulsante "Apri in Google Maps" all'apertura dell'app esterna.
- **1.6** (v6): versione dell'app mostrata in basso a destra nel pannello, letta dal service worker.
- **1.7** (v7): precache del service worker con `cache: 'reload'` e `.htaccess` con `Cache-Control: no-cache`: su Android la v6 restava nascosta dietro la cache HTTP di un anno impostata dal server.
- **1.8**: numerazione della versione nella forma `major.minor` (la v7 diventa 1.7). Il nome della cache del guscio diventa `parcheggio-shell-1.8` e la pagina mostra `v1.8`.

## Convenzioni di lavoro

- Questo file va aggiornato a ogni modifica richiesta (specifiche, cose notevoli, registro delle modifiche) e incluso nello zip del progetto.
- I commenti su più righe nel codice usano `/* ... */`, non una serie di `//`.
- I testi dell'interfaccia sono in italiano.
