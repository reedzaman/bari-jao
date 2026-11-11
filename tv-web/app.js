// Modern Dashboard Controller for Bari Jao (Plutus UI Layout)
(function () {
  'use strict';

  const audioPlayer = new BariAudioPlayer();
  let currentSimIndex = 0;
  let lastAnnouncedIndex = -1;
  let autoAnnounceTimer = null;
  let lastState = null;
  let currentFilter = 'all'; // 'all', 'bus', 'rickshaw'

  // DOM Elements
  const unlockOverlay = document.getElementById('unlockOverlay');
  const btnUnlockAudio = document.getElementById('btnUnlockAudio');
  const clockDisplay = document.getElementById('clockDisplay');
  const connectionStatus = document.getElementById('connectionStatus');
  const statusPillText = document.getElementById('statusPillText');
  const currentLocationText = document.getElementById('currentLocationText');
  const speedValue = document.getElementById('speedValue');
  const stoppageTypeVal = document.getElementById('stoppageTypeVal');
  const nextStopText = document.getElementById('nextStopText');
  const etaBadgeText = document.getElementById('etaBadgeText');
  const distToNextVal = document.getElementById('distToNextVal');
  const trafficDensityVal = document.getElementById('trafficDensityVal');
  const routeProgressBadge = document.getElementById('routeProgressBadge');
  const routeDistanceCoveredText = document.getElementById('routeDistanceCoveredText');
  const routeDistanceRemainingText = document.getElementById('routeDistanceRemainingText');
  const speakingStatus = document.getElementById('speakingStatus');
  const goalPercentText = document.getElementById('goalPercentText');
  const goalBarFill = document.getElementById('goalBarFill');
  const goalVehicleIcon = document.getElementById('goalVehicleIcon');
  const stopIndexCounter = document.getElementById('stopIndexCounter');
  const darkMetroTrack = document.getElementById('darkMetroTrack');
  const trackScrollWrapper = document.getElementById('trackScrollWrapper');
  const checkpointsList = document.getElementById('checkpointsList');
  const btnSpeakNow = document.getElementById('btnSpeakNow');
  const btnPrevSim = document.getElementById('btnPrevSim');
  const btnNextSim = document.getElementById('btnNextSim');
  const btnResetTrip = document.getElementById('btnResetTrip');
  const tabAll = document.getElementById('tabAll');
  const tabBus = document.getElementById('tabBus');
  const tabRickshaw = document.getElementById('tabRickshaw');

  function init() {
    renderDarkTrack();
    renderCheckpointsList();
    startClock();
    setupEventListeners();
    updateUIForIndex(currentSimIndex, 35);
    startPollingOrSimulation();
  }

  // Render the horizontal metro line in the dark statistics card
  function renderDarkTrack() {
    darkMetroTrack.innerHTML = '';
    const checkpoints = window.ROUTE_CHECKPOINTS || [];

    checkpoints.forEach((cp, idx) => {
      const seg = document.createElement('div');
      seg.className = 'track-seg';

      const node = document.createElement('div');
      node.className = 'track-node-dark';
      node.id = `dark-node-${idx}`;
      node.onclick = () => updateUIForIndex(idx, idx < 28 ? 40 : 12);

      const circ = document.createElement('div');
      circ.className = 'node-circ';

      const label = document.createElement('div');
      label.className = 'node-name-dark';
      label.textContent = cp.banglaName;

      node.appendChild(circ);
      node.appendChild(label);
      seg.appendChild(node);

      if (idx < checkpoints.length - 1) {
        const line = document.createElement('div');
        line.className = 'track-connector';
        line.id = `dark-line-${idx}`;
        seg.appendChild(line);
      }

      darkMetroTrack.appendChild(seg);
    });
  }

  // Render the right-column list (Transactions style)
  function renderCheckpointsList() {
    checkpointsList.innerHTML = '';
    const checkpoints = window.ROUTE_CHECKPOINTS || [];

    checkpoints.forEach((cp, idx) => {
      // Filter logic
      if (currentFilter === 'bus' && idx >= 29) return;
      if (currentFilter === 'rickshaw' && idx < 28) return;

      const row = document.createElement('div');
      row.className = `tx-row ${idx === currentSimIndex ? 'active' : ''}`;
      row.id = `tx-row-${idx}`;
      row.onclick = () => updateUIForIndex(idx, idx < 28 ? 40 : 12);

      const isRickshaw = idx >= 28;
      const isDestination = idx === checkpoints.length - 1;
      const iconClass = isDestination ? 'icon-orange' : (isRickshaw ? 'icon-teal' : 'icon-purple');
      const iconChar = isDestination ? '🏠' : (isRickshaw ? '🛺' : '🚌');

      let badgeHtml = '';
      if (idx < currentSimIndex) {
        badgeHtml = '<span class="tx-badge badge-passed">✓ সম্পন্ন</span>';
      } else if (idx === currentSimIndex) {
        badgeHtml = '<span class="tx-badge badge-current">● এখন এখানে</span>';
      } else {
        badgeHtml = `<span class="tx-badge badge-upcoming">${cp.distanceToNextKm} কিমি</span>`;
      }

      row.innerHTML = `
        <div class="tx-left">
          <div class="tx-icon-circle ${iconClass}">${iconChar}</div>
          <div class="tx-details">
            <span class="tx-title">${cp.banglaName}</span>
            <span class="tx-sub">${cp.trafficDensity} Traffic • ${cp.checkpointType}</span>
          </div>
        </div>
        <div class="tx-right">
          ${badgeHtml}
        </div>
      `;

      checkpointsList.appendChild(row);
    });
  }

  // Update UI and trigger metrics
  function updateUIForIndex(index, speedKmh = 35) {
    const checkpoints = window.ROUTE_CHECKPOINTS || [];
    if (index < 0 || index >= checkpoints.length) return;

    currentSimIndex = index;
    stopIndexCounter.textContent = `${index + 1} / ${checkpoints.length}`;

    const cp = checkpoints[index];
    const state = window.EtaEngine.analyzePosition(cp.lat, cp.lng, speedKmh, checkpoints);
    lastState = state;

    // Calculate cumulative distances
    let coveredKm = 0;
    for (let i = 0; i < index; i++) {
      coveredKm += checkpoints[i].distanceToNextKm;
    }
    let totalKm = 0;
    checkpoints.forEach(c => totalKm += c.distanceToNextKm);
    const remKm = Math.max(0, totalKm - coveredKm);

    // Update Top Stat Cards
    currentLocationText.textContent = cp.banglaName;
    stoppageTypeVal.textContent = cp.checkpointType;

    if (state.isFinalArrival) {
      statusPillText.textContent = 'বাসায় পৌঁছানো সম্পন্ন!';
      speedValue.textContent = '--';
      nextStopText.textContent = 'গন্তব্য: নিজ বাসা';
      etaBadgeText.textContent = 'গেট খোলার প্রস্তুতি নিন!';
      distToNextVal.textContent = '০ কিমি';
      trafficDensityVal.textContent = 'পৌঁছেছেন';
      goalVehicleIcon.textContent = '🏠';
    } else if (state.isRickshaw) {
      statusPillText.textContent = 'রিকশায় আসছে';
      speedValue.textContent = '১০-১৫ কিমি/ঘণ্টা';
      nextStopText.textContent = state.nextCheckpoint ? state.nextCheckpoint.banglaName : '--';
      etaBadgeText.textContent = 'কিশোরগঞ্জ শহর';
      distToNextVal.textContent = `${cp.distanceToNextKm} কিমি`;
      trafficDensityVal.textContent = 'শহুরে রিকশা';
      goalVehicleIcon.textContent = '🛺';
    } else {
      statusPillText.textContent = state.isStuckInJam ? 'জ্যামে আটকে আছে' : 'স্বাভাবিক চলছে';
      speedValue.textContent = `${state.currentSpeedKmh} কিমি/ঘণ্টা`;
      nextStopText.textContent = state.nextCheckpoint ? state.nextCheckpoint.banglaName : '--';
      etaBadgeText.textContent = `~${state.estimatedMinutesToNext || 5} মিনিট বাকি`;
      distToNextVal.textContent = `${cp.distanceToNextKm} কিমি`;
      trafficDensityVal.textContent = `${cp.trafficDensity} Traffic`;
      goalVehicleIcon.textContent = '🚌';
    }

    // Update Dark Route Chart Footer & Header
    routeProgressBadge.textContent = `৩৫টি চেকপয়েন্ট • ${state.progressPercent}% সম্পন্ন`;
    routeDistanceCoveredText.textContent = `${coveredKm.toFixed(1)} কিমি অতিক্রান্ত`;
    routeDistanceRemainingText.textContent = `${remKm.toFixed(1)} কিমি বাকি`;

    // Update Lilac Goal Card
    goalPercentText.textContent = `${state.progressPercent}% Reached`;
    goalBarFill.style.width = `${state.progressPercent}%`;

    // Update Dark Subway Track nodes
    checkpoints.forEach((_, idx) => {
      const nodeEl = document.getElementById(`dark-node-${idx}`);
      const lineEl = document.getElementById(`dark-line-${idx}`);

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

    // Auto-scroll the dark track
    const currentNode = document.getElementById(`dark-node-${index}`);
    if (currentNode && trackScrollWrapper) {
      const offset = currentNode.offsetLeft - (trackScrollWrapper.clientWidth / 2) + 40;
      trackScrollWrapper.scrollTo({ left: Math.max(0, offset), behavior: 'smooth' });
    }

    // Update Right Checkpoints List active row
    renderCheckpointsList();
    const activeRow = document.getElementById(`tx-row-${index}`);
    if (activeRow) {
      activeRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // Automatic announcement on entering a new stop
    if (audioPlayer.isUnlocked && lastAnnouncedIndex !== index) {
      lastAnnouncedIndex = index;
      triggerAnnouncement();
    }
  }

  // Trigger audio announcement
  async function triggerAnnouncement() {
    if (!lastState) return;
    const clips = audioPlayer.buildSequence(lastState);
    console.log('Playing natural announcement sequence:', clips);
    await audioPlayer.playClipSequence(clips);
  }

  function setupEventListeners() {
    // Unlock Audio Overlay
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
        speakingStatus.innerHTML = '<span style="color: #4ade80;">🔊 ঘোষণা বাজছে...</span>';
      } else {
        speakingStatus.innerHTML = '<span>ভয়েস প্রস্তুত</span>';
      }
    };

    // Quick Simulation Controls
    btnPrevSim.addEventListener('click', () => {
      if (currentSimIndex > 0) {
        updateUIForIndex(currentSimIndex - 1, currentSimIndex - 1 < 28 ? 40 : 12);
      }
    });

    btnNextSim.addEventListener('click', () => {
      const checkpoints = window.ROUTE_CHECKPOINTS || [];
      if (currentSimIndex < checkpoints.length - 1) {
        updateUIForIndex(currentSimIndex + 1, currentSimIndex + 1 < 28 ? 42 : 12);
      }
    });

    btnResetTrip.addEventListener('click', () => {
      updateUIForIndex(0, 35);
    });

    // Right Column Tabs
    tabAll.addEventListener('click', () => {
      currentFilter = 'all';
      setActiveTab(tabAll);
      renderCheckpointsList();
    });
    tabBus.addEventListener('click', () => {
      currentFilter = 'bus';
      setActiveTab(tabBus);
      renderCheckpointsList();
    });
    tabRickshaw.addEventListener('click', () => {
      currentFilter = 'rickshaw';
      setActiveTab(tabRickshaw);
      renderCheckpointsList();
    });

    function setActiveTab(el) {
      [tabAll, tabBus, tabRickshaw].forEach(t => t.classList.remove('active'));
      el.classList.add('active');
    }

    // Remote navigation with Left / Right / Enter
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
      console.log('Firebase DB URL not configured. TV dashboard in simulation/demo mode.');
      connectionStatus.textContent = 'Demo Mode';
      return;
    }

    const pollInterval = window.BARI_CONFIG.busPollIntervalMs || 60000;
    setInterval(async () => {
      try {
        const resp = await fetch(`${dbUrl.replace(/\/+$/, '')}/journey/current.json`);
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.isTracking && data.lat && data.lng) {
            connectionStatus.textContent = 'Live Connected';
            const checkpoints = window.ROUTE_CHECKPOINTS || [];
            const state = window.EtaEngine.analyzePosition(data.lat, data.lng, data.speed || 0, checkpoints);
            if (state) updateUIForIndex(state.closestIndex, state.currentSpeedKmh);
          } else {
            connectionStatus.textContent = 'Offline (Waiting)';
          }
        }
      } catch (err) {
        connectionStatus.textContent = 'Check Network';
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
