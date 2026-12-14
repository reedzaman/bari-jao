// Bari Jao TV controller
// - Decorative, continuously scrolling parallax road scene (bus stays center)
// - Zoomed route ribbon locked to the current position at the exact center
//
// Performance model:
//   * The per-frame loop only writes GPU transforms (O(1) work).
//   * Text / classes / labels are refreshed on a throttle and only on change.
(function () {
  'use strict';

  const audioPlayer = new BariAudioPlayer();

  const DENSITY_DEFAULT_SPEED = {
    'Extreme': 12,
    'High': 18,
    'Moderate': 26,
    'Low': 35,
    'Very Low': 50,
  };

  // Decorative scene scale: bus length is 15 m in real life.
  const BUS_METERS = 15;
  const DASH_PERIOD_METERS = 10;
  const SCENE_TIME_SCALE = 1.0;

  // Route ribbon zoom: how many real km span the whole line width.
  const VISIBLE_ROUTE_KM = 12;
  const UI_INTERVAL_MS = 90;

  const ROAD_DASH_PERIOD = 64;
  let pixelsPerMeter = 12;
  let dashPeriodPx = 160;
  let roadOffset = 0;
  let roadSpeedKmh = 0;
  let roadDashOffset = 0;
  let layers = [];

  // Journey state, expressed in real kilometres along the route.
  let coveredKm = 0;
  let totalKm = 1;
  let cumulativeKm = [];
  let routeIdx = 0;

  let isAutoDriving = true;
  let isJamSimulated = false;
  let isLiveMode = false;
  const SIM_TIME_SCALE = 50;

  let pxPerKm = 100;
  let routeWidthPx = 1200;
  let lastUiAt = 0;
  let lastUiKm = null;
  let lastAnnouncedIndex = -1;
  let autoAnnounceTimer = null;
  let lastState = null;
  let reduceMotion = false;
  let lastLiveAt = 0;
  let liveStatus = '';
  let liveArrived = false;
  let liveSpeedKmh = null;
  let liveZeroStreak = 0;
  let liveTracking = false;
  let liveMajorStopIds = [];
  let livePushIntervalSec = 30;
  let settingsSynced = false;
  let audioConfig = audioPlayer.setConfig(BariAudioPlayer.DEFAULT_CONFIG);
  let lastLiveStopId = null;
  let lastAnnounceAt = null;
  let livePoller = null;

  // Cached DOM
  let routeTicks = [];
  let routeRibbon = null;
  let routeViewport = null;
  let routeEdgeNext = null;
  let routeEdgeName = null;
  let routeEdgeDist = null;

  const unlockOverlay = document.getElementById('unlockOverlay');
  const btnUnlockAudio = document.getElementById('btnUnlockAudio');
  const currentLocationText = document.getElementById('currentLocationText');
  const speedBadge = document.getElementById('speedBadge');
  const speedValue = document.getElementById('speedValue');
  const nextBadge = document.getElementById('nextBadge');
  const busImage = document.getElementById('busImage');
  const roadDashes = document.getElementById('roadDashes');
  const roadDashPath = document.getElementById('roadDashPath');
  const keepAwakeVideo = document.getElementById('keepAwakeVideo');
  const layerFar = document.getElementById('layerFar');
  const layerMid = document.getElementById('layerMid');
  const layerNear = document.getElementById('layerNear');
  const layerFore = document.getElementById('layerFore');
  const progressPercentageText = document.getElementById('progressPercentageText');
  const distCoveredText = document.getElementById('distCoveredText');
  const distRemainingText = document.getElementById('distRemainingText');
  const btnSpeakNow = document.getElementById('btnSpeakNow');
  const speakBtnText = document.getElementById('speakBtnText');
  const btnAutoDrive = document.getElementById('btnAutoDrive');
  const autoText = document.getElementById('autoText');
  const btnPrevSim = document.getElementById('btnPrevSim');
  const btnNextSim = document.getElementById('btnNextSim');
  const btnToggleJam = document.getElementById('btnToggleJam');
  const jamText = document.getElementById('jamText');
  const simCounter = document.getElementById('simCounter');
  const btnResetTrip = document.getElementById('btnResetTrip');
  const liveChip = document.getElementById('liveChip');
  const liveState = document.getElementById('liveState');
  const settingsSyncTag = document.getElementById('settingsSyncTag');
  const settingsSummary = document.getElementById('settingsSummary');

  function toBanglaDigits(v) {
    return String(v).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  }

  function renderSettingsCard() {
    const cfg = audioConfig;
    const onOff = (v) => (v ? 'চালু' : 'বন্ধ');
    if (settingsSyncTag) {
      setText(settingsSyncTag, settingsSynced ? 'অ্যাপ সেটিংস' : 'ডিফল্ট সেটিংস');
    }
    if (settingsSummary) {
      const intervalLabel = cfg.intervalMinutes > 0 ? `${toBanglaDigits(cfg.intervalMinutes)} মি` : 'বন্ধ';
      const parts = [
        `অডিও: ${onOff(cfg.enabled)}`,
        `চাইম: ${onOff(cfg.playChime)}`,
        `অবস্থান: ${onOff(cfg.announceLocation)}`,
        `গতি: ${onOff(cfg.announceSpeed)}`,
        `পরবর্তী: ${onOff(cfg.announceNextStop)}`,
        `সময়: ${onOff(cfg.announceEta)}`,
        `সতর্কতা: ${onOff(cfg.announceSpecialAlerts)}`,
        `বিরতি: ${intervalLabel}`,
        `আপডেট: ${toBanglaDigits(livePushIntervalSec)} সে`,
        `মেজর স্টপ: ${toBanglaDigits(liveMajorStopIds.length)}টি`,
      ];
      setText(settingsSummary, parts.join(' · '));
    }
    if (btnSpeakNow) {
      btnSpeakNow.classList.toggle('is-muted', !cfg.enabled);
    }
    if (!audioPlayer.isPlaying && speakBtnText) {
      speakBtnText.textContent = cfg.enabled ? 'লোকেশন জানুন' : 'অডিও বন্ধ';
    }
  }

  function syncAudioAssets() {
    if (!audioConfig.enabled) {
      audioPlayer.syncPreload([]);
      return;
    }
    const needed = [];
    if (audioConfig.playChime) needed.push('prefix_intro_chime.wav');
    if (lastState) {
      const seq = audioPlayer.buildSequence(lastState, audioConfig);
      seq.forEach((f) => {
        if (!needed.includes(f)) needed.push(f);
      });
      if (audioConfig.announceSpeed && !needed.includes('speed_jam.mp3')) {
        needed.push('speed_jam.mp3');
      }
    }
    audioPlayer.syncPreload(needed);
  }

  function applyRemoteSettings(data) {
    if (!data || typeof data !== 'object') return;
    let changed = false;
    let intervalChanged = false;
    if (data.audioConfig && typeof data.audioConfig === 'object') {
      const prevInterval = audioConfig.intervalMinutes;
      audioConfig = audioPlayer.setConfig(data.audioConfig);
      if (audioConfig.intervalMinutes !== prevInterval) intervalChanged = true;
      settingsSynced = true;
      changed = true;
    }
    if (Array.isArray(data.majorStopIds)) {
      liveMajorStopIds = data.majorStopIds;
      settingsSynced = true;
      changed = true;
    }
    if (typeof data.pushIntervalSec === 'number' && data.pushIntervalSec >= 10) {
      livePushIntervalSec = data.pushIntervalSec;
      settingsSynced = true;
      changed = true;
    }
    if (changed) {
      renderSettingsCard();
      syncAudioAssets();
      if (intervalChanged && autoAnnounceTimer) {
        resetAnnouncementTimer();
      }
    }
  }

  function init() {
    computeRoute();
    buildScenery();
    buildRouteRibbon();
    setupEventListeners();
    renderSettingsCard();
    initKeepAwake();
    checkFirebaseConfig();
    setInterval(checkLiveFreshness, 10000);
    startClock();

    reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    recalcScale();
    measureRoute();
    if (isLiveMode && !liveArrived) {
      setText(currentLocationText, 'সংযোগ হচ্ছে…');
      setText(speedValue, '—');
      updateNextBadge('—', 'অপেক্ষায়', 'bus');
      document.body.dataset.mode = 'bus';
      speedBadge.style.setProperty('--speed', 0);
    }
    updateJourneyUI(true);

    requestAnimationFrame(() => { recalcScale(); measureRoute(); updateJourneyUI(true); });
    window.addEventListener('resize', onResize);
    window.addEventListener('load', onResize);
    setTimeout(onResize, 600);

    lastFrameTime = performance.now();
    requestAnimationFrame(animationLoop);
  }

  function onResize() {
    recalcScale();
    measureRoute();
    updateJourneyUI(true);
  }

  function startClock() {
    const clockEl = document.getElementById('liveClock');
    if (!clockEl) return;
    const toBanglaDigits = (v) => String(v).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    const tick = () => {
      const now = new Date();
      clockEl.textContent = `${toBanglaDigits(String(now.getHours()).padStart(2, '0'))}:${toBanglaDigits(String(now.getMinutes()).padStart(2, '0'))}`;
    };
    tick();
    setInterval(tick, 15000);
  }

  // ---------------------------------------------------------------
  // Route model (km-based)
  // ---------------------------------------------------------------

  function computeRoute() {
    const cps = window.ROUTE_CHECKPOINTS || [];
    cumulativeKm = [];
    let total = 0;
    for (let i = 0; i < cps.length; i++) {
      cumulativeKm[i] = total;
      total += Number(cps[i].distanceToNextKm) || 0;
    }
    totalKm = total > 0 ? total : 1;
  }

  function indexForKm(km) {
    const cps = window.ROUTE_CHECKPOINTS || [];
    let idx = 0;
    for (let i = 0; i < cps.length; i++) {
      if (cumulativeKm[i] <= km) idx = i;
      else break;
    }
    return idx;
  }

  function floatIndexForKm(km) {
    const cps = window.ROUTE_CHECKPOINTS || [];
    const idx = indexForKm(km);
    const segKm = cps[idx] ? (Number(cps[idx].distanceToNextKm) || 0) : 0;
    const frac = segKm > 0 ? Math.min(1, Math.max(0, (km - cumulativeKm[idx]) / segKm)) : 0;
    return idx + frac;
  }

  function kmForFloatIndex(fi) {
    const cps = window.ROUTE_CHECKPOINTS || [];
    const idx = Math.max(0, Math.min(cps.length - 1, Math.floor(fi)));
    const frac = Math.max(0, Math.min(1, fi - idx));
    const segKm = cps[idx] ? (Number(cps[idx].distanceToNextKm) || 0) : 0;
    return Math.min(totalKm, cumulativeKm[idx] + segKm * frac);
  }

  function getSpeedForIndex(idx) {
    if (isJamSimulated) return 0;
    const cp = (window.ROUTE_CHECKPOINTS || [])[idx];
    if (!cp) return 30;
    if (cp.mode === 'arrival') return 0;
    if (cp.mode === 'rickshaw') return 12;
    return DENSITY_DEFAULT_SPEED[cp.trafficDensity] || 35;
  }

  // ---------------------------------------------------------------
  // Decorative scene (parallax) — transform-only per frame
  // ---------------------------------------------------------------

  function recalcScale() {
    if (!busImage) return;
    const width = busImage.getBoundingClientRect().width;
    if (width > 20) pixelsPerMeter = width / BUS_METERS;
    dashPeriodPx = Math.max(60, DASH_PERIOD_METERS * pixelsPerMeter);
    if (roadDashes) {
      roadDashes.style.setProperty('--period', dashPeriodPx.toFixed(1) + 'px');
      roadDashes.style.width = `calc(100% + ${dashPeriodPx.toFixed(1)}px)`;
    }
    if (roadOffset > dashPeriodPx) roadOffset %= dashPeriodPx;
  }

  function seedRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function buildScenery() {
    layers = [];
    createLayer(layerFar, 0.22, 2400, 90, 'far');
    createLayer(layerMid, 0.5, 2400, 140, 'mid');
    createLayer(layerNear, 1.0, 2400, 300, 'near');
    createLayer(layerFore, 1.5, 2400, 200, 'fore');
  }

  function createLayer(el, factor, setW, slotW, kind) {
    if (!el) return;
    el.innerHTML = '';
    const rnd = seedRng(kind.length * 131 + slotW + 7);
    const specs = [];
    const count = Math.max(1, Math.floor(setW / slotW));
    for (let i = 0; i < count; i++) specs.push(makeSpec(i, slotW, kind, rnd));
    for (let pass = 0; pass < 2; pass++) {
      const base = pass * setW;
      specs.forEach((s) => { if (s) renderSpec(el, s, base); });
    }
    el.style.width = (setW * 2) + 'px';
    layers.push({ el, factor, setWidth: setW, offset: 0 });
  }

  function makeSpec(i, slotW, kind, rnd) {
    if (kind === 'fore') {
      const h = 26 + rnd() * 42;
      return { type: 'bush', x: i * slotW + slotW * (0.1 + rnd() * 0.55), w: h * (1.3 + rnd() * 0.9), h };
    }
    if (kind === 'far') {
      if (rnd() < 0.16) return null;
      const w = slotW * (0.55 + rnd() * 0.4);
      const h = 50 + rnd() * 130;
      return { type: 'bld', x: i * slotW + (slotW - w) / 2, w, h };
    }
    if (kind === 'mid') {
      if (rnd() < 0.26) {
        const h = 44 + rnd() * 54;
        return { type: 'tree', x: i * slotW + slotW * 0.3, w: h * 0.6, h };
      }
      const w = slotW * (0.4 + rnd() * 0.42);
      const h = 36 + rnd() * 84;
      return { type: 'bld', x: i * slotW + (slotW - w) / 2, w, h };
    }
    const r = rnd();
    if (r < 0.42) {
      const h = 74 + rnd() * 74;
      return { type: 'tree', x: i * slotW + slotW * (0.15 + rnd() * 0.5), w: h * 0.55, h };
    }
    if (r < 0.72) {
      const h = 92 + rnd() * 96;
      return { type: 'pole', x: i * slotW + slotW * (0.2 + rnd() * 0.5), w: 34, h };
    }
    if (r < 0.86) {
      const h = 42 + rnd() * 22;
      return { type: 'sign', x: i * slotW + slotW * (0.2 + rnd() * 0.5), w: 26, h };
    }
    const h = 80 + rnd() * 56;
    return { type: 'tree', x: i * slotW + slotW * 0.5, w: h * 0.55, h };
  }

  function renderSpec(el, s, base) {
    const d = document.createElement('div');
    d.className = 'sc ' + s.type;
    d.style.left = (s.x + base).toFixed(1) + 'px';
    if (s.type === 'bld') {
      d.style.width = s.w.toFixed(1) + 'px';
      d.style.height = s.h.toFixed(1) + 'px';
    } else if (s.type === 'tree') {
      d.style.width = s.w.toFixed(1) + 'px';
      d.style.height = s.h.toFixed(1) + 'px';
      d.innerHTML = '<i class="tree-trunk"></i><i class="tree-canopy"></i>';
    } else if (s.type === 'pole') {
      d.style.height = s.h.toFixed(1) + 'px';
      d.innerHTML = '<i class="pole-stick"></i><i class="pole-lamp"></i>';
    } else if (s.type === 'bush') {
      d.style.width = s.w.toFixed(1) + 'px';
      d.style.height = s.h.toFixed(1) + 'px';
      d.innerHTML = '<i></i><i></i>';
    } else {
      d.style.height = s.h.toFixed(1) + 'px';
      d.innerHTML = '<i class="sign-stick"></i><i class="sign-board"></i>';
    }
    el.appendChild(d);
  }

  // ---------------------------------------------------------------
  // Route ribbon: distance-proportional, current position at center
  // ---------------------------------------------------------------

  function buildRouteRibbon() {
    routeViewport = document.getElementById('routeViewport');
    routeRibbon = document.getElementById('routeRibbon');
    routeEdgeNext = document.getElementById('routeEdgeNext');
    routeEdgeName = document.getElementById('routeEdgeName');
    routeEdgeDist = document.getElementById('routeEdgeDist');
    if (!routeRibbon) return;

    const cps = window.ROUTE_CHECKPOINTS || [];
    routeRibbon.innerHTML = '';
    routeTicks = [];

    cps.forEach((cp, i) => {
      const tick = document.createElement('button');
      tick.type = 'button';
      tick.className = 'rt-tick';
      tick.setAttribute('aria-label', cp.banglaName);
      tick.innerHTML = '<span class="rt-dot"></span><span class="rt-label"></span>';
      tick.querySelector('.rt-label').textContent = cp.banglaName;
      tick.addEventListener('click', () => {
        coveredKm = cumulativeKm[i];
        updateJourneyUI(true);
      });
      routeRibbon.appendChild(tick);
      routeTicks.push({
        el: tick,
        dot: tick.querySelector('.rt-dot'),
        label: tick.querySelector('.rt-label'),
        cumKm: cumulativeKm[i],
        labelHidden: null,
        state: null,
      });
    });
  }

  function measureRoute() {
    if (!routeViewport || !routeRibbon) return;
    routeWidthPx = routeViewport.clientWidth || 1200;
    pxPerKm = routeWidthPx / VISIBLE_ROUTE_KM;
    routeRibbon.style.width = (totalKm * pxPerKm).toFixed(1) + 'px';
    for (let i = 0; i < routeTicks.length; i++) {
      routeTicks[i].el.style.left = (routeTicks[i].cumKm * pxPerKm).toFixed(2) + 'px';
    }
  }

  // O(1): only a transform write each frame, and only when the value changed.
  let lastRibbonX = null;
  function paintRouteRibbon() {
    if (!routeRibbon) return;
    const center = routeWidthPx / 2;
    const x = Math.round((center - coveredKm * pxPerKm) * 100) / 100;
    if (x === lastRibbonX) return;
    lastRibbonX = x;
    routeRibbon.style.transform = `translate3d(${x}px,0,0)`;
  }

  // ---------------------------------------------------------------
  // Throttled UI refresh (text, classes, labels)
  // ---------------------------------------------------------------

  function setText(el, value) {
    if (el && el.textContent !== value) el.textContent = value;
  }

  function updateJourneyUI(force) {
    const cps = window.ROUTE_CHECKPOINTS || [];
    if (!cps.length) return;
    // In live mode, wait until real, currently-broadcasting data is available
    if (isLiveMode && (!liveArrived || !liveTracking)) return;
    // Skip all work when nothing moved (paused / jammed and no input)
    if (!force && lastUiKm !== null && Math.abs(coveredKm - lastUiKm) < 0.0005) return;
    lastUiKm = coveredKm;

    const km = Math.min(totalKm, Math.max(0, coveredKm));
    const idx = indexForKm(km);
    const segKm = Number(cps[idx].distanceToNextKm) || 0;
    const frac = segKm > 0 ? Math.min(1, (km - cumulativeKm[idx]) / segKm) : 0;
    const nextIdx = Math.min(idx + 1, cps.length - 1);
    const cp = cps[idx];
    const nextCp = cps[nextIdx];

    // Interpolate GPS for the ETA engine
    const interpLat = cp.lat + (nextCp.lat - cp.lat) * frac;
    const interpLng = cp.lng + (nextCp.lng - cp.lng) * frac;
    const speedKmh = isLiveMode
      ? (liveSpeedKmh === null || typeof liveSpeedKmh === 'undefined' ? 0 : liveSpeedKmh)
      : getSpeedForIndex(idx);
    const state = window.EtaEngine.analyzePosition(interpLat, interpLng, speedKmh, cps, isJamSimulated);
    state.closestIndex = idx;
    state.currentCheckpoint = cp;
    state.nextCheckpoint = nextCp;
    state.isGaital = cp.id === 'gaital_bus_stand';
    state.isRickshaw = cp.mode === 'rickshaw' || cp.mode === 'arrival';
    state.isFinalArrival = idx === cps.length - 1;
    lastState = state;

    // 0 km/h for two consecutive samples = genuinely stuck (avoids one bad fix)
    const stopped = isLiveMode
      ? liveZeroStreak >= 2
      : isJamSimulated || state.isStuckInJam;
    const jamActive = stopped;
    state.isStuckInJam = stopped;

    if (state.currentSpeedKmh > 0 && !jamActive && !state.isFinalArrival) {
      roadSpeedKmh = state.currentSpeedKmh;
      if (busImage.className !== 'bus-image bus-moving') busImage.className = 'bus-image bus-moving';
    } else {
      roadSpeedKmh = 0;
      if (busImage.className !== 'bus-image bus-stationary') busImage.className = 'bus-image bus-stationary';
    }

    const remKm = Math.max(0, totalKm - km);
    const pct = Math.max(0, Math.min(100, (km / totalKm) * 100));
    setText(progressPercentageText, `${Math.round(pct)}% সম্পন্ন`);
    setText(distCoveredText, `${km.toFixed(1)} কিমি সম্পন্ন`);
    setText(distRemainingText, `${remKm.toFixed(1)} কিমি বাকি`);
    setText(simCounter, `${idx + 1} / ${cps.length}`);

    // Mode + speed instrument
    document.body.dataset.mode = state.isFinalArrival ? 'arrival' : jamActive ? 'jam' : state.isRickshaw ? 'rickshaw' : 'bus';
    speedBadge.style.setProperty('--speed', jamActive ? 0 : Math.max(0, Math.min(1, (state.currentSpeedKmh || 0) / 80)));

    setText(currentLocationText, cp.banglaName);

    if (state.isFinalArrival) {
      speedBadge.className = 'status-badge badge-speed';
      setText(speedValue, 'গন্তব্যে পৌঁছেছেন');
      updateNextBadge('নিজ বাসা', '৫০ মিটার বাকি · গেট খোলার প্রস্তুতি নিন', 'arrival');
    } else if (jamActive) {
      speedBadge.className = 'status-badge badge-speed jammed';
      setText(speedValue, 'বাসটি ধীর গতিতে চলছে');
      updateNextBadge(nextCp.banglaName, `${cp.distanceToNextKm} কিমি বাকি`, 'jam');
    } else if (state.isRickshaw) {
      speedBadge.className = 'status-badge badge-speed';
      setText(speedValue, 'রিকশায় বাসার দিকে এগোচ্ছে');
      updateNextBadge(nextCp.banglaName, `${Math.max(0, cumulativeKm[nextIdx] - km).toFixed(2)} কিমি বাকি`, 'rickshaw');
    } else {
      speedBadge.className = 'status-badge badge-speed';
      setText(speedValue, `${state.currentSpeedKmh} কিমি/ঘণ্টা গতি`);
      const remMins = Math.max(1, Math.round((state.estimatedMinutesToNext || 5) * (1 - frac)));
      updateNextBadge(nextCp.banglaName, `~${remMins} মিনিট বাকি`, 'bus');
    }

    updateRouteVisuals(idx, km, nextIdx, state);
    syncAudioAssets();

    // Apply the position immediately on a forced update so UI never waits a frame
    if (force) paintRouteRibbon();
  }

  function updateRouteVisuals(idx, km, nextIdx, state) {
    if (!routeTicks.length) return;
    const center = routeWidthPx / 2;

    for (let i = 0; i < routeTicks.length; i++) {
      const t = routeTicks[i];
      const st = i < idx ? 'passed' : i === idx ? 'current' : 'upcoming';
      if (t.state !== st) {
        t.el.classList.remove('passed', 'current', 'upcoming');
        t.el.classList.add(st);
        t.state = st;
      }
    }

    // Label visibility: keep labels that don't overlap, always keep current.
    let lastShown = -1e9;
    const minGap = 92;
    for (let i = 0; i < routeTicks.length; i++) {
      const t = routeTicks[i];
      const x = center + (t.cumKm - km) * pxPerKm;
      const inView = x > -40 && x < routeWidthPx + 40;
      let show = false;
      if (inView) {
        if (i === idx) {
          show = true;
          lastShown = x;
        } else if (x - lastShown >= minGap) {
          show = true;
          lastShown = x;
        }
      }
      const hidden = !show;
      if (t.labelHidden !== hidden) {
        t.el.classList.toggle('label-hidden', hidden);
        t.labelHidden = hidden;
      }
    }

    // Next stop pinned to the right edge when it is off-screen.
    if (routeEdgeNext && routeEdgeName && routeEdgeDist) {
      if (state.isFinalArrival) {
        routeEdgeNext.hidden = true;
      } else {
        const xNext = center + (cumulativeKm[nextIdx] - km) * pxPerKm;
        const offRight = xNext > routeWidthPx - 12;
        if (offRight) {
          routeEdgeNext.hidden = false;
          setText(routeEdgeName, routeTicks[nextIdx] ? window.ROUTE_CHECKPOINTS[nextIdx].banglaName : '');
          const rem = Math.max(0, cumulativeKm[nextIdx] - km);
          setText(routeEdgeDist, `${rem.toFixed(1)} কিমি`);
        } else {
          routeEdgeNext.hidden = true;
        }
      }
    }
  }

  function updateNextBadge(nextName, etaLabel, mode) {
    const key = mode + '|' + nextName + '|' + etaLabel;
    if (nextBadge.dataset.key === key) return;
    nextBadge.dataset.key = key;
    nextBadge.dataset.mode = mode || 'bus';
    nextBadge.innerHTML =
      '<span class="next-eyebrow">পরবর্তী স্টপ</span>' +
      '<strong class="next-name">' + nextName + '</strong>' +
      '<span class="next-eta">' + etaLabel + '</span>';
  }

  // ---------------------------------------------------------------
  // Animation loop
  // ---------------------------------------------------------------

  let lastFrameTime = performance.now();
  function animationLoop(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    // The road and scenery are static. Only the bus animates (via CSS).

    // 1) Curved road stripes move proportionally to bus speed
    if (roadDashPath && roadSpeedKmh > 0.5 && !reduceMotion) {
      const pxPerSec = Math.min(420, Math.max(24, roadSpeedKmh * 5));
      roadDashOffset = (roadDashOffset + pxPerSec * dt) % ROAD_DASH_PERIOD;
      roadDashPath.setAttribute('stroke-dashoffset', roadDashOffset.toFixed(1));
    }

    // 2) Journey advancement (real km)
    if (isAutoDriving && !isJamSimulated && !isLiveMode && coveredKm < totalKm) {
      const idx = indexForKm(coveredKm);
      const speed = getSpeedForIndex(idx);
      if (speed > 0) {
        coveredKm = Math.min(totalKm, coveredKm + (speed / 3600) * dt * SIM_TIME_SCALE);
      }
    }

    // 2) Route ribbon follows the current position (one transform)
    paintRouteRibbon();

    // 4) Expensive UI work on a throttle
    if (now - lastUiAt >= UI_INTERVAL_MS) {
      lastUiAt = now;
      updateJourneyUI(false);
    }

    requestAnimationFrame(animationLoop);
  }

  async function triggerAnnouncement() {
    if (!lastState || !audioConfig.enabled) return;
    const clips = audioPlayer.buildSequence(lastState, audioConfig);
    if (!clips.length) return;
    console.log('Playing voice clips:', clips);
    await audioPlayer.playClipSequence(clips);
  }

  async function manualLocate() {
    // Manual fetch + announcement (the only front-end control)
    if (livePoller) {
      try {
        await livePoller(true); // fetch/update without auto-triggering
      } catch (e) {
        console.warn('Manual fetch failed:', e);
      }
    }
    if (isLiveMode && !liveTracking) return;
    if (audioPlayer.isUnlocked) triggerAnnouncement();
  }

  function ensureKeepAwakePlaying() {
    try {
      if (navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        navigator.wakeLock.request('screen').catch(() => {});
      }
    } catch {}
    if (!keepAwakeVideo) return;
    try {
      keepAwakeVideo.muted = true;
      keepAwakeVideo.loop = true;
      if (keepAwakeVideo.paused) {
        const p = keepAwakeVideo.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {}
  }

  function initKeepAwake() {
    if (keepAwakeVideo) {
      keepAwakeVideo.muted = true;
      keepAwakeVideo.loop = true;
      keepAwakeVideo.onended = () => {
        try {
          keepAwakeVideo.currentTime = 0;
          const p = keepAwakeVideo.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
      };
    }
    ensureKeepAwakePlaying();
    setInterval(() => {
      if (keepAwakeVideo && keepAwakeVideo.paused) ensureKeepAwakePlaying();
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) ensureKeepAwakePlaying();
    });
  }

  function setupEventListeners() {
    if (btnUnlockAudio) {
      btnUnlockAudio.addEventListener('click', () => {
        // Hide immediately — never let audio setup block the UI on slow TVs.
        unlockOverlay.classList.add('hidden');
        resetAnnouncementTimer();
        ensureKeepAwakePlaying();
        void audioPlayer.unlock();
      });
    }

    if (btnSpeakNow) {
      btnSpeakNow.addEventListener('click', () => {
        ensureKeepAwakePlaying();
        void manualLocate();
      });
    }

    audioPlayer.onStatusChange = (isPlaying) => {
      document.body.classList.toggle('is-announcing', isPlaying);
      if (speakBtnText) {
        speakBtnText.textContent = isPlaying
          ? 'ঘোষণা চলছে'
          : (audioConfig.enabled ? 'লোকেশন জানুন' : 'অডিও বন্ধ');
      }
    };

    // Legacy simulation controls (absent in production markup)
    if (btnAutoDrive) {
      btnAutoDrive.addEventListener('click', () => {
        isAutoDriving = !isAutoDriving;
        btnAutoDrive.classList.toggle('active', isAutoDriving);
        if (autoText) autoText.textContent = isAutoDriving ? `অটো চলমান (${SIM_TIME_SCALE}x)` : 'অটো বিরতি';
      });
    }

    if (btnToggleJam) {
      btnToggleJam.addEventListener('click', () => {
        isJamSimulated = !isJamSimulated;
        btnToggleJam.classList.toggle('active', isJamSimulated);
        if (jamText) jamText.textContent = isJamSimulated ? 'জ্যাম চালু আছে' : 'জ্যাম সিমুলেশন';
        updateJourneyUI(true);
      });
    }

    if (btnPrevSim) {
      btnPrevSim.addEventListener('click', () => {
        const idx = indexForKm(coveredKm);
        if (idx > 0) {
          coveredKm = cumulativeKm[idx - 1];
          updateJourneyUI(true);
        }
      });
    }

    if (btnNextSim) {
      btnNextSim.addEventListener('click', () => {
        const cps = window.ROUTE_CHECKPOINTS || [];
        const idx = indexForKm(coveredKm);
        if (idx < cps.length - 1) {
          coveredKm = cumulativeKm[idx + 1];
          updateJourneyUI(true);
        }
      });
    }

    if (btnResetTrip) {
      btnResetTrip.addEventListener('click', () => {
        isJamSimulated = false;
        if (btnToggleJam) btnToggleJam.classList.remove('active');
        if (jamText) jamText.textContent = 'জ্যাম সিমুলেশন';
        coveredKm = 0;
        routeIdx = 0;
        lastAnnouncedIndex = -1;
        updateJourneyUI(true);
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (!unlockOverlay.classList.contains('hidden')) {
          if (btnUnlockAudio) btnUnlockAudio.click();
        } else if (btnSpeakNow) {
          btnSpeakNow.click();
        }
      }
    });
  }

  function resetAnnouncementTimer() {
    if (autoAnnounceTimer) {
      clearInterval(autoAnnounceTimer);
      autoAnnounceTimer = null;
    }
    const isRick = !!(lastState && lastState.isRickshaw);
    if (!isRick && audioConfig.intervalMinutes <= 0) return;
    const interval = isRick
      ? window.BARI_CONFIG.rickshawAnnouncementIntervalMs
      : audioConfig.intervalMinutes * 60 * 1000;
    autoAnnounceTimer = setInterval(() => {
      if (!audioPlayer.isUnlocked || !audioConfig.enabled) return;
      if (isLiveMode && (!liveArrived || !liveTracking)) return;
      triggerAnnouncement();
    }, interval);
  }

  function setLiveStatus(kind, label) {
    liveStatus = kind;
    if (liveState) liveState.textContent = label;
    if (liveChip) {
      liveChip.classList.remove('is-live', 'is-offline', 'is-sim', 'is-idle');
      liveChip.classList.add('is-' + kind);
    }
    if (document.body) document.body.classList.toggle('is-offline', kind === 'offline');
  }

  function checkLiveFreshness() {
    if (!isLiveMode) return;
    if (lastLiveAt && Date.now() - lastLiveAt > 3 * 60 * 1000) {
      setLiveStatus('offline', 'সংযোগ নেই');
    }
  }

  function showNotSharing(message) {
    roadSpeedKmh = 0;
    setText(currentLocationText, message);
    setText(speedValue, '—');
    updateNextBadge('—', 'অপেক্ষায়', 'bus');
    document.body.dataset.mode = 'bus';
    speedBadge.className = 'status-badge badge-speed';
    speedBadge.style.setProperty('--speed', 0);
    if (busImage.className !== 'bus-image bus-stationary') busImage.className = 'bus-image bus-stationary';
  }

  function checkFirebaseConfig() {
    const dbUrl = (window.BARI_CONFIG.firebaseDatabaseUrl || '').trim();
    if (!dbUrl) {
      isLiveMode = false;
      setLiveStatus('sim', 'সিমুলেশন');
      return;
    }
    isLiveMode = true;
    setLiveStatus('idle', 'সংযোগ হচ্ছে…');
    const journeyPath = (window.BARI_CONFIG.journeyPath || 'journey/bj_9c4ff93f92ea037e862cc66b259b0f04a4d0/current').replace(/^\/+|\/+$/g, '');
    const endpoint = `${dbUrl.replace(/\/+$/, '')}/${journeyPath}.json`;
    const pollInterval = window.BARI_CONFIG.busPollIntervalMs || 60000;

    async function pollJourney(suppressAnnounce) {
      try {
        const resp = await fetch(endpoint, { cache: 'no-store' });
        if (!resp.ok) {
          setLiveStatus('offline', 'সংযোগ নেই');
          return;
        }
        const data = await resp.json();

        if (!data) {
          liveTracking = false;
          liveZeroStreak = 0;
          setLiveStatus('idle', 'ডেটা নেই');
          showNotSharing('লোকেশন ডেটা পাওয়া যাচ্ছে না');
          return;
        }

        applyRemoteSettings(data);

        if (!data.isTracking || !data.lat || !data.lng) {
          liveTracking = false;
          liveZeroStreak = 0;
          setLiveStatus('idle', 'শেয়ারিং বন্ধ');
          showNotSharing('অবস্থান শেয়ার করা হচ্ছে না');
          return;
        }

        liveArrived = true;
        liveTracking = true;
        liveSpeedKmh = typeof data.speed === 'number' ? data.speed : null;
        if (typeof liveSpeedKmh === 'number' && liveSpeedKmh <= 0.5) liveZeroStreak += 1;
        else liveZeroStreak = 0;
        lastLiveAt = Date.now();
        setLiveStatus('live', 'লাইভ');

        const cps = window.ROUTE_CHECKPOINTS || [];
        const state = window.EtaEngine.analyzePosition(data.lat, data.lng, data.speed || 0, cps, isJamSimulated);
        if (state) {
          coveredKm = kmForFloatIndex(state.floatIndex);
          updateJourneyUI(true);

          // Announce automatically on reaching a configured major checkpoint
          const idx = indexForKm(coveredKm);
          const stopId = cps[idx] ? cps[idx].id : null;
          if (stopId) {
            if (lastLiveStopId === null) {
              // First payload after load: remember position without announcing
              lastLiveStopId = stopId;
            } else if (stopId !== lastLiveStopId) {
              lastLiveStopId = stopId;
              if (!suppressAnnounce && liveMajorStopIds.indexOf(stopId) !== -1 && audioPlayer.isUnlocked) {
                triggerAnnouncement();
              }
            }
          }
        }

        // Manual announcement triggered from the phone app
        if (typeof data.announceAt === 'number') {
          if (lastAnnounceAt === null) {
            lastAnnounceAt = data.announceAt;
          } else if (data.announceAt !== lastAnnounceAt) {
            lastAnnounceAt = data.announceAt;
            if (!suppressAnnounce && audioPlayer.isUnlocked) triggerAnnouncement();
          }
        }
      } catch (err) {
        setLiveStatus('offline', 'সংযোগ নেই');
        console.warn('Firebase poll error:', err);
      }
    }

    livePoller = pollJourney;
    // Fetch immediately on load, then keep polling (setInterval waits first).
    pollJourney();
    setInterval(pollJourney, pollInterval);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
