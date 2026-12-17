import type { HistorySample } from '@/services/historyStore';

export type LatLng = [number, number];

export interface MapMatchResult {
  points: LatLng[];
  matched: boolean;
}

const OSRM_BASE = 'https://router.project-osrm.org';
const MAX_CHUNK_SIZE = 50;
const MIN_STEP_METERS = 75;
const MAX_ACCURACY_METERS = 75;
const MAX_PLAUSIBLE_MPS = 45; // ~162 km/h spike guard

const matchCache = new Map<string, MapMatchResult>();

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function polylineLengthMeters(pts: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += haversineMeters(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  }
  return total;
}

/** Bearing in degrees [0, 360) from A to B. */
function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Smallest angle difference [0, 180] between two bearings. */
function turnAngleDeg(b1: number, b2: number): number {
  const diff = Math.abs(b1 - b2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function cacheKeyFor(samples: HistorySample[]): string {
  if (!samples.length) return 'empty';
  const first = samples[0];
  const last = samples[samples.length - 1];
  return `v3:${samples.length}:${first.timestamp}:${last.timestamp}:${first.lat.toFixed(5)},${first.lng.toFixed(5)}:${last.lat.toFixed(5)},${last.lng.toFixed(5)}`;
}

/**
 * Denoise GPS fixes before map matching:
 * 1. Drop invalid coords & poor-accuracy fixes (>75m) except start/end.
 * 2. Drop GPS teleport spikes (>162 km/h).
 * 3. Spatially thin to >=75m spacing so traffic-jam GPS bounce cannot create scribbles.
 * 4. Remove sharp short-distance reversals (back-and-forth GPS bounce).
 */
function prepareSamples(samples: HistorySample[]): HistorySample[] {
  const finite = samples.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
  if (finite.length <= 2) return finite;

  // Filter low-accuracy points (keep first & last)
  const accurate: HistorySample[] = [finite[0]];
  for (let i = 1; i < finite.length - 1; i++) {
    const acc = finite[i].accuracy;
    if (typeof acc === 'number' && Number.isFinite(acc) && acc > MAX_ACCURACY_METERS) {
      continue;
    }
    accurate.push(finite[i]);
  }
  accurate.push(finite[finite.length - 1]);
  const base = accurate.length >= 2 ? accurate : finite;

  // Spatial thinning + teleport spike rejection
  const thinned: HistorySample[] = [base[0]];
  for (let i = 1; i < base.length - 1; i++) {
    const prev = thinned[thinned.length - 1];
    const curr = base[i];
    const dist = haversineMeters(prev.lat, prev.lng, curr.lat, curr.lng);
    if (dist < MIN_STEP_METERS) continue;

    const dtSec = (curr.timestamp - prev.timestamp) / 1000;
    if (dtSec > 0 && dist / dtSec > MAX_PLAUSIBLE_MPS && dist > 150) {
      continue;
    }
    thinned.push(curr);
  }
  const last = base[base.length - 1];
  const prevLast = thinned[thinned.length - 1];
  if (haversineMeters(prevLast.lat, prevLast.lng, last.lat, last.lng) > 10) {
    thinned.push(last);
  }

  // Remove sharp short-distance reversals (GPS bounce)
  if (thinned.length <= 2) return thinned;
  const cleaned: HistorySample[] = [thinned[0]];
  for (let i = 1; i < thinned.length - 1; i++) {
    const a = cleaned[cleaned.length - 1];
    const b = thinned[i];
    const c = thinned[i + 1];
    const dAB = haversineMeters(a.lat, a.lng, b.lat, b.lng);
    const dBC = haversineMeters(b.lat, b.lng, c.lat, c.lng);
    if (dAB < 250 && dBC < 250) {
      const turn = turnAngleDeg(bearingDeg(a.lat, a.lng, b.lat, b.lng), bearingDeg(b.lat, b.lng, c.lat, c.lng));
      if (turn > 135) {
        // Sudden reversal over a short distance = GPS bounce
        continue;
      }
    }
    cleaned.push(b);
  }
  cleaned.push(thinned[thinned.length - 1]);
  return cleaned;
}

function appendUnique(target: LatLng[], incoming: LatLng[]) {
  for (let i = 0; i < incoming.length; i++) {
    const pt = incoming[i];
    const prev = target[target.length - 1];
    if (prev && Math.abs(prev[0] - pt[0]) < 1e-6 && Math.abs(prev[1] - pt[1]) < 1e-6) {
      continue;
    }
    target.push(pt);
  }
}

/**
 * Remove tiny side-street U-turn spurs (scribbles) from a road-matched polyline:
 * if the path leaves point i, travels <220m, and returns within 25m of point i,
 * cut out the spur.
 */
function pruneMicroLoops(pts: LatLng[]): LatLng[] {
  if (pts.length < 4) return pts;
  const out: LatLng[] = [];
  let i = 0;
  while (i < pts.length) {
    out.push(pts[i]);
    let walked = 0;
    let jumpTo = -1;
    const maxLookahead = Math.min(pts.length - 1, i + 25);
    for (let j = i + 1; j <= maxLookahead; j++) {
      walked += haversineMeters(pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1]);
      if (walked > 220) break;
      if (j >= i + 2 && walked > 40) {
        const direct = haversineMeters(pts[i][0], pts[i][1], pts[j][0], pts[j][1]);
        if (direct < 25) {
          jumpTo = j;
        }
      }
    }
    if (jumpTo > i) {
      i = jumpTo;
    } else {
      i += 1;
    }
  }
  return out;
}

/** Compute OSRM `bearings` parameter (`angle,range;...`) from local travel direction. */
function buildBearingsParam(pts: LatLng[], rangeDeg = 60): string {
  return pts
    .map((_, i) => {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      if (prev[0] === next[0] && prev[1] === next[1]) return '';
      const b = Math.round(bearingDeg(prev[0], prev[1], next[0], next[1])) % 360;
      return `${b},${rangeDeg}`;
    })
    .join(';');
}

/** Route cleanly along roads between a list of waypoints (used to bridge gaps or fallback). */
async function routeViaOsrm(
  waypoints: LatLng[],
  signal?: AbortSignal,
  useBearings = true
): Promise<LatLng[] | null> {
  if (waypoints.length < 2) return waypoints;
  const coords = waypoints.map(([lat, lng]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(';');
  const params = ['overview=full', 'geometries=geojson', 'continue_straight=true'];
  if (useBearings) {
    params.push(`bearings=${buildBearingsParam(waypoints, 60)}`);
  }
  const url = `${OSRM_BASE}/route/v1/driving/${coords}?${params.join('&')}`;
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) {
      if (useBearings) return routeViaOsrm(waypoints, signal, false);
      return null;
    }
    const data = (await res.json()) as {
      code?: string;
      routes?: { geometry?: { coordinates?: [number, number][] } }[];
    };
    if (data.code !== 'Ok' && useBearings) {
      return routeViaOsrm(waypoints, signal, false);
    }
    const line = data.code === 'Ok' ? data.routes?.[0]?.geometry?.coordinates : null;
    if (!Array.isArray(line) || line.length < 2) return null;
    return line.map(([lng, lat]) => [Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6]);
  } catch (err) {
    if (signal?.aborted) throw err;
    return null;
  }
}

/** Sparsely sample a chunk (>=300m apart, max 25 points) for clean fallback routing. */
function sparseWaypoints(chunk: HistorySample[]): LatLng[] {
  const pts: LatLng[] = [[chunk[0].lat, chunk[0].lng]];
  for (let i = 1; i < chunk.length - 1; i++) {
    const prev = pts[pts.length - 1];
    if (haversineMeters(prev[0], prev[1], chunk[i].lat, chunk[i].lng) >= 300) {
      pts.push([chunk[i].lat, chunk[i].lng]);
    }
  }
  const last = chunk[chunk.length - 1];
  const prev = pts[pts.length - 1];
  if (haversineMeters(prev[0], prev[1], last.lat, last.lng) > 20) {
    pts.push([last.lat, last.lng]);
  }
  if (pts.length > 25) {
    const step = Math.ceil((pts.length - 2) / 23);
    const reduced: LatLng[] = [pts[0]];
    for (let i = step; i < pts.length - 1; i += step) reduced.push(pts[i]);
    reduced.push(pts[pts.length - 1]);
    return reduced;
  }
  return pts;
}

async function matchChunk(chunk: HistorySample[], signal?: AbortSignal): Promise<LatLng[] | null> {
  if (chunk.length < 2) {
    return chunk.map((s) => [s.lat, s.lng]);
  }

  const rawPts: LatLng[] = chunk.map((s) => [s.lat, s.lng]);
  const coords = chunk.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
  // Public OSRM /match rejects radiuses > ~35-40m with TooBig; keep within 25-35m.
  const radiuses = chunk
    .map((s) => {
      const acc = typeof s.accuracy === 'number' && Number.isFinite(s.accuracy) ? s.accuracy : 30;
      return Math.max(25, Math.min(35, Math.round(acc)));
    })
    .join(';');
  const bearings = buildBearingsParam(rawPts, 65);

  // Omit `timestamps` so traffic jams/stoppages don't split the match.
  // Include `bearings` so divided highways stay on the correct carriageway.
  const url = `${OSRM_BASE}/match/v1/driving/${coords}?overview=full&geometries=geojson&gaps=split&tidy=true&radiuses=${radiuses}&bearings=${bearings}`;

  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    code?: string;
    matchings?: { distance?: number; geometry?: { coordinates?: [number, number][] } }[];
  };
  if (data.code !== 'Ok' || !Array.isArray(data.matchings) || data.matchings.length === 0) {
    return null;
  }

  const segments: LatLng[][] = [];
  for (const matching of data.matchings) {
    const line = matching.geometry?.coordinates;
    if (!Array.isArray(line) || line.length < 2) continue;
    const latLngs: LatLng[] = line.map(([lng, lat]) => [
      Math.round(lat * 1e6) / 1e6,
      Math.round(lng * 1e6) / 1e6,
    ]);
    segments.push(pruneMicroLoops(latLngs));
  }

  if (!segments.length) return null;

  // Stitch matched segments, bridging any gaps > 50m along actual roads via /route
  const combined: LatLng[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (combined.length > 0) {
      const prevEnd = combined[combined.length - 1];
      const nextStart = seg[0];
      const gap = haversineMeters(prevEnd[0], prevEnd[1], nextStart[0], nextStart[1]);
      if (gap > 50) {
        const bridge = await routeViaOsrm([prevEnd, nextStart], signal, false);
        if (bridge && bridge.length >= 2) {
          appendUnique(combined, bridge);
        }
      }
    }
    appendUnique(combined, seg);
  }

  // Sanity check: if matched road length is much longer than raw GPS length (U-turn/detour loop),
  // prefer a clean sparse /route instead.
  const rawLen = polylineLengthMeters(rawPts);
  const matchedLen = polylineLengthMeters(combined);
  if (rawLen > 200 && matchedLen > rawLen * 1.55 && matchedLen - rawLen > 350) {
    const routed = await routeViaOsrm(sparseWaypoints(chunk), signal, true);
    if (routed && routed.length >= 2) {
      const pruned = pruneMicroLoops(routed);
      if (polylineLengthMeters(pruned) < matchedLen) {
        return pruned;
      }
    }
  }

  return combined.length >= 2 ? combined : null;
}

