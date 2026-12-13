/*
  Lettura e scrittura della posizione in localStorage.
  Una sola chiave con un oggetto JSON: { lat, lng, accuracy, ts, note }
  accuracy è in metri (null se il punto è stato scelto a mano), ts in millisecondi.
*/

const KEY = 'parking';

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    const valid = data
      && Number.isFinite(data.lat)
      && Number.isFinite(data.lng)
      && Number.isFinite(data.ts);
    return valid ? data : null;
  } catch (err) {
    return null;
  }
}

export function save(parking) {
  try {
    localStorage.setItem(KEY, JSON.stringify(parking));
    return true;
  } catch (err) {
    return false;
  }
}

export function clear() {
  try {
    localStorage.removeItem(KEY);
  } catch (err) {
    /* niente da fare: lo storage non è disponibile */
  }
}

/*
  Chiede al browser uno storage più stabile (utile soprattutto su iOS).
  Non è un problema se la richiesta viene rifiutata.
*/
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      await navigator.storage.persist();
    }
  } catch (err) {
    /* ignorato */
  }
}
