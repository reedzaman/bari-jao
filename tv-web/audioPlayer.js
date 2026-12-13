// Gapless Audio Announcement Engine for Bari Jao (Simplified Natural Phrases)
(function (global) {
  'use strict';

  class BariAudioPlayer {
    constructor() {
      this.audioQueue = [];
      this.isPlaying = false;
      this.isUnlocked = false;
      this.currentAudio = null;
      this.onStatusChange = null;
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
        void this.playChimeOnly();
      } catch (e) {
        console.warn('Audio unlock warning:', e);
      }
      return true;
    }

    playChimeOnly() {
      return this.playClipSequence(['prefix_intro_chime.wav']);
    }

    /**
     * Build the audio clip sequence based on journey state:
     * - "Reed er bortoman obosthan" + stop name
     * - "Poroborti sthan" + stop name
     * - "Pouchate shomoy lagte pare pray <X> minute" (single continuous clip)
     * - "Bus er bortoman goti <X> kilometer proti ghonta" (single continuous clip)
     * - Clock time completely discarded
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
      if (state.isGaital || (state.currentCheckpoint && state.currentCheckpoint.id === 'gaital_bus_stand')) {
        clips.push('special_gaital.mp3');
        return clips;
      }

      // 3. Rickshaw Phase (Inside Kishoreganj town)
      if (state.isRickshaw) {
        clips.push('prefix_location.mp3');
        clips.push(`${state.currentCheckpoint.audioId}.mp3`);
        clips.push('rikshaw_moving.mp3');
        return clips;
      }

      // 4. Highway Bus Phase
      // Sentence 1: Location ("রিদের বর্তমান অবস্থান" + স্টপেজ নাম)
      clips.push('prefix_location.mp3');
      clips.push(`${state.currentCheckpoint.audioId}.mp3`);

      // Sentence 2: Speed (সম্পূর্ণ একটি বাক্য: "বাসের বর্তমান গতি ... কিলোমিটার প্রতি ঘণ্টা" বা "বাসটি এখন জ্যামে আটকে আছে")
      if (state.isStuckInJam) {
        clips.push('speed_jam.mp3');
      } else {
        const speedBucket = state.audioRoundedSpeed || 30;
        clips.push(`speed_${speedBucket}.mp3`);
      }

      // Sentence 3: Next Stop ("পরবর্তী স্থান" + স্টপেজ নাম)
      if (state.nextCheckpoint) {
        clips.push('prefix_next_stop.mp3');
        clips.push(`${state.nextCheckpoint.audioId}.mp3`);
      }

      // Sentence 4: Estimated Duration to Next Stop (সম্পূর্ণ একটি বাক্য: "পৌঁছাতে সময় লাগতে পারে প্রায় ... মিনিট")
      if (state.audioRoundedMinutes) {
        const etaBucket = state.audioRoundedMinutes;
        clips.push(`eta_${etaBucket}.mp3`);
      }

      // Notice: Target Clock Time is completely removed per user instruction.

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
          resolve();
        };

        audio.play().catch((e) => {
          console.warn(`Autoplay blocked: ${url}`, e);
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
