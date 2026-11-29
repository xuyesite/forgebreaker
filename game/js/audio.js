// FORGEBREAKER audio: 100% procedural WebAudio synth, no sound files.
// The AudioContext is created lazily on the first keypress (browsers block
// audio before a user gesture), and every effect is built from oscillators
// and filtered noise. Nothing here loads over the network.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});
  var ctx = null;
  var master = null;

  // Create the context on first use. Called from the first keydown handler
  // in input.js, so the game never tries to play before a gesture.
  function ensureAudio() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  // A short burst of white noise through a band-pass filter: the crack of
  // a hit, the clang of a block, the rush of a special.
  function noiseBurst(dur, freq, gainVal, type) {
    if (!ctx) return;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var filter = ctx.createBiquadFilter();
    filter.type = type || 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.2;
    var g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, now());
    g.gain.exponentialRampToValueAtTime(0.001, now() + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
  }

  // A single oscillator tone with a pitch slide and a decay envelope.
  function tone(freqStart, freqEnd, dur, gainVal, wave) {
    if (!ctx) return;
    var osc = ctx.createOscillator();
    osc.type = wave || 'sine';
    osc.frequency.setValueAtTime(freqStart, now());
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now() + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, now());
    g.gain.exponentialRampToValueAtTime(0.001, now() + dur);
    osc.connect(g);
    g.connect(master);
    osc.start();
    osc.stop(now() + dur + 0.02);
  }

  // A low sub-bass thump under every solid hit.
  function thump(gainVal) {
    tone(160, 38, 0.16, gainVal, 'sine');
  }

  var Audio = {
    unlock: ensureAudio,
    isReady: function () { return !!ctx; },

    // Light hit: sharp noise crack + small thump.
    hitLight: function () {
      noiseBurst(0.07, 3200, 0.5, 'bandpass');
      thump(0.35);
    },

    // Heavy hit: lower crack, bigger thump, a touch of saw bite.
    hitHeavy: function () {
      noiseBurst(0.11, 1800, 0.65, 'bandpass');
      tone(220, 55, 0.2, 0.4, 'sawtooth');
      thump(0.55);
    },

    // Special / super: rising sawtooth sweep over a sub-bass swell.
    hitSpecial: function () {
      noiseBurst(0.22, 900, 0.6, 'highpass');
      tone(180, 1400, 0.28, 0.35, 'sawtooth');
      tone(90, 32, 0.4, 0.6, 'sine');
    },

    // Blocked hit: metallic clang — high square ping plus a short ring.
    block: function () {
      tone(1180, 1180, 0.09, 0.28, 'square');
      tone(1760, 900, 0.16, 0.18, 'triangle');
      noiseBurst(0.05, 5200, 0.3, 'highpass');
    },

    // Jump: quick upward blip. Land: soft dust thud.
    jump: function () { tone(280, 520, 0.1, 0.16, 'triangle'); },
    land: function () { noiseBurst(0.06, 500, 0.25, 'lowpass'); thump(0.18); },

    // UI blip for menus and confirms; a lower blip for moving a cursor.
    uiMove: function () { tone(620, 620, 0.05, 0.14, 'triangle'); },
    uiConfirm: function () {
      tone(660, 660, 0.07, 0.2, 'triangle');
      setTimeout(function () { tone(880, 880, 0.1, 0.2, 'triangle'); }, 70);
    },

    // Round start: a short rising horn of two detuned saws.
    roundStart: function () {
      tone(220, 440, 0.25, 0.3, 'sawtooth');
      tone(330, 660, 0.25, 0.2, 'sawtooth');
    },

    // KO: a long bell decay over a deep sub drop.
    ko: function () {
      tone(1244, 1244, 1.4, 0.3, 'triangle');
      tone(622, 622, 1.6, 0.2, 'sine');
      tone(140, 28, 0.9, 0.6, 'sine');
      noiseBurst(0.5, 700, 0.4, 'lowpass');
    },
  };

  FB.Audio = Audio;
})();
