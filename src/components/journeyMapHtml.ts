import type { HistorySample } from '@/services/historyStore';

type GeoFeature = {
  properties?: Record<string, unknown> | null;
  geometry: unknown;
};

type GeoCollection = {
  type?: string;
  features?: GeoFeature[];
};

type RawGeo = GeoCollection & { default?: GeoCollection };

type LatLng = [number, number];
type BBox = [number, number, number, number]; // minLng, minLat, maxLng, maxLat

type FeatureEntry = {
  feature: { type: 'Feature'; properties: { name: string }; geometry: unknown };
  bbox: BBox;
};

let featureEntries: FeatureEntry[] | null = null;

function loadGeo(): GeoCollection {
  // Metro bundles JSON via require; defer so app startup does not parse 4.6 MB.
  const raw = require('../../assets/maps/map.geo.json') as RawGeo;
  return (raw && raw.default ? raw.default : raw) as GeoCollection;
}

function featureName(feature: GeoFeature): string {
  const props = feature.properties || {};
  const name = props.name_en ?? props.name;
  return typeof name === 'string' ? name : '';
}

function expandBBox(
  acc: { minLng: number; minLat: number; maxLng: number; maxLat: number },
  coords: unknown
): void {
  if (!Array.isArray(coords)) return;
  if (coords.length >= 2 && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    const lng = coords[0];
    const lat = coords[1];
    if (Number.isFinite(lng) && Number.isFinite(lat)) {
      if (lng < acc.minLng) acc.minLng = lng;
      if (lng > acc.maxLng) acc.maxLng = lng;
      if (lat < acc.minLat) acc.minLat = lat;
      if (lat > acc.maxLat) acc.maxLat = lat;
    }
    return;
  }
  for (let i = 0; i < coords.length; i++) expandBBox(acc, coords[i]);
}

function geometryBBox(geometry: unknown): BBox | null {
  const g = geometry as { coordinates?: unknown } | null;
  if (!g || g.coordinates === undefined) return null;
  const acc = { minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity };
  expandBBox(acc, g.coordinates);
  if (
    !Number.isFinite(acc.minLng) || !Number.isFinite(acc.minLat) ||
    !Number.isFinite(acc.maxLng) || !Number.isFinite(acc.maxLat)
  ) {
    return null;
  }
  return [acc.minLng, acc.minLat, acc.maxLng, acc.maxLat];
}

/** Parse + trim the bundled GeoJSON once; keep per-feature bounds for filtering. */
function getFeatureEntries(): FeatureEntry[] {
  if (featureEntries !== null) return featureEntries;
  const geo = loadGeo();
  const entries: FeatureEntry[] = [];
  for (const feature of geo.features || []) {
    const bbox = geometryBBox(feature.geometry);
    if (!bbox) continue;
    entries.push({
      feature: {
        type: 'Feature',
        properties: { name: featureName(feature) },
        geometry: feature.geometry,
      },
      bbox,
    });
  }
  featureEntries = entries;
  return entries;
}

function intersects(a: BBox, b: BBox): boolean {
  return !(a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]);
}

function tripBBox(points: LatLng[], marginDeg: number): BBox | null {
  if (!points.length) return null;
  let minLat = Infinity;
  let minLng = Infinity;
  let maxLat = -Infinity;
  let maxLng = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const lat = points[i][0];
    const lng = points[i][1];
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  return [minLng - marginDeg, minLat - marginDeg, maxLng + marginDeg, maxLat + marginDeg];
}

/** Only ship boundary features near the trip; the full file is world-scale and slow. */
function geoJsonForPoints(points: LatLng[]): string {
  const entries = getFeatureEntries();
  const bounds = tripBBox(points, 3);
  const selected = bounds ? entries.filter((entry) => intersects(entry.bbox, bounds)) : entries;
  return safeJson({
    type: 'FeatureCollection',
    features: selected.map((entry) => entry.feature),
  });
}

function safeJson(value: unknown): string {
  const json = JSON.stringify(value);
  if (json === undefined) return 'null';
  return json
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function hhmm(ms: number): string {
  const d = new Date(ms);
  const h = `0${d.getHours()}`.slice(-2);
  const m = `0${d.getMinutes()}`.slice(-2);
  return `${h}:${m}`;
}

function buildPoints(samples: HistorySample[]): LatLng[] {
  const points: LatLng[] = [];
  let lastLat = NaN;
  let lastLng = NaN;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    const lat = Math.round(s.lat * 1e6) / 1e6;
    const lng = Math.round(s.lng * 1e6) / 1e6;
    if (lat === lastLat && lng === lastLng) continue;
    points.push([lat, lng]);
    lastLat = lat;
    lastLng = lng;
  }

  const MAX_POINTS = 4000;
  if (points.length > MAX_POINTS) {
    const step = Math.ceil(points.length / MAX_POINTS);
    const reduced: LatLng[] = [];
    for (let i = 0; i < points.length; i += step) reduced.push(points[i]);
    const last = points[points.length - 1];
    const prev = reduced[reduced.length - 1];
    if (!prev || prev[0] !== last[0] || prev[1] !== last[1]) reduced.push(last);
    return reduced;
  }

  return points;
}

