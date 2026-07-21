/* Cosmic Cluck — procedural WebAudio sound effects.
   No audio files: everything is synthesized. The AudioContext is created
   lazily on the first user gesture, so audio can never block page load
   or autoplay policies. Every public method is safe to call at any time. */
(function () {
  'use strict';

  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem('cosmicCluckMuted') === '1'; } catch (e) { /* storage blocked */ }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // 1s of white noise, reused by every noise-based effect
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return true;
    } catch (e) {
      ctx = null;
      return false;
    }
  }

  function ready() {
    return !muted && ctx && ctx.state === 'running';
  }

  /* One oscillator with a pitch slide and an attack/decay envelope. */
  function tone(opts) {
    if (!ready()) return;
    try {
      const t0 = ctx.currentTime + (opts.delay || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = opts.type || 'square';
      osc.frequency.setValueAtTime(opts.f0 || 440, t0);
      if (opts.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.f1), t0 + (opts.dur || 0.15));
      const v = opts.vol || 0.15;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + (opts.att || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.15));
      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + (opts.dur || 0.15) + 0.05);
    } catch (e) { /* never let audio kill the game */ }
  }

  /* Filtered white noise burst (explosions, splats, thrusters). */
  function noise(opts) {
    if (!ready()) return;
    try {
      const t0 = ctx.currentTime + (opts.delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = opts.ftype || 'lowpass';
      filt.frequency.setValueAtTime(opts.f0 || 1000, t0);
      if (opts.f1) filt.frequency.exponentialRampToValueAtTime(Math.max(30, opts.f1), t0 + (opts.dur || 0.3));
      const g = ctx.createGain();
      const v = opts.vol || 0.2;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + (opts.att || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (opts.dur || 0.3));
      src.connect(filt).connect(g).connect(master);
      src.start(t0);
      src.stop(t0 + (opts.dur || 0.3) + 0.05);
    } catch (e) { /* ignore */ }
  }

  window.SFX = {
    /* Call on any user gesture — creates/resumes the AudioContext. */
    unlock: function () { ensure(); },

    get muted() { return muted; },
    toggleMute: function () {
      muted = !muted;
      try { localStorage.setItem('cosmicCluckMuted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
      return muted;
    },

    shoot: function () {
      tone({ type: 'square', f0: 880, f1: 320, dur: 0.07, vol: 0.05 });
    },
    hit: function () {
      tone({ type: 'triangle', f0: 260, f1: 140, dur: 0.05, vol: 0.1 });
    },
    squawk: function () {
      // a startled "bwok!"
      tone({ type: 'sawtooth', f0: 640, f1: 940, dur: 0.07, vol: 0.09 });
      tone({ type: 'sawtooth', f0: 900, f1: 320, dur: 0.14, vol: 0.11, delay: 0.06 });
      noise({ f0: 2400, f1: 700, dur: 0.12, vol: 0.05, delay: 0.05, ftype: 'bandpass' });
    },
    splat: function () {
      noise({ f0: 900, f1: 150, dur: 0.14, vol: 0.16 });
      tone({ type: 'sine', f0: 200, f1: 60, dur: 0.12, vol: 0.12 });
    },
    explode: function () {
      noise({ f0: 3000, f1: 90, dur: 0.55, vol: 0.35 });
      tone({ type: 'sine', f0: 140, f1: 35, dur: 0.5, vol: 0.3 });
    },
    playerHit: function () {
      noise({ f0: 4000, f1: 120, dur: 0.7, vol: 0.4 });
      tone({ type: 'sawtooth', f0: 300, f1: 40, dur: 0.6, vol: 0.22 });
      tone({ type: 'square', f0: 90, f1: 30, dur: 0.6, vol: 0.2 });
    },
    rockHit: function () {
      noise({ f0: 1200, f1: 200, dur: 0.09, vol: 0.12 });
    },
    pickup: function () {
      tone({ type: 'sine', f0: 660, f1: 990, dur: 0.1, vol: 0.12 });
      tone({ type: 'sine', f0: 990, f1: 1320, dur: 0.09, vol: 0.1, delay: 0.07 });
    },
    powerup: function () {
      tone({ type: 'square', f0: 440, dur: 0.09, vol: 0.11 });
      tone({ type: 'square', f0: 554, dur: 0.09, vol: 0.11, delay: 0.08 });
      tone({ type: 'square', f0: 659, dur: 0.09, vol: 0.11, delay: 0.16 });
      tone({ type: 'square', f0: 880, dur: 0.18, vol: 0.13, delay: 0.24 });
    },
    extraLife: function () {
      tone({ type: 'triangle', f0: 523, dur: 0.1, vol: 0.14 });
      tone({ type: 'triangle', f0: 659, dur: 0.1, vol: 0.14, delay: 0.1 });
      tone({ type: 'triangle', f0: 784, dur: 0.1, vol: 0.14, delay: 0.2 });
      tone({ type: 'triangle', f0: 1046, dur: 0.25, vol: 0.16, delay: 0.3 });
    },
    missile: function () {
      noise({ f0: 500, f1: 5000, dur: 0.35, vol: 0.2, ftype: 'bandpass' });
      noise({ f0: 3500, f1: 80, dur: 0.8, vol: 0.4, delay: 0.25 });
      tone({ type: 'sine', f0: 120, f1: 30, dur: 0.8, vol: 0.32, delay: 0.25 });
    },
    waveClear: function () {
      tone({ type: 'triangle', f0: 587, dur: 0.11, vol: 0.12 });
      tone({ type: 'triangle', f0: 880, dur: 0.2, vol: 0.13, delay: 0.11 });
    },
    bossRoar: function () {
      tone({ type: 'sawtooth', f0: 200, f1: 90, dur: 0.7, vol: 0.22 });
      tone({ type: 'sawtooth', f0: 420, f1: 150, dur: 0.6, vol: 0.15, delay: 0.08 });
      noise({ f0: 800, f1: 150, dur: 0.7, vol: 0.14 });
    },
    click: function () {
      tone({ type: 'square', f0: 700, f1: 500, dur: 0.05, vol: 0.08 });
    }
  };
})();
