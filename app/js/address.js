/*
  Reverse geocoding con Nominatim (OpenStreetMap): da coordinate a indirizzo.
  Nessuna chiave API. La policy ammette al massimo 1 richiesta al secondo
  e nessun uso intensivo: qui se ne fa una per ogni posizione salvata.
  Restituisce una stringa breve oppure null (offline, errore, nessun risultato).
*/

const ENDPOINT = 'https://nominatim.openstreetmap.org/reverse';

export async function getAddress(lat, lng) {
  const url = `${ENDPOINT}?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=it`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;

    const data = await res.json();
    const a = data.address || {};

    const street = [a.road || a.pedestrian || a.footway || a.path, a.house_number]
      .filter(Boolean)
      .join(' ');
    const city = a.city || a.town || a.village || a.municipality;

    return [street, city].filter(Boolean).join(', ') || data.display_name || null;
  } catch (err) {
    return null;
  }
}
