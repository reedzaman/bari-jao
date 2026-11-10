// Gapless Audio Announcement Engine for Bari Jao TV Dashboard
(function (global) {
  'use strict';

  class BariAudioPlayer {
    constructor() {
      this.audioQueue = [];
      this.isPlaying = false;
      this.isUnlocked = false;
      this.audioCache = new Map();
      this.currentAudio = null;
      this.onStatusChange = null;
    }

    /**
     * Unlock audio on TV browser (must be called from user click / remote OK button)
     */
    async unlock() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
        }
        this.isUnlocked = true;
        // Play welcome chime
        await this.playChimeOnly();
        return true;
      } catch (e) {
        console.warn('Audio unlock warning:', e);
        this.isUnlocked = true;
        return true;
      }
    }

    playChimeOnly() {
      return this.playClipSequence(['prefix_intro_chime.wav']);
    }

    /**
     * Build the audio clip sequence based on journey state
     */
    buildSequence(state) {
      if (!state) return [];
      const clips = ['prefix_intro_chime.wav'];

      // 1. Final Destination Alert (50m from home)
      if (state.isFinalArrival) {
        clips.push('special_final_50m.mp3');
        return clips;
      }

      // 2. Gaital Bus Stand (Transit switch from Bus to Rickshaw)
      if (state.closestIndex === 28) {
        clips.push('special_gaital.mp3');
        return clips;
      }

      // 3. Rickshaw Phase (Inside Kishoreganj town)
      // "Time estimation and speed is not necessary afterward. Just the location will be told."
      if (state.isRickshaw) {
        clips.push('prefix_location.mp3');
        clips.push(`${state.currentCheckpoint.audioId}.mp3`);
        clips.push('rikshaw_moving.mp3');
        return clips;
      }

      // 4. Highway Bus Phase
      // Sentence 1: Location
      clips.push('prefix_location.mp3');
      clips.push(`${state.currentCheckpoint.audioId}.mp3`);

      // Sentence 2: Speed / Traffic status
      if (state.isStuckInJam) {
        clips.push('speed_stuck_jam.mp3');
      } else {
        const speedVal = state.audioRoundedSpeed || 30;
        clips.push('prefix_speed.mp3');
        clips.push(`num_${speedVal}.mp3`);
        clips.push('suffix_kmh.mp3');
      }

      // Sentence 3: Next Stop
      if (state.nextCheckpoint) {
        clips.push('prefix_next_stop.mp3');
        clips.push(`${state.nextCheckpoint.audioId}.mp3`);
      }

      // Sentence 4: Estimated Duration to Next Stop
      if (state.audioRoundedMinutes) {
        clips.push('prefix_eta_duration.mp3');
        clips.push(`num_${state.audioRoundedMinutes}.mp3`);
        clips.push('suffix_minute.mp3');
      }

      // Sentence 5: Target Clock Time
      if (state.targetClockHour && state.targetClockMinute) {
        clips.push('prefix_eta_clock.mp3');
        clips.push(`hour_${state.targetClockHour}.mp3`);
        clips.push(`num_${state.targetClockMinute}.mp3`);
        clips.push('suffix_minute.mp3');
      }

      return clips;
    }

    /**
     * Play an array of clip filenames sequentially
     */
    async playClipSequence(clipFilenames) {
      if (!this.isUnlocked) {
        console.log('Audio not yet unlocked by user interaction.');
        return false;
      }

      if (this.isPlaying) {
        this.stop();
      }

      this.isPlaying = true;
      if (this.onStatusChange) this.onStatusChange(true, clipFilenames);

      for (let i = 0; i < clipFilenames.length; i++) {
        if (!this.isPlaying) break;
        const filename = clipFilenames[i];
        const audioUrl = `audio/${filename}`;
        try {
          await this.playSingleClip(audioUrl);
        } catch (err) {
          console.warn(`Failed to play clip: ${filename}`, err);
        }
      }

      this.isPlaying = false;
      if (this.onStatusChange) this.onStatusChange(false, []);
      return true;
    }

    playSingleClip(url) {
      return new Promise((resolve) => {
        const audio = new Audio(url);
        this.currentAudio = audio;

        audio.onended = () => {
          this.currentAudio = null;
          resolve();
        };

        audio.onerror = (e) => {
          console.warn(`Audio load error on ${url}`, e);
          this.currentAudio = null;
          resolve(); // don't freeze the sequence on missing clip
        };

        audio.play().catch((e) => {
          console.warn(`Autoplay blocked or play failed: ${url}`, e);
          resolve();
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

  global.BariAudioPlayer = BariAudioPlayer;
})(typeof window !== 'undefined' ? window : global);

