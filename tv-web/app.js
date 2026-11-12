// Minimalist Controller for Bari Jao (34 Checkpoints & Centered Bus Mechanics)
(function () {
  'use strict';

  const audioPlayer = new BariAudioPlayer();
  let currentSimIndex = 0;
  let lastAnnouncedIndex = -1;
  let autoAnnounceTimer = null;
  let lastState = null;
  let isJamSimulated = false;

  const NODE_SPACING = 180; // Distance in px between checkpoints on moving track

  // DOM Elements
  const unlockOverlay = document.getElementById('unlockOverlay');
  const btnUnlockAudio = document.getElementById('btnUnlockAudio');
  const clockDisplay = document.getElementById('clockDisplay');
  const connectionStatus = document.getElementById('connectionStatus');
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
  const btnPrevSim = document.getElementById('btnPrevSim');
  const btnNextSim = document.getElementById('btnNextSim');
  const btnToggleJam = document.getElementById('btnToggleJam');
  const jamIcon = document.getElementById('jamIcon');
  const jamText = document.getElementById('jamText');
  const simCounter = document.getElementById('simCounter');
  const btnResetTrip = document.getElementById('btnResetTrip');

  function init() {
    renderMovingTrack();
    startClock();
    setupEventListeners();
    updateUIForIndex(currentSimIndex, 35);
    startPollingOrSimulation();
  }

  // Render the horizontal moving track with all 34 checkpoints
  function renderMovingTrack() {
    movingTrackStrip.innerHTML = '';
    const checkpoints = window.ROUTE_CHECKPOINTS || [];

    checkpoints.forEach((cp, idx) => {
      const seg = document.createElement('div');
      seg.className = 'track-segment';
      seg.id = `track-seg-${idx}`;

      const node = document.createElement('div');
      node.className = `checkpoint-node ${cp.mode === 'transit_switch' ? 'transfer' : ''} ${cp.mode === 'arrival' ? 'destination' : ''}`;
      node.id = `cp-node-${idx}`;
      node.onclick = () => updateUIForIndex(idx, isJamSimulated ? 0 : (idx < 27 ? 40 : 12));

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
        road.id = `road-line-${idx}`;
        road.style.width = `${NODE_SPACING}px`;
        seg.appendChild(road);
      }

      movingTrackStrip.appendChild(seg);
    });
  }

  // Shift track so current checkpoint aligns directly under centered bus
  function alignTrackToCenter(index) {
    const targetX = index * NODE_SPACING;
    movingTrackStrip.style.transform = `translateX(calc(50vw - ${targetX}px))`;
  }

  // Update UI and calculate metrics for checkpoint index
  function updateUIForIndex(index, speedKmh = 35) {
    const checkpoints = window.ROUTE_CHECKPOINTS || [];
    if (index < 0 || index >= checkpoints.length) return;

    currentSimIndex = index;
    simCounter.textContent = `${index + 1} / ${checkpoints.length}`;

    const cp = checkpoints[index];
    const effectiveSpeed = isJamSimulated ? 0 : speedKmh;
    const state = window.EtaEngine.analyzePosition(cp.lat, cp.lng, effectiveSpeed, checkpoints, isJamSimulated);
    lastState = state;

    // 1. Shift the moving track under the centered bus
    alignTrackToCenter(index);

    // 2. Bus Bumping Animation vs Still
    // "When the speed isn't zero meaning the bus isn't stationary, the bus should show a slight animation of bumping"
    if (state.currentSpeedKmh > 0 && !state.isStuckInJam) {
      busImage.className = 'bus-image bus-moving';
    } else {
      busImage.className = 'bus-image bus-stationary';
    }

    // 3. Current Location Header
    currentLocationText.textContent = cp.banglaName;

    // 4. Speed & Jam Status Badge
    if (state.isStuckInJam) {
      speedBadge.className = 'status-badge badge-speed jammed';
      speedIcon.textContent = '🛑';
      speedValue.textContent = 'বাসটি এখন জ্যামে আটকে আছে';
    } else if (state.isRickshaw) {
      speedBadge.className = 'status-badge badge-speed';
      speedIcon.textContent = '🛺';
      speedValue.textContent = 'রিকশায় বাসার দিকে এগোচ্ছে';
    } else {
      speedBadge.className = 'status-badge badge-speed';
      speedIcon.textContent = '⚡';
      speedValue.textContent = `${state.currentSpeedKmh} কিমি/ঘণ্টা গতি`;
    }

    // 5. Next Stop Badge
    if (state.isFinalArrival) {
      nextBadge.style.display = 'inline-flex';
      nextBadge.innerHTML = '<span>🏠 গন্তব্য: </span><strong style="margin-left: 4px;">নিজ বাসা (৫০ মিটার বাকি)</strong> • <span>গেট খোলার প্রস্তুতি নিন</span>';
    } else if (state.nextCheckpoint) {
      nextBadge.style.display = 'inline-flex';
      nextStopText.textContent = state.nextCheckpoint.banglaName;
      if (state.isRickshaw) {
        etaText.textContent = `${cp.distanceToNextKm} কিমি বাকি`;
      } else {
        etaText.textContent = `~${state.estimatedMinutesToNext || 5} মিনিট বাকি`;
      }
    } else {
      nextBadge.style.display = 'none';
    }

    // 6. Cumulative Distance & Overall Progress
    let coveredKm = 0;
    for (let i = 0; i < index; i++) {
      coveredKm += checkpoints[i].distanceToNextKm;
    }
    let totalKm = 0;
    checkpoints.forEach(c => totalKm += c.distanceToNextKm);
    const remKm = Math.max(0, totalKm - coveredKm);

    progressPercentageText.textContent = `${state.progressPercent}% সম্পন্ন`;
    progressTrackFill.style.width = `${state.progressPercent}%`;
    distCoveredText.textContent = `${coveredKm.toFixed(1)} কিমি সম্পন্ন`;
    distRemainingText.textContent = `${remKm.toFixed(1)} কিমি বাকি`;

    // 7. Update Track Milestone Colors
    checkpoints.forEach((_, idx) => {
      const nodeEl = document.getElementById(`cp-node-${idx}`);
      const lineEl = document.getElementById(`road-line-${idx}`);

      if (nodeEl) {
        nodeEl.classList.remove('passed', 'current');
        if (idx < index) {
          nodeEl.classList.add('passed');
        } else if (idx === index) {
          nodeEl.classList.add('current');
        }
      }

      if (lineEl) {
        lineEl.classList.toggle('passed', idx < index);
      }
    });

    // 8. Auto voice announcement on entering new stop
    if (audioPlayer.isUnlocked && lastAnnouncedIndex !== index) {
      lastAnnouncedIndex = index;
      triggerAnnouncement();
    }
  }

  // Trigger audio announcement
  async function triggerAnnouncement() {
    if (!lastState) return;
    const clips = audioPlayer.buildSequence(lastState);
    console.log('Playing voice clips:', clips);
    await audioPlayer.playClipSequence(clips);
  }

  function setupEventListeners() {
    // Unlock Audio Overlay (remote OK button click)
    btnUnlockAudio.addEventListener('click', async () => {
      await audioPlayer.unlock();
      unlockOverlay.classList.add('hidden');
      triggerAnnouncement();
      resetAnnouncementTimer();
    });

    btnSpeakNow.addEventListener('click', () => {
      triggerAnnouncement();
    });

    audioPlayer.onStatusChange = (isPlaying) => {
      if (isPlaying) {
        speakBtnText.textContent = 'ঘোষণা বাজছে...';
        btnSpeakNow.style.opacity = '0.7';
      } else {
        speakBtnText.textContent = 'ঘোষণা শুনুন';
        btnSpeakNow.style.opacity = '1';
      }
    };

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
      // Re-render current index with updated jam state
      updateUIForIndex(currentSimIndex, isJamSimulated ? 0 : 40);
    });

    // Step Previous / Next
    btnPrevSim.addEventListener('click', () => {
      if (currentSimIndex > 0) {
        updateUIForIndex(currentSimIndex - 1, isJamSimulated ? 0 : (currentSimIndex - 1 < 27 ? 40 : 12));
      }
    });

    btnNextSim.addEventListener('click', () => {
      const checkpoints = window.ROUTE_CHECKPOINTS || [];
      if (currentSimIndex < checkpoints.length - 1) {
        updateUIForIndex(currentSimIndex + 1, isJamSimulated ? 0 : (currentSimIndex + 1 < 27 ? 42 : 12));
      }
    });

    btnResetTrip.addEventListener('click', () => {
      isJamSimulated = false;
      btnToggleJam.classList.remove('active');
      jamIcon.textContent = '🚦';
      jamText.textContent = 'জ্যাম সিমুলেশন';
      updateUIForIndex(0, 35);
    });

    // Remote Navigation Keys (Left / Right / OK)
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

  // Live Firebase Realtime Database Polling
  function startPollingOrSimulation() {
    const dbUrl = window.BARI_CONFIG.firebaseDatabaseUrl?.trim();
    if (!dbUrl) {
      console.log('Firebase DB URL not set. TV running in standalone/simulation mode.');
      connectionStatus.textContent = 'সিমুলেশন মোড';
      return;
    }

    const pollInterval = window.BARI_CONFIG.busPollIntervalMs || 60000;
    setInterval(async () => {
      try {
        const resp = await fetch(`${dbUrl.replace(/\/+$/, '')}/journey/current.json`);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.isTracking && data.lat && data.lng) {
            connectionStatus.textContent = 'লাইভ সংযুক্ত';
            const checkpoints = window.ROUTE_CHECKPOINTS || [];
            const state = window.EtaEngine.analyzePosition(data.lat, data.lng, data.speed || 0, checkpoints, isJamSimulated);
            if (state) updateUIForIndex(state.closestIndex, state.currentSpeedKmh);
          } else {
            connectionStatus.textContent = 'অফলাইন (অপেক্ষারত)';
          }
        }
      } catch (err) {
        connectionStatus.textContent = 'নেটওয়ার্ক চেক করুন';
      }
    }, pollInterval);
  }

  function startClock() {
    function tick() {
      const now = new Date();
      let hours = now.getHours();
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      clockDisplay.textContent = `${hours}:${minutes}:${seconds} ${ampm}`;
    }
    tick();
    setInterval(tick, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