/** Build the self-contained Leaflet document rendered inside a WebView/iframe. */
export function buildJourneyMapHtml(samples: HistorySample[]): string {
  const points = buildPoints(samples);
  const geo = geoJsonForPoints(points);
  const trip = safeJson(points);
  const initialView = points.length ? points[0] : [23.8, 90.4];
  const first = samples.length ? samples[0] : null;
  const last = samples.length ? samples[samples.length - 1] : null;
  const startLabel = first && Number.isFinite(first.timestamp) ? `শুরু · ${hhmm(first.timestamp)}` : 'শুরু';
  const endLabel = last && Number.isFinite(last.timestamp) ? `শেষ · ${hhmm(last.timestamp)}` : 'শেষ';
  const labels = safeJson({ start: startLabel, end: endLabel });

  return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>যাত্রার ম্যাপ</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
  html,body,#map{height:100%;margin:0;padding:0;background:#0b1216}
  body{font-family:system-ui,-apple-system,"Noto Sans Bengali",Arial,sans-serif;color:#F2ECE1}
  .leaflet-container{background:#0b1216;font-family:inherit}
  .leaflet-control-attribution{background:rgba(9,13,16,.72)!important;color:#8ea0aa!important;font-size:10px}
  .leaflet-control-attribution a{color:#B4BFC4!important}
  .tile-dark{filter:brightness(.62) invert(1) hue-rotate(180deg) contrast(.85) saturate(.65)}
  .leaflet-control-layers{background:#111A20;color:#F2ECE1;border:1px solid #22323B;border-radius:8px}
  .leaflet-control-layers label{color:#F2ECE1;font-size:12px}
  .leaflet-bar a{background:#111A20;color:#F2ECE1;border-bottom-color:#22323B}
  .leaflet-bar a:hover{background:#16222A}
  #legend{position:absolute;left:10px;bottom:10px;z-index:800;background:rgba(9,13,16,.76);border:1px solid #22323B;border-radius:8px;padding:7px 10px;font-size:11px;line-height:1.55}
  #legend .row{display:flex;align-items:center;gap:6px;white-space:nowrap}
  #legend .dot{width:8px;height:8px;border-radius:4px;display:inline-block}
  #loading{position:absolute;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;z-index:900;background:#0b1216;color:#B4BFC4;font-size:13px}
</style>
</head>
<body>
<div id="map"></div>
<div id="loading">ম্যাপ লোড হচ্ছে…</div>
<div id="legend">
  <div class="row"><span class="dot" style="background:#5BC89A"></span>শুরু</div>
  <div class="row"><span class="dot" style="background:#F2A93B"></span>রুট</div>
  <div class="row"><span class="dot" style="background:#E5603E"></span>শেষ</div>
</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function () {
  var GEO = ${geo};
  var TRIP = ${trip};
  var LABELS = ${labels};
  var INITIAL = ${safeJson(initialView)};
  var loading = document.getElementById('loading');

  if (typeof L === 'undefined') {
    if (loading) loading.textContent = 'ম্যাপ লোড করা যায়নি';
    return;
  }

  // A view must exist before vector layers are added, otherwise the renderer
  // has no bounds and polygon clipping throws.
  var map = L.map('map', {
    zoomControl: true,
    attributionControl: true,
    preferCanvas: true
  }).setView(INITIAL, 8);

  var tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: 'tile-dark',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  });

  var boundaries = L.geoJSON(GEO, {
    interactive: false,
    style: function () {
      return {
        color: '#4FB6C4',
        weight: 1.2,
        opacity: 0.55,
        fillColor: '#4FB6C4',
        fillOpacity: 0.07
      };
    }
  });

  tiles.addTo(map);
  boundaries.addTo(map);
  L.control.layers({ 'মানচিত্র': tiles }, { 'সীমানা': boundaries }, { collapsed: true, position: 'topright' }).addTo(map);

  if (TRIP && TRIP.length) {
    var line = L.polyline(TRIP, {
      color: '#F2A93B',
      weight: 4,
      opacity: 0.95,
      lineJoin: 'round',
      lineCap: 'round'
    }).addTo(map);

    var start = TRIP[0];
    var end = TRIP[TRIP.length - 1];

    L.circleMarker(start, {
      radius: 7, color: '#5BC89A', weight: 2, fillColor: '#5BC89A', fillOpacity: 1
    }).bindPopup('<b>' + LABELS.start + '</b>').addTo(map);

    L.circleMarker(end, {
      radius: 7, color: '#E5603E', weight: 2, fillColor: '#E5603E', fillOpacity: 1
    }).bindPopup('<b>' + LABELS.end + '</b>').addTo(map);

    if (TRIP.length > 1) {
      map.fitBounds(line.getBounds(), { padding: [28, 28], maxZoom: 16 });
    } else {
      map.setView(start, 15);
    }
  } else if (boundaries.getLayers().length) {
    map.fitBounds(boundaries.getBounds(), { padding: [12, 12] });
  }

  if (loading && loading.parentNode) loading.parentNode.removeChild(loading);
  setTimeout(function () { map.invalidateSize(); }, 150);
  window.addEventListener('resize', function () { map.invalidateSize(); });
})();
</script>
</body>
</html>`;
}
