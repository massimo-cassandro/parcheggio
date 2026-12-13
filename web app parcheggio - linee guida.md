# Linee guida: PWA "Dove ho parcheggiato"

PWA monopagina per registrare la posizione del parcheggio dell'auto, con salvataggio nel browser, mappa open source e funzionamento offline per quanto possibile.

## 1. Mappa: Leaflet + OpenStreetMap

Le API JavaScript di Google Maps richiedono un account di fatturazione con carta di credito, anche se esiste una quota gratuita. Per un'app così semplice non servono.

- **Leaflet** (~40 KB, nessuna chiave API, nessun account) è la scelta più adatta: marker trascinabili, geolocalizzazione e gestione dei tocchi sono già integrati. Installalo da npm e includilo nel bundle, così la libreria finisce nella cache offline.
- **Tile OpenStreetMap** (`tile.openstreetmap.org`): vanno bene per un uso personale o leggero, ma la loro *tile usage policy* non ammette uso intensivo né download massivo. Se l'app dovesse avere più utenti, passare a un provider con piano gratuito (MapTiler, Stadia Maps ecc.), che però richiede una chiave. Controllare le condizioni attuali prima di pubblicare.
- **MapLibre GL** (mappe vettoriali) è un'alternativa più pesante e più complessa, non necessaria qui.

**Per aprire la posizione nell'app del telefono non serve nessuna API**: basta un link.

```js
/*
  Link per aprire la posizione nell'app mappe del telefono.
  Nessuna chiave API richiesta.
*/
const lat = 41.9028, lng = 12.4964;

/* Google Maps: apre il punto (su mobile si apre l'app, se installata) */
const googleUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/* Google Maps: indicazioni a piedi verso l'auto */
const googleDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;

/* Apple Maps (iOS) */
const appleUrl = `https://maps.apple.com/?ll=${lat},${lng}&q=Auto`;
```

Si possono mostrare due pulsanti ("Apri in Google Maps", "Apri in Apple Maps") oppure usare l'URI `geo:${lat},${lng}`, che su Android apre il selettore dell'app di default. Su iOS `geo:` non è affidabile.

## 2. Salvataggio dei dati

Usare **`localStorage`**, non i cookie: i cookie vengono inviati al server a ogni richiesta, hanno un limite di 4 KB e qui non servono. Una sola chiave con un oggetto JSON è sufficiente:

```js
/*
  Modello dati salvato in localStorage con chiave "parking".
  accuracy è in metri, ts è un timestamp in millisecondi.
*/
const parking = {
  lat: 41.9028,
  lng: 12.4964,
  accuracy: 12,
  ts: Date.now(),
  note: ''   // facoltativa: piano, settore, ecc.
};
localStorage.setItem('parking', JSON.stringify(parking));
```

Attenzione su iOS: Safari può cancellare i dati di un sito non usato per circa 7 giorni. Le PWA **aggiunte alla schermata Home** sono escluse da questa regola, quindi conviene invitare l'utente a installarla. Si può anche chiamare `navigator.storage.persist()` per chiedere uno storage più stabile. Avvolgere sempre lettura e scrittura in `try/catch`.

## 3. Flusso dell'interfaccia (pagina unica)

**Stato A, nessuna posizione salvata**

- Pulsante grande **"Sono qui, salva posizione"** → `navigator.geolocation.getCurrentPosition` con `enableHighAccuracy: true`. Mostra l'anteprima sulla mappa con il cerchio di accuratezza e un pulsante **Conferma**.
- Pulsante **"Scegli sulla mappa"** → mappa a schermo intero con un pin da posizionare, poi **Conferma**.

**Stato B, posizione salvata**

- Mappa con il marker, data e ora del salvataggio, nota facoltativa.
- Pulsanti: **Apri in Maps**, **Aggiorna posizione**, **Cancella**.

**Suggerimento UX per il pin**: su mobile è più comodo un **pin fisso al centro dello schermo** che l'utente posiziona spostando la mappa (evento `moveend`, coordinate da `map.getCenter()`), perché il dito non copre il marker. In alternativa usare un marker con `draggable: true`.

Altri punti da gestire:

- La geolocalizzazione funziona **solo in HTTPS** (o su `localhost`).
- Gestire i casi di permesso negato, timeout e GPS non disponibile, proponendo in quel caso la scelta manuale sulla mappa.
- Le icone predefinite di Leaflet con webpack spesso non vengono trovate: usare un `L.divIcon` con SVG o HTML personalizzato e risolvere il problema alla radice.

## 4. Funzionamento offline

Va distinto cosa funziona e cosa no:

| Parte | Offline? |
|---|---|
| Guscio dell'app (HTML, CSS, JS, Leaflet) | Sì, con service worker |
| Salvataggio e lettura da `localStorage` | Sì |
| GPS | Sì: non richiede rete (all'aperto) |
| Tile della mappa | Solo quelle già visualizzate e memorizzate |
| Apertura in Google Maps | Dipende dall'app (servono le mappe offline) |

Strategia consigliata per il service worker:

- **Precache** dei file dell'app all'installazione (strategia *cache first*).
- **Cache a runtime** per le tile, con limite di numero (ad esempio 200–300) ed eliminazione delle più vecchie.
- Dopo il salvataggio, le tile visualizzate attorno all'auto restano in cache: riaprendo l'app offline si vede ancora la mappa di quella zona.
- Se le tile non sono disponibili, mostrare comunque **coordinate, data e ora** e i link di apertura, in modo che l'app resti utile.
- Non fare prefetch massivo delle tile OSM: va contro la loro policy.

## 5. Requisiti PWA

- `manifest.webmanifest`: `name`, `short_name`, `start_url`, `display: "standalone"`, `theme_color`, `background_color`, icone 192×192 e 512×512 (più una *maskable*).
- `<link rel="manifest">` e, per iOS, `apple-touch-icon` e `<meta name="apple-mobile-web-app-capable">`.
- Registrazione del service worker in `index.html`.
- Pubblicazione su un hosting HTTPS gratuito: GitHub Pages, Netlify o Cloudflare Pages.

## 6. Struttura minima dei file

```
/
├── index.html
├── manifest.webmanifest
├── sw.js
├── css/app.css
├── js/
│   ├── app.js        (interfaccia e flusso)
│   ├── storage.js    (lettura/scrittura localStorage)
│   ├── map.js        (inizializzazione Leaflet, pin, marker)
│   └── geo.js        (geolocalizzazione e gestione errori)
└── icons/
```

## 7. Ordine di sviluppo suggerito

1. Pagina con mappa Leaflet e salvataggio della posizione corrente in `localStorage`.
2. Visualizzazione dello stato B e pulsante di apertura in Maps.
3. Modalità "scegli sulla mappa" con pin.
4. Manifest e service worker (precache del guscio).
5. Cache a runtime delle tile con limite.
6. Test reali su telefono: iOS e Android, installata sulla Home, in modalità aereo, con permesso GPS negato.

**Funzioni facoltative** da valutare più avanti: campo nota (piano del garage), foto del posto, promemoria con scadenza (utile per le strisce blu) e indicazione della distanza dall'auto.
