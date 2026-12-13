import * as store from './storage.js';
import * as geo from './geo.js';
import * as pmap from './map.js';
import { getAddress } from './address.js';

const $ = (sel) => document.querySelector(sel);

const mapEl = $('#map');
const centerPin = $('#center-pin');
const noteInput = $('#note');

const views = {
  empty: $('#view-empty'),
  locating: $('#view-locating'),
  draft: $('#view-draft'),
  saved: $('#view-saved')
};

const state = {
  draft: null,      /* { mode: 'gps' | 'pick', lat, lng, accuracy } */
  saved: null,      /* posizione attualmente mostrata nella vista "saved" */
  locateId: 0,      /* serve a ignorare i risultati di ricerche GPS annullate */
  addressPending: null,   /* ts della posizione per cui è in corso la ricerca dell'indirizzo */
  ticker: null
};

const isApple = /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const isStandalone = window.matchMedia('(display-mode: standalone)').matches
  || navigator.standalone === true;

/* ---------- Utilità ---------- */

function showView(name, { focus = true } = {}) {
  for (const [key, el] of Object.entries(views)) {
    el.hidden = key !== name;
  }
  document.body.dataset.view = name;

  if (name !== 'saved') stopTicker();

  if (focus) {
    const heading = views[name].querySelector('[tabindex="-1"]');
    if (heading) heading.focus({ preventScroll: true });
  }
}

function setMessage(el, text) {
  el.textContent = text || '';
  el.hidden = !text;
}

function formatElapsed(ts) {
  const min = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (min < 1) return 'meno di un minuto';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) {
    const m = min % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const d = Math.floor(h / 24);
  return d === 1 ? '1 giorno' : `${d} giorni`;
}

const whenFormatter = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit'
});

function startTicker() {
  stopTicker();
  state.ticker = setInterval(renderElapsed, 30000);
}

function stopTicker() {
  if (state.ticker) {
    clearInterval(state.ticker);
    state.ticker = null;
  }
}

function renderElapsed() {
  if (state.saved) {
    $('#saved-title').textContent = `Parcheggiata da ${formatElapsed(state.saved.ts)}`;
  }
}

/* ---------- Vista: nessuna posizione ---------- */

function showEmpty({ message = '', focus = true } = {}) {
  const saved = store.load();

  $('#empty-title').textContent = saved ? 'Nuova posizione' : 'Dove hai lasciato l\'auto?';
  $('#btn-empty-cancel').hidden = !saved;
  setMessage($('#empty-msg'), message);
  $('#ios-hint').hidden = !(isApple && !isStandalone);

  showView('empty', { focus });

  if (saved) {
    pmap.showMarker(saved, { zoom: 16 });
  } else {
    pmap.clearOverlays();
  }
}

/* Torna alla vista di partenza: posizione salvata, se c'è, altrimenti vista vuota */
function goBack() {
  const saved = store.load();
  if (saved) showSaved(saved);
  else showEmpty();
}

/* ---------- Ricerca GPS ---------- */

async function startGps() {
  const id = ++state.locateId;
  showView('locating');

  try {
    const pos = await geo.getPosition();
    if (id !== state.locateId) return;
    startDraft('gps', pos);
  } catch (err) {
    if (id !== state.locateId) return;
    showEmpty({ message: err.message || 'Non riesco a ottenere la posizione. Scegli il punto sulla mappa.' });
  }
}

/* ---------- Anteprima / scelta manuale ---------- */

function startDraft(mode, pos) {
  state.draft = { mode, ...pos };
  document.body.dataset.mode = mode;
  noteInput.value = '';
  setMessage($('#draft-msg'), '');

  /* Prima si cambia vista (e quindi altezza del pannello), poi si muove la mappa */
  if (mode === 'gps') {
    $('#draft-title').textContent = 'Posizione trovata';
    $('#draft-detail').textContent = `Precisione circa ${Math.round(pos.accuracy)} m. Se il punto non è giusto, correggilo sulla mappa.`;
    $('#btn-adjust').hidden = false;
    showView('draft');
    pmap.showMarker(pos, { accuracy: pos.accuracy, fit: true });
  } else {
    $('#draft-title').textContent = 'Metti il pin sul punto';
    $('#draft-detail').textContent = 'Sposta la mappa: il pin resta al centro.';
    $('#btn-adjust').hidden = true;
    showView('draft');
    pmap.clearOverlays();
    pmap.centerOn(pos.lat, pos.lng, pos.zoom);
  }
}

function startPick(from) {
  const start = from || store.load();

  if (start) {
    startDraft('pick', { lat: start.lat, lng: start.lng, zoom: 18 });
    return;
  }

  startDraft('pick', { ...pmap.getCenter(), zoom: pmap.getZoom() });

  /*
    Senza un punto di partenza provo a centrare la mappa sulla posizione attuale,
    senza mostrare errori e solo se l'utente non ha ancora toccato la mappa.
  */
  let touched = false;
  const markTouched = () => { touched = true; };
  mapEl.addEventListener('pointerdown', markTouched, { once: true });

  geo.getPosition({ timeout: 6000, highAccuracy: false })
    .then((pos) => {
      const stillPicking = document.body.dataset.view === 'draft' && state.draft && state.draft.mode === 'pick';
      if (!touched && stillPicking) pmap.centerOn(pos.lat, pos.lng, 17);
    })
    .catch(() => {})
    .finally(() => mapEl.removeEventListener('pointerdown', markTouched));
}

