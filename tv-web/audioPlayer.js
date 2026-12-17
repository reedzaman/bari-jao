// Gapless Audio Announcement Engine for Bari Jao (Dynamically Configurable)
(function (global) {
  'use strict';

  const DEFAULT_CONFIG = {
    enabled: true,
    playChime: true,
    announceLocation: true,
    announceSpeed: true,
    announceNextStop: true,
    announceEta: true,
    announceSpecialAlerts: true,
    intervalMinutes: 15,
  };

  function normalizeConfig(cfg) {
    const src = cfg && typeof cfg === 'object' ? cfg : {};
    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_CONFIG.enabled,
      playChime: typeof src.playChime === 'boolean' ? src.playChime : DEFAULT_CONFIG.playChime,
      announceLocation: typeof src.announceLocation === 'boolean' ? src.announceLocation : DEFAULT_CONFIG.announceLocation,
      announceSpeed: typeof src.announceSpeed === 'boolean' ? src.announceSpeed : DEFAULT_CONFIG.announceSpeed,
      announceNextStop: typeof src.announceNextStop === 'boolean' ? src.announceNextStop : DEFAULT_CONFIG.announceNextStop,
      announceEta: typeof src.announceEta === 'boolean' ? src.announceEta : DEFAULT_CONFIG.announceEta,
      announceSpecialAlerts:
        typeof src.announceSpecialAlerts === 'boolean' ? src.announceSpecialAlerts : DEFAULT_CONFIG.announceSpecialAlerts,
      intervalMinutes:
        typeof src.intervalMinutes === 'number' && Number.isFinite(src.intervalMinutes) && src.intervalMinutes >= 0
          ? src.intervalMinutes
          : DEFAULT_CONFIG.intervalMinutes,
    };
  }

  class BariAudioPlayer {
    constructor() {
      this.audioQueue = [];
      this.isPlaying = false;
      this.isUnlocked = false;
      this.currentAudio = null;
      this.onStatusChange = null;
      this.config = normalizeConfig(DEFAULT_CONFIG);
      this.preloaded = new Map();
    }

    setConfig(cfg) {
      this.config = normalizeConfig(cfg);
      if (!this.config.enabled) {
        if (this.isPlaying) this.stop();
        this.preloaded.clear();
      }
      return this.config;
    }

    /**
     * Dynamically preload only the assets needed for the current settings & state.
     */
    syncPreload(clipFilenames) {
      if (!this.config.enabled || !Array.isArray(clipFilenames) || !clipFilenames.length) {
        this.preloaded.clear();
        return;
      }
      const keep = new Set(clipFilenames);
      for (const key of this.preloaded.keys()) {
        if (!keep.has(key)) this.preloaded.delete(key);
      }
      for (const filename of keep) {
        if (!this.preloaded.has(filename)) {
          try {
            const a = new Audio(`audio/${filename}`);
            a.preload = 'auto';
            this.preloaded.set(filename, a);
          } catch (e) {
            console.warn(`Audio preload warning on ${filename}:`, e);
          }
        }
      }
    }

    /**
     * Unlock audio on TV browser (user click / remote OK button)
     */
    async unlock() {
      // Mark unlocked first and never await audio playback here.
      this.isUnlocked = true;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
        }
        if (this.config.enabled && this.config.playChime) {
          void this.playChimeOnly();
        }
      } catch (e) {
        console.warn('Audio unlock warning:', e);
      }
      return true;
    }

    playChimeOnly() {
      if (!this.config.enabled || !this.config.playChime) return Promise.resolve(false);
      return this.playClipSequence(['prefix_intro_chime.wav']);
    }

    /**
     * Build the audio clip sequence dynamically based on journey state and app audioConfig.
     */
    buildSequence(state, configOverride) {
      const cfg = configOverride ? normalizeConfig(configOverride) : this.config;
      if (!state || !cfg.enabled) return [];

      const content = [];

      // 1. Final Destination Alert (50m from home)
      if (state.isFinalArrival) {
        if (cfg.announceSpecialAlerts) {
          content.push('special_final_50m.mp3');
        } else if (cfg.announceLocation && state.currentCheckpoint && state.currentCheckpoint.audioId) {
          content.push('prefix_location.mp3');
          content.push(`${state.currentCheckpoint.audioId}.mp3`);
        }
      }
      // 2. Gaital Bus Stand (Transit switch from Bus to Rickshaw)
      else if (state.isGaital || (state.currentCheckpoint && state.currentCheckpoint.id === 'gaital_bus_stand')) {
        if (cfg.announceSpecialAlerts) {
          content.push('special_gaital.mp3');
        } else if (cfg.announceLocation && state.currentCheckpoint && state.currentCheckpoint.audioId) {
          content.push('prefix_location.mp3');
          content.push(`${state.currentCheckpoint.audioId}.mp3`);
        }
      }
      // 2.5. Active Rickshaw Shortcut (Bailey Bridge or Shogra -> Gorosthan er Mor -> Shikkhok Polli)
      else if (state.shortcut) {
        if (state.shortcut.announcementAudioId) {
          content.push(`${state.shortcut.announcementAudioId}.mp3`);
        } else if (cfg.announceLocation) {
          content.push('prefix_location.mp3');
          if (state.shortcut.audioId) content.push(`${state.shortcut.audioId}.mp3`);
          content.push('rikshaw_moving.mp3');
        }
      }
      // 3. Rickshaw Phase (Inside Kishoreganj town)
      else if (state.isRickshaw) {
        if (cfg.announceLocation) {
          content.push('prefix_location.mp3');
          if (state.currentCheckpoint && state.currentCheckpoint.audioId) {
            content.push(`${state.currentCheckpoint.audioId}.mp3`);
          }
          content.push('rikshaw_moving.mp3');
        }
      }
      // 4. Highway Bus Phase
      else {
        if (cfg.announceLocation) {
          content.push('prefix_location.mp3');
          if (state.currentCheckpoint && state.currentCheckpoint.audioId) {
            content.push(`${state.currentCheckpoint.audioId}.mp3`);
          }
        }

        // Speed ("বাসের বর্তমান গতি ... কিলোমিটার প্রতি ঘণ্টা" বা "বাসটি ধীর গতিতে চলছে")
        if (cfg.announceSpeed) {
          if (state.isStuckInJam) {
            content.push('speed_jam.mp3');
          } else {
            const speedBucket = state.audioRoundedSpeed || 30;
            content.push(`speed_${speedBucket}.mp3`);
          }
        }

        if (cfg.announceNextStop && state.nextCheckpoint) {
          content.push('prefix_next_stop.mp3');
          if (state.nextCheckpoint.audioId) {
            content.push(`${state.nextCheckpoint.audioId}.mp3`);
          }
        }

        if (cfg.announceEta && state.audioRoundedMinutes) {
          content.push(`eta_${state.audioRoundedMinutes}.mp3`);
        }
      }

      if (!content.length) return [];
      const clips = [];
      if (cfg.playChime) clips.push('prefix_intro_chime.wav');
      return clips.concat(content);
    }

    /**
     * Play an array of clip filenames sequentially
     */
    async playClipSequence(clipFilenames) {
      if (!this.isUnlocked || !this.config.enabled) {
        return false;
      }
      if (!clipFilenames || !clipFilenames.length) {
        return false;
      }

      if (this.isPlaying) {
        this.stop();
      }

      this.isPlaying = true;
      if (this.onStatusChange) this.onStatusChange(true, clipFilenames);

      for (let i = 0; i < clipFilenames.length; i++) {
        if (!this.isPlaying || !this.config.enabled) break;
        const filename = clipFilenames[i];
        const audioUrl = `audio/${filename}`;
        try {
          await this.playSingleClip(audioUrl, filename);
        } catch (err) {
          console.warn(`Failed to play clip: ${filename}`, err);
        }
      }

      this.isPlaying = false;
      if (this.onStatusChange) this.onStatusChange(false, []);
      return true;
    }

    playSingleClip(url, filename) {
      return new Promise((resolve) => {
        const cached = filename ? this.preloaded.get(filename) : null;
        const audio = cached || new Audio(url);
        try {
          audio.currentTime = 0;
        } catch {
          // ignore if metadata not loaded yet
        }
        this.currentAudio = audio;

        const finish = () => {
          audio.onended = null;
          audio.onerror = null;
          if (this.currentAudio === audio) this.currentAudio = null;
          resolve();
        };

        audio.onended = finish;
        audio.onerror = (e) => {
          console.warn(`Audio load error on ${url}`, e);
          finish();
        };

        audio.play().catch((e) => {
          console.warn(`Autoplay blocked: ${url}`, e);
          finish();
        });
      });
    }

    stop() {
      this.isPlaying = false;
      if (this.currentAudio) {
        this.currentAudio.pause();
        this.currentAudio = null;
      }
      if (this.onStatusChange) this.onStatusChange(false, []);
    }
  }

  BariAudioPlayer.DEFAULT_CONFIG = DEFAULT_CONFIG;
  global.BariAudioPlayer = BariAudioPlayer;
})(typeof window !== 'undefined' ? window : global);
