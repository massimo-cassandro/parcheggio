/*
  Geolocalizzazione con messaggi d'errore in italiano.
  Funziona solo in HTTPS (o su localhost).
*/

const MESSAGES = {
  insecure: 'La geolocalizzazione funziona solo su una connessione sicura (HTTPS). Scegli il punto sulla mappa.',
  unsupported: 'Questo dispositivo non supporta la geolocalizzazione. Scegli il punto sulla mappa.',
  denied: 'Permesso di posizione negato. Puoi attivarlo nelle impostazioni del browser, oppure scegliere il punto sulla mappa.',
  unavailable: 'Posizione non disponibile (GPS spento o segnale assente). Scegli il punto sulla mappa.',
  timeout: 'Il GPS non ha risposto in tempo. Riprova all\'aperto, oppure scegli il punto sulla mappa.'
};

export class GeoError extends Error {
  constructor(code) {
    super(MESSAGES[code]);
    this.name = 'GeoError';
    this.code = code;
  }
}

export function getPosition({ timeout = 15000, highAccuracy = true } = {}) {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext) {
      reject(new GeoError('insecure'));
      return;
    }
    if (!('geolocation' in navigator)) {
      reject(new GeoError('unsupported'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy
      }),
      (err) => {
        const code = err.code === 1 ? 'denied' : err.code === 2 ? 'unavailable' : 'timeout';
        reject(new GeoError(code));
      },
      { enableHighAccuracy: highAccuracy, timeout, maximumAge: 0 }
    );
  });
}
