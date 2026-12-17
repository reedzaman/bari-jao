/* eslint-disable no-var */
// Bari Jao TV — legacy controller.
// Loaded by tv-web/index.html, the default page served on GitHub Pages.
// ES5 only: no let/const, arrows, classes, template literals, async, fetch, Promise.
// Works on old Chromium and Presto-era engines. No parallax; static scene.
(function () {
  'use strict';

  if (typeof window.console === 'undefined') {
    window.console = { log: function () {}, warn: function () {} };
  }

  var CONFIG = window.BARI_CONFIG || {};
  var ROUTE = window.ROUTE_CHECKPOINTS || [];
  var SHORTCUTS = window.SHORTCUT_CHECKPOINTS || [];
  var HOME = window.HOME_COORDINATES || { lat: 24.447334, lng: 90.767272 };

  var DENSITY_DEFAULT_SPEED = { Extreme: 12, High: 18, Moderate: 26, Low: 35, 'Very Low': 50 };
  var ETA_BASE_SPEED = { Extreme: 12, High: 16, Moderate: 24, Low: 32, 'Very Low': 48 };
  var VISIBLE_ROUTE_KM = 12;
  var SIM_TIME_SCALE = 50;
  var MODE_COLORS = { bus: '#F2A93B', jam: '#E5603E', rickshaw: '#4FB6C4', arrival: '#5BC89A' };

  function byId(id) {
    return document.getElementById(id);
  }

  var stage = byId('stage');
  var unlock = byId('unlock');
  var btnUnlock = byId('btnUnlock');
  var liveChip = byId('liveChip');
  var liveState = byId('liveState');
  var liveClock = byId('liveClock');
  var currentLocation = byId('currentLocation');
  var speedBadge = byId('speedBadge');
  var nextStopEl = byId('nextStop');
  var nextEtaEl = byId('nextEta');
  var captionSquare = byId('captionSquare');
  var progressPctEl = byId('progressPct');
  var distCoveredEl = byId('distCovered');
  var distRemainingEl = byId('distRemaining');
  var routeViewport = byId('routeViewport');
  var routeRibbon = byId('routeRibbon');
  var btnSpeak = byId('btnSpeak');
  var speakBtnText = byId('speakBtnText');
  var settingsSyncTag = byId('settingsSyncTag');
  var settingsSummary = byId('settingsSummary');
  var roadDashPath = byId('roadDashPath');
  var keepAwakeVideo = byId('keepAwakeVideo');

  var ROAD_DASH_PERIOD = 64;
  var SPEED_BUCKETS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80];
  var DEFAULT_AUDIO_CONFIG = {
    enabled: true,
    playChime: true,
    announceLocation: true,
    announceSpeed: true,
    announceNextStop: true,
    announceEta: true,
    announceSpecialAlerts: true,
    intervalMinutes: 15
  };

  var cumulative = [];
  var totalKm = 1;
  var coveredKm = 0;
  var isLive = false;
  var tracking = false;
  var arrived = false;
  var liveSpeed = null;
  var zeroStreak = 0;
  var majorStopIds = [];
  var pushIntervalSec = 30;
  var settingsSynced = false;
  var audioConfig = cloneAudioConfig(DEFAULT_AUDIO_CONFIG);
  var lastStopId = null;
  var lastAnnounceAt = null;
  var lastLiveAt = 0;
  var lastUiKm = -1;
  var lastAnnounceTs = 0;
  var routeTicks = [];
  var pxPerKm = 100;
  var routeWidthPx = 998;
  var hasTransform = false;
  var currentState = null;
  var activeShortcut = null;
  var simTimer = null;
  var livePollNow = null;
  var roadSpeedKmh = 0;
  var roadDashOffset = 0;
  var lastRoadTick = 0;
  var wakeLockSentinel = null;
  var audio = new LegacyAudio();

  // ---------- small helpers ----------

  function setText(el, txt) {
    if (!el) return;
    if (el.textContent !== undefined) {
      if (el.textContent !== txt) el.textContent = txt;
    } else if (el.innerText !== undefined) {
      if (el.innerText !== txt) el.innerText = txt;
    }
  }

  function bn(value) {
    var digits = '০১২৩৪৫৬৭৮৯';
    var s = String(value);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch >= '0' && ch <= '9') out += digits.charAt(Number(ch));
      else out += ch;
    }
    return out;
  }

  function contains(arr, value) {
    if (!arr) return false;
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === value) return true;
    }
    return false;
  }

  function roundBucket(value, min, max, step) {
    if (value <= min) return min;
    if (value >= max) return max;
    return Math.round(value / step) * step;
  }

  function nearestSpeedBucket(value) {
    var v = Number(value) || 0;
    var best = SPEED_BUCKETS[0];
    var bestDiff = Math.abs(v - best);
    for (var i = 1; i < SPEED_BUCKETS.length; i++) {
      var diff = Math.abs(v - SPEED_BUCKETS[i]);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = SPEED_BUCKETS[i];
      }
    }
    return best;
  }

  function cloneAudioConfig(src) {
    var s = (src && typeof src === 'object') ? src : {};
    return {
      enabled: typeof s.enabled === 'boolean' ? s.enabled : DEFAULT_AUDIO_CONFIG.enabled,
      playChime: typeof s.playChime === 'boolean' ? s.playChime : DEFAULT_AUDIO_CONFIG.playChime,
      announceLocation: typeof s.announceLocation === 'boolean' ? s.announceLocation : DEFAULT_AUDIO_CONFIG.announceLocation,
      announceSpeed: typeof s.announceSpeed === 'boolean' ? s.announceSpeed : DEFAULT_AUDIO_CONFIG.announceSpeed,
      announceNextStop: typeof s.announceNextStop === 'boolean' ? s.announceNextStop : DEFAULT_AUDIO_CONFIG.announceNextStop,
      announceEta: typeof s.announceEta === 'boolean' ? s.announceEta : DEFAULT_AUDIO_CONFIG.announceEta,
      announceSpecialAlerts: typeof s.announceSpecialAlerts === 'boolean' ? s.announceSpecialAlerts : DEFAULT_AUDIO_CONFIG.announceSpecialAlerts,
      intervalMinutes: (typeof s.intervalMinutes === 'number' && isFinite(s.intervalMinutes) && s.intervalMinutes >= 0)
        ? s.intervalMinutes
        : DEFAULT_AUDIO_CONFIG.intervalMinutes
    };
  }

  function onOff(v) {
    return v ? 'চালু' : 'বন্ধ';
  }

  function renderSettingsCard() {
    var cfg = audioConfig;
    if (settingsSyncTag) {
      setText(settingsSyncTag, settingsSynced ? 'অ্যাপ সেটিংস' : 'ডিফল্ট সেটিংস');
    }
    if (settingsSummary) {
      var intervalLabel = cfg.intervalMinutes > 0 ? (bn(cfg.intervalMinutes) + ' মি') : 'বন্ধ';
      var parts = [
        'অডিও: ' + onOff(cfg.enabled),
        'চাইম: ' + onOff(cfg.playChime),
        'অবস্থান: ' + onOff(cfg.announceLocation),
        'গতি: ' + onOff(cfg.announceSpeed),
        'পরবর্তী: ' + onOff(cfg.announceNextStop),
        'সময়: ' + onOff(cfg.announceEta),
        'সতর্কতা: ' + onOff(cfg.announceSpecialAlerts),
        'বিরতি: ' + intervalLabel,
        'আপডেট: ' + bn(pushIntervalSec) + ' সে',
        'মেজর স্টপ: ' + bn(majorStopIds.length) + 'টি'
      ];
      setText(settingsSummary, parts.join(' · '));
    }
    if (btnSpeak) {
      btnSpeak.className = cfg.enabled ? 'btnSpeak' : 'btnSpeak isMuted';
    }
    if (!audio.playing) {
      setText(speakBtnText, cfg.enabled ? 'লোকেশন জানুন' : 'অডিও বন্ধ');
    }
  }

  function applyRemoteSettings(data) {
    if (!data || typeof data !== 'object') return;
    var changed = false;
    if (data.audioConfig && typeof data.audioConfig === 'object') {
      audioConfig = cloneAudioConfig(data.audioConfig);
      settingsSynced = true;
      changed = true;
    }
    if (data.majorStopIds && typeof data.majorStopIds.length === 'number') {
      majorStopIds = data.majorStopIds;
      settingsSynced = true;
      changed = true;
    }
    if (typeof data.pushIntervalSec === 'number' && data.pushIntervalSec >= 10) {
      pushIntervalSec = data.pushIntervalSec;
      settingsSynced = true;
      changed = true;
    }
    if (changed) {
      if (!audioConfig.enabled && audio.playing) {
        audio.stop();
      }
      renderSettingsCard();
      preloadNeededAssets();
    }
  }

  // ---------- route model (km based) ----------

  function computeRoute() {
    cumulative = [];
    var total = 0;
    for (var i = 0; i < ROUTE.length; i++) {
      cumulative[i] = total;
      total += Number(ROUTE[i].distanceToNextKm) || 0;
    }
    totalKm = total > 0 ? total : 1;
  }

  function indexForKm(km) {
    var idx = 0;
    for (var i = 0; i < ROUTE.length; i++) {
      if (cumulative[i] <= km) idx = i;
      else break;
    }
    return idx;
  }

  function kmForFloatIndex(fi) {
    var last = ROUTE.length - 1;
    var idx = Math.max(0, Math.min(last, Math.floor(fi)));
    var frac = Math.max(0, Math.min(1, fi - idx));
    var seg = ROUTE[idx] ? (Number(ROUTE[idx].distanceToNextKm) || 0) : 0;
    return Math.min(totalKm, cumulative[idx] + seg * frac);
  }

  function speedForIndex(idx) {
    var cp = ROUTE[idx];
    if (!cp) return 30;
    if (cp.mode === 'arrival') return 0;
    if (cp.mode === 'rickshaw') return 12;
    return DENSITY_DEFAULT_SPEED[cp.trafficDensity] || 35;
  }

  function estimateEta(idx, km, speed, stopped) {
    var cp = ROUTE[idx];
    if (!cp) return null;
    if (cp.mode === 'rickshaw' || cp.mode === 'arrival') return null;
    if (idx >= ROUTE.length - 1) return null;

    var seg = Number(cp.distanceToNextKm) || 0;
    var frac = seg > 0 ? Math.max(0, Math.min(1, (km - cumulative[idx]) / seg)) : 0;
    var remKm = Math.max(0, seg * (1 - frac));
    var base = ETA_BASE_SPEED[cp.trafficDensity] || 35;
    var stopMin = cp.stoppageMinutes || 0;
    var baseMin = remKm / base * 60 + stopMin;
    var eta;

    if (stopped) {
      eta = baseMin * 1.5;
    } else if (speed >= 15) {
      var liveMin = remKm / speed * 60 + stopMin;
      eta = 0.4 * liveMin + 0.6 * baseMin;
    } else {
      eta = baseMin;
    }

    eta = Math.round(eta);
    if (eta < 1) eta = 1;
    return eta;
  }

  // ---------- geo ----------

  function toRad(deg) {
    return deg * Math.PI / 180;
  }

  function distanceMeters(lat1, lon1, lat2, lon2) {
    var R = 6371000;
    var dLat = toRad(lat2 - lat1);
    var dLon = toRad(lon2 - lon1);
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function projectOntoSegment(lat, lng, aLat, aLng, bLat, bLng) {
    var cosLat = Math.cos(toRad((aLat + bLat) / 2));
    var ax = aLng * cosLat;
    var ay = aLat;
    var bx = bLng * cosLat;
    var by = bLat;
    var px = lng * cosLat;
    var py = lat;
    var abx = bx - ax;
    var aby = by - ay;
    var len = abx * abx + aby * aby;
    if (len === 0) {
      return { t: 0, dist: distanceMeters(lat, lng, aLat, aLng) };
    }
    var t = ((px - ax) * abx + (py - ay) * aby) / len;
    t = Math.max(0, Math.min(1, t));
    var pLat = aLat + t * (bLat - aLat);
    var pLng = aLng + t * (bLng - aLng);
    return { t: t, dist: distanceMeters(lat, lng, pLat, pLng) };
  }

  function analyze(lat, lng) {
    if (!ROUTE.length) return null;
    var i;
    var bestNode = 0;
    var bestNodeDist = 1e12;

    for (i = 0; i < ROUTE.length; i++) {
      var d = distanceMeters(lat, lng, ROUTE[i].lat, ROUTE[i].lng);
      if (d < bestNodeDist) {
        bestNodeDist = d;
        bestNode = i;
      }
    }

    var segIdx = Math.min(bestNode, ROUTE.length - 2);
    var segT = 0;
    var bestSeg = 1e12;

    for (i = 0; i < ROUTE.length - 1; i++) {
      var p = projectOntoSegment(lat, lng, ROUTE[i].lat, ROUTE[i].lng, ROUTE[i + 1].lat, ROUTE[i + 1].lng);
      if (p.dist < bestSeg) {
        bestSeg = p.dist;
        segIdx = i;
        segT = p.t;
      }
    }

    var active = segIdx;
    var radius = ROUTE[bestNode].radiusMeters || 150;
    var atBestNode = bestNodeDist <= radius;
    if (atBestNode) {
      active = bestNode;
      if (bestNode < ROUTE.length - 1) {
        segIdx = bestNode;
        segT = 0;
      } else {
        segIdx = ROUTE.length - 2;
        segT = 1;
      }
    }

    // Check rickshaw shortcut geofences unless already at home or inside a local arrival/rickshaw stop.
    var matchedShortcut = null;
    var bestNodeMode = ROUTE[bestNode] ? ROUTE[bestNode].mode : '';
    var distHome = distanceMeters(lat, lng, HOME.lat, HOME.lng);
    var blockedByLocal = distHome <= 90 || (atBestNode && (bestNodeMode === 'arrival' || bestNodeMode === 'rickshaw'));
    if (!blockedByLocal && SHORTCUTS.length) {
      var bestScDist = 1e12;
      for (i = 0; i < SHORTCUTS.length; i++) {
        var sc = SHORTCUTS[i];
        var sd = distanceMeters(lat, lng, sc.lat, sc.lng);
        if (sd <= sc.radiusMeters && sd < bestScDist) {
          bestScDist = sd;
          matchedShortcut = sc;
        }
      }
    }

    if (matchedShortcut) {
      return {
        activeIndex: Math.floor(matchedShortcut.equivalentRouteIndex),
        floatIndex: matchedShortcut.equivalentRouteIndex,
        shortcut: matchedShortcut
      };
    }

    return {
      activeIndex: active,
      floatIndex: (active === ROUTE.length - 1) ? ROUTE.length - 1 : segIdx + segT,
      shortcut: null
    };
  }

  // ---------- layout scaling ----------

  function detectTransform() {
    var s = document.createElement('div').style;
    hasTransform = (s.transform !== undefined) ||
      (s.webkitTransform !== undefined) ||
      (s.OTransform !== undefined) ||
      (s.oTransform !== undefined) ||
      (s.MozTransform !== undefined);
  }

  function fitStage() {
    if (!stage) return;
    var w = window.innerWidth || document.documentElement.clientWidth || 1280;
    var h = window.innerHeight || document.documentElement.clientHeight || 720;
    var scale = Math.min(w / 1280, h / 720);
    if (!isFinite(scale) || scale <= 0) scale = 1;
    if (!hasTransform) return;
    var t = 'scale(' + scale + ')';
    var props = ['transform', 'webkitTransform', 'OTransform', 'oTransform', 'MozTransform'];
    for (var i = 0; i < props.length; i++) {
      if (stage.style[props[i]] !== undefined) stage.style[props[i]] = t;
    }
  }

  // ---------- route ribbon ----------

  function buildRibbon() {
    if (!routeRibbon) return;
    routeRibbon.innerHTML = '';
    var base = document.createElement('div');
    base.className = 'routeBase';
    routeRibbon.appendChild(base);

    routeTicks = [];
    for (var i = 0; i < ROUTE.length; i++) {
      var tick = document.createElement('div');
      tick.className = 'tick upcoming';

      var dot = document.createElement('div');
      dot.className = 'tickDot';

      var label = document.createElement('div');
      label.className = 'tickLabel';
      label.appendChild(document.createTextNode(ROUTE[i].banglaName));

      tick.appendChild(dot);
      tick.appendChild(label);
      routeRibbon.appendChild(tick);

      routeTicks.push({ el: tick, cumKm: cumulative[i], state: 'upcoming', hidden: false });
    }
  }

  function measureRibbon() {
    if (!routeViewport || !routeRibbon) return;
    routeWidthPx = routeViewport.clientWidth || 998;
    pxPerKm = routeWidthPx / VISIBLE_ROUTE_KM;
    routeRibbon.style.width = Math.round(totalKm * pxPerKm) + 'px';
    for (var i = 0; i < routeTicks.length; i++) {
      routeTicks[i].el.style.left = (routeTicks[i].cumKm * pxPerKm).toFixed(1) + 'px';
    }
  }

  function updateRibbon(idx, km) {
    if (!routeTicks.length) return;
    var center = routeWidthPx / 2;
    var x = center - km * pxPerKm;
    routeRibbon.style.left = Math.round(x) + 'px';

    var lastShown = -100000;
    var minGap = 150;

    for (var i = 0; i < routeTicks.length; i++) {
      var t = routeTicks[i];
      var st = i < idx ? 'passed' : (i === idx ? 'current' : 'upcoming');

      if (t.state !== st) {
        t.state = st;
        t.el.className = 'tick ' + st + (t.hidden ? ' hideLabel' : '');
      }

      var tx = center + (t.cumKm - km) * pxPerKm;
      var inView = tx > -60 && tx < routeWidthPx + 60;
      var show = false;

      if (inView) {
        if (i === idx) {
          show = true;
          lastShown = tx;
        } else if (tx - lastShown >= minGap) {
          show = true;
          lastShown = tx;
        }
      }

      var hidden = !show;
      if (t.hidden !== hidden) {
        t.hidden = hidden;
        t.el.className = 'tick ' + st + (hidden ? ' hideLabel' : '');
      }
    }
  }

  // ---------- main UI refresh ----------

  function updateUI(force) {
    if (!ROUTE.length) return;
    if (isLive && (!tracking || !arrived)) return;

    var km = Math.min(totalKm, Math.max(0, coveredKm));
    if (!force && lastUiKm >= 0 && Math.abs(km - lastUiKm) < 0.0005) return;
    lastUiKm = km;

    var idx = indexForKm(km);
    var nextIdx = Math.min(idx + 1, ROUTE.length - 1);
    var cp = ROUTE[idx];
    var nextCp = ROUTE[nextIdx];
    var sc = activeShortcut;

    var speed = isLive ? (liveSpeed === null ? 0 : liveSpeed) : speedForIndex(idx);
    var isArrival = !sc && idx === ROUTE.length - 1;
    var stopped = isLive ? (zeroStreak >= 2) : (speed <= 0 && !isArrival);
    var mode = sc ? 'rickshaw' : (isArrival ? 'arrival' : (stopped ? 'jam' : ((cp.mode === 'rickshaw' || cp.mode === 'arrival') ? 'rickshaw' : 'bus')));

    var pct = totalKm > 0 ? Math.round(km / totalKm * 100) : 0;
    setText(progressPctEl, bn(pct) + '% সম্পন্ন');
    setText(distCoveredEl, bn(km.toFixed(1)) + ' কিমি সম্পন্ন');
    setText(distRemainingEl, bn(Math.max(0, totalKm - km).toFixed(1)) + ' কিমি বাকি');
    setText(currentLocation, sc ? sc.banglaName : cp.banglaName);

    if (sc) {
      setText(speedBadge, 'শর্টকাট · রিকশায় বাসার দিকে এগোচ্ছে');
      setText(nextStopEl, sc.nextStopBanglaName);
      setText(nextEtaEl, 'বিকল্প পথ (রিকশা)');
    } else if (mode === 'arrival') {
      setText(speedBadge, 'গন্তব্যে পৌঁছেছেন');
      setText(nextStopEl, 'নিজ বাসা');
      setText(nextEtaEl, '৫০ মিটার বাকি · গেট খোলার প্রস্তুতি নিন');
    } else if (mode === 'jam') {
      setText(speedBadge, 'বাসটি ধীর গতিতে চলছে');
      setText(nextStopEl, nextCp.banglaName);
      setText(nextEtaEl, bn(cp.distanceToNextKm) + ' কিমি বাকি');
    } else if (mode === 'rickshaw') {
      setText(speedBadge, 'রিকশায় বাসার দিকে এগোচ্ছে');
      setText(nextStopEl, nextCp.banglaName);
      setText(nextEtaEl, bn(Math.max(0, cumulative[nextIdx] - km).toFixed(2)) + ' কিমি বাকি');
    } else {
      setText(speedBadge, bn(Math.round(speed)) + ' কিমি/ঘণ্টা গতি');
      var eta = estimateEta(idx, km, speed, stopped);
      setText(nextStopEl, nextCp.banglaName);
      setText(nextEtaEl, eta ? '~' + bn(eta) + ' মিনিট বাকি' : 'অপেক্ষায়');
    }

    var color = MODE_COLORS[mode] || MODE_COLORS.bus;
    if (captionSquare) captionSquare.style.backgroundColor = color;
    if (nextEtaEl) nextEtaEl.style.color = color;
    if (speedBadge) speedBadge.style.borderColor = (mode === 'jam') ? '#E5603E' : '#22323B';

    currentState = {
      idx: idx,
      km: km,
      cp: cp,
      nextCp: nextCp,
      mode: mode,
      speed: speed,
      stopped: stopped,
      shortcut: sc || null
    };

    roadSpeedKmh = (mode === 'arrival' || stopped) ? 0 : Math.max(0, Number(speed) || 0);

    updateRibbon(idx, km);
    preloadNeededAssets();
  }

  function showIdle(message) {
    currentState = null;
    roadSpeedKmh = 0;
    setText(currentLocation, message);
    setText(speedBadge, '—');
    setText(nextStopEl, '—');
    setText(nextEtaEl, 'অপেক্ষায়');
  }

  // ---------- curved road stripe animation (ES5, speed-driven) ----------

  function startRoadAnimation() {
    if (!roadDashPath) return;
    lastRoadTick = new Date().getTime();
    setInterval(function () {
      var now = new Date().getTime();
      var dt = (now - lastRoadTick) / 1000;
      lastRoadTick = now;
      if (dt <= 0) return;
      if (dt > 0.25) dt = 0.25;
      if (roadSpeedKmh <= 0.5) return;

      // Map bus speed (km/h) to smooth dash velocity along the arched path.
      // Increasing stroke-dashoffset shifts dashes right -> left for our right-facing bus.
      var pxPerSec = Math.min(420, Math.max(24, roadSpeedKmh * 5));
      roadDashOffset = (roadDashOffset + pxPerSec * dt) % ROAD_DASH_PERIOD;
      roadDashPath.setAttribute('stroke-dashoffset', roadDashOffset.toFixed(1));
    }, 33);
  }

  // ---------- keep TV screen awake (looping video + optional Wake Lock) ----------

  function requestNativeWakeLock() {
    try {
      if (navigator && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
        var req = navigator.wakeLock.request('screen');
        if (req && typeof req.then === 'function') {
          req.then(function (sentinel) {
            wakeLockSentinel = sentinel;
          }, function () {});
        }
      }
    } catch (_e) {}
  }

  function ensureKeepAwakePlaying() {
    requestNativeWakeLock();
    if (!keepAwakeVideo) return;
    try {
      keepAwakeVideo.muted = true;
      keepAwakeVideo.loop = true;
      if (keepAwakeVideo.paused) {
        var p = keepAwakeVideo.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (_e) {}
  }

  function initKeepAwake() {
    if (keepAwakeVideo) {
      keepAwakeVideo.muted = true;
      keepAwakeVideo.loop = true;
      // Fallback for old TV browsers that ignore the loop attribute
      keepAwakeVideo.onended = function () {
        try {
          keepAwakeVideo.currentTime = 0;
          var p = keepAwakeVideo.play();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (_e) {}
      };
    }

    ensureKeepAwakePlaying();

    // Watchdog: resume keep-awake video if TV browser ever pauses it
    setInterval(function () {
      if (keepAwakeVideo && keepAwakeVideo.paused) {
        ensureKeepAwakePlaying();
      }
    }, 15000);

    if (document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) ensureKeepAwakePlaying();
      });
    }
  }

  // ---------- audio ----------

  function LegacyAudio() {
    this.queue = [];
    this.playing = false;
    this.unlocked = false;
    this.el = null;
    this.cache = {};
    this.onStatus = null;
  }

  LegacyAudio.prototype.ensure = function () {
    if (!this.el) {
      var el = document.createElement('audio');
      el.preload = 'auto';
      this.el = el;
    }
    return this.el;
  };

  LegacyAudio.prototype.syncPreload = function (files) {
    var keep = {};
    var i;
    if (files && files.length) {
      for (i = 0; i < files.length; i++) {
        var f = files[i];
        keep[f] = true;
        if (!this.cache[f]) {
          try {
            var a = document.createElement('audio');
            a.preload = 'auto';
            a.src = 'audio/' + f;
            this.cache[f] = a;
          } catch (_e) {}
        }
      }
    }
    for (var k in this.cache) {
      if (this.cache.hasOwnProperty(k) && !keep[k]) {
        delete this.cache[k];
      }
    }
  };

  LegacyAudio.prototype.play = function (list) {
    if (!this.unlocked) return false;
    if (!list || !list.length) return false;
    this.queue = list.slice(0);
    this.playing = true;
    if (this.onStatus) this.onStatus(true);
    this._next();
    return true;
  };

  LegacyAudio.prototype._next = function () {
    var self = this;
    if (!this.playing || !this.queue.length) {
      this.playing = false;
      if (this.onStatus) this.onStatus(false);
      return;
    }
    var file = this.queue.shift();
    var el = this.ensure();
    el.onended = function () { self._next(); };
    el.onerror = function () { self._next(); };
    try {
      el.src = 'audio/' + file;
    } catch (_e) {
      self._next();
      return;
    }
    try {
      var p = el.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (_e) {
      self._next();
    }
  };

  LegacyAudio.prototype.stop = function () {
    this.playing = false;
    this.queue = [];
    if (this.el) {
      try { this.el.pause(); } catch (_e) {}
    }
    if (this.onStatus) this.onStatus(false);
  };

  function buildSequence(st, cfg) {
    var c = cfg || audioConfig;
    if (!st || !c || !c.enabled) return [];
    var content = [];

    if (st.mode === 'arrival') {
      if (c.announceSpecialAlerts) {
        content.push('special_final_50m.mp3');
      } else if (c.announceLocation && st.cp && st.cp.audioId) {
        content.push('prefix_location.mp3');
        content.push(st.cp.audioId + '.mp3');
      }
    } else if (st.cp && st.cp.id === 'gaital_bus_stand') {
      if (c.announceSpecialAlerts) {
        content.push('special_gaital.mp3');
      } else if (c.announceLocation && st.cp.audioId) {
        content.push('prefix_location.mp3');
        content.push(st.cp.audioId + '.mp3');
      }
    } else if (st.shortcut) {
      if (st.shortcut.announcementAudioId) {
        content.push(st.shortcut.announcementAudioId + '.mp3');
      } else if (c.announceLocation) {
        content.push('prefix_location.mp3');
        if (st.shortcut.audioId) content.push(st.shortcut.audioId + '.mp3');
        content.push('rikshaw_moving.mp3');
      }
    } else if (st.mode === 'rickshaw') {
      if (c.announceLocation) {
        content.push('prefix_location.mp3');
        if (st.cp && st.cp.audioId) content.push(st.cp.audioId + '.mp3');
        content.push('rikshaw_moving.mp3');
      }
    } else {
      if (c.announceLocation) {
        content.push('prefix_location.mp3');
        if (st.cp && st.cp.audioId) content.push(st.cp.audioId + '.mp3');
      }

      if (c.announceSpeed) {
        if (st.stopped) {
          content.push('speed_jam.mp3');
        } else {
          content.push('speed_' + nearestSpeedBucket(st.speed || 30) + '.mp3');
        }
      }

      if (c.announceNextStop && st.nextCp) {
        content.push('prefix_next_stop.mp3');
        if (st.nextCp.audioId) content.push(st.nextCp.audioId + '.mp3');
      }

      if (c.announceEta) {
        var eta = estimateEta(st.idx, st.km, st.speed, st.stopped);
        if (eta) content.push('eta_' + roundBucket(eta, 5, 60, 5) + '.mp3');
      }
    }

    if (!content.length) return [];
    var clips = [];
    if (c.playChime) clips.push('prefix_intro_chime.wav');
    for (var i = 0; i < content.length; i++) clips.push(content[i]);
    return clips;
  }

  function preloadNeededAssets() {
    if (!audioConfig.enabled) {
      audio.syncPreload([]);
      return;
    }
    var needed = [];
    if (audioConfig.playChime) needed.push('prefix_intro_chime.wav');
    if (currentState) {
      var seq = buildSequence(currentState, audioConfig);
      for (var i = 0; i < seq.length; i++) {
        if (!contains(needed, seq[i])) needed.push(seq[i]);
      }
      if (audioConfig.announceSpeed && !contains(needed, 'speed_jam.mp3')) {
        needed.push('speed_jam.mp3');
      }
    }
    audio.syncPreload(needed);
  }

  function announce() {
    if (!audio.unlocked || !currentState || !audioConfig.enabled) return;
    if (isLive && (!tracking || !arrived)) return;
    var seq = buildSequence(currentState, audioConfig);
    if (seq.length) audio.play(seq);
  }

  function checkPeriodicAnnounce() {
    if (!audio.unlocked || !currentState || !audioConfig.enabled) return;
    if (isLive && (!tracking || !arrived)) return;
    var interval;
    if (currentState.mode === 'rickshaw') {
      interval = CONFIG.rickshawAnnouncementIntervalMs || 120000;
    } else {
      if (audioConfig.intervalMinutes <= 0) return;
      interval = audioConfig.intervalMinutes * 60 * 1000;
    }
    var now = new Date().getTime();
    if (!lastAnnounceTs) {
      lastAnnounceTs = now;
      return;
    }
    if (now - lastAnnounceTs >= interval) {
      lastAnnounceTs = now;
      announce();
    }
  }

  // ---------- live data ----------

  function setStatus(kind, label) {
    setText(liveState, label);
    if (liveChip) liveChip.className = 'liveChip is-' + kind;
  }

  function onLiveData(data) {
    if (data === null || typeof data === 'undefined') {
      tracking = false;
      zeroStreak = 0;
      setStatus('idle', 'ডেটা নেই');
      showIdle('লোকেশন ডেটা পাওয়া যাচ্ছে না');
      return;
    }

    applyRemoteSettings(data);

    if (!data.isTracking || !data.lat || !data.lng) {
      tracking = false;
      zeroStreak = 0;
      setStatus('idle', 'শেয়ারিং বন্ধ');
      showIdle('অবস্থান শেয়ার করা হচ্ছে না');
      return;
    }

    arrived = true;
    tracking = true;
    liveSpeed = (typeof data.speed === 'number') ? data.speed : null;
    if (liveSpeed !== null && liveSpeed <= 0.5) zeroStreak += 1;
    else zeroStreak = 0;
    lastLiveAt = new Date().getTime();
    setStatus('live', 'লাইভ');

    var a = analyze(data.lat, data.lng);
    if (a) {
      activeShortcut = a.shortcut || null;
      coveredKm = kmForFloatIndex(a.floatIndex);
      updateUI(true);

      var idx = indexForKm(coveredKm);
      var stopId = activeShortcut ? activeShortcut.id : (ROUTE[idx] ? ROUTE[idx].id : null);
      if (stopId) {
        if (lastStopId === null) {
          lastStopId = stopId;
        } else if (stopId !== lastStopId) {
          lastStopId = stopId;
          if (audio.unlocked && (activeShortcut || contains(majorStopIds, stopId))) announce();
        }
      }
    }

    if (typeof data.announceAt === 'number') {
      if (lastAnnounceAt === null) {
        lastAnnounceAt = data.announceAt;
      } else if (data.announceAt !== lastAnnounceAt) {
        lastAnnounceAt = data.announceAt;
        if (audio.unlocked) announce();
      }
    }
  }

  function fetchJson(url, cb) {
    var xhr = new XMLHttpRequest();
    var sep = url.indexOf('?') === -1 ? '?' : '&';
    var bustedUrl = url + sep + '_t=' + new Date().getTime();
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        var data = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch (_e) {
          data = null;
        }
        cb(null, data);
      } else {
        cb(new Error('http ' + xhr.status), null);
      }
    };
    try {
      xhr.open('GET', bustedUrl, true);
      xhr.send(null);
    } catch (e2) {
      cb(e2, null);
    }
  }

  function startLive() {
    var dbUrl = (CONFIG.firebaseDatabaseUrl || '').replace(/^\s+|\s+$/g, '');
    if (!dbUrl) {
      isLive = false;
      setStatus('sim', 'সিমুলেশন');
      startSimulation();
      return;
    }

    isLive = true;
    setStatus('idle', 'সংযোগ হচ্ছে…');
    showIdle('সংযোগ হচ্ছে…');

    var path = (CONFIG.journeyPath || 'journey/bj_9c4ff93f92ea037e862cc66b259b0f04a4d0/current')
      .replace(/^\/+|\/+$/g, '');
    var endpoint = dbUrl.replace(/\/+$/, '') + '/' + path + '.json';
    var interval = CONFIG.busPollIntervalMs || 60000;

    function poll(afterCb) {
      fetchJson(endpoint, function (err, data) {
        if (err) {
          setStatus('offline', 'সংযোগ নেই');
          if (afterCb) afterCb();
          return;
        }
        onLiveData(data);
        if (afterCb) afterCb();
      });
    }

    livePollNow = poll;
    poll();
    setInterval(function () { poll(); }, interval);
  }

  function startSimulation() {
    if (simTimer) clearInterval(simTimer);
    var step = 0.5;
    simTimer = setInterval(function () {
      var idx = indexForKm(coveredKm);
      var sp = speedForIndex(idx);
      if (sp > 0 && coveredKm < totalKm) {
        coveredKm = Math.min(totalKm, coveredKm + (sp / 3600) * step * SIM_TIME_SCALE);
      }
      updateUI(true);
    }, step * 1000);
  }

  // ---------- clock ----------

  function startClock() {
    function tick() {
      var now = new Date();
      var hh = ('0' + now.getHours()).slice(-2);
      var mm = ('0' + now.getMinutes()).slice(-2);
      setText(liveClock, bn(hh) + ':' + bn(mm));
    }
    tick();
    setInterval(tick, 15000);
  }

  // ---------- events ----------

  function bindEvents() {
    if (btnUnlock) {
      btnUnlock.onclick = function () {
        if (unlock) unlock.className = 'off';
        audio.unlocked = true;
        lastAnnounceTs = new Date().getTime();
        ensureKeepAwakePlaying();
        if (audioConfig.enabled && audioConfig.playChime) {
          audio.play(['prefix_intro_chime.wav']);
        }
      };
    }

    if (btnSpeak) {
      btnSpeak.onclick = function () {
        ensureKeepAwakePlaying();
        if (livePollNow) {
          livePollNow(function () {
            if (audio.unlocked && audioConfig.enabled) announce();
          });
        } else if (audio.unlocked && audioConfig.enabled) {
          announce();
        }
      };
    }

    audio.onStatus = function (playing) {
      if (playing) {
        setText(speakBtnText, 'ঘোষণা চলছে');
      } else {
        setText(speakBtnText, audioConfig.enabled ? 'লোকেশন জানুন' : 'অডিও বন্ধ');
      }
    };

    window.addEventListener('keydown', function (e) {
      var key = e.keyCode || e.which;
      if (key !== 13) return;
      if (unlock && unlock.className !== 'off') {
        if (btnUnlock) btnUnlock.onclick();
      } else if (btnSpeak) {
        btnSpeak.onclick();
      }
    });
  }

  function onResize() {
    fitStage();
    measureRibbon();
    updateUI(true);
  }

  // ---------- init ----------

  function init() {
    detectTransform();
    computeRoute();
    buildRibbon();
    startClock();
    fitStage();
    measureRibbon();
    bindEvents();
    renderSettingsCard();
    initKeepAwake();
    startRoadAnimation();
    startLive();
    updateUI(true);

    if (window.addEventListener) {
      window.addEventListener('resize', onResize);
      window.addEventListener('load', onResize);
    }
    setTimeout(onResize, 600);

    setInterval(checkPeriodicAnnounce, 5000);

    setInterval(function () {
      if (!isLive) return;
      if (lastLiveAt && new Date().getTime() - lastLiveAt > 180000) {
        setStatus('offline', 'সংযোগ নেই');
      }
    }, 10000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
