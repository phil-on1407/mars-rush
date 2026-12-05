// Offline Web Audio engine for Mars Rush 3D.
// Plays all 6 Mars Rush MP3 BGM/stinger tracks + 5 decoded WAV SFX + synthesized sonar scan & shutter.

import { STORAGE_KEYS } from './config.js';

const AUDIO_ROOT = './assets/audio';

const MUSIC_TRACKS = {
  launch: '01_earth_launch_ignition.mp3',
  flight: '02_mars_rush_meteor_run.mp3',
  cabin: '03_between_worlds_cruise.mp3',
  base: '04_mars_base_sol_morning.mp3',
  garden: '05_flag_garden_small_steps.mp3',
};

const SFX_FILES = {
  ui_confirm: 'sfx/ui_confirm.wav',
  engine_whoosh: 'sfx/engine_whoosh.wav',
  ship_impact: 'sfx/ship_impact.wav',
  opt7_notification: 'sfx/opt7_notification.wav',
  flag_claimed: 'sfx/flag_claimed.wav',
  mission_complete: '06_mission_complete_stinger.mp3',
};

const SFX_GAINS = {
  ui_confirm: 0.48,
  engine_whoosh: 0.65,
  ship_impact: 0.72,
  opt7_notification: 0.66,
  flag_claimed: 0.72,
  mission_complete: 0.52,
};

export class MarsAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buffers = new Map();
    this.activeScene = null;
    this.musicToken = 0;
    this.activeTrack = null;
    this.liveEffects = new Set();
    this.muted = false;
    this.paused = false;

    try {
      const saved = localStorage.getItem(STORAGE_KEYS.sound);
      if (saved === 'off') this.muted = true;
    } catch {
      // Ignore storage access restrictions
    }
  }

  isMuted() {
    return this.muted;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(this.ctx.destination);
        if (this.activeScene) {
          void this.#startMusic(this.activeScene);
        }
      } catch {
        return;
      }
    }
    if (!this.paused && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setMuted(nextMuted) {
    this.muted = Boolean(nextMuted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.04);
    }
    if (this.muted) {
      this.stopEffects();
    } else if (this.ctx && !this.paused && this.activeScene && !this.activeTrack) {
      void this.#startMusic(this.activeScene);
    }
    try {
      localStorage.setItem(STORAGE_KEYS.sound, this.muted ? 'off' : 'on');
    } catch {
      // Ignore storage write restrictions
    }
  }

  toggleMuted() {
    const next = !this.muted;
    if (!next) this.unlock();
    this.setMuted(next);
    return !this.muted;
  }

  setPaused(nextPaused) {
    const flag = Boolean(nextPaused);
    if (this.paused === flag) return;
    this.paused = flag;
    if (!this.ctx) return;
    if (flag) {
      this.stopEffects();
      void this.ctx.suspend().catch(() => {});
    } else {
      void this.ctx.resume().catch(() => {});
    }
  }

  setMusic(sceneKey) {
    if (this.activeScene === sceneKey) return;
    this.activeScene = sceneKey;
    this.musicToken += 1;
    if (sceneKey && this.ctx) {
      void this.#startMusic(sceneKey);
    } else {
      this.#fadeOutCurrentTrack();
    }
  }

  async #startMusic(sceneKey) {
    const filename = MUSIC_TRACKS[sceneKey];
    if (!filename) {
      this.#fadeOutCurrentTrack();
      return;
    }
    const token = this.musicToken;
    const buffer = await this.#loadBuffer(filename).catch(() => null);
    if (!buffer || token !== this.musicToken || !this.ctx || !this.master) return;

    this.#fadeOutCurrentTrack();
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0.0001;
    source.connect(gain);
    gain.connect(this.master);
    source.start();
    gain.gain.setTargetAtTime(0.36, this.ctx.currentTime, 0.24);
    this.activeTrack = { source, gain };
  }

  #fadeOutCurrentTrack() {
    if (!this.ctx || !this.activeTrack) return;
    const { source, gain } = this.activeTrack;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.14);
      source.stop(now + 0.55);
    } catch {
      // Already stopped
    }
    this.activeTrack = null;
  }

  async playEffect(effectId) {
    if (!this.ctx || !this.master || this.muted || this.paused) return;
    const relPath = SFX_FILES[effectId];
    if (!relPath) return;
    const buffer = await this.#loadBuffer(relPath).catch(() => null);
    if (!buffer || !this.ctx || !this.master || this.muted || this.paused) return;

    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = SFX_GAINS[effectId] ?? 0.65;
    source.connect(gain);
    gain.connect(this.master);

    // Duck BGM briefly during mission completion fanfare
    if (effectId === 'mission_complete' && this.activeTrack) {
      const now = this.ctx.currentTime;
      this.activeTrack.gain.gain.setTargetAtTime(0.14, now, 0.08);
      this.activeTrack.gain.gain.setTargetAtTime(0.36, now + 2.8, 0.4);
    }

    this.liveEffects.add(source);
    source.addEventListener(
      'ended',
      () => {
        this.liveEffects.delete(source);
        source.disconnect();
        gain.disconnect();
      },
      { once: true },
    );
    source.start();
  }

  playScanPing(found = false) {
    if (!this.ctx || !this.master || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = found ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(found ? 580 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(found ? 1160 : 760, now + 0.16);
    if (found) {
      osc.frequency.exponentialRampToValueAtTime(1480, now + 0.34);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(found ? 0.28 : 0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (found ? 0.46 : 0.28));
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + (found ? 0.48 : 0.3));
  }

  playBoostSurge() {
    if (!this.ctx || !this.master || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playShutter() {
    if (!this.ctx || !this.master || this.muted || this.paused) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.ceil(sampleRate * 0.13);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const secondClick = t - 0.048;
      const env = Math.exp(-t * 105) + (secondClick >= 0 ? Math.exp(-secondClick * 82) * 0.56 : 0);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = 0.34;
    source.connect(gain);
    gain.connect(this.master);
    source.start();
  }

  stopEffects() {
    for (const src of this.liveEffects) {
      try {
        src.stop();
      } catch {
        // Ignore already-ended nodes
      }
    }
    this.liveEffects.clear();
  }

  async #loadBuffer(relPath) {
    if (this.buffers.has(relPath)) return this.buffers.get(relPath);
    const promise = fetch(`${AUDIO_ROOT}/${relPath}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Audio fetch failed: ${relPath}`);
        return res.arrayBuffer();
      })
      .then((buf) => this.ctx.decodeAudioData(buf))
      .catch((err) => {
        this.buffers.delete(relPath);
        throw err;
      });
    this.buffers.set(relPath, promise);
    return promise;
  }

  dispose() {
    this.musicToken += 1;
    this.stopEffects();
    this.#fadeOutCurrentTrack();
    this.buffers.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.master = null;
  }
}
