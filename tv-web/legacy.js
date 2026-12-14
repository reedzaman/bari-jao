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

  var cumulative = [];
  var totalKm = 1;
  var coveredKm = 0;
  var isLive = false;
  var tracking = false;
  var arrived = false;
  var liveSpeed = null;
  var zeroStreak = 0;
  var majorStopIds = [];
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
  var simTimer = null;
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
    if (bestNodeDist <= radius) {
      active = bestNode;
      if (bestNode < ROUTE.length - 1) {
        segIdx = bestNode;
        segT = 0;
      } else {
        segIdx = ROUTE.length - 2;
        segT = 1;
      }
    }

    return {
      activeIndex: active,
      floatIndex: (active === ROUTE.length - 1) ? ROUTE.length - 1 : segIdx + segT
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

    var speed = isLive ? (liveSpeed === null ? 0 : liveSpeed) : speedForIndex(idx);
    var isArrival = idx === ROUTE.length - 1;
    var stopped = isLive ? (zeroStreak >= 2) : (speed <= 0 && !isArrival);
    var mode = isArrival ? 'arrival' : (stopped ? 'jam' : ((cp.mode === 'rickshaw' || cp.mode === 'arrival') ? 'rickshaw' : 'bus'));

    var pct = totalKm > 0 ? Math.round(km / totalKm * 100) : 0;
    setText(progressPctEl, bn(pct) + '% সম্পন্ন');
    setText(distCoveredEl, bn(km.toFixed(1)) + ' কিমি সম্পন্ন');
    setText(distRemainingEl, bn(Math.max(0, totalKm - km).toFixed(1)) + ' কিমি বাকি');
    setText(currentLocation, cp.banglaName);

    if (mode === 'arrival') {
      setText(speedBadge, 'গন্তব্যে পৌঁছেছেন');
      setText(nextStopEl, 'নিজ বাসা');
      setText(nextEtaEl, '৫০ মিটার বাকি · গেট খোলার প্রস্তুতি নিন');
    } else if (mode === 'jam') {
      setText(speedBadge, 'বাসটি এখন জ্যামে আটকে আছে');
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
      stopped: stopped
    };

    updateRibbon(idx, km);
  }

  function showIdle(message) {
    currentState = null;
    setText(currentLocation, message);
    setText(speedBadge, '—');
    setText(nextStopEl, '—');
    setText(nextEtaEl, 'অপেক্ষায়');
  }

  // ---------- audio ----------

  function LegacyAudio() {
    this.queue = [];
    this.playing = false;
    this.unlocked = false;
    this.el = null;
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

  LegacyAudio.prototype.play = function (list) {
    if (!this.unlocked) return false;
    this.queue = list ? list.slice(0) : [];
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

  function buildSequence(st) {
    if (!st) return [];
    var clips = ['prefix_intro_chime.wav'];

    if (st.mode === 'arrival') {
      clips.push('special_final_50m.mp3');
      return clips;
    }
    if (st.cp && st.cp.id === 'gaital_bus_stand') {
      clips.push('special_gaital.mp3');
      return clips;
    }
    if (st.mode === 'rickshaw') {
      clips.push('prefix_location.mp3');
      if (st.cp && st.cp.audioId) clips.push(st.cp.audioId + '.mp3');
      clips.push('rikshaw_moving.mp3');
      return clips;
    }

    clips.push('prefix_location.mp3');
    if (st.cp && st.cp.audioId) clips.push(st.cp.audioId + '.mp3');

    if (st.stopped) {
      clips.push('speed_jam.mp3');
    } else {
      clips.push('speed_' + roundBucket(st.speed || 30, 5, 80, 5) + '.mp3');
    }

    if (st.nextCp) {
      clips.push('prefix_next_stop.mp3');
      if (st.nextCp.audioId) clips.push(st.nextCp.audioId + '.mp3');
    }

    var eta = estimateEta(st.idx, st.km, st.speed, st.stopped);
    if (eta) clips.push('eta_' + roundBucket(eta, 5, 60, 5) + '.mp3');

    return clips;
  }

  function announce() {
    if (!audio.unlocked || !currentState) return;
    if (isLive && (!tracking || !arrived)) return;
    audio.play(buildSequence(currentState));
  }

  function checkPeriodicAnnounce() {
    if (!audio.unlocked || !currentState) return;
    if (isLive && (!tracking || !arrived)) return;
    var interval = currentState.mode === 'rickshaw'
      ? (CONFIG.rickshawAnnouncementIntervalMs || 120000)
      : (CONFIG.busAnnouncementIntervalMs || 900000);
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
    majorStopIds = (data.majorStopIds && data.majorStopIds.length) ? data.majorStopIds : [];
    lastLiveAt = new Date().getTime();
    setStatus('live', 'লাইভ');

    var a = analyze(data.lat, data.lng);
    if (a) {
      coveredKm = kmForFloatIndex(a.floatIndex);
      updateUI(true);

      var idx = indexForKm(coveredKm);
      var stopId = ROUTE[idx] ? ROUTE[idx].id : null;
      if (stopId) {
        if (lastStopId === null) {
          lastStopId = stopId;
        } else if (stopId !== lastStopId) {
          lastStopId = stopId;
          if (audio.unlocked && contains(majorStopIds, stopId)) announce();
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
      xhr.open('GET', url, true);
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

    function poll() {
      fetchJson(endpoint, function (err, data) {
        if (err) {
          setStatus('offline', 'সংযোগ নেই');
          return;
        }
        onLiveData(data);
      });
    }

    poll();
    setInterval(poll, interval);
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
        audio.play(['prefix_intro_chime.wav']);
      };
    }

    if (btnSpeak) {
      btnSpeak.onclick = function () {
        if (audio.unlocked) announce();
      };
    }

    audio.onStatus = function (playing) {
      setText(speakBtnText, playing ? 'ঘোষণা চলছে' : 'লোকেশন জানুন');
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
