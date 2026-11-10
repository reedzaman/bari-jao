// Adaptive ETA and Geo Calculations for Bari Jao
(function (global) {
  'use strict';

  // Average cruising speeds based on traffic density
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

  // Haversine formula for distance between 2 GPS coordinates in meters
  function getDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Earth radius in meters
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  // Round numbers to nearest available audio clip value (5, 10, 15, ..., 80)
  function roundToAudioBucket(val, minBucket = 5, maxBucket = 80, step = 5) {
    if (val <= minBucket) return minBucket;
    if (val >= maxBucket) return maxBucket;
    return Math.round(val / step) * step;
  }

  /**
   * Determine the current active checkpoint and journey progress.
   */
  function analyzePosition(currentLat, currentLng, currentSpeedKmh = 0, checkpoints = global.ROUTE_CHECKPOINTS) {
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
    const isRickshaw = closestIndex >= 28; // Gaital Bus Stand or beyond
    const isFinalArrival = closestIndex === checkpoints.length - 1 && minDistance <= currentCheckpoint.radiusMeters;

    // Next checkpoint determination
    let nextIndex = closestIndex + 1;
    if (nextIndex >= checkpoints.length) {
      nextIndex = checkpoints.length - 1;
    }
    const nextCheckpoint = checkpoints[nextIndex];

    // Distance to next checkpoint in KM
    const distanceToNextKm = (getDistanceMeters(currentLat, currentLng, nextCheckpoint.lat, nextCheckpoint.lng) / 1000);

    let estimatedMinutesToNext = null;
    let targetClockHour = null;
    let targetClockMinute = null;
    let isStuckInJam = false;

    // Time estimation is ONLY needed for the bus portion (before Gaital)
    if (!isRickshaw && closestIndex < checkpoints.length - 1) {
      const density = currentCheckpoint.trafficDensity || 'Low';
      const baseSpeed = DENSITY_SPEED_KMH[density] || 35;
      const stoppageTime = currentCheckpoint.stoppageMinutes || 0;

      // Check if stopped in a jam (moving < 5 km/h while not at a scheduled stoppage)
      if (currentSpeedKmh < 5 && !isAtCheckpoint) {
        isStuckInJam = true;
      }

      // Calculate baseline travel minutes
      const baseTravelMinutes = (distanceToNextKm / baseSpeed) * 60 + stoppageTime;

      if (currentSpeedKmh >= 15) {
        const liveTravelMinutes = (distanceToNextKm / currentSpeedKmh) * 60 + stoppageTime;
        estimatedMinutesToNext = Math.round(0.4 * liveTravelMinutes + 0.6 * baseTravelMinutes);
      } else if (isStuckInJam) {
        estimatedMinutesToNext = Math.round(baseTravelMinutes * 1.4); // Add 40% jam delay
      } else {
        estimatedMinutesToNext = Math.round(baseTravelMinutes);
      }

      if (estimatedMinutesToNext < 1) estimatedMinutesToNext = 1;

      // Calculate Target Clock Time
      const now = new Date();
      const targetTime = new Date(now.getTime() + estimatedMinutesToNext * 60 * 1000);
      let hours = targetTime.getHours();
      let minutes = targetTime.getMinutes();

      // Convert 24h to 12h
      if (hours > 12) hours -= 12;
      if (hours === 0) hours = 12;

      // Round clock minutes to nearest 5 for natural Bangla speech
      const roundedMinutes = Math.round(minutes / 5) * 5;
      targetClockHour = hours;
      targetClockMinute = roundedMinutes >= 60 ? 55 : (roundedMinutes === 0 ? 5 : roundedMinutes);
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
      audioRoundedMinutes: estimatedMinutesToNext ? roundToAudioBucket(estimatedMinutesToNext, 5, 60, 5) : null,
      audioRoundedSpeed: currentSpeedKmh > 0 ? roundToAudioBucket(currentSpeedKmh, 10, 80, 5) : 10,
      targetClockHour,
      targetClockMinute,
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