function confirmDraft() {
  const d = state.draft;
  if (!d) return;

  const point = d.mode === 'pick' ? pmap.getCenter() : { lat: d.lat, lng: d.lng };

  const parking = {
    lat: point.lat,
    lng: point.lng,
    accuracy: d.mode === 'gps' ? Math.round(d.accuracy) : null,
    ts: Date.now(),
    note: noteInput.value.trim()
  };

  if (!store.save(parking)) {
    setMessage(
      $('#draft-msg'),
      'Non riesco a salvare nel browser (spazio esaurito o navigazione privata). Annota le coordinate a mano.'
    );
    return;
  }

  store.requestPersistence();
  state.draft = null;
  showSaved(parking);
}

/* ---------- Vista: posizione salvata ---------- */

function showSaved(p, { focus = true } = {}) {
  state.saved = p;

  const q = `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;

  /*
    Nessuna API necessaria: bastano i link.
    Su iOS "geo:" non è affidabile, quindi Apple Maps ha il suo link.
  */
  $('#link-walk').href = `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=walking`;
  $('#link-google').href = `https://www.google.com/maps/search/?api=1&query=${q}`;
  $('#link-apple').href = `https://maps.apple.com/?ll=${q}&q=Auto`;
  $('#link-apple').hidden = !isApple;

  renderAddress(p);
  $('#saved-when').textContent = whenFormatter.format(p.ts);
  $('#saved-coords').textContent = p.accuracy
    ? `${q} (precisione GPS circa ${p.accuracy} m)`
    : `${q} (punto scelto sulla mappa)`;

  const note = $('#saved-note');
  note.textContent = p.note ? `Nota: ${p.note}` : '';
  note.hidden = !p.note;

  $('#delete-confirm').hidden = true;
  $('#saved-actions').hidden = false;

  renderElapsed();
  showView('saved', { focus });
  startTicker();

  pmap.showMarker(p, { zoom: 17 });
  fetchAddressIfMissing(p);
}

function renderAddress(p) {
  const el = $('#saved-address');
  el.textContent = p.address || '';
  el.hidden = !p.address;
}

/*
  L'indirizzo si cerca dopo il salvataggio, senza far aspettare l'utente.
  Una volta trovato viene salvato insieme alle coordinate, così resta disponibile offline.
  Se manca la rete si riprova alla riapertura dell'app o quando torna la connessione.
*/
async function fetchAddressIfMissing(p) {
  if (p.address || !navigator.onLine || state.addressPending === p.ts) return;

  state.addressPending = p.ts;
  const address = await getAddress(p.lat, p.lng);
  state.addressPending = null;
  if (!address) return;

  /* La posizione potrebbe essere stata cancellata o sostituita nel frattempo */
  const current = store.load();
  if (!current || current.ts !== p.ts) return;

  current.address = address;
  store.save(current);

  if (state.saved && state.saved.ts === p.ts) {
    state.saved = current;
    renderAddress(current);
  }
}

function askDelete() {
  $('#saved-actions').hidden = true;
  $('#delete-confirm').hidden = false;
  $('#btn-delete-no').focus();
}

function cancelDelete() {
  $('#delete-confirm').hidden = true;
  $('#saved-actions').hidden = false;
  $('#btn-delete').focus();
}

function deletePosition() {
  store.clear();
  state.saved = null;
  pmap.clearOverlays();
  pmap.resetView();
  showEmpty();
}

/* ---------- Stato della rete ---------- */

function updateOnlineStatus() {
  $('#offline').hidden = navigator.onLine;

  if (navigator.onLine && state.saved && document.body.dataset.view === 'saved') {
    fetchAddressIfMissing(state.saved);
  }
}

/* ---------- Installazione della PWA ---------- */

/*
  Il pulsante compare solo se il browser lo consente (evento beforeinstallprompt,
  disponibile nei browser basati su Chromium). Su Safari l'installazione resta manuale.
*/
let installEvent = null;
const installBtn = $('#btn-install');

window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();   /* evita il banner automatico del browser */
  if (isStandalone) return;
  installEvent = ev;
  installBtn.hidden = false;
});

installBtn.addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice;
  installEvent = null;   /* l'evento si può usare una sola volta */
  installBtn.hidden = true;
});

window.addEventListener('appinstalled', () => {
  installEvent = null;
  installBtn.hidden = true;
});

/* ---------- Avvio ---------- */

pmap.initMap(mapEl);

pmap.onMove(
  () => centerPin.classList.add('is-moving'),
  () => centerPin.classList.remove('is-moving')
);

$('#btn-gps').addEventListener('click', startGps);
$('#btn-pick').addEventListener('click', () => startPick());
$('#btn-empty-cancel').addEventListener('click', goBack);

$('#btn-locating-cancel').addEventListener('click', () => {
  state.locateId++;
  goBack();
});

$('#btn-confirm').addEventListener('click', confirmDraft);
$('#btn-adjust').addEventListener('click', () => startPick(state.draft));
$('#btn-draft-cancel').addEventListener('click', () => {
  state.draft = null;
  goBack();
});
noteInput.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter') confirmDraft();
});

$('#btn-update').addEventListener('click', () => showEmpty());
$('#btn-delete').addEventListener('click', askDelete);
$('#btn-delete-no').addEventListener('click', cancelDelete);
$('#btn-delete-yes').addEventListener('click', deletePosition);

window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') renderElapsed();
});

/*
  Versione dell'app, mostrata in basso a destra nel pannello. L'unica fonte è VERSION in sw.js:
  la pagina la chiede al service worker attivo. Senza service worker la riga resta nascosta.
*/
function showVersion() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => {
    if (!reg.active) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      const el = $('#app-version');
      el.textContent = `v${ev.data}`;
      el.hidden = false;
    };
    reg.active.postMessage('get-version', [channel.port2]);
  }).catch(() => {});
}

updateOnlineStatus();
showVersion();
navigator.serviceWorker?.addEventListener('controllerchange', showVersion);

const initial = store.load();
if (initial) showSaved(initial, { focus: false });
else showEmpty({ focus: false });
