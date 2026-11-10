// Main Controller for Bari Jao TV Web Dashboard
(function () {
  'use strict';

  const audioPlayer = new BariAudioPlayer();
  let currentSimIndex = 0;
  let lastAnnouncedIndex = -1;
  let autoAnnounceTimer = null;
  let lastState = null;

  // DOM Elements
  const unlockOverlay = document.getElementById('unlockOverlay');
  const btnUnlockAudio = document.getElementById('btnUnlockAudio');
  const clockDisplay = document.getElementById('clockDisplay');
  const connectionStatus = document.getElementById('connectionStatus');
  const vehicleIcon = document.getElementById('vehicleIcon');
  const currentLocationText = document.getElementById('currentLocationText');
  const statusSubtext = document.getElementById('statusSubtext');
  const speedValue = document.getElementById('speedValue');
  const lastUpdatedTime = document.getElementById('lastUpdatedTime');
  const nextStopText = document.getElementById('nextStopText');
  const etaSubtext = document.getElementById('etaSubtext');
  const etaMinutesValue = document.getElementById('etaMinutesValue');
  const targetClockValue = document.getElementById('targetClockValue');
  const progressPercentText = document.getElementById('progressPercentText');
  const metroTrack = document.getElementById('metroTrack');
  const trackScrollWrapper = document.getElementById('trackScrollWrapper');
  const btnSpeakNow = document.getElementById('btnSpeakNow');
  const speakingStatus = document.getElementById('speakingStatus');
  const btnPrevSim = document.getElementById('btnPrevSim');
  const btnNextSim = document.getElementById('btnNextSim');
  const simStepLabel = document.getElementById('simStepLabel');

  function init() {
    renderMetroTrack();
    startClock();
    setupEventListeners();
    updateUIForIndex(currentSimIndex, 35); // start at Airport
    startPollingOrSimulation();
  }

  // Render the 35-stop metro line
  function renderMetroTrack() {
    metroTrack.innerHTML = '';
    const checkpoints = window.ROUTE_CHECKPOINTS || [];

    checkpoints.forEach((cp, idx) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'track-node-wrapper';

      const node = document.createElement('div');
      node.className = `track-node ${idx === 28 ? 'transfer' : ''} ${idx === checkpoints.length - 1 ? 'destination' : ''}`;
      node.id = `node-${idx}`;
      node.onclick = () => updateUIForIndex(idx, idx < 28 ? 40 : 12);

      const dot = document.createElement('div');
      dot.className = 'node-dot';

      const label = document.createElement('div');
      label.className = 'node-label';
      label.textContent = cp.banglaName;

      node.appendChild(dot);
      node.appendChild(label);
      wrapper.appendChild(node);

      if (idx < checkpoints.length - 1) {
        const line = document.createElement('div');
        line.className = 'track-line';
        line.id = `line-${idx}`;
        wrapper.appendChild(line);
      }

      metroTrack.appendChild(wrapper);
    });
  }

  // Update visual state and calculate metrics for a given checkpoint index
  function updateUIForIndex(index, speedKmh = 35) {
    const checkpoints = window.ROUTE_CHECKPOINTS || [];
    if (index < 0 || index >= checkpoints.length) return;

    currentSimIndex = index;
    simStepLabel.textContent = `${index + 1} / ${checkpoints.length}`;

    const cp = checkpoints[index];
    const state = window.EtaEngine.analyzePosition(cp.lat, cp.lng, speedKmh, checkpoints);
    lastState = state;

    // Update Hero Cards
    currentLocationText.textContent = cp.banglaName;
    speedValue.textContent = state.isRickshaw ? '--' : state.currentSpeedKmh;

    if (state.isFinalArrival) {
      vehicleIcon.textContent = '🏠';
      statusSubtext.textContent = 'বাসার কাছাকাছি চলে এসেছে';
      nextStopText.textContent = 'গন্তব্য: নিজ বাসা';
      etaSubtext.textContent = 'অনুগ্রহ করে গেট খোলার প্রস্তুতি নিন!';
      etaMinutesValue.textContent = '০';
      targetClockValue.textContent = 'পৌঁছেছেন';
    } else if (state.isRickshaw) {
      vehicleIcon.textContent = '🛺';
      statusSubtext.textContent = 'রিকশায় বাসার দিকে আসছে';
      nextStopText.textContent = state.nextCheckpoint ? state.nextCheckpoint.banglaName : '--';
      etaSubtext.textContent = 'কিশোরগঞ্জ শহরের ভেতর অবস্থান';
      etaMinutesValue.textContent = '--';
      targetClockValue.textContent = '--:--';
    } else {
      vehicleIcon.textContent = '🚌';
      statusSubtext.textContent = state.isStuckInJam ? 'বাসটি এখন জ্যামে আটকে আছে' : 'বাস স্বাভাবিক গতিতে চলছে';
      nextStopText.textContent = state.nextCheckpoint ? state.nextCheckpoint.banglaName : '--';
      etaSubtext.textContent = `পৌঁছাতে লাগতে পারে: ${state.estimatedMinutesToNext || 5} মিনিট`;
      etaMinutesValue.textContent = `~${state.estimatedMinutesToNext || 5}`;

      if (state.targetClockHour && state.targetClockMinute) {
        const formattedMinute = state.targetClockMinute < 10 ? `0${state.targetClockMinute}` : state.targetClockMinute;
        targetClockValue.textContent = `${state.targetClockHour}:${formattedMinute}`;
      } else {
        targetClockValue.textContent = '--:--';
      }
    }

    progressPercentText.textContent = `${state.progressPercent}% সম্পন্ন`;
    lastUpdatedTime.textContent = 'এইমাত্র';

    // Update Metro Line highlights
    checkpoints.forEach((_, idx) => {
      const nodeEl = document.getElementById(`node-${idx}`);
      const lineEl = document.getElementById(`line-${idx}`);

      if (nodeEl) {
        nodeEl.classList.remove('passed', 'current');
        // remove existing bubble
        const existingBubble = nodeEl.querySelector('.current-marker-bubble');
        if (existingBubble) existingBubble.remove();

        if (idx < index) {
          nodeEl.classList.add('passed');
        } else if (idx === index) {
          nodeEl.classList.add('current');
          const bubble = document.createElement('div');
          bubble.className = 'current-marker-bubble';
          bubble.textContent = state.isRickshaw ? '🛺 রিদ এখানে' : '🚌 রিদ এখানে';
          nodeEl.appendChild(bubble);
        }
      }

      if (lineEl) {
        lineEl.classList.toggle('passed', idx < index);
      }
    });

    // Auto-scroll the track to keep the current stop visible
    const currentNode = document.getElementById(`node-${index}`);
    if (currentNode && trackScrollWrapper) {
      const offset = currentNode.offsetLeft - (trackScrollWrapper.clientWidth / 2) + 60;
      trackScrollWrapper.scrollTo({ left: Math.max(0, offset), behavior: 'smooth' });
    }

    // Immediate announcement if entering a new stop
    if (audioPlayer.isUnlocked && lastAnnouncedIndex !== index) {
      lastAnnouncedIndex = index;
      triggerAnnouncement();
    }
  }

  // Trigger announcement through the audio player
  async function triggerAnnouncement() {
    if (!lastState) return;
    const clips = audioPlayer.buildSequence(lastState);
    console.log('Playing announcement clips:', clips);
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

    audioPlayer.onStatusChange = (isPlaying, clips) => {
      if (isPlaying) {
        speakingStatus.innerHTML = '<span style="color: var(--accent-green);">🔊 ঘোষণা বাজছে...</span>';
      } else {
        speakingStatus.innerHTML = '<span>ভয়েস প্রস্তুত</span>';
      }
    };

    // Simulator Buttons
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

    // Keyboard support for TV remotes (Left / Right / OK)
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
      console.log('Firebase DB URL not set. TV running in Simulation / Standalone mode.');
      connectionStatus.textContent = 'টেস্ট সিমুলেশন মোড';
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
            handleIncomingLiveLocation(data);
          } else {
            connectionStatus.textContent = 'অপেক্ষারত (অফলাইন)';
          }
        }
      } catch (err) {
        console.warn('Firebase polling error:', err);
        connectionStatus.textContent = 'নেটওয়ার্ক চেক করুন';
      }
    }, pollInterval);
  }

  function handleIncomingLiveLocation(data) {
    const checkpoints = window.ROUTE_CHECKPOINTS || [];
    const state = window.EtaEngine.analyzePosition(data.lat, data.lng, data.speed || 0, checkpoints);
    if (state) {
      updateUIForIndex(state.closestIndex, state.currentSpeedKmh);
    }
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

  // Start on load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

