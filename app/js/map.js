/* global L */

/*
  Mappa Leaflet + tile OpenStreetMap.
  Leaflet è caricato come script globale (vendor/leaflet/leaflet.js).
  Se in seguito lo includi nel bundle con webpack, sostituisci il global con:
  import L from 'leaflet';
*/

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const DEFAULT_VIEW = { center: [42.5, 12.5], zoom: 6 };

/*
  Il pin è definito come <symbol id="pin"> in index.html.
  Si usa un divIcon al posto dell'icona predefinita di Leaflet,
  che con i bundler spesso non trova le immagini.
*/
const carIcon = L.divIcon({
  className: 'pin pin--car',
  html: '<svg viewBox="0 0 44 52" width="44" height="52"><use href="#pin"/></svg>',
  iconSize: [44, 52],
  iconAnchor: [22, 50]
});

let map = null;
let marker = null;
let circle = null;

export function initMap(el) {
  map = L.map(el, { zoomControl: false })
    .setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);

  L.control.zoom({ position: 'topright' }).addTo(map);

  /*
    crossOrigin: true rende le richieste dei tile "cors" invece che "opaque":
    le risposte opache occuperebbero molto più spazio nella cache del browser.
  */
  L.tileLayer(TILE_URL, {
    maxZoom: 19,
    crossOrigin: true,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  /* Il pannello cambia altezza a ogni vista: la mappa deve adattarsi */
  new ResizeObserver(() => map.invalidateSize()).observe(el);

  return map;
}

export function clearOverlays() {
  if (marker) { marker.remove(); marker = null; }
  if (circle) { circle.remove(); circle = null; }
}

export function showMarker({ lat, lng }, { accuracy = null, fit = false, zoom = 17 } = {}) {
  map.invalidateSize();
  clearOverlays();

  const latlng = L.latLng(lat, lng);
  marker = L.marker(latlng, { icon: carIcon, interactive: false, keyboard: false }).addTo(map);

  if (accuracy) {
    circle = L.circle(latlng, { radius: accuracy, weight: 1, className: 'accuracy-circle' }).addTo(map);
  }

  if (fit && circle) {
    map.fitBounds(circle.getBounds(), { maxZoom: 18, padding: [32, 32], animate: false });
  } else {
    map.setView(latlng, zoom, { animate: false });
  }
}

export function centerOn(lat, lng, zoom) {
  map.invalidateSize();
  map.setView([lat, lng], zoom ?? map.getZoom(), { animate: false });
}

export function getCenter() {
  const { lat, lng } = map.getCenter();
  return { lat, lng };
}

export function getZoom() {
  return map.getZoom();
}

export function resetView() {
  map.setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom, { animate: false });
}

export function onMove(onStart, onEnd) {
  map.on('movestart', onStart);
  map.on('moveend', onEnd);
}
