// Minimalist Controller for Bari Jao (Exact Centered Bus + Continuous Speed-Driven Track)
(function () {
  'use strict';

  const audioPlayer = new BariAudioPlayer();
  const NODE_WIDTH = 28;
  const ROAD_WIDTH = 200;
  const SEGMENT_STRIDE = NODE_WIDTH + ROAD_WIDTH; // 228px per checkpoint-to-checkpoint
  const NODE_HALF = NODE_WIDTH / 2; // 14px

  const DENSITY_DEFAULT_SPEED = {
    'Extreme': 12,
    'High': 18,
    'Moderate': 26,
    'Low': 35,
    'Very Low': 50,
  };

  let simFloatPos = 0.0; // Continuous float index [0.0 ... 33.0]
  let lastCheckpointIdx = 0;
  let lastAnnouncedIndex = -1;
  let autoAnnounceTimer = null;
  let lastState = null;

  let isAutoDriving = true; // Continuous movement enabled by default in demo mode
  let isJamSimulated = false;
  let isLiveMode = false;
  const SIM_TIME_SCALE = 50; // 50x time speed in simulation mode so progress is clearly visible

  // DOM Elements
  const unlockOverlay = document.getElementById('unlockOverlay');
  const btnUnlockAudio = document.getElementById('btnUnlockAudio');
  const currentLocationText = document.getElementById('currentLocationText');
  const speedBadge = document.getElementById('speedBadge');
  const speedIcon = document.getElementById('speedIcon');
  const speedValue = document.getElementById('speedValue');
  const nextBadge = document.getElementById('nextBadge');
  const nextStopText = document.getElementById('nextStopText');
  const etaText = document.getElementById('etaText');
  const busImage = document.getElementById('busImage');
  const movingTrackStrip = document.getElementById('movingTrackStrip');
  const progressPercentageText = document.getElementById('progressPercentageText');
  const progressTrackFill = document.getElementById('progressTrackFill');
  const distCoveredText = document.getElementById('distCoveredText');
  const distRemainingText = document.getElementById('distRemainingText');
  const btnSpeakNow = document.getElementById('btnSpeakNow');
  const speakBtnText = document.getElementById('speakBtnText');
  const btnAutoDrive = document.getElementById('btnAutoDrive');
  const autoIcon = document.getElementById('autoIcon');
  const autoText = document.getElementById('autoText');
  const btnPrevSim = document.getElementById('btnPrevSim');
  const btnNextSim = document.getElementById('btnNextSim');
  const btnToggleJam = document.getElementById('btnToggleJam');
  const jamIcon = document.getElementById('jamIcon');
  const jamText = document.getElementById('jamText');
  const simCounter = document.getElementById('simCounter');
  const btnResetTrip = document.getElementById('btnResetTrip');

  function init() {
    renderMovingTrack();
    setupEventListeners();
    checkFirebaseConfig();
    refreshUIAtPosition(0.0, true);
    requestAnimationFrame(animationLoop);
  }

  function renderMovingTrack() {
    movingTrackStrip.innerHTML = '';
    const checkpoints = window.ROUTE_CHECKPOINTS || [];

    checkpoints.forEach((cp, idx) => {
      const seg = document.createElement('div');
      seg.className = 'track-segment';

      const node = document.createElement('div');
      node.className = `checkpoint-node ${cp.mode === 'transit_switch' ? 'transfer' : ''} ${cp.mode === 'arrival' ? 'destination' : ''}`;
      node.id = `cp-node-${idx}`;
      node.onclick = () => {
        simFloatPos = idx;
        refreshUIAtPosition(simFloatPos, true);
      };

      const pin = document.createElement('div');
      pin.className = 'node-pin';

      const label = document.createElement('div');
      label.className = 'node-label-name';
      label.textContent = cp.banglaName;

      node.appendChild(pin);
      node.appendChild(label);
      seg.appendChild(node);

      if (idx < checkpoints.length - 1) {
        const road = document.createElement('div');
        road.className = 'road-line';
        const fill = document.createElement('div');
        fill.className = 'road-line-fill';
        fill.id = `road-fill-${idx}`;
        road.appendChild(fill);
        seg.appendChild(road);
      }

      movingTrackStrip.appendChild(seg);
    });
  }

  function getSpeedForIndex(idx) {
    if (isJamSimulated) return 0;
    const checkpoints = window.ROUTE_CHECKPOINTS || [];
    const cp = checkpoints[idx];
    if (!cp) return 30;
    if (cp.mode === 'arrival') return 0;
    if (cp.mode === 'rickshaw') return 12;
    return DENSITY_DEFAULT_SPEED[cp.trafficDensity] || 35;
  }

  // Exact dead-center alignment: left: 50% + translateX(-centerOffsetPx)
  function alignTrackToCenter(floatIdx) {
    const centerOffsetPx = floatIdx * SEGMENT_STRIDE + NODE_HALF;
    movingTrackStrip.style.transform = `translateX(-${centerOffsetPx}px)`;
  }

  function refreshUIAtPosition(floatIdx, checkpointChanged = false) {
    const checkpoints = window.ROUTE_CHECKPOINTS || [];
    const maxIdx = checkpoints.length - 1;
    const clampedFloat = Math.max(0, Math.min(maxIdx, floatIdx));
    const idx = Math.floor(clampedFloat);
    const frac = clampedFloat - idx;

    const cp = checkpoints[idx];
    const nextIdx = Math.min(idx + 1, maxIdx);
    const nextCp = checkpoints[nextIdx];

    // Interpolate current GPS coordinates along current segment for EtaEngine
    const interpLat = cp.lat + (nextCp.lat - cp.lat) * frac;
    const interpLng = cp.lng + (nextCp.lng - cp.lng) * frac;
    const currentSpeed = getSpeedForIndex(idx);

    const state = window.EtaEngine.analyzePosition(interpLat, interpLng, currentSpeed, checkpoints, isJamSimulated);
    // Keep exact simulation float pos
    state.closestIndex = idx;
    state.currentCheckpoint = cp;
    state.nextCheckpoint = nextCp;
    state.isGaital = cp.id === 'gaital_bus_stand';
    state.isRickshaw = cp.mode === 'rickshaw' || cp.mode === 'arrival';
    state.isFinalArrival = idx === maxIdx;
    lastState = state;

    // 1. Align moving track smoothly beneath centered bus
    alignTrackToCenter(clampedFloat);

    // 2. Bus Bumping Animation vs Still
    if (state.currentSpeedKmh > 0 && !state.isStuckInJam && !state.isFinalArrival) {
      busImage.className = 'bus-image bus-moving';
    } else {
      busImage.className = 'bus-image bus-stationary';
    }

    // 3. Update road fills and milestone pins
    for (let i = 0; i < checkpoints.length; i++) {
      const nodeEl = document.getElementById(`cp-node-${i}`);
      const fillEl = document.getElementById(`road-fill-${i}`);

      if (nodeEl) {
        nodeEl.classList.remove('passed', 'current');
        if (i < idx) {
          nodeEl.classList.add('passed');
        } else if (i === idx) {
          nodeEl.classList.add('current');
        }
      }

      if (fillEl) {
        if (i < idx) {
          fillEl.style.width = '100%';
        } else if (i === idx) {
          fillEl.style.width = `${frac * 100}%`;
        } else {
          fillEl.style.width = '0%';
        }
      }
    }

    // 4. Overall distance & progress bar
    let coveredKm = 0;
    for (let i = 0; i < idx; i++) {
      coveredKm += checkpoints[i].distanceToNextKm;
    }
    coveredKm += (cp.distanceToNextKm || 0) * frac;

    let totalKm = 0;
    checkpoints.forEach(c => totalKm += c.distanceToNextKm);
    const remKm = Math.max(0, totalKm - coveredKm);
    const pct = Math.min(100, Math.round((clampedFloat / maxIdx) * 100));

    progressPercentageText.textContent = `${pct}% সম্পন্ন`;
    progressTrackFill.style.width = `${pct}%`;
    distCoveredText.textContent = `${coveredKm.toFixed(1)} কিমি সম্পন্ন`;
    distRemainingText.textContent = `${remKm.toFixed(1)} কিমি বাকি`;
    simCounter.textContent = `${idx + 1} / ${checkpoints.length}`;

    // 5. Update Hero Text when checkpoint changes or Jam state changes
    currentLocationText.textContent = cp.banglaName;

    if (state.isFinalArrival) {
      speedBadge.className = 'status-badge badge-speed';
      speedIcon.textContent = '🏠';
      speedValue.textContent = 'গন্তব্যে পৌঁছেছেন';
      nextBadge.innerHTML = '<span>🏠 গন্তব্য: </span><strong style="margin-left: 4px;">নিজ বাসা (৫০ মিটার)</strong> • <span>গেট খোলার প্রস্তুতি নিন</span>';
    } else if (state.isStuckInJam) {
      speedBadge.className = 'status-badge badge-speed jammed';
      speedIcon.textContent = '🛑';
      speedValue.textContent = 'বাসটি এখন জ্যামে আটকে আছে';
      updateNextBadge(nextCp.banglaName, `${cp.distanceToNextKm} কিমি বাকি`, true);
    } else if (state.isRickshaw) {
      speedBadge.className = 'status-badge badge-speed';
      speedIcon.textContent = '🛺';
      speedValue.textContent = 'রিকশায় বাসার দিকে এগোচ্ছে';
      updateNextBadge(nextCp.banglaName, `${(cp.distanceToNextKm * (1 - frac)).toFixed(2)} কিমি বাকি`, false);
    } else {
      speedBadge.className = 'status-badge badge-speed';
      speedIcon.textContent = '⚡';
      speedValue.textContent = `${state.currentSpeedKmh} কিমি/ঘণ্টা গতি`;
      const remMins = Math.max(1, Math.round((state.estimatedMinutesToNext || 5) * (1 - frac)));
      updateNextBadge(nextCp.banglaName, `~${remMins} মিনিট বাকি`, false);
    }

    // 6. Audio announcement trigger on checkpoint crossing
    if (checkpointChanged && idx !== lastCheckpointIdx) {
      lastCheckpointIdx = idx;
      if (audioPlayer.isUnlocked && lastAnnouncedIndex !== idx) {
        lastAnnouncedIndex = idx;
        triggerAnnouncement();
      }
    }
  }

  function updateNextBadge(nextName, etaLabel) {
    nextBadge.innerHTML = `<span>পরবর্তী স্টপেজ: </span><strong style="margin-left: 4px;">${nextName}</strong><span style="margin: 0 6px;">•</span><span>${etaLabel}</span>`;
  }

  // Continuous animation loop driven by current speed
  let lastFrameTime = performance.now();
  function animationLoop(now) {
    const dtSeconds = Math.min(0.1, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    const checkpoints = window.ROUTE_CHECKPOINTS || [];
    const maxIdx = checkpoints.length - 1;

    if (isAutoDriving && !isJamSimulated && !isLiveMode && simFloatPos < maxIdx) {
      const idx = Math.floor(simFloatPos);
      const cp = checkpoints[idx];
      const speedKmh = getSpeedForIndex(idx);

      if (speedKmh > 0) {
        const segDistKm = cp.distanceToNextKm || 2.0;
        const kmCovered = (speedKmh / 3600) * dtSeconds * SIM_TIME_SCALE;
        const deltaFrac = kmCovered / segDistKm;

        const prevIdx = Math.floor(simFloatPos);
        simFloatPos = Math.min(maxIdx, simFloatPos + deltaFrac);
        const newIdx = Math.floor(simFloatPos);

        refreshUIAtPosition(simFloatPos, newIdx !== prevIdx);
      }
    }

    requestAnimationFrame(animationLoop);
  }

  async function triggerAnnouncement() {
    if (!lastState) return;
    const clips = audioPlayer.buildSequence(lastState);
    console.log('Playing voice clips:', clips);
    await audioPlayer.playClipSequence(clips);
  }

  function setupEventListeners() {
    btnUnlockAudio.addEventListener('click', async () => {
      await audioPlayer.unlock();
      unlockOverlay.classList.add('hidden');
      lastAnnouncedIndex = Math.floor(simFloatPos);
      triggerAnnouncement();
      resetAnnouncementTimer();
    });

    btnSpeakNow.addEventListener('click', () => {
      triggerAnnouncement();
    });

    audioPlayer.onStatusChange = (isPlaying) => {
      if (isPlaying) {
        speakBtnText.textContent = 'ঘোষণা বাজছে...';
        btnSpeakNow.style.opacity = '0.75';
      } else {
        speakBtnText.textContent = 'ঘোষণা শুনুন';
        btnSpeakNow.style.opacity = '1';
      }
    };

    // Auto-drive Play / Pause toggle
    btnAutoDrive.addEventListener('click', () => {
      isAutoDriving = !isAutoDriving;
      if (isAutoDriving) {
        btnAutoDrive.classList.add('active');
        autoIcon.textContent = '⏸';
        autoText.textContent = `অটো চলমান (${SIM_TIME_SCALE}x)`;
      } else {
        btnAutoDrive.classList.remove('active');
        autoIcon.textContent = '▶';
        autoText.textContent = 'অটো বিরতি';
      }
    });

    // Traffic Jam Simulation Toggle Button
    btnToggleJam.addEventListener('click', () => {
      isJamSimulated = !isJamSimulated;
      if (isJamSimulated) {
        btnToggleJam.classList.add('active');
        jamIcon.textContent = '🛑';
        jamText.textContent = 'জ্যাম চালু আছে';
      } else {
        btnToggleJam.classList.remove('active');
        jamIcon.textContent = '🚦';
        jamText.textContent = 'জ্যাম সিমুলেশন';
      }
      refreshUIAtPosition(simFloatPos, false);
      if (isJamSimulated && audioPlayer.isUnlocked) {
        triggerAnnouncement(); // Immediately announce jam!
      }
    });

    // Step Previous / Next checkpoint
    btnPrevSim.addEventListener('click', () => {
      const idx = Math.floor(simFloatPos);
      if (idx > 0) {
        simFloatPos = idx - 1;
        refreshUIAtPosition(simFloatPos, true);
      }
    });

    btnNextSim.addEventListener('click', () => {
      const checkpoints = window.ROUTE_CHECKPOINTS || [];
      const idx = Math.floor(simFloatPos);
      if (idx < checkpoints.length - 1) {
        simFloatPos = idx + 1;
        refreshUIAtPosition(simFloatPos, true);
      }
    });

    btnResetTrip.addEventListener('click', () => {
      isJamSimulated = false;
      btnToggleJam.classList.remove('active');
      jamIcon.textContent = '🚦';
      jamText.textContent = 'জ্যাম সিমুলেশন';
      simFloatPos = 0;
      lastCheckpointIdx = -1;
      lastAnnouncedIndex = -1;
      refreshUIAtPosition(0, true);
    });

    // Remote Keys
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        btnNextSim.click();
      } else if (e.key === 'ArrowLeft') {
        btnPrevSim.click();
      } else if (e.key === 'Enter') {
        if (!unlockOverlay.classList.contains('hidden')) {
          btnUnlockAudio.click();
        } else {
          btnSpeakNow.click();
        }
      }
    });
  }

  function resetAnnouncementTimer() {
    if (autoAnnounceTimer) clearInterval(autoAnnounceTimer);
    const interval = (lastState && lastState.isRickshaw)
      ? window.BARI_CONFIG.rickshawAnnouncementIntervalMs
      : window.BARI_CONFIG.busAnnouncementIntervalMs;

    autoAnnounceTimer = setInterval(() => {
      if (audioPlayer.isUnlocked) {
        triggerAnnouncement();
      }
    }, interval);
  }

  function checkFirebaseConfig() {
    const dbUrl = window.BARI_CONFIG.firebaseDatabaseUrl?.trim();
    if (!dbUrl) {
      isLiveMode = false;
      return;
    }

    isLiveMode = true;
    const pollInterval = window.BARI_CONFIG.busPollIntervalMs || 60000;
    setInterval(async () => {
      try {
        const resp = await fetch(`${dbUrl.replace(/\/+$/, '')}/journey/current.json`);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.isTracking && data.lat && data.lng) {
            const checkpoints = window.ROUTE_CHECKPOINTS || [];
            const state = window.EtaEngine.analyzePosition(data.lat, data.lng, data.speed || 0, checkpoints, isJamSimulated);
            if (state) {
              const prevIdx = Math.floor(simFloatPos);
              simFloatPos = state.floatIndex;
              refreshUIAtPosition(simFloatPos, state.closestIndex !== prevIdx);
            }
          }
        }
      } catch (err) {
        console.warn('Firebase poll error:', err);
      }
    }, pollInterval);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