export function getCachedMatchedRoute(samples: HistorySample[]): MapMatchResult | null {
  return matchCache.get(cacheKeyFor(samples)) ?? null;
}

/**
 * Snap GPS trip samples to the road network using denoised OSRM Map Matching
 * with road-routed gap bridging and micro-loop pruning.
 */
export async function matchRouteToRoads(
  samples: HistorySample[],
  signal?: AbortSignal
): Promise<MapMatchResult> {
  const key = cacheKeyFor(samples);
  const cached = matchCache.get(key);
  if (cached) return cached;

  const prepared = prepareSamples(samples);
  if (prepared.length < 2) {
    return {
      points: prepared.map((s) => [s.lat, s.lng]),
      matched: false,
    };
  }

  const stitched: LatLng[] = [];
  let matchedChunks = 0;

  const step = MAX_CHUNK_SIZE - 1;
  for (let start = 0; start < prepared.length; start += step) {
    if (signal?.aborted) {
      throw new Error('aborted');
    }
    const end = Math.min(prepared.length, start + MAX_CHUNK_SIZE);
    const chunk = prepared.slice(start, end);
    if (chunk.length < 2 && start > 0) break;

    let snapped: LatLng[] | null = null;
    try {
      snapped = await matchChunk(chunk, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      snapped = null;
    }

    // If /match failed for this chunk, fall back to clean sparse /route along roads
    if (!snapped || snapped.length < 2) {
      try {
        const routed = await routeViaOsrm(sparseWaypoints(chunk), signal);
        if (routed && routed.length >= 2) {
          snapped = pruneMicroLoops(routed);
        }
      } catch (err) {
        if (signal?.aborted) throw err;
      }
    }

    const seg = snapped && snapped.length >= 2 ? snapped : chunk.map((s) => [s.lat, s.lng] as LatLng);
    if (snapped && snapped.length >= 2) {
      matchedChunks += 1;
    }

    // Bridge any gap between consecutive chunks along actual roads
    if (stitched.length > 0 && seg.length > 0) {
      const prevEnd = stitched[stitched.length - 1];
      const nextStart = seg[0];
      const gap = haversineMeters(prevEnd[0], prevEnd[1], nextStart[0], nextStart[1]);
      if (gap > 50) {
        const bridge = await routeViaOsrm([prevEnd, nextStart], signal, false);
        if (bridge && bridge.length >= 2) {
          appendUnique(stitched, bridge);
        }
      }
    }

    appendUnique(stitched, seg);

    if (end >= prepared.length) break;
  }

  const finalPoints = pruneMicroLoops(stitched);
  const result: MapMatchResult = {
    points: finalPoints,
    matched: matchedChunks > 0,
  };

  if (result.matched) {
    matchCache.set(key, result);
  }
  return result;
}
