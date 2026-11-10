import { ROUTE_CHECKPOINTS, RouteCheckpoint } from '@/config/routeData';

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
}

export function analyzePosition(
  currentLat: number,
  currentLng: number,
  currentSpeedKmh: number = 0,
  checkpoints: RouteCheckpoint[] = ROUTE_CHECKPOINTS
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
  const isRickshaw = closestIndex >= 28; // Gaital Bus Stand or beyond
  const isFinalArrival = closestIndex === checkpoints.length - 1 && minDistance <= currentCheckpoint.radiusMeters;

  let nextIndex = closestIndex + 1;
  if (nextIndex >= checkpoints.length) {
    nextIndex = checkpoints.length - 1;
  }
  const nextCheckpoint = checkpoints[nextIndex];

  const distanceToNextKm = getDistanceMeters(currentLat, currentLng, nextCheckpoint.lat, nextCheckpoint.lng) / 1000;

  let estimatedMinutesToNext: number | null = null;
  let isStuckInJam = false;

  if (!isRickshaw && closestIndex < checkpoints.length - 1) {
    const density = currentCheckpoint.trafficDensity || 'Low';
    const baseSpeed = DENSITY_SPEED_KMH[density] || 35;
    const stoppageTime = currentCheckpoint.stoppageMinutes || 0;

    if (currentSpeedKmh < 5 && !isAtCheckpoint) {
      isStuckInJam = true;
    }

    const baseTravelMinutes = (distanceToNextKm / baseSpeed) * 60 + stoppageTime;

    if (currentSpeedKmh >= 15) {
      const liveTravelMinutes = (distanceToNextKm / currentSpeedKmh) * 60 + stoppageTime;
      estimatedMinutesToNext = Math.round(0.4 * liveTravelMinutes + 0.6 * baseTravelMinutes);
    } else if (isStuckInJam) {
      estimatedMinutesToNext = Math.round(baseTravelMinutes * 1.4);
    } else {
      estimatedMinutesToNext = Math.round(baseTravelMinutes);
    }

    if (estimatedMinutesToNext < 1) estimatedMinutesToNext = 1;
  }

  return {
    closestIndex,
    currentCheckpoint,
    nextCheckpoint,
    distanceToClosestMeters: Math.round(minDistance),
    isAtCheckpoint,
    distanceToNextKm: Number(distanceToNextKm.toFixed(2)),
    currentSpeedKmh: Math.round(currentSpeedKmh),
    estimatedMinutesToNext,
    isRickshaw,
    isFinalArrival,
    isStuckInJam,
    progressPercent: Math.round((closestIndex / (checkpoints.length - 1)) * 100),
  };
}

