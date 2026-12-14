// Adaptive ETA and Geo Calculations with Continuous Segment Projection (34 Checkpoints)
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

  const SPEED_AUDIO_BUCKETS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80];

  function roundToAudioBucket(val, minBucket = 5, maxBucket = 60, step = 5) {
    if (val <= minBucket) return minBucket;
    if (val >= maxBucket) return maxBucket;
    return Math.round(val / step) * step;
  }

  function roundToSpeedAudioBucket(val) {
    const v = Number(val) || 0;
    let best = SPEED_AUDIO_BUCKETS[0];
    let bestDiff = Math.abs(v - best);
    for (let i = 1; i < SPEED_AUDIO_BUCKETS.length; i++) {
      const diff = Math.abs(v - SPEED_AUDIO_BUCKETS[i]);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = SPEED_AUDIO_BUCKETS[i];
      }
    }
    return best;
  }

  /**
   * Project point P onto segment A->B in local flat approximation (valid at city/district scale)
   * Returns { t: clamped [0, 1], distMeters: perpendicular distance to segment }
   */
  function projectOntoSegment(pLat, pLng, aLat, aLng, bLat, bLng) {
    const cosLat = Math.cos(toRad((aLat + bLat) / 2));
    const ax = aLng * cosLat;
    const ay = aLat;
    const bx = bLng * cosLat;
    const by = bLat;
    const px = pLng * cosLat;
    const py = pLat;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;

    if (abLenSq === 0) {
      return { t: 0, distMeters: getDistanceMeters(pLat, pLng, aLat, aLng) };
    }

    let t = ((px - ax) * abx + (py - ay) * aby) / abLenSq;
    t = Math.max(0, Math.min(1, t));

    const projLat = aLat + t * (bLat - aLat);
    const projLng = aLng + t * (bLng - aLng);
    const distMeters = getDistanceMeters(pLat, pLng, projLat, projLng);

    return { t, distMeters };
  }

  function analyzePosition(currentLat, currentLng, currentSpeedKmh = 0, checkpoints = global.ROUTE_CHECKPOINTS, forceJam = false) {
    if (!checkpoints || checkpoints.length === 0) return null;

    // 1. Find closest node and best segment projection
    let closestIndex = 0;
    let minNodeDist = Infinity;

    for (let i = 0; i < checkpoints.length; i++) {
      const dist = getDistanceMeters(currentLat, currentLng, checkpoints[i].lat, checkpoints[i].lng);
      if (dist < minNodeDist) {
        minNodeDist = dist;
        closestIndex = i;
      }
    }

    let segmentIndex = Math.min(closestIndex, checkpoints.length - 2);
    let segmentProgress = 0;
    let bestSegDist = Infinity;

    // Check segments adjacent to closest node (and all segments just in case)
    for (let i = 0; i < checkpoints.length - 1; i++) {
      const proj = projectOntoSegment(
        currentLat,
        currentLng,
        checkpoints[i].lat,
        checkpoints[i].lng,
        checkpoints[i + 1].lat,
        checkpoints[i + 1].lng
      );
      if (proj.distMeters < bestSegDist) {
        bestSegDist = proj.distMeters;
        segmentIndex = i;
        segmentProgress = proj.t;
      }
    }

    // If directly at a checkpoint (within its radius), snap active checkpoint to it
    const closestCp = checkpoints[closestIndex];
    const isAtCheckpoint = minNodeDist <= closestCp.radiusMeters;

    let activeIndex = segmentIndex;
    if (isAtCheckpoint) {
      activeIndex = closestIndex;
      if (closestIndex < checkpoints.length - 1) {
        segmentIndex = closestIndex;
        segmentProgress = 0;
      } else {
        segmentIndex = checkpoints.length - 2;
        segmentProgress = 1;
      }
    }

    const currentCheckpoint = checkpoints[activeIndex];
    const isRickshaw = currentCheckpoint.mode === 'rickshaw' || currentCheckpoint.mode === 'arrival';
    const isGaital = currentCheckpoint.id === 'gaital_bus_stand';
    const isFinalArrival = activeIndex === checkpoints.length - 1;

    let nextIndex = activeIndex + 1;
    if (nextIndex >= checkpoints.length) {
      nextIndex = checkpoints.length - 1;
    }
    const nextCheckpoint = checkpoints[nextIndex];

    const distanceToNextKm = getDistanceMeters(currentLat, currentLng, nextCheckpoint.lat, nextCheckpoint.lng) / 1000;

    let estimatedMinutesToNext = null;
    const effectiveSpeed = forceJam ? 0 : Math.round(currentSpeedKmh);
    const isStuckInJam = forceJam || (effectiveSpeed <= 0 && !isAtCheckpoint);

    if (!isRickshaw && activeIndex < checkpoints.length - 1) {
      const density = currentCheckpoint.trafficDensity || 'Low';
      const baseSpeed = DENSITY_SPEED_KMH[density] || 35;
      const stoppageTime = currentCheckpoint.stoppageMinutes || 0;

      const baseTravelMinutes = (distanceToNextKm / baseSpeed) * 60 + stoppageTime;

      if (isStuckInJam) {
        estimatedMinutesToNext = Math.round(baseTravelMinutes * 1.5);
      } else if (effectiveSpeed >= 15) {
        const liveTravelMinutes = (distanceToNextKm / effectiveSpeed) * 60 + stoppageTime;
        estimatedMinutesToNext = Math.round(0.4 * liveTravelMinutes + 0.6 * baseTravelMinutes);
      } else {
        estimatedMinutesToNext = Math.round(baseTravelMinutes);
      }

      if (estimatedMinutesToNext < 1) estimatedMinutesToNext = 1;
    }

    const floatIndex = isFinalArrival ? checkpoints.length - 1 : segmentIndex + segmentProgress;
    const progressPercent = Math.round((floatIndex / (checkpoints.length - 1)) * 100);

    return {
      closestIndex: activeIndex,
      segmentIndex,
      segmentProgress,
      floatIndex,
      currentCheckpoint,
      nextCheckpoint,
      distanceToClosestMeters: Math.round(minNodeDist),
      isAtCheckpoint,
      distanceToNextKm: Number(distanceToNextKm.toFixed(2)),
      currentSpeedKmh: effectiveSpeed,
      estimatedMinutesToNext,
      audioRoundedMinutes: estimatedMinutesToNext ? roundToAudioBucket(estimatedMinutesToNext, 5, 60, 5) : null,
      audioRoundedSpeed: effectiveSpeed > 0 ? roundToSpeedAudioBucket(effectiveSpeed) : 5,
      isStuckInJam,
      isRickshaw,
      isGaital,
      isFinalArrival,
      progressPercent
    };
  }

  global.EtaEngine = {
    getDistanceMeters,
    analyzePosition,
    roundToAudioBucket
  };
})(typeof window !== 'undefined' ? window : global);
