// Adaptive ETA and Geo Calculations for Bari Jao (34 Checkpoints)
(function (global) {
  'use strict';

  const DENSITY_SPEED_KMH = {
    'Extreme': 12,
    'High': 16,
    'Moderate': 24,
    'Low': 32,
    'Very Low': 48,
  };

  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function getDistanceMeters(lat1, lon1, lat2, lon2) {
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

  function roundToAudioBucket(val, minBucket = 5, maxBucket = 60, step = 5) {
    if (val <= minBucket) return minBucket;
    if (val >= maxBucket) return maxBucket;
    return Math.round(val / step) * step;
  }

  function analyzePosition(currentLat, currentLng, currentSpeedKmh = 0, checkpoints = global.ROUTE_CHECKPOINTS, forceJam = false) {
    if (!checkpoints || checkpoints.length === 0) return null;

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

    let nextIndex = closestIndex + 1;
    if (nextIndex >= checkpoints.length) {
      nextIndex = checkpoints.length - 1;
    }
    const nextCheckpoint = checkpoints[nextIndex];

    const distanceToNextKm = (getDistanceMeters(currentLat, currentLng, nextCheckpoint.lat, nextCheckpoint.lng) / 1000);

    let estimatedMinutesToNext = null;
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
      audioRoundedMinutes: estimatedMinutesToNext ? roundToAudioBucket(estimatedMinutesToNext, 5, 60, 5) : null,
      audioRoundedSpeed: effectiveSpeed > 0 ? roundToAudioBucket(effectiveSpeed, 5, 80, 5) : 5,
      isStuckInJam,
      isRickshaw,
      isFinalArrival,
      progressPercent: Math.round((closestIndex / (checkpoints.length - 1)) * 100)
    };
  }

  global.EtaEngine = {
    getDistanceMeters,
    analyzePosition,
    roundToAudioBucket
  };
})(typeof window !== 'undefined' ? window : global);
