/* ═══════════════════════════════════════
   SCS Play — Audio Manager
   Synth sounds + procedural background music
   with melody, chords, bass line, mode-specific themes,
   3-layer tension system, spatial audio, and expanded SFX
   ═══════════════════════════════════════ */

import { scoreStep, tempi, voices } from './musicScore.js';

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicEnabled = true;
    this._sfxGain = null;
    this._sfxVolume = 0.8;
    this._musicVolume = 0.7;
    this._musicGain = null;
    this._musicRunning = false;
    this._musicTempo = 120;
    this._musicTimeout = null;
    this._musicBeat = 0;
    this._feverMode = false;
    this._musicIntensity = 0;
    this._arenaPhase = 'calm';
    this._requestedArenaPhase = 'calm';
    this._phaseTimer = null;
    this._fileSource = null;
    this._fileFilter = null;
    this._fileFilterTried = false;
    this._musicEpoch = 0;
    this._lastIntensityUpdate = -Infinity;
    this._intensityThrottleMs = 450;

    /* music variety state */
    this._musicMode = 'classic';
    this._requestedMusicMode = 'classic';
    this._musicContext = {};
    this._musicFamily = 'sort';
    this._baseTempo = 120;
    this._melodyGain = null;
    this._padGain = null;

    /* tension system state */
    this._tensionActive = false;
    this._tensionNodes = [];
    this._tensionTimers = [];
    this._tensionStartTime = 0;

    this._compressor = null;

    /* Audio file music (preferred over procedural) */
    this._musicAudio = null;
    this._availableMusicTracks = new Set();
    this._musicManifestLoaded = false;
    this._musicManifestPromise = null;
    this._musicFilePlaying = false;
    this._musicFileMode = null;
    this._musicFileVolume = 0.4;
    this._musicFadeTimer = null;
    this._musicFileAttempt = 0;
    this._musicRequested = false;
    this._pageHidden = false;
    this._sfxTimers = new Set();
    this._sfxGeneration = 0;

    this._scoreNotes = new Set();
    this._loadMusicManifest();
  }

  _ensure() {
    if (this._pageHidden) return false;
    if (globalThis.navigator?.userActivation?.hasBeenActive === false && this.ctx?.state !== 'running') return false;
    if (!this.ctx) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) return false;
      try { this.ctx = new Context(); } catch { return false; }

      /* Master bus compressor to prevent clipping */
      this._compressor = this.ctx.createDynamicsCompressor();
      this._compressor.threshold.value = -24;
      this._compressor.knee.value = 12;
      this._compressor.ratio.value = 4;
      this._compressor.attack.value = 0.003;
      this._compressor.release.value = 0.25;
      this._compressor.connect(this.ctx.destination);

      this._sfxGain = this.ctx.createGain();
      this._sfxGain.gain.value = this._sfxVolume;
      this._sfxGain.connect(this.ctx.destination);

      /* Algorithmic reverb — synthetic impulse response */
      this._reverbGain = this.ctx.createGain();
      this._reverbGain.gain.value = 0.18;
      try {
        const sr = this.ctx.sampleRate;
        const len = Math.ceil(sr * 0.9); // 0.9s reverb tail
        const irBuf = this.ctx.createBuffer(2, len, sr);
        for (let ch = 0; ch < 2; ch++) {
          const d = irBuf.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            const decay = Math.exp(-3.5 * i / len);
            d[i] = (Math.random() * 2 - 1) * decay;
          }
        }
        this._convolver = this.ctx.createConvolver();
        this._convolver.buffer = irBuf;
        this._reverbGain.connect(this._convolver);
        this._convolver.connect(this._compressor);
      } catch (e) {
        // Fallback: reverb send goes directly to compressor
        this._reverbGain.connect(this._compressor);
      }

      this._musicGain = this.ctx.createGain();
      this._musicGain.gain.value = 0.18 * this._musicVolume;
      this._musicGain.connect(this._compressor);

      this._melodyGain = this.ctx.createGain();
      this._melodyGain.gain.value = 0.12 * this._musicVolume;
      this._melodyGain.connect(this._compressor);
      this._melodyGain.connect(this._reverbGain); // send melody to reverb

      this._padGain = this.ctx.createGain();
      this._padGain.gain.value = 0.08 * this._musicVolume;
      this._padGain.connect(this._compressor);
      this._padGain.connect(this._reverbGain); // send pads to reverb
    }
    if (this.ctx.state === 'suspended') this.ctx.resume()?.catch(() => {});
    return true;
  }

  _scheduleSfx(callback, delay) {
    if (!this.enabled || this._pageHidden) return null;
    const generation = this._sfxGeneration;
    const timer = setTimeout(() => {
      this._sfxTimers.delete(timer);
      if (generation === this._sfxGeneration && this.enabled && !this._pageHidden) callback();
    }, delay);
    this._sfxTimers.add(timer);
    return timer;
  }

  cancelSfx() {
    this._sfxGeneration++;
    this._sfxTimers.forEach(clearTimeout);
    this._sfxTimers.clear();
    this.stopTension();
    if (this.ctx && this._sfxGain) {
      try { this._sfxGain.disconnect(); } catch (e) {}
      this._sfxGain = this.ctx.createGain();
      this._sfxGain.gain.value = this.enabled && !this._pageHidden ? this._sfxVolume : 0;
      this._sfxGain.connect(this.ctx.destination);
    }
  }

  /* ─────────────────────────────────────────
     Core sound primitives
     ───────────────────────────────────────── */

  /**
   * Play a single oscillator tone with optional spatial panning.
   * @param {number} freq   - frequency in Hz
   * @param {string} type   - oscillator waveform
   * @param {number} dur    - duration in seconds
   * @param {number} vol    - peak volume (0-1)
   * @param {number} detune - cents detune
   * @param {number} pan    - stereo position (-1 left, 0 centre, +1 right)
   */
  _play(freq, type, dur, vol = 0.15, detune = 0, pan = 0, attack = 0) {
    if (!this.enabled || !this._ensure()) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    gain.gain.setValueAtTime(attack > 0 ? 0.001 : vol, t);
    if (attack > 0) gain.gain.linearRampToValueAtTime(vol, t + Math.min(attack, dur / 2));
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    if (pan !== 0 && typeof StereoPannerNode !== 'undefined') {
      const panner = new StereoPannerNode(this.ctx, {
        pan: Math.max(-1, Math.min(1, pan))
      });
      osc.connect(gain).connect(panner).connect(this._sfxGain);
    } else {
      osc.connect(gain).connect(this._sfxGain);
    }
    osc.start(t);
    osc.stop(t + dur);
  }

  /**
   * Play a burst of filtered noise.
   * @param {number} dur       - duration in seconds
   * @param {number} vol       - peak volume
   * @param {number} filterHz  - highpass filter frequency
   * @param {number} pan       - stereo position
   */
  _playNoise(dur, vol = 0.05, filterHz = 4000, pan = 0) {
    if (!this.enabled || !this._ensure()) return;

    const t = this.ctx.currentTime;
    const bufLen = Math.ceil(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = filterHz;

    if (pan !== 0 && typeof StereoPannerNode !== 'undefined') {
      const panner = new StereoPannerNode(this.ctx, {
        pan: Math.max(-1, Math.min(1, pan))
      });
      src.connect(filter).connect(gain).connect(panner).connect(this._sfxGain);
    } else {
      src.connect(filter).connect(gain).connect(this._sfxGain);
    }
    src.start(t);
    src.stop(t + dur);
  }

  /* ═══════════════════════════════════════
     Game sounds
     ═══════════════════════════════════════ */

  /**
   * Correct sort — 3-layer sound with spatial spread.
   * Sub-bass + mid triangle + detuned shimmer pair.
   */
  correct(streak = 1) {
    const base = 440 + Math.min(streak, 30) * 15;
    const pan = (Math.random() - 0.5) * 0.4;

    // Sub-bass layer
    this._play(base / 2, 'sine', 0.15, 0.06, 0, pan);
    // Mid layer
    this._play(base, 'triangle', 0.12, 0.14, 0, pan);
    // Shimmer layer (detuned pair)
    this._play(base * 2, 'sine', 0.08, 0.06, 8, pan);
    this._play(base * 2, 'sine', 0.08, 0.06, -8, pan);

    // Milestone chime every 5 streak
    if (streak > 0 && streak % 5 === 0) {
      this._scheduleSfx(() => {
        this._play(660, 'sine', 0.15, 0.12, 0, pan);
        this._play(880, 'sine', 0.15, 0.10, 0, pan);
        this._play(1100, 'sine', 0.2, 0.08, 0, pan);
      }, 50);
    }
  }

  /** Quiet, world-specific contact. All voices start on the same audio clock;
      no delayed arpeggios or RNG compete with the next item. */
  gameImpact({ correct, quality = 'good', streak = 0, mode = '', fever = false, direction, autoMiss = false }) {
    if (!this.enabled || this._pageHidden) return;
    if (!correct) {
      this._play(autoMiss ? 174.61 : 146.83, 'triangle', .075, autoMiss ? .035 : .065, 0, 0, .004);
      if (!autoMiss) this._play(110, 'sine', .07, .035, 0, 0, .003);
      return;
    }
    const family = this._resolveMusicFamily(mode);
    const [familyRoot, type, duration, volume] = ({
      sort: [329.63, 'sine', .085, .09],
      think: [392, 'sine', .075, .075],
      memory: [523.25, 'sine', .1, .07],
      reflex: [440, 'triangle', .075, .095],
    })[family];
    const root = ({ klassik: 329.63, beginner: 293.66, expert: 493.88, wissen: 349.23,
      sequenz: 587.33, fokus: 369.99, chaos: 311.13 })[mode] || familyRoot;
    const level = fever ? 4 : streak >= 30 ? 3 : streak >= (family === 'think' ? 18 : 15) ? 2
      : streak >= (family === 'think' ? 8 : 5) ? 1 : 0;
    const base = root * [1, 1.12246, 1.25992, 1.33484, 1.49831][level];
    const pan = ({ ul: -.28, dl: -.28, left: -.28, nnw: -.28, wsw: -.28,
      ur: .28, dr: .28, right: .28, ene: .28, sse: .28 })[direction] || 0;
    this._play(base, type, duration, volume * (quality === 'good' ? .9 : 1), 0, pan, .003);
    if (family === 'sort') this._play(base * 2.72, 'sine', .032, .034, 0, pan, .003);
    else this._play(base / 2, 'sine', .055, .035, 0, pan, .003);
    if (quality === 'perfect' || quality === 'bonus') {
      this._play(base * (quality === 'bonus' ? 2.5 : 2), 'sine', .06, .03, 0, pan, .003);
    }
  }

  /** Two short voices at the actual optical contact. No queued notes on undo/pause. */
  prismContact({ kind, color, depth = 0, x = 210 }) {
    if (!this.enabled || this._pageHidden) return;
    const pitch = color === 'violet' ? 659.25 : color === 'amber' ? 523.25 : 440;
    const pan = Math.max(-.45, Math.min(.45, (x - 210) / 420));
    let body, overtone, tail;
    switch (kind) {
      case 'launch': body = 164.81; overtone = 329.63; tail = .085; break;
      case 'reflect': body = 1174.66; overtone = 2860; tail = .14; break;
      case 'paint': body = pitch; overtone = pitch * 1.5; tail = .18; break;
      case 'bloom': body = 880; overtone = 1318.51; tail = .34; break;
      case 'switch': body = 130.81; overtone = 248; tail = .065; break;
      case 'activate': body = pitch * [1, 1.25, 1.5, 2][Math.min(3, depth)]; overtone = body * 2.01; tail = .21; break;
      case 'mismatch': body = 174.61; overtone = 185; tail = .09; break;
      default: return;
    }
    this._play(body, kind === 'switch' || kind === 'launch' ? 'triangle' : 'sine', tail, .075, 0, pan, .003);
    this._play(overtone, 'sine', tail * .65, .033, 0, pan, .002);
  }

  /** Stable spatial cue for each corner in Sequenz watch phases. */
  sequenceStep(direction) {
    const cues = {
      ul: { frequency: 392.00, pan: -0.65 },
      ur: { frequency: 523.25, pan: 0.65 },
      dl: { frequency: 329.63, pan: -0.65 },
      dr: { frequency: 440.00, pan: 0.65 },
    };
    const cue = cues[direction] || { frequency: 440, pan: 0 };
    this._play(cue.frequency, 'sine', 0.18, 0.11, 0, cue.pan);
  }

  ruleTurn() {
    this._play(392, 'triangle', .045, .048);
    this._play(784, 'sine', .09, .033);
  }

  /** Wrong sort — centred buzzy impact. */
  wrong() {
    this._play(200, 'sawtooth', 0.2, 0.14, 0, 0);
    this._play(150, 'sawtooth', 0.25, 0.10, 0, 0);
    this._playNoise(0.1, 0.06, 4000, 0);
  }

  /** Perfect timing bonus. */
  perfect() {
    this._play(880, 'sine', 0.1, 0.1);
    this._scheduleSfx(() => this._play(1320, 'sine', 0.15, 0.12), 60);
    this._scheduleSfx(() => this._play(1760, 'sine', 0.2, 0.08), 120);
  }

  /** Multiplier level up chime. */
  multiplierUp(level) {
    const base = 440 + level * 80;
    this._play(base, 'triangle', 0.1, 0.1);
    this._scheduleSfx(() => this._play(base * 1.25, 'triangle', 0.15, 0.12), 70);
  }

  /** Rush event — rapid triple chirp. */
  rush() {
    for (let i = 0; i < 3; i++) {
      this._scheduleSfx(() => this._play(600 + i * 100, 'square', 0.06, 0.08), i * 60);
    }
  }

  /** Countdown beep — sub-bass thump, rising pitch, chord on GO. */
  countdown(n) {
    const baseFreq = n === 0 ? 880 : 380 + (3 - n) * 60;
    this._play(baseFreq, 'sine', n === 0 ? 0.3 : 0.15, 0.16);
    // Sub-bass thump
    this._play(n === 0 ? 110 : 80, 'sine', 0.1, 0.08);
    // Chord on GO
    if (n === 0) {
      this._scheduleSfx(() => {
        this._play(523, 'sine', 0.2, 0.1);
        this._play(659, 'sine', 0.2, 0.08);
        this._play(784, 'sine', 0.25, 0.06);
      }, 80);
    }
  }

  /** One short cadence; no queued funeral/fanfare over the next decision. */
  roundEnd(kind = 'time') {
    this.cancelSfx();
    this.stopTension();
    this._musicRequested = false;
    clearTimeout(this._musicTimeout);
    this._musicTimeout = null;
    clearTimeout(this._pulseTimer);
    this._musicRunning = false;
    clearTimeout(this._musicEndTimer);
    // Invalidate a pending play() resolution so it cannot fade the file back in.
    this._musicFileAttempt++;
    this._fadeMusicFileTo(0, 180);
    for (const bus of [this._musicGain, this._melodyGain, this._padGain]) {
      bus?.gain?.setTargetAtTime?.(0, this.ctx?.currentTime || 0, .04);
    }
    this._musicEndTimer = setTimeout(() => this.stopMusic(), 190);
    const notes = kind === 'win' ? [659, 880] : kind === 'lives' ? [392, 523] : [523, 659];
    notes.forEach((f,i) => this._play(f, i ? 'sine' : 'triangle', i ? .21 : .12, .065));
  }

  /** New personal best fanfare. */
  newPB() {
    [523, 659, 784, 1047].forEach((f, i) => {
      this._scheduleSfx(() => {
        this._play(f, 'sine', 0.25, 0.12);
        this._play(f * 0.5, 'triangle', 0.3, 0.06);
      }, i * 120);
    });
  }

  /**
   * Result screen jingle — plays full fanfare on PB, gentle chime otherwise.
   * @param {boolean} pb - true if this was a personal best
   */
  resultJingle(pb) {
    if (pb) {
      this.newPB();
    } else {
      [523, 659, 784].forEach((f, i) => {
        this._scheduleSfx(() => this._play(f, 'sine', 0.2, 0.08), i * 110);
      });
    }
  }

  /* ═══════════════════════════════════════
     Bonus sounds
     ═══════════════════════════════════════ */

  /** Golden shape found — shimmering arpeggio. */
  goldenFound() {
    [660, 880, 1100, 1320].forEach((f, i) => {
      this._scheduleSfx(() => this._play(f, 'sine', 0.15, 0.1), i * 40);
    });
  }

  /** Diamond shape found — crystalline sparkle. */
  diamondFound() {
    [1047, 1319, 1568, 2093].forEach((f, i) => {
      this._scheduleSfx(() => {
        this._play(f, 'sine', 0.2, 0.1);
        this._play(f * 1.01, 'sine', 0.2, 0.08); // detune shimmer
      }, i * 50);
    });
  }

  /** Fever mode activated — rapid ascending sawtooth arpeggio. */
  feverStart(quiet = false) {
    this._feverMode = true;
    if (!quiet) [262, 330, 392, 523, 659, 784].forEach((f, i) => {
      this._scheduleSfx(() => this._play(f, 'sawtooth', 0.12, 0.08), i * 40);
    });
    if (!quiet) this.setArenaPhase('fever');
  }

  /** Fever mode ended — gentle descending resolve. */
  feverEnd(quiet = false) {
    this._feverMode = false;
    if (!quiet) this.setArenaPhase('cooldown');
    if (!quiet) {
      this._play(400, 'sine', 0.3, 0.08);
      this._play(300, 'sine', 0.4, 0.06);
    }
  }

  setPerformanceIntensity(streak = 0) {
    if (this._feverMode) return this._musicIntensity;
    const cleanStreak = Math.max(0, Math.min(60, Number(streak) || 0));
    const thresholds = {
      sort:   { up: [5, 12, 24], down: [3, 9, 19] },
      think:  { up: [8, 20, 36], down: [5, 15, 29] },
      memory: { up: [4, 10, 20], down: [2, 7, 16] },
      reflex: { up: [3, 8, 16],  down: [1, 5, 12] },
    }[this._musicFamily] || { up: [5, 12, 24], down: [3, 9, 19] };

    let next = this._musicIntensity;
    while (next < 3 && cleanStreak >= thresholds.up[next]) next++;
    while (next > 0 && cleanStreak <= thresholds.down[next - 1]) next--;
    if (next === this._musicIntensity) return next;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this._lastIntensityUpdate < this._intensityThrottleMs) return this._musicIntensity;
    this._musicIntensity = next;
    this._lastIntensityUpdate = now;
    this._applyMusicIntensity();
    return next;
  }

  /** Short orientation cues finish before a fast player's next answer. */
  cornerShuffleWarn() {
    this._play(493.88, 'triangle', .045, .04, 0, 0, .003);
  }

  /** Corner shuffle done — snappy chord confirming new layout. */
  cornerShuffleDone() {
    this._play(659.25, 'sine', .045, .045, 0, 0, .003);
  }

  /** Level up — grand ascending sequence with undertones. */
  levelUp() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this._scheduleSfx(() => {
        this._play(f, 'sine', 0.2, 0.12);
        this._play(f * 0.75, 'triangle', 0.25, 0.06);
      }, i * 100);
    });
  }

  /** Achievement unlocked — delayed bright arpeggio. */
  achievementUnlock() {
    this._scheduleSfx(() => {
      [880, 1100, 1320, 1760].forEach((f, i) => {
        this._scheduleSfx(() => this._play(f, 'sine', 0.2, 0.1, i * 5), i * 80);
      });
    }, 200);
  }

  /** Near personal best — subtle double pulse. */
  nearPB() {
    this._play(880, 'sine', 0.08, 0.06);
    this._scheduleSfx(() => this._play(880, 'sine', 0.08, 0.06), 120);
  }

  /** Last seconds tick. */
  lastSeconds() {
    this._play(1000, 'square', 0.03, 0.06);
  }

  /** UI tap feedback. */
  tap() {
    this._play(600, 'sine', 0.04, 0.04);
  }

  /* ═══════════════════════════════════════
     Expanded SFX
     ═══════════════════════════════════════ */

  /**
   * Combo milestone fanfare — scales with streak magnitude.
   * Bigger arpeggio and shimmer burst at 30+ and 50+.
   */
  comboMilestone(streak) {
    if (!this.enabled) return;
    if (!this._ensure()) return;

    let notes, vol, dur, spacing;

    if (streak >= 50) {
      notes   = [523, 659, 784, 880, 1047, 1319, 1568];
      vol     = 0.16;
      dur     = 0.3;
      spacing = 70;
    } else if (streak >= 30) {
      notes   = [523, 659, 784, 1047, 1319, 1568];
      vol     = 0.14;
      dur     = 0.25;
      spacing = 65;
    } else {
      notes   = [523, 659, 784, 1047];
      vol     = 0.11;
      dur     = 0.2;
      spacing = 60;
    }

    notes.forEach((f, i) => {
      this._scheduleSfx(() => {
        this._play(f, 'sine', dur, vol);
        this._play(f * 1.5, 'sine', dur * 0.7, vol * 0.4);
        this._play(f * 0.5, 'triangle', dur * 1.2, vol * 0.3);
      }, i * spacing);
    });

    if (streak >= 30) {
      const totalTime = notes.length * spacing;
      this._scheduleSfx(() => {
        this._play(2093, 'sine', 0.4, vol * 0.35);
        this._play(2093 * 1.005, 'sine', 0.4, vol * 0.3);
        this._playNoise(0.08, 0.03);
      }, totalTime);
    }
  }

  /**
   * Endless mode miss — dramatic impact hit.
   * Deeper/heavier with fewer lives remaining.
   */
  endlessMiss(livesLeft) {
    if (!this.enabled) return;
    if (!this._ensure()) return;

    const depthFactor = Math.max(1, 4 - livesLeft);
    const baseFreq    = 220 / depthFactor;
    const vol         = 0.08 + depthFactor * 0.03;
    const dur         = 0.25 + depthFactor * 0.1;

    // Impact thud — pitch sweep down
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const eg = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 3, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, t + 0.08);
    eg.gain.setValueAtTime(vol, t);
    eg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(eg).connect(this._sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);

    // Distortion crunch layer
    this._play(baseFreq * 0.5, 'sawtooth', dur * 0.6, vol * 0.5, 0, 0);
    this._playNoise(0.08 + depthFactor * 0.03, 0.04 + depthFactor * 0.01, 4000, 0);

    // Warning descending tone on last life
    if (livesLeft <= 1) {
      this._scheduleSfx(() => {
        this._play(440, 'sine', 0.3, 0.1);
        this._scheduleSfx(() => this._play(330, 'sine', 0.35, 0.08), 120);
        this._scheduleSfx(() => this._play(220, 'sine', 0.45, 0.06), 260);
      }, 150);
    }
  }

  /** Competition win — triumphant brass-like fanfare with sustain chord. */
  competitionWin() {
    if (!this.enabled) return;
    if (!this._ensure()) return;

    const fanfare = [
      { f: 392, delay: 0 },
      { f: 440, delay: 100 },
      { f: 523, delay: 200 },
      { f: 659, delay: 350 },
      { f: 784, delay: 550 },
      { f: 1047, delay: 800 }
    ];

    fanfare.forEach(({ f, delay }) => {
      this._scheduleSfx(() => {
        this._play(f, 'sawtooth', 0.35, 0.1);
        this._play(f * 0.5, 'triangle', 0.4, 0.06);
        this._play(f * 0.75, 'sine', 0.3, 0.05);
      }, delay);
    });

    // Finale sustain chord
    this._scheduleSfx(() => {
      [523, 659, 784, 1047].forEach(f => {
        this._play(f, 'sine', 0.8, 0.07);
        this._play(f * 1.003, 'sine', 0.8, 0.05);
      });
      this._play(2093, 'sine', 0.6, 0.04);
      this._playNoise(0.15, 0.03);
    }, 1000);
  }

  /** Screen transition — filtered noise whoosh with tonal sweep. */
  screenTransition() {
    if (!this.enabled) return;
    if (!this._ensure()) return;

    const t   = this.ctx.currentTime;
    const dur = 0.18;

    // Noise sweep
    const bufLen = Math.ceil(this.ctx.sampleRate * dur);
    const buf    = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data   = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const src  = this.ctx.createBufferSource();
    src.buffer = buf;

    const bandpass = this.ctx.createBiquadFilter();
    bandpass.type  = 'bandpass';
    bandpass.Q.value = 2;
    bandpass.frequency.setValueAtTime(800, t);
    bandpass.frequency.exponentialRampToValueAtTime(4000, t + dur * 0.6);
    bandpass.frequency.exponentialRampToValueAtTime(1200, t + dur);

    const eg = this.ctx.createGain();
    eg.gain.setValueAtTime(0, t);
    eg.gain.linearRampToValueAtTime(0.06, t + dur * 0.3);
    eg.gain.exponentialRampToValueAtTime(0.001, t + dur);

    src.connect(bandpass).connect(eg).connect(this._sfxGain);
    src.start(t);
    src.stop(t + dur + 0.01);

    // Subtle tonal element underneath
    const osc = this.ctx.createOscillator();
    const og  = this.ctx.createGain();
    osc.type  = 'sine';
    osc.frequency.setValueAtTime(400, t);
    osc.frequency.exponentialRampToValueAtTime(800, t + dur);
    og.gain.setValueAtTime(0.03, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(og).connect(this._sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  /* ═══════════════════════════════════════
     v19 — New SFX for enhanced game feel
     ═══════════════════════════════════════ */

  /** UI click — short pop for button presses. */
  uiClick() {
    this._play(800, 'sine', 0.05, 0.06);
    this._play(1200, 'sine', 0.03, 0.03);
  }

  /** Streak break — descending shatter when streak>=5 lost. */
  streakBreak(lostStreak = 5) {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    const intensity = Math.min(lostStreak / 30, 1);
    const baseFreq = 600 - intensity * 200;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const eg = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq + 200, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.4, t + 0.25);
    eg.gain.setValueAtTime(0.08 + intensity * 0.04, t);
    eg.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(eg).connect(this._sfxGain);
    osc.start(t);
    osc.stop(t + 0.35);
    this._playNoise(0.12, 0.04 + intensity * 0.02, 3000);
  }

  /** Streak protection shield — warm descending chime (v22) */
  streakProtected() {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    /* Shield activation: ascending 2-note "save" chime */
    this._play(660, 'triangle', 0.15, 0.06);
    this._scheduleSfx(() => this._play(880, 'sine', 0.2, 0.05), 80);
    /* Subtle sub impact */
    const osc = this.ctx.createOscillator();
    const eg = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(80, t + 0.15);
    eg.gain.setValueAtTime(0.06, t);
    eg.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(eg).connect(this._sfxGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  /** Rush warning — tense double tick before rush starts (v22) */
  rushWarning() {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    this._play(700, 'square', 0.06, 0.04);
    this._scheduleSfx(() => this._play(800, 'square', 0.06, 0.05), 150);
    this._scheduleSfx(() => this._play(900, 'square', 0.08, 0.06), 300);
  }

  /** Wissen level-up — bright ascending arpeggio (v22) */
  wissenLevelUp(level = 1) {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    const baseNotes = [523.25, 659.26, 783.99, 1046.50, 1318.51];
    const count = Math.min(3 + level, baseNotes.length);
    for (let i = 0; i < count; i++) {
      this._scheduleSfx(() => {
        this._play(baseNotes[i], 'triangle', 0.18, 0.04 + i * 0.005);
      }, i * 70);
    }
  }

  /**
   * Score milestone celebration — ascending fanfare.
   * @param {number} tier — index 0-4 for 1K/2.5K/5K/10K/25K
   */
  scoreMilestone(tier = 0) {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    const patterns = [
      [523, 659, 784],
      [523, 659, 784, 880],
      [523, 659, 784, 880, 1047],
      [440, 523, 659, 784, 880, 1047],
      [392, 523, 659, 784, 880, 1047, 1319]
    ];
    const notes = patterns[Math.min(tier, patterns.length - 1)];
    const vol = 0.09 + tier * 0.015;
    const spacing = 65 - tier * 3;
    notes.forEach((f, i) => {
      this._scheduleSfx(() => {
        this._play(f, 'sine', 0.2, vol);
        if (tier >= 2) this._play(f * 1.5, 'sine', 0.15, vol * 0.35);
      }, i * spacing);
    });
    if (tier >= 2) {
      const tailDelay = notes.length * spacing;
      this._scheduleSfx(() => {
        this._play(notes[notes.length - 1] * 2, 'sine', 0.3, vol * 0.3);
        this._playNoise(0.06, 0.02, 6000);
      }, tailDelay);
    }
  }

  /** Score count-up tick for results screen. */
  scoreCountTick(progress = 0) {
    const freq = 600 + progress * 400;
    this._play(freq, 'sine', 0.025, 0.04);
  }

  /** Heartbeat for continue prompt. */
  continueHeartbeat() {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const eg1 = this.ctx.createGain();
    osc1.type = 'sine'; osc1.frequency.value = 60;
    eg1.gain.setValueAtTime(0.1, t);
    eg1.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc1.connect(eg1).connect(this._sfxGain);
    osc1.start(t); osc1.stop(t + 0.15);
    const osc2 = this.ctx.createOscillator();
    const eg2 = this.ctx.createGain();
    osc2.type = 'sine'; osc2.frequency.value = 70;
    eg2.gain.setValueAtTime(0.07, t + 0.15);
    eg2.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc2.connect(eg2).connect(this._sfxGain);
    osc2.start(t + 0.15); osc2.stop(t + 0.3);
  }

  /**
   * Victory jingle — tier-based end-of-game melody.
   * @param {'bronze'|'silver'|'gold'|'platinum'} tier
   */
  victoryJingle(tier = 'bronze') {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    const tiers = {
      bronze:   { notes: [392, 440, 523],              vol: 0.08, dur: 0.2, spacing: 100 },
      silver:   { notes: [392, 523, 659, 784],         vol: 0.10, dur: 0.22, spacing: 90 },
      gold:     { notes: [392, 523, 659, 784, 1047],   vol: 0.12, dur: 0.25, spacing: 85 },
      platinum: { notes: [330, 392, 523, 659, 784, 1047, 1319], vol: 0.14, dur: 0.3, spacing: 80 },
    };
    const cfg = tiers[tier] || tiers.bronze;
    cfg.notes.forEach((f, i) => {
      this._scheduleSfx(() => {
        this._play(f, 'sine', cfg.dur, cfg.vol);
        this._play(f * 0.5, 'triangle', cfg.dur * 1.3, cfg.vol * 0.4);
        if (tier === 'platinum' || tier === 'gold') {
          this._play(f * 1.5, 'sine', cfg.dur * 0.6, cfg.vol * 0.25);
        }
      }, i * cfg.spacing);
    });
    if (tier === 'gold' || tier === 'platinum') {
      const padDelay = cfg.notes.length * cfg.spacing + 50;
      this._scheduleSfx(() => {
        [523, 659, 784].forEach(f => {
          this._play(f, 'sine', 0.6, 0.04);
          this._play(f * 1.003, 'sine', 0.6, 0.03);
        });
      }, padDelay);
    }
  }

  /** Swipe start whoosh — short directional air sound. */
  swipeStart(pan = 0) {
    if (!this.enabled) return;
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const dur = 0.06;
    const bufLen = Math.ceil(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1500, t);
    bp.frequency.exponentialRampToValueAtTime(4000, t + dur);
    bp.Q.value = 1.5;
    const eg = this.ctx.createGain();
    eg.gain.setValueAtTime(0.04, t);
    eg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (pan !== 0 && typeof StereoPannerNode !== 'undefined') {
      const panner = new StereoPannerNode(this.ctx, { pan: Math.max(-1, Math.min(1, pan)) });
      src.connect(bp).connect(eg).connect(panner).connect(this._sfxGain);
    } else {
      src.connect(bp).connect(eg).connect(this._sfxGain);
    }
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  /* ═══════════════════════════════════════
     Mode-specific music configuration
     ═══════════════════════════════════════ */

  /**
   * Set the music mode before calling startMusic().
   * Resolves a track from play type plus concrete mode.
   * @param {'menu'|'blitz'|'classic'|'endless'|'competition'} mode
   * @param {{ modeId?: string, practice?: boolean }} context
   */
  _getBaseTempoForMode(mode) {
    return tempi[mode] || tempi.classic;
  }

  _resolveMusicFamily(modeId = '') {
    if (['mathe', 'worte', 'hauptstaedte', 'algebra', 'wissen'].includes(modeId)) return 'think';
    if (['memo', 'sequenz'].includes(modeId)) return 'memory';
    if (['stroop', 'fokus', 'chaos'].includes(modeId)) return 'reflex';
    return 'sort';
  }

  _hasFlowPulse() {
    return ['sort','reflex'].includes(this._musicFamily) &&
      ['blitz','competition','endless'].includes(this._musicMode) &&
      ['flow','charged','surge','fever','rush'].includes(this._arenaPhase);
  }

  _syncFilePulse() {
    clearTimeout(this._pulseTimer);
    if (!this.ctx || !this._musicRunning || !this._musicFilePlaying || !this._hasFlowPulse()) return;
    const file = this._musicAudio;
    const beat = 60 / this._baseTempo;
    const position = file.currentTime / beat;
    const next = Math.floor(position + .55) + .5;
    this._pulseTimer = setTimeout(() => {
      if (!file.paused && Math.abs(file.currentTime / beat - next) < .15) this._strikeNote('wood',67,.10);
      this._syncFilePulse();
    }, (next - position) * beat * 1000 / file.playbackRate);
  }

  _applyMusicIntensity() {
    const tempoStep = { sort: 3, think: 1, memory: 2, reflex: 4 }[this._musicFamily] || 3;
    this._musicTempo = this._baseTempo + this._musicIntensity * tempoStep;
    if (this._musicAudio) this._musicAudio.playbackRate = 1 + this._musicIntensity * 0.01;
    this._applyMusicMix();
    this._syncFilePulse();
  }

  _applyMusicMix() {
    const level = ['rush', 'fever'].includes(this._arenaPhase) ? 3 : this._musicIntensity;
    const quiet = ['watch', 'shuffle', 'cooldown', 'ready'].includes(this._arenaPhase);
    const familyMix = {
      sort:   { rhythm: 1 + level * 0.08, melody: 0.95 + level * 0.08, pad: 1 - level * 0.08 },
      think:  { rhythm: 0.62 + level * 0.04, melody: 0.82 + level * 0.05, pad: 1.18 - level * 0.04 },
      memory: { rhythm: 0.72 + level * 0.07, melody: 0.9 + level * 0.06, pad: 1.12 - level * 0.03 },
      reflex: { rhythm: 1.05 + level * 0.12, melody: 0.9 + level * 0.09, pad: 0.82 - level * 0.05 },
    }[this._musicFamily] || { rhythm: 1, melody: 1, pad: 1 };
    const setGain = (node, value) => {
      if (!node) return;
      const t = this.ctx?.currentTime || 0;
      if (typeof node.gain.setTargetAtTime === 'function') node.gain.setTargetAtTime(value, t, 0.12);
      else node.gain.value = value;
    };
    const watching = this._musicFamily === 'memory' && this._arenaPhase === 'watch';
    const volume = watching ? 0 : this._musicVolume;
    setGain(this._musicGain, 0.18 * volume * familyMix.rhythm * (quiet ? .72 : 1));
    setGain(this._melodyGain, 0.12 * volume * familyMix.melody);
    setGain(this._padGain, 0.08 * volume * familyMix.pad);
    this._musicFileVolume = Math.min(1, volume * .78 * (quiet ? .72 : 1));
    const cutoff = this._musicMode === 'menu' ? 20000 : ({ watch: 3400, shuffle: 4800, cooldown: 5400,
      ready: 6000, calm: 7200, flow: 9600, charged: 12000, surge: 14500, rush: 16000, fever: 16000, recall: 8400 })[this._arenaPhase] || 7200;
    this._fileFilter?.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, .12);
    if (this._musicAudio) {
      if (this._musicFilePlaying) this._fadeMusicFileTo(this._musicFileVolume, watching ? 60 : 220);
      else this._musicAudio.volume = this._musicFileVolume;
    }
  }

  /** Coalesce to ONE next-beat transition. File BPM matches generate-music;
   * its own playhead/rate is the clock, never elapsed gameplay or an SFX queue. */
  setArenaPhase(phase = 'calm') {
    if (!['calm', 'flow', 'charged', 'surge', 'rush', 'fever', 'cooldown', 'shuffle', 'watch', 'recall', 'ready'].includes(phase)) phase = 'calm';
    if (phase === this._requestedArenaPhase) return;
    this._requestedArenaPhase = phase;
    clearTimeout(this._phaseTimer);
    this._phaseTimer = null;
    if (this._musicFamily === 'memory' && phase === 'watch') {
      this._arenaPhase = phase;
      this._applyMusicMix();
      return;
    }
    if (!this._musicRunning || !this.musicEnabled || this._pageHidden) {
      this._arenaPhase = phase;
      return;
    }
    if (phase === this._arenaPhase) return;
    const beat = 60 / this._baseTempo;
    const file = this._musicFilePlaying && this._musicAudio;
    const position = file ? file.currentTime : Math.max(0, (this.ctx?.currentTime || 0) - this._musicEpoch);
    const delay = (Math.ceil((position + .015) / beat) * beat - position) / (file ? file.playbackRate || 1 : 1);
    this._phaseTimer = setTimeout(() => {
      this._phaseTimer = null;
      if (!this._musicRunning || this._pageHidden || !this.musicEnabled) return;
      this._arenaPhase = this._requestedArenaPhase;
      this._applyMusicIntensity();
    }, Math.min(700, Math.max(0, delay * 1000)));
  }

  _connectMusicFile() {
    if (this._fileFilterTried || !this.ctx?.createMediaElementSource) return;
    this._fileFilterTried = true;
    try {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = .35;
      this._fileSource = this.ctx.createMediaElementSource(this._musicAudio);
      this._fileSource.connect(filter);
      filter.connect(this.ctx.destination);
      this._fileFilter = filter;
    } catch {
      // If routing was created, preserve audible fallback on that same node.
      this._fileSource?.disconnect();
      this._fileSource?.connect(this.ctx.destination);
    }
    this._applyMusicMix();
  }

  _resolveMusicMode(requestedMode, context = {}) {
    const playType = requestedMode || 'classic';
    const modeId = context.modeId || '';
    const flowModes = ['memo', 'sequenz'];
    const focusModes = ['mathe', 'worte', 'hauptstaedte', 'algebra', 'wissen'];
    const pressureModes = ['klassik', 'beginner', 'expert', 'ultra', 'stroop', 'fokus', 'chaos'];

    if (playType === 'menu' || playType === 'garden') return playType;
    if (context.practice) return 'classic';
    if (playType === 'competition') return 'competition';
    if (flowModes.includes(modeId)) return 'endless';
    if (focusModes.includes(modeId)) return playType === 'endless' ? 'endless' : 'classic';
    if (pressureModes.includes(modeId)) return playType === 'endless' ? 'endless' : 'blitz';
    if (['menu', 'blitz', 'classic', 'endless', 'competition'].includes(playType)) return playType;
    return 'classic';
  }

  setMusicMode(mode, context = {}) {
    const previousMode = this._musicMode;
    const previousFamily = this._musicFamily;
    this._requestedMusicMode = mode || 'classic';
    this._musicContext = { ...context };
    this._musicFamily = this._resolveMusicFamily(this._musicContext.modeId);
    this._musicMode = this._resolveMusicMode(this._requestedMusicMode, this._musicContext);
    this._baseTempo = this._getBaseTempoForMode(this._musicMode);
    if (!this._feverMode) {
      this._musicIntensity = 0;
      this._lastIntensityUpdate = -Infinity;
      this._applyMusicIntensity();
    }
    this._loadMusicManifest();
    if (this._musicRunning && (previousMode !== this._musicMode || previousFamily !== this._musicFamily)) {
      this.stopMusic();
      this.startMusic();
    }
  }

  /**
   * Load the optional music track manifest once.
   * The manifest avoids blind file probes that create 404 noise.
   */
  _loadMusicManifest() {
    if (this._musicManifestLoaded) return Promise.resolve(this._availableMusicTracks);
    if (this._musicManifestPromise) return this._musicManifestPromise;

    this._musicManifestPromise = fetch('audio/music/tracks.json', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : { tracks: [] }))
      .then(data => {
        const tracks = Array.isArray(data?.tracks) ? data.tracks : [];
        this._availableMusicTracks = new Set(
          tracks
            .filter(track => typeof track === 'string' && track.trim())
            .map(track => track.trim().replace(/\.mp3$/i, ''))
        );
        this._musicManifestLoaded = true;
        return this._availableMusicTracks;
      })
      .catch(() => {
        this._availableMusicTracks = new Set();
        this._musicManifestLoaded = true;
        return this._availableMusicTracks;
      });

    return this._musicManifestPromise;
  }

  _hasMusicFile(mode) {
    return this._availableMusicTracks.has(mode);
  }

  _fadeMusicFileTo(targetVolume, durationMs = 450) {
    if (!this._musicAudio) return;
    clearInterval(this._musicFadeTimer);
    const startVolume = this._musicAudio.volume;
    const target = Math.max(0, Math.min(1, targetVolume));
    const startedAt = performance.now();
    this._musicFadeTimer = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const progress = elapsed < 0 || durationMs <= 0 ? 1 : Math.min(1, elapsed / durationMs);
      this._musicAudio.volume = startVolume + (target - startVolume) * progress;
      if (progress >= 1) {
        clearInterval(this._musicFadeTimer);
        this._musicFadeTimer = null;
      }
    }, 50);
  }

  /**
   * Start music from an audio file. Returns true if file playback started.
   */
  _startMusicFile() {
    const mode = this._musicMode;
    if (!this._hasMusicFile(mode)) return false;
    if (this._musicFilePlaying && this._musicFileMode === mode && this._musicAudio && !this._musicAudio.paused) {
      return true;
    }
    const url = `audio/music/${mode}.mp3`;
    if (!this._musicAudio) {
      this._musicAudio = new Audio();
      this._musicAudio.loop = true;
    }
    clearInterval(this._musicFadeTimer);
    this._musicFadeTimer = null;
    this._musicAudio.src = url;
    this._musicAudio.currentTime = 0;
    this._musicAudio.playbackRate = 1;
    this._connectMusicFile();
    this._musicAudio.volume = 0;
    const attempt = ++this._musicFileAttempt;
    this._musicAudio.play().then(() => {
      if (attempt !== this._musicFileAttempt) return;
      this._musicFilePlaying = true;
      this._musicFileMode = mode;
      this._applyMusicIntensity();
      this._fadeMusicFileTo(this._musicFileVolume, 450);
    }).catch(() => {
      if (attempt !== this._musicFileAttempt) return;
      this._musicFilePlaying = false;
      this._musicFileMode = null;
      this._availableMusicTracks.delete(mode);
      if (this._musicRunning && this._musicMode === mode) {
        this._musicRunning = false;
        this.startMusic();
      }
    });
    return true;
  }

  /**
   * Stop file-based music playback.
   */
  _stopMusicFile() {
    this._musicFileAttempt++;
    clearInterval(this._musicFadeTimer);
    this._musicFadeTimer = null;
    if (this._musicAudio) {
      this._musicAudio.pause();
      this._musicAudio.currentTime = 0;
    }
    this._musicFilePlaying = false;
    this._musicFileMode = null;
  }

  /* ═══════════════════════════════════════
      2-Layer Tension Build-Up System
     Non-frightening urgency (replaces siren)
     ═══════════════════════════════════════ */

  /**
  * Start a 2-layer tension build when timer drops under 10 seconds.
   *  A — Filtered percussion ticking (bandpass noise bursts)
   *  B — Subtle heartbeat pulse (55 Hz sine with gain pulsing)
   * Uses recalculated setTimeout per tick to avoid drift.
   */
  startTension() {
    if (this._tensionActive || !this.enabled) return;
    if (!this._ensure()) return;
    this._tensionActive = true;
    this._tensionStartTime = this.ctx.currentTime;
    this._tensionNodes = [];
    this._tensionTimers = [];

    const DURATION = 10; // seconds

    /* ─── Layer A: Filtered percussion ticking ─── */
    // 30ms noise bursts through bandpass at 2kHz
    // Interval: 800ms -> 200ms   Volume: 0.02 -> 0.05
    const tickDest = this.ctx.createGain();
    tickDest.gain.value = 1.0;
    tickDest.connect(this._sfxGain);
    this._tensionNodes.push(tickDest);

    const scheduleTick = () => {
      if (!this._tensionActive) return;
      const elapsed = this.ctx.currentTime - this._tensionStartTime;
      if (elapsed >= DURATION) return;
      const progress = Math.min(elapsed / DURATION, 1);

      const t = this.ctx.currentTime;
      const tickDur = 0.03;
      const bufLen = Math.ceil(this.ctx.sampleRate * tickDur);
      const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2000;
      bp.Q.value = 2;

      const eg = this.ctx.createGain();
      const tickVol = 0.02 + progress * 0.03; // 0.02 -> 0.05
      eg.gain.setValueAtTime(tickVol, t);
      eg.gain.exponentialRampToValueAtTime(0.001, t + tickDur);

      src.connect(bp).connect(eg).connect(tickDest);
      src.start(t);
      src.stop(t + tickDur + 0.01);

      // Next tick: interval linearly decreases 800ms -> 200ms
      const interval = 800 - progress * 600;
      const id = setTimeout(scheduleTick, interval);
      this._tensionTimers.push(id);
    };
    scheduleTick();

    /* ─── Layer B: Subtle heartbeat pulse ─── */
    // Sine at 55Hz, lowpass 120Hz, gain pulses on a shrinking cycle
    // Cycle: 700ms -> 400ms   Volume: 0.03 -> 0.06
    const heartOsc = this.ctx.createOscillator();
    heartOsc.type = 'sine';
    heartOsc.frequency.value = 55;

    const heartLP = this.ctx.createBiquadFilter();
    heartLP.type = 'lowpass';
    heartLP.frequency.value = 120;

    const heartGain = this.ctx.createGain();
    heartGain.gain.value = 0;

    heartOsc.connect(heartLP).connect(heartGain).connect(this._sfxGain);
    heartOsc.start(this.ctx.currentTime);
    this._tensionNodes.push(heartOsc, heartLP, heartGain);

    const scheduleHeartbeat = () => {
      if (!this._tensionActive) return;
      const elapsed = this.ctx.currentTime - this._tensionStartTime;
      if (elapsed >= DURATION) return;
      const progress = Math.min(elapsed / DURATION, 1);

      const t = this.ctx.currentTime;
      const pulseVol = 0.03 + progress * 0.03; // 0.03 -> 0.06

      heartGain.gain.cancelScheduledValues(t);
      heartGain.gain.setValueAtTime(0, t);
      heartGain.gain.linearRampToValueAtTime(pulseVol, t + 0.04);
      heartGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

      // Cycle shrinks: 700ms -> 400ms
      const cycle = 700 - progress * 300;
      const id = setTimeout(scheduleHeartbeat, cycle);
      this._tensionTimers.push(id);
    };
    scheduleHeartbeat();

  }

  /** Stop the tension build (timer reset, game end, etc.). */
  stopTension() {
    if (!this._tensionActive) return;
    this._tensionActive = false;

    // Clear all scheduled tick/heartbeat timers
    this._tensionTimers.forEach(id => clearTimeout(id));
    this._tensionTimers = [];

    const t = this.ctx ? this.ctx.currentTime : 0;
    const fadeOut = 0.15;

    this._tensionNodes.forEach(node => {
      try {
        if (node instanceof GainNode) {
          node.gain.cancelScheduledValues(t);
          node.gain.setValueAtTime(node.gain.value, t);
          node.gain.linearRampToValueAtTime(0, t + fadeOut);
        }
        if (node instanceof OscillatorNode) {
          node.stop(t + fadeOut + 0.05);
        }
        if (node instanceof AudioBufferSourceNode) {
          node.stop(t + fadeOut + 0.05);
        }
      } catch (e) {
        // Node already stopped — safe to ignore
      }
    });

    this._tensionNodes = [];
  }

  /* ═══════════════════════════════════════
     Procedural background music
     Melody, chords, bass line, percussion,
     pad filter sweep, mode awareness
     ═══════════════════════════════════════ */

  startMusic() {
    clearTimeout(this._musicEndTimer);
    this._musicRequested = true;
    if (!this.musicEnabled || this._pageHidden || this._musicRunning) return;
    if (globalThis.navigator?.userActivation?.hasBeenActive === false) {
      if (!this._musicActivation) {
        this._musicActivation = new AbortController();
        const resume = () => {
          if (!navigator.userActivation.hasBeenActive) return;
          this._musicActivation.abort();
          this._musicActivation = null;
          this.startMusic();
        };
        for (const type of ['pointerup', 'keydown', 'click']) {
          document.addEventListener(type, resume, { signal: this._musicActivation.signal });
        }
      }
      return;
    }
    const synthReady = this._ensure();
    this._musicRunning = true;
    this._musicEpoch = this.ctx?.currentTime || 0;

    /* Try audio file first, fall back to procedural synth */
    if (this._hasMusicFile(this._musicMode) && this._startMusicFile()) {
      return; /* file-based playback started */
    }
    if (!synthReady) { this._musicRunning = false; return; }

    this._musicBeat = 0;
    const tick = () => {
      if (!this._musicRunning || this._pageHidden) return;
      if (this._arenaPhase !== 'watch' && this._requestedArenaPhase !== 'watch') {
        scoreStep(this._musicMode, this._musicBeat, (voice, note, volume) => this._strikeNote(voice, note, volume));
        if (this._hasFlowPulse() && this._musicBeat % 2) this._strikeNote('wood',67,.10);
      }
      this._musicBeat++;
      this._musicTimeout = setTimeout(tick, 30000 / this._musicTempo);
    };
    tick();
  }

  _strikeNote(voice, note, volume) {
    const time = this.ctx.currentTime;
    const {attack, partials} = voices[voice];
    const bus = voice === 'key' || voice === 'pluck' ? this._melodyGain
      : voice === 'glass' || voice === 'pad' ? this._padGain : this._musicGain;
    for (const [ratio, level, decay] of partials) {
      const osc = this.ctx.createOscillator(), envelope = this.ctx.createGain();
      osc.frequency.value = 440 * 2 ** ((note - 69) / 12) * ratio;
      envelope.gain.setValueAtTime(0, time);
      envelope.gain.linearRampToValueAtTime(2.5 * volume * level, time + attack);
      envelope.gain.setTargetAtTime(0, time + attack, decay);
      osc.connect(envelope).connect(bus);
      this._scoreNotes.add(osc);
      osc.onended = () => { osc.disconnect(); envelope.disconnect(); this._scoreNotes.delete(osc); };
      osc.start(time);
      osc.stop(time + attack + 5 * decay);
    }
  }

  stopMusic({ preserveRequest = false } = {}) {
    this._musicActivation?.abort();
    this._musicActivation = null;
    clearTimeout(this._phaseTimer);
    this._phaseTimer = null;
    this._arenaPhase = this._requestedArenaPhase = 'calm';
    clearTimeout(this._musicEndTimer);
    this._musicEndTimer = null;
    if (!preserveRequest) this._musicRequested = false;
    this._musicRunning = false;

    /* Stop file-based music if active */
    this._stopMusicFile();

    if (this._musicTimeout) {
      clearTimeout(this._musicTimeout);
      this._musicTimeout = null;
    }
    this._feverMode = false;
    this._musicIntensity = 0;
    this._lastIntensityUpdate = -Infinity;
    this._applyMusicIntensity();
    for (const osc of this._scoreNotes) osc.stop();
    this._scoreNotes.clear();

    // Stop any active tension
    this.stopTension();
  }

  toggle(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) this.cancelSfx();
    if (this._sfxGain) this._sfxGain.gain.value = this.enabled && !this._pageHidden ? this._sfxVolume : 0;
  }
  toggleMusic(on) {
    this.musicEnabled = on;
    if (!on) this.stopMusic({ preserveRequest: true });
    else if (this._musicRequested) this.startMusic();
  }

  setVisibility(hidden) {
    this._pageHidden = Boolean(hidden);
    if (this._pageHidden) {
      this.cancelSfx();
      if (this._sfxGain) this._sfxGain.gain.value = 0;
      this.stopMusic({ preserveRequest: true });
    } else {
      if (this._sfxGain) this._sfxGain.gain.value = this.enabled ? this._sfxVolume : 0;
      if (this._musicRequested) this.startMusic();
    }
  }

  setMusicVolume(v) {
    this._musicVolume = Math.max(0, Math.min(1, Number(v)));
    this._applyMusicMix();
  }

  setSfxVolume(v) {
    this._sfxVolume = Math.max(0, Math.min(1, Number(v)));
    if (this._sfxGain) this._sfxGain.gain.value = this.enabled && !this._pageHidden ? this._sfxVolume : 0;
  }
}
