# CLAUDE.md

PWA monopagina "Dove ho parcheggiato": salva la posizione dell'auto (GPS o scelta sulla mappa) e la mostra su mappa Leaflet + OpenStreetMap. Nessun server, account o chiave API: i dati restano nel dispositivo (`localStorage`).

Documentazione completa: [README.md](README.md) (specifiche, dettagli tecnici, registro delle modifiche). Specifiche originali: [web app parcheggio - linee guida.md](<web app parcheggio - linee guida.md>).

## Struttura del progetto

```
parcheggio/
├── app/                      l'app pubblicata (nessuna build: file serviti così come sono)
│   ├── index.html            markup, <symbol id="pin">, registrazione del service worker
│   ├── manifest.webmanifest
│   ├── .htaccess             Cache-Control: no-cache per html/js/css/manifest
│   ├── sw.js                 service worker (VERSION, SHELL_FILES)
│   ├── css/app.css
│   ├── js/
│   │   ├── app.js            interfaccia, viste e flusso
│   │   ├── storage.js        lettura/scrittura localStorage (chiave "parking")
│   │   ├── geo.js            geolocalizzazione e messaggi d'errore
│   │   ├── map.js            Leaflet, marker (L.divIcon + SVG), cerchio di precisione
│   │   └── address.js        indirizzo da coordinate (Nominatim)
│   ├── icons/                icon-192, icon-512, icon-maskable-512, apple-touch-icon
│   └── vendor/leaflet/       Leaflet 1.9.4 come script globale
├── _private/                 config e log di ftp-sync (credenziali: escludere da git)
├── package.json              solo script per il deploy
├── README.md
└── web app parcheggio - linee guida.md
```

Nota: la struttura nel README è relativa alla dir `app/`.

## Funzionamento in breve

- **Viste**: `empty`, `locating`, `draft`, `saved`, in `body[data-view]`; in `draft`, `body[data-mode]` è `gps` o `pick`. Il pin centrale è visibile solo con `draft` + `pick`.
- **Dati**: chiave `parking` con `{ lat, lng, accuracy|null, ts, note?, address? }`. `ts` identifica la posizione; `load()` scarta dati senza `lat`/`lng`/`ts` validi. Lettura/scrittura sempre in `try/catch`. I campi facoltativi devono restare tali (compatibilità con dati salvati da versioni precedenti).
- **GPS**: ricerche annullate ignorate tramite contatore `locateId`. Errori gestiti sempre con l'alternativa "scegli sulla mappa".
- **Indirizzo**: richiesto a Nominatim dopo il salvataggio, scartato se `ts` è cambiato nel frattempo; ritentato alla riapertura o con l'evento `online`.
- **Link mappe**: Google Maps (indicazioni a piedi, apertura punto), Apple Maps solo su dispositivi Apple. Nessuna API.
- **Installazione**: pulsante via `beforeinstallprompt` (Chromium); suggerimento manuale su iOS se non in standalone.
- **Service worker**: precache del guscio con `cache: 'reload'` (il server imposta max-age di un anno: senza, verrebbero salvati i file vecchi), *cache first*, `ignoreSearch`, fallback a `index.html`); tile in cache separata `parcheggio-tiles` (max 250, senza versione); Nominatim non in cache; niente prefetch di tile (policy OSM).

## Regole per le modifiche

1. A ogni modifica dei file dell'app incrementare `VERSION` in [app/sw.js](app/sw.js) (ora `1.8`, forma `major.minor`: minor per le modifiche ordinarie, major per quelle importanti), altrimenti la cache serve i vecchi file.
2. Ogni nuovo file dell'app va aggiunto a `SHELL_FILES` in `sw.js`.
3. Aggiornare il [README.md](README.md) a ogni modifica: funzioni, cose notevoli, data e versione in testa, **registro delle modifiche**.
4. Commenti su più righe con `/* ... */`, non con una serie di `//`.
5. Testi dell'interfaccia in italiano.
6. Mantenere l'app senza build (Leaflet come script globale da `vendor/`), salvo richiesta esplicita.
7. Icone: il disegno delle icone `any` è al 67% di quello della `maskable`, per evitare lo scatto tra i due splash screen di Android (vedi README, sezione Icone).
8. Pulsanti: niente `transform` per l'effetto di pressione (causava tremolio su Android).
9. Accessibilità: focus programmato sui titoli al cambio vista, `role="alert"` per gli errori, `role="status"` per l'avviso offline, campi di testo a 16 px.

## Deploy (ftp-sync)

ftp-sync fa parte di `@massimo-cassandro/minimo`, **non installato** in questo progetto: gli script di `package.json` lo lanciano direttamente dal repository locale `/Users/mazz/Sites/minimo` (`node ../minimo/dev-tools/ftp-sync/index.mjs`). Documentazione: `/Users/mazz/Sites/minimo/dev-tools/ftp-sync/README.md`.

- `npm run "ftp-sync INIT"`: crea `_private/ftp-sync/ftp-config.mjs`.
- `npm run "ftp-sync (simulazione)"`: dry run, log in `_private/ftp-sync/ftp-sync-dry-run.log.md`.
- `npm run ftp-sync`: sincronizzazione reale.
- Nel config, `paths` deve puntare a `app` (es. `{ name: 'app', local: 'app', remote: '...' }`), con `uniqueName: false` (i nomi dei file non hanno hash).
- Il pacchetto di trasporto (`basic-ftp` per ftp/ftps, `ssh2-sftp-client` per sftp) viene importato da minimo, quindi va installato in minimo, non qui. `basic-ftp` è già installato in minimo (devDependency); per sftp servirebbe `npm i -D ssh2-sftp-client` in minimo.
- Il config contiene credenziali: non leggerlo né mostrarlo se non necessario, non committarlo.
