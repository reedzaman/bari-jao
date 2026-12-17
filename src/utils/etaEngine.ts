import {
  HOME_COORDINATES,
  ROUTE_CHECKPOINTS,
  RouteCheckpoint,
  SHORTCUT_CHECKPOINTS,
  ShortcutCheckpoint,
} from '@/config/routeData';

const DENSITY_SPEED_KMH: Record<string, number> = {
  'Extreme': 12,
  'High': 16,
  'Moderate': 24,
  'Low': 32,
  'Very Low': 48,
};

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface PositionAnalysis {
  closestIndex: number;
  currentCheckpoint: RouteCheckpoint;
  nextCheckpoint: RouteCheckpoint;
  distanceToClosestMeters: number;
  isAtCheckpoint: boolean;
  distanceToNextKm: number;
  currentSpeedKmh: number;
  estimatedMinutesToNext: number | null;
  isRickshaw: boolean;
  isFinalArrival: boolean;
  isStuckInJam: boolean;
  progressPercent: number;
  shortcut?: ShortcutCheckpoint;
}

export function analyzePosition(
  currentLat: number,
  currentLng: number,
  currentSpeedKmh: number = 0,
  checkpoints: RouteCheckpoint[] = ROUTE_CHECKPOINTS,
  forceJam: boolean = false
): PositionAnalysis {
  let closestIndex = 0;
  let minDistance = Infinity;

  for (let i = 0; i < checkpoints.length; i++) {
    const dist = getDistanceMeters(currentLat, currentLng, checkpoints[i].lat, checkpoints[i].lng);
    if (dist < minDistance) {
      minDistance = dist;
      closestIndex = i;
    }
  }

  const currentCheckpoint = checkpoints[closestIndex];
  const isAtCheckpoint = minDistance <= currentCheckpoint.radiusMeters;
  const isRickshaw = currentCheckpoint.mode === 'rickshaw' || currentCheckpoint.mode === 'arrival';
  const isFinalArrival = closestIndex === checkpoints.length - 1;

  // Check rickshaw shortcut geofences — only if NOT already at home or directly inside a
  // main-route arrival/rickshaw checkpoint (e.g. basha_theke_50m is ~171m from Jamtola).
  const distToHome = getDistanceMeters(currentLat, currentLng, HOME_COORDINATES.lat, HOME_COORDINATES.lng);
  const blockedByHomeOrLocalStop =
    distToHome <= 90 || (isAtCheckpoint && (currentCheckpoint.mode === 'arrival' || currentCheckpoint.mode === 'rickshaw'));

  if (!blockedByHomeOrLocalStop) {
    let matchedShortcut: ShortcutCheckpoint | undefined;
    let bestShortcutDist = Infinity;
    for (let i = 0; i < SHORTCUT_CHECKPOINTS.length; i++) {
      const sc = SHORTCUT_CHECKPOINTS[i];
      const d = getDistanceMeters(currentLat, currentLng, sc.lat, sc.lng);
      if (d <= sc.radiusMeters && d < bestShortcutDist) {
        bestShortcutDist = d;
        matchedShortcut = sc;
      }
    }

    if (matchedShortcut) {
      const shikkhokIdx = checkpoints.findIndex((c) => c.id === 'shikkhok_polli');
      const virtualCurrent: RouteCheckpoint = {
        id: matchedShortcut.id,
        name: matchedShortcut.name,
        banglaName: matchedShortcut.banglaName,
        lat: matchedShortcut.lat,
        lng: matchedShortcut.lng,
        radiusMeters: matchedShortcut.radiusMeters,
        mode: 'rickshaw',
        trafficDensity: 'Low',
        checkpointType: 'Passing by Checkpoint',
        stoppageMinutes: 0,
        distanceToNextKm: 0.4,
        audioId: matchedShortcut.audioId || matchedShortcut.announcementAudioId || '',
      };

      const nextShortcutCp = SHORTCUT_CHECKPOINTS.find((s) => s.id === matchedShortcut!.nextStopId);
      const nextMainCp = checkpoints.find((c) => c.id === matchedShortcut!.nextStopId);
      const virtualNext: RouteCheckpoint = nextMainCp || {
        id: matchedShortcut.nextStopId,
        name: nextShortcutCp?.name || matchedShortcut.nextStopBanglaName,
        banglaName: matchedShortcut.nextStopBanglaName,
        lat: nextShortcutCp?.lat ?? HOME_COORDINATES.lat,
        lng: nextShortcutCp?.lng ?? HOME_COORDINATES.lng,
        radiusMeters: nextShortcutCp?.radiusMeters ?? 100,
        mode: 'rickshaw',
        trafficDensity: 'Low',
        checkpointType: 'Passing by Checkpoint',
        stoppageMinutes: 0,
        distanceToNextKm: 0.3,
        audioId: nextShortcutCp?.audioId || '',
      };

      const distToNextKm = getDistanceMeters(currentLat, currentLng, virtualNext.lat, virtualNext.lng) / 1000;
      const anchorIdx = Math.max(0, Math.min(checkpoints.length - 1, Math.floor(matchedShortcut.equivalentRouteIndex)));
      const effectiveSpeed = forceJam ? 0 : Math.round(currentSpeedKmh);

      return {
        closestIndex: shikkhokIdx >= 0 ? shikkhokIdx - 1 : anchorIdx,
        currentCheckpoint: virtualCurrent,
        nextCheckpoint: virtualNext,
        distanceToClosestMeters: Math.round(bestShortcutDist),
        isAtCheckpoint: true,
        distanceToNextKm: Number(distToNextKm.toFixed(2)),
        currentSpeedKmh: effectiveSpeed,
        estimatedMinutesToNext: null,
        isRickshaw: true,
        isFinalArrival: false,
        isStuckInJam: forceJam,
        progressPercent: Math.round((matchedShortcut.equivalentRouteIndex / Math.max(1, checkpoints.length - 1)) * 100),
        shortcut: matchedShortcut,
      };
    }
  }

  let nextIndex = closestIndex + 1;
  if (nextIndex >= checkpoints.length) {
    nextIndex = checkpoints.length - 1;
  }
  const nextCheckpoint = checkpoints[nextIndex];

  const distanceToNextKm = getDistanceMeters(currentLat, currentLng, nextCheckpoint.lat, nextCheckpoint.lng) / 1000;

  let estimatedMinutesToNext: number | null = null;
  let isStuckInJam = forceJam || (currentSpeedKmh <= 0 && !isAtCheckpoint);

  if (!isRickshaw && closestIndex < checkpoints.length - 1) {
    const density = currentCheckpoint.trafficDensity || 'Low';
    const baseSpeed = DENSITY_SPEED_KMH[density] || 35;
    const stoppageTime = currentCheckpoint.stoppageMinutes || 0;

    const baseTravelMinutes = (distanceToNextKm / baseSpeed) * 60 + stoppageTime;

    if (isStuckInJam) {
      estimatedMinutesToNext = Math.round(baseTravelMinutes * 1.5);
    } else if (currentSpeedKmh >= 15) {
      const liveTravelMinutes = (distanceToNextKm / currentSpeedKmh) * 60 + stoppageTime;
      estimatedMinutesToNext = Math.round(0.4 * liveTravelMinutes + 0.6 * baseTravelMinutes);
    } else {
      estimatedMinutesToNext = Math.round(baseTravelMinutes);
    }

    if (estimatedMinutesToNext < 1) estimatedMinutesToNext = 1;
  }

  const effectiveSpeed = isStuckInJam ? 0 : Math.round(currentSpeedKmh);

  return {
    closestIndex,
    currentCheckpoint,
    nextCheckpoint,
    distanceToClosestMeters: Math.round(minDistance),
    isAtCheckpoint,
    distanceToNextKm: Number(distanceToNextKm.toFixed(2)),
    currentSpeedKmh: effectiveSpeed,
    estimatedMinutesToNext,
    isRickshaw,
    isFinalArrival,
    isStuckInJam,
    progressPercent: Math.round((closestIndex / (checkpoints.length - 1)) * 100),
  };
}
