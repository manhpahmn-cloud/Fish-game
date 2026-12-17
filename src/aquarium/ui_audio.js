(function () {
  'use strict';

  const Aq = (window.Aquarium = window.Aquarium || {});

  /* ========================================================================
     1. PROCEDURAL WEB AUDIO ENGINE (Zero external audio files)
     ======================================================================== */
  const AudioEngine = (function () {
    let ctx = null;
    let masterGain = null;
    let ambientGain = null;
    let bubbleGain = null;
    let chimeGain = null;
    let ambientNodes = [];
    let shimmerTimer = null;
    let musicBoxTimer = null;
    let musicBoxStep = 0;
    let noiseBuffer = null;

    let muted = false;
    let volume = 0.65;
    const channelVols = { ambient: 0.85, bubble: 0.9, chime: 0.9 };
    let ambientWanted = false;
    let ambientActive = false;

    function getAudioCtor() {
      return window.AudioContext || window.webkitAudioContext || null;
    }

    function ensureContext() {
      if (ctx) return ctx;
      const Ctor = getAudioCtor();
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : volume;
        masterGain.connect(ctx.destination);

        bubbleGain = ctx.createGain();
        bubbleGain.gain.value = channelVols.bubble;
        bubbleGain.connect(masterGain);

        chimeGain = ctx.createGain();
        chimeGain.gain.value = channelVols.chime;
        chimeGain.connect(masterGain);
      } catch (_) {
        ctx = null;
        masterGain = null;
      }
      return ctx;
    }

    function canPlay() {
      return Boolean(!muted && ctx && masterGain && ctx.state !== 'closed');
    }

    function createBrownNoiseBuffer(context, seconds) {
      const length = Math.floor(context.sampleRate * seconds);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.0;
      }
      return buffer;
    }

    function playShimmerNote() {
      if (!canPlay() || !ambientActive || !ambientGain) return;
      if (ctx.state === 'suspended') return;
      try {
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
        const freq = scale[Math.floor(Math.random() * scale.length)];
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.028, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

        osc.connect(gain);
        gain.connect(ambientGain);
        osc.start(now);
        osc.stop(now + 2.85);
      } catch (_) {}
    }

    function buildAmbientGraph() {
      if (!ctx || !masterGain || ambientActive) return;
      try {
        const now = ctx.currentTime;
        ambientGain = ctx.createGain();
        ambientGain.gain.setValueAtTime(0.0001, now);
        ambientGain.gain.linearRampToValueAtTime(channelVols.ambient, now + 1.4);
        ambientGain.connect(masterGain);

        const droneFilter = ctx.createBiquadFilter();
        droneFilter.type = 'lowpass';
        droneFilter.frequency.setValueAtTime(185, now);
        droneFilter.Q.value = 1.4;
        droneFilter.connect(ambientGain);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.065, now);
        lfoGain.gain.setValueAtTime(60, now);
        lfo.connect(lfoGain);
        lfoGain.connect(droneFilter.frequency);
        lfo.start(now);

        const osc1 = ctx.createOscillator();
        const osc1Gain = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(55, now);
        osc1Gain.gain.value = 0.14;
        osc1.connect(osc1Gain);
        osc1Gain.connect(droneFilter);
        osc1.start(now);

        const osc2 = ctx.createOscillator();
        const osc2Gain = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(55.38, now);
        osc2Gain.gain.value = 0.12;
        osc2.connect(osc2Gain);
        osc2Gain.connect(droneFilter);
        osc2.start(now);

        const osc3 = ctx.createOscillator();
        const osc3Gain = ctx.createGain();
        osc3.type = 'triangle';
        osc3.frequency.setValueAtTime(110, now);
        osc3Gain.gain.value = 0.045;
        osc3.connect(osc3Gain);
        osc3Gain.connect(droneFilter);
        osc3.start(now);

        if (!noiseBuffer) {
          noiseBuffer = createBrownNoiseBuffer(ctx, 3);
        }
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = noiseBuffer;
        noiseSrc.loop = true;

        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        noiseFilter.frequency.setValueAtTime(260, now);

        const noiseGain = ctx.createGain();
        noiseGain.gain.value = 0.065;

        noiseSrc.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(ambientGain);
        noiseSrc.start(now);

        ambientNodes = [lfo, osc1, osc2, osc3, noiseSrc, droneFilter, noiseFilter, lfoGain, osc1Gain, osc2Gain, osc3Gain, noiseGain, ambientGain];
        ambientActive = true;

        if (shimmerTimer) clearInterval(shimmerTimer);
        shimmerTimer = setInterval(playShimmerNote, 4200);
        setTimeout(playShimmerNote, 900);
      } catch (_) {
        ambientActive = false;
      }
    }

    function teardownAmbientGraph() {
      if (shimmerTimer) {
        clearInterval(shimmerTimer);
        shimmerTimer = null;
      }
      ambientActive = false;
      const nodes = ambientNodes;
      ambientNodes = [];
      ambientGain = null;
      nodes.forEach(function (node) {
        try {
          if (typeof node.stop === 'function') node.stop();
        } catch (_) {}
        try {
          if (typeof node.disconnect === 'function') node.disconnect();
        } catch (_) {}
      });
    }

    return {
      unlock: function () {
        const c = ensureContext();
        if (!c) return;
        try {
          if (c.state === 'suspended') {
            c.resume().then(function () {
              if (ambientWanted && !ambientActive) buildAmbientGraph();
            }).catch(function () {});
          }
          if (ambientWanted && !ambientActive) {
            buildAmbientGraph();
          }
        } catch (_) {}
      },

      setMuted: function (bool) {
        muted = Boolean(bool);
        if (ctx && masterGain) {
          try {
            masterGain.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.04);
          } catch (_) {}
        }
      },

      isMuted: function () {
        return muted;
      },

      setVolume: function (v) {
        const clamped = Math.max(0, Math.min(1, Number(v) || 0));
        volume = clamped;
        if (ctx && masterGain && !muted) {
          try {
            masterGain.gain.setTargetAtTime(volume, ctx.currentTime, 0.04);
          } catch (_) {}
        }
      },

      startAmbient: function () {
        ambientWanted = true;
        if (ctx && !ambientActive) {
          buildAmbientGraph();
        }
      },

      stopAmbient: function () {
        ambientWanted = false;
        teardownAmbientGraph();
      },

      playRipple: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(920, now + 0.07);

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.16, now + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

          osc.connect(gain);
          gain.connect(bubbleGain || masterGain);
          osc.start(now);
          osc.stop(now + 0.17);
        } catch (_) {}
      },

      setChannelVolume: function (ch, v) {
        const val = Math.max(0, Math.min(1, Number(v) || 0));
        if (ch === 'ambient' || ch === 'bubble' || ch === 'chime') {
          channelVols[ch] = val;
        }
        if (!ctx) return;
        const now = ctx.currentTime;
        if (ch === 'ambient' && ambientGain) ambientGain.gain.setTargetAtTime(val, now, 0.04);
        else if (ch === 'bubble' && bubbleGain) bubbleGain.gain.setTargetAtTime(val, now, 0.04);
        else if (ch === 'chime' && chimeGain) chimeGain.gain.setTargetAtTime(val, now, 0.04);
      },

      getChannelVolumes: function () {
        return Object.assign({}, channelVols);
      },

      playScrub: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          if (!noiseBuffer) noiseBuffer = createBrownNoiseBuffer(ctx, 1);
          const src = ctx.createBufferSource();
          src.buffer = noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'highpass';
          filter.frequency.setValueAtTime(1400, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.14, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
          src.connect(filter);
          filter.connect(g);
          g.connect(bubbleGain || masterGain);
          src.start(now);
          src.stop(now + 0.1);
        } catch (_) {}
      },

      playHoop: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [587.33, 880, 1174.66].forEach(function (f, i) {
            const t = now + i * 0.04;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.11, t + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
            osc.connect(g);
            g.connect(chimeGain || masterGain);
            osc.start(t);
            osc.stop(t + 0.36);
          });
        } catch (_) {}
      },

      playChestOpen: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
            const t = now + i * 0.06;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.12, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
            osc.connect(g);
            g.connect(chimeGain || masterGain);
            osc.start(t);
            osc.stop(t + 0.44);
          });
        } catch (_) {}
      },

      playPomodoroDone: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(function (f, i) {
            const t = now + i * 0.1;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.13, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
            osc.connect(g);
            g.connect(chimeGain || masterGain);
            osc.start(t);
            osc.stop(t + 0.78);
          });
        } catch (_) {}
      },

      setMusicBox: function (enabled) {
        const want = Boolean(enabled);
        if (!want) {
          if (musicBoxTimer) {
            clearInterval(musicBoxTimer);
            musicBoxTimer = null;
          }
          return;
        }
        if (musicBoxTimer) return;
        const notes = [523.25, 659.25, 783.99, 1046.5, 880, 659.25, 587.33, 783.99];
        musicBoxTimer = setInterval(function () {
          if (!canPlay() || ctx.state === 'suspended') return;
          try {
            const now = ctx.currentTime;
            const f = notes[musicBoxStep % notes.length];
            musicBoxStep++;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.055, now + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
            osc.connect(g);
            g.connect(chimeGain || masterGain);
            osc.start(now);
            osc.stop(now + 0.58);
          } catch (_) {}
        }, 620);
      },

      playFoodDrop: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          if (!noiseBuffer) noiseBuffer = createBrownNoiseBuffer(ctx, 1);

          const src = ctx.createBufferSource();
          src.buffer = noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1600, now);
          filter.Q.value = 1.6;
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.18, now);
          nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
          src.connect(filter);
          filter.connect(nGain);
          nGain.connect(masterGain);
          src.start(now);
          src.stop(now + 0.06);

          [0, 0.028].forEach(function (offset, idx) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            const base = idx === 0 ? 640 : 880;
            osc.frequency.setValueAtTime(base, now + offset);
            osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + offset + 0.045);
            g.gain.setValueAtTime(0.001, now + offset);
            g.gain.linearRampToValueAtTime(0.11, now + offset + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.09);
            osc.connect(g);
            g.connect(masterGain);
            osc.start(now + offset);
            osc.stop(now + offset + 0.1);
          });
        } catch (_) {}
      },

      playBubble: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(280, now);
          osc.frequency.exponentialRampToValueAtTime(860, now + 0.085);

          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.13, now + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(now);
          osc.stop(now + 0.12);
        } catch (_) {}
      },

      playCoin: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          const notes = [987.77, 1318.51];
          notes.forEach(function (freq, i) {
            const t = now + i * 0.065;
            const osc = ctx.createOscillator();
            const over = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            over.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            over.frequency.setValueAtTime(freq * 2, t);

            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.14, t + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

            const overGain = ctx.createGain();
            overGain.gain.value = 0.25;

            osc.connect(gain);
            over.connect(overGain);
            overGain.connect(gain);
            gain.connect(masterGain);

            osc.start(t);
            over.start(t);
            osc.stop(t + 0.36);
            over.stop(t + 0.36);
          });
        } catch (_) {}
      },

      playPearl: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          const chord = [1046.5, 1318.51, 1567.98, 1975.53];
          chord.forEach(function (freq, idx) {
            const t = now + idx * 0.055;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
            osc.frequency.setValueAtTime(freq, t);

            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.095, t + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);

            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(t);
            osc.stop(t + 1.0);
          });
        } catch (_) {}
      },

      playHeart: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [523.25, 659.25, 783.99].forEach(function (freq, i) {
            const t = now + i * 0.03;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(t);
            osc.stop(t + 0.5);
          });
        } catch (_) {}
      },

      playPurchase: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          const arp = [523.25, 659.25, 783.99, 1046.5];
          arp.forEach(function (freq, i) {
            const t = now + i * 0.065;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.13, t + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(t);
            osc.stop(t + 0.44);
          });
        } catch (_) {}
      },

      playEmote: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [783.99, 1174.66].forEach(function (freq, i) {
            const t = now + i * 0.045;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.085, t + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(t);
            osc.stop(t + 0.34);
          });
        } catch (_) {}
      },

      playShutter: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(1400, now);
          osc.frequency.exponentialRampToValueAtTime(320, now + 0.06);
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(now);
          osc.stop(now + 0.09);
        } catch (_) {}
      },

      playEventStart: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [440, 554.37, 659.25, 880].forEach(function (freq, idx) {
            const t = now + idx * 0.08;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(t);
            osc.stop(t + 0.5);
          });
        } catch (_) {}
      },

      playJellyHit: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(160, now + 0.16);
          gain.gain.setValueAtTime(0.16, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(now);
          osc.stop(now + 0.19);
        } catch (_) {}
      },

      playHatch: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (freq, idx) {
            const t = now + idx * 0.065;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(t);
            osc.stop(t + 0.44);
          });
        } catch (_) {}
      },

      playResonance: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [587.33, 880].forEach(function (freq) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.065, now + 0.08);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(now);
            osc.stop(now + 0.68);
          });
        } catch (_) {}
      },

      playAISparkle: function () {
        if (!canPlay()) return;
        try {
          const now = ctx.currentTime;
          [698.46, 880, 1174.66, 1567.98].forEach(function (freq, idx) {
            const t = now + idx * 0.05;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            gain.gain.setValueAtTime(0.001, t);
            gain.gain.linearRampToValueAtTime(0.08, t + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
            osc.connect(gain);
            gain.connect(masterGain);
            osc.start(t);
            osc.stop(t + 0.38);
          });
        } catch (_) {}
      }
    };
  })();

  /* ========================================================================
     2. DEEP OCEAN GLASSMORPHISM UI CONTROLLER
     ======================================================================== */
  const UIController = (function () {
    let rootEl = null;
    let handlers = {};
    let refs = {};

    let activeDrawer = null; // null | 'shop' | 'leaderboard'
    let activeShopTab = 'fish'; // 'fish' | 'coral' | 'food' | 'lab' | 'ai'
    let activeLbTab = 'rank'; // 'rank' | 'quests'
    let chatCollapsed = false;
    let zenMode = false;
    let unreadChatCount = 0;
    let lastRenderedChatCount = 0;

    let cachedState = null;
    let cachedLocalPlayerId = null;
    let cachedSelectedFoodId = 'basic';
    let cachedClickMode = 'feed';
    let lastRoomId = '';
    let botsUiState = true;
    let onDocKeydown = null;

    let aiPromptDraft = '';
    let aiDesignResult = null;
    let aiDesigning = false;
    let breedSelA = '';
    let breedSelB = '';
    let activeModalFishId = null;

    const NAME_STORAGE_KEY = 'aquarium_player_name';
    const DEFAULT_NAMES = [
      'Thợ Lặn Xanh',
      'San Hô Biển',
      'Hải Âu Nhỏ',
      'Ngọc Trai Sáng',
      'Sóng Biếc'
    ];

    function esc(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function isFirebaseReady() {
      const cfg = Aq.FIREBASE_CONFIG || {};
      return Boolean(
        cfg.apiKey && String(cfg.apiKey).trim() &&
        cfg.databaseURL && String(cfg.databaseURL).trim()
      );
    }

    function getSavedName() {
      try {
        const saved = localStorage.getItem(NAME_STORAGE_KEY);
        if (saved && saved.trim()) return saved.trim();
      } catch (_) {}
      return DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
    }

    function saveName(name) {
      try {
        localStorage.setItem(NAME_STORAGE_KEY, name);
      } catch (_) {}
    }

    function copyText(text, successMsg) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          UIController.showToast(successMsg, 'success');
        }).catch(function () {
          fallbackCopy(text, successMsg);
        });
      } else {
        fallbackCopy(text, successMsg);
      }
    }

    function fallbackCopy(text, successMsg) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        UIController.showToast(successMsg, 'success');
      } catch (_) {
        UIController.showToast('Không thể tự động sao chép: ' + text, 'warn');
      }
    }

    function formatRarity(rarity) {
      const r = String(rarity || 'Phổ biến');
      const lower = r.toLowerCase();
      let cls = '';
      if (lower.indexOf('rare') !== -1 || lower.indexOf('quý') !== -1 || lower.indexOf('hiếm') !== -1) {
        cls = 'rarity-rare';
      } else if (lower.indexOf('epic') !== -1 || lower.indexOf('sử thi') !== -1 || lower.indexOf('tuyệt phẩm') !== -1 || lower.indexOf('đặc biệt') !== -1) {
        cls = 'rarity-epic';
      } else if (lower.indexOf('legend') !== -1 || lower.indexOf('huyền') !== -1 || lower.indexOf('bảo vật') !== -1) {
        cls = 'rarity-legendary';
      }
      return { label: r, cls: cls };
    }

    function renderPriceHtml(coins, pearls) {
      const c = Number(coins) || 0;
      const p = Number(pearls) || 0;
      const parts = [];
      if (c > 0) parts.push('<span class="pool-item pool-coins"><span class="icon-coin"></span> ' + c + '</span>');
      if (p > 0) parts.push('<span class="pool-item pool-pearls"><span class="icon-pearl"></span> ' + p + '</span>');
      if (!parts.length) parts.push('<span class="stat-chip">Miễn phí</span>');
      return parts.join(' ');
    }

    function openDrawer(name) {
      activeDrawer = activeDrawer === name ? null : name;
      syncDrawerVisibility();
    }

    function syncDrawerVisibility() {
      if (!refs.shopDrawer || !refs.lbDrawer) return;
      refs.shopDrawer.classList.toggle('hidden', activeDrawer !== 'shop');
      refs.lbDrawer.classList.toggle('hidden', activeDrawer !== 'leaderboard');
      if (refs.btnShop) refs.btnShop.classList.toggle('active', activeDrawer === 'shop');
      if (refs.btnLb) refs.btnLb.classList.toggle('active', activeDrawer === 'leaderboard');
      if (activeDrawer === 'shop' && cachedState) {
        UIController.renderShop(cachedState);
      } else if (activeDrawer === 'leaderboard' && cachedState) {
        if (activeLbTab === 'quests') UIController.renderQuests(cachedState);
        else UIController.renderLeaderboard(cachedState.players, cachedLocalPlayerId);
      }
    }

    function setZenMode(enabled) {
      zenMode = Boolean(enabled);
      if (refs.hudLayer) refs.hudLayer.classList.toggle('zen-active', zenMode);
      if (refs.zenRestoreBtn) refs.zenRestoreBtn.classList.toggle('hidden', !zenMode);
      if (zenMode) {
        activeDrawer = null;
        syncDrawerVisibility();
      }
    }

    function updateMuteButtonVisual() {
      if (!refs.btnMute) return;
      const isMuted = AudioEngine.isMuted();
      refs.btnMute.innerHTML = isMuted ? '🔇' : '🔊';
      refs.btnMute.title = isMuted ? 'Bật âm thanh' : 'Tắt âm thanh';
      refs.btnMute.classList.toggle('active', !isMuted);
    }

    function buildMarkup() {
      const emotes = Aq.EMOTES || ['❤️', '✨', '🐟', '👏', '🫧'];
      const firebaseOn = isFirebaseReady();
      const savedName = getSavedName();

      if (window.innerWidth <= 820) {
        chatCollapsed = true;
      }

      rootEl.innerHTML = [
        /* ---------------- Lobby Modal ---------------- */
        '<div id="aq-lobby" class="lobby-overlay hidden">',
        '  <div class="lobby-card">',
        '    <div class="lobby-brand">',
        '      <div class="lobby-logo">🐠</div>',
        '      <div>',
        '        <h1 class="lobby-title">Thủy Cung Cộng Tác</h1>',
        '        <p class="lobby-subtitle">Nuôi cá cảnh thư giãn cùng bạn bè theo thời gian thực</p>',
        '      </div>',
        '    </div>',
        '    <div id="aq-lobby-mode-pill" class="mode-pill ' + (firebaseOn ? 'is-firebase' : '') + '">',
        '      <span class="mode-dot"></span>',
        '      <span id="aq-lobby-mode-text">' + (firebaseOn ? 'Chế độ Online (Firebase Realtime)' : 'Demo Co-op (Đồng bộ 2 Tab)') + '</span>',
        '    </div>',
        '    <p id="aq-lobby-tip" class="lobby-tip">',
               firebaseOn
                 ? 'Đã kết nối Firebase! Chia sẻ Mã Phòng hoặc Link để bạn bè cùng chăm sóc thủy cung.'
                 : 'Mẹo: Mở 2 tab trình duyệt cùng Mã Phòng để thấy con trỏ, thả thức ăn, chat và bảng xếp hạng đồng bộ trực tiếp!',
        '    </p>',
        '    <div class="lobby-field">',
        '      <label class="lobby-label" for="aq-name-input">Tên hiển thị của bạn</label>',
        '      <input id="aq-name-input" class="glass-input" type="text" maxlength="20" placeholder="Nhập tên của bạn..." value="' + esc(savedName) + '">',
        '    </div>',
        '    <button id="aq-create-btn" type="button" class="glass-btn btn-primary lobby-create-btn">✨ Tạo Phòng Mới</button>',
        '    <div class="lobby-divider">hoặc tham gia phòng có sẵn</div>',
        '    <div class="lobby-join-row">',
        '      <input id="aq-room-input" class="glass-input lobby-code-input" type="text" maxlength="6" placeholder="MÃ 6 KÝ TỰ">',
        '      <button id="aq-join-btn" type="button" class="glass-btn">Tham Gia</button>',
        '    </div>',
        '  </div>',
        '</div>',

        /* ---------------- Zen Restore Pill ---------------- */
        '<button id="aq-zen-restore" type="button" class="glass-btn zen-restore-btn hidden" title="Hiện lại giao diện">👁️ Hiện HUD</button>',

        /* ---------------- Main HUD Layer ---------------- */
        '<div id="aq-hud-layer" class="hud-layer hidden">',
        '  <header class="top-hud">',
        '    <div class="hud-cluster glass-panel">',
        '      <span id="aq-room-badge" class="room-badge">Phòng: ------</span>',
        '      <button id="aq-copy-code" type="button" class="glass-btn" title="Sao chép mã phòng">📋 <span class="btn-label-hide-sm">Copy Mã</span></button>',
        '      <button id="aq-copy-link" type="button" class="glass-btn" title="Sao chép link mời bạn">🔗 <span class="btn-label-hide-sm">Copy Link</span></button>',
        '      <span id="aq-mode-badge" class="mode-badge">Demo Co-op</span>',
        '      <span id="aq-fps-badge" class="fps-badge">60 FPS</span>',
        '      <div class="players-strip">',
        '        <div id="aq-avatar-stack" class="avatar-stack"></div>',
        '        <span id="aq-players-count" class="players-count">1</span>',
        '      </div>',
        '    </div>',

        '    <div class="hud-cluster glass-panel">',
        '      <div class="pool-display" title="Quỹ chung của cả phòng">',
        '        <span class="pool-item pool-coins"><span class="icon-coin"></span> <span id="aq-pool-coins">0</span> <span class="btn-label-hide-sm">Xu</span></span>',
        '        <span class="pool-item pool-pearls"><span class="icon-pearl"></span> <span id="aq-pool-pearls">0</span> <span class="btn-label-hide-sm">Ngọc</span></span>',
        '      </div>',
        '      <button id="aq-btn-mute" type="button" class="glass-btn btn-icon active" title="Tắt âm thanh">🔊</button>',
        '      <button id="aq-btn-time" type="button" class="glass-btn btn-icon" title="Đổi ánh sáng Ngày/Đêm">🌓</button>',
        '      <button id="aq-btn-photo" type="button" class="glass-btn btn-icon" title="Chụp ảnh kỷ niệm thủy cung">📸</button>',
        '      <button id="aq-btn-studio" type="button" class="glass-btn btn-icon" title="Đồ chơi, Tập trung Pomodoro & Trộn âm thanh">🎛️</button>',
        '      <button id="aq-btn-bots" type="button" class="glass-btn active" title="Bật/Tắt bạn AI đồng hành">🤖 <span class="btn-label-hide-sm">Bạn AI</span></button>',
        '      <button id="aq-btn-shop" type="button" class="glass-btn">🛒 <span class="btn-label-hide-sm">Cửa Hàng</span></button>',
        '      <button id="aq-btn-lb" type="button" class="glass-btn">🏆 <span class="btn-label-hide-sm">Bảng & ST</span></button>',
        '      <button id="aq-btn-zen" type="button" class="glass-btn btn-icon" title="Chế độ Zen (ẩn HUD)">🧘</button>',
        '      <button id="aq-btn-leave" type="button" class="glass-btn btn-danger" title="Rời phòng">🚪 <span class="btn-label-hide-sm">Rời</span></button>',
        '    </div>',
        '  </header>',
        '  <div id="aq-event-banner" class="event-banner glass-panel hidden"></div>',
        '  <div id="aq-pomo-pill" class="pomo-pill glass-panel hidden"></div>',
        '  <div id="aq-studio-popover" class="studio-popover glass-panel hidden">',
        '    <div class="studio-section-title">🎮 Đồ Chơi & Thiết Bị Bể</div>',
        '    <div class="studio-btn-row">',
        '      <button id="aq-tog-aerator" type="button" class="glass-btn active">💨 Sục Khí</button>',
        '      <button id="aq-tog-hoop" type="button" class="glass-btn">⭕ Vòng Bóng</button>',
        '      <button id="aq-tog-music" type="button" class="glass-btn">🎵 Hộp Nhạc</button>',
        '    </div>',
        '    <div class="studio-section-title" style="margin-top:10px;">🍅 Tập Trung Co-op (+150 Xu, +3 Ngọc)</div>',
        '    <div class="studio-btn-row">',
        '      <button type="button" class="glass-btn" data-pomo-start="25">25 phút</button>',
        '      <button type="button" class="glass-btn" data-pomo-start="5">5 phút</button>',
        '      <button type="button" class="glass-btn" data-pomo-start="1">1p (Test)</button>',
        '      <button id="aq-pomo-stop" type="button" class="glass-btn btn-danger hidden">Dừng</button>',
        '    </div>',
        '    <div class="studio-section-title" style="margin-top:10px;">🎚️ Bảng Trộn Âm Thanh</div>',
        '    <div class="mixer-row"><span>🌊 Nước sâu</span><input type="range" min="0" max="100" value="85" data-mix-ch="ambient"></div>',
        '    <div class="mixer-row"><span>🫧 Bong bóng</span><input type="range" min="0" max="100" value="90" data-mix-ch="bubble"></div>',
        '    <div class="mixer-row"><span>🔔 Chuông gió</span><input type="range" min="0" max="100" value="90" data-mix-ch="chime"></div>',
        '  </div>',

        '  <footer class="bottom-hud">',
        '    <section id="aq-chat-panel" class="chat-panel glass-panel' + (chatCollapsed ? ' collapsed' : '') + '">',
        '      <div id="aq-chat-header" class="chat-header">',
        '        <span class="chat-title">💬 Trò Chuyện <span id="aq-chat-unread" class="chat-unread-badge hidden">0</span></span>',
        '        <span id="aq-chat-chevron" class="chat-toggle-icon">' + (chatCollapsed ? '▲' : '▼') + '</span>',
        '      </div>',
        '      <div class="chat-body">',
        '        <div id="aq-chat-messages" class="chat-messages"></div>',
        '        <form id="aq-chat-form" class="chat-form">',
        '          <input id="aq-chat-input" class="glass-input chat-input" type="text" maxlength="140" placeholder="Nhắn hoặc /ai hỏi Gemini...">',
        '          <button id="aq-chat-ai-btn" type="button" class="glass-btn btn-icon" title="Hỏi trợ lý Gemini về bể cá">✨</button>',
        '          <button type="submit" class="glass-btn btn-primary chat-send-btn">Gửi</button>',
        '        </form>',
        '      </div>',
        '    </section>',

        '    <div class="bottom-dock glass-panel">',
        '      <div class="dock-group" id="aq-mode-group">',
        '        <button type="button" class="glass-btn active" data-click-mode="feed">🍤 Cho Ăn</button>',
        '        <button type="button" class="glass-btn" data-click-mode="ripple">🌊 Tạo Sóng</button>',
        '        <button type="button" class="glass-btn" data-click-mode="heart">💖 Thả Tim</button>',
        '        <button type="button" class="glass-btn" data-click-mode="sponge" title="Chà sạch rêu bám kính để nhận Xu">🧽 Lau Kính</button>',
        '        <button type="button" class="glass-btn" data-click-mode="laser" title="Rọi tia sáng dẫn đường cho đàn cá đuổi theo">🔴 Laser</button>',
        '      </div>',
        '      <span class="dock-separator"></span>',
        '      <div class="dock-group" id="aq-food-group"></div>',
        '      <span class="dock-separator"></span>',
        '      <div class="dock-group" id="aq-emote-group">',
                 emotes.map(function (em) {
                   return '<button type="button" class="glass-btn emote-btn" data-emote="' + esc(em) + '" title="Gửi biểu cảm ' + esc(em) + '">' + esc(em) + '</button>';
                 }).join(''),
        '      </div>',
        '    </div>',

        '    <div class="dock-spacer"></div>',
        '  </footer>',
        '</div>',

        /* ---------------- Shop Drawer ---------------- */
        '<aside id="aq-shop-drawer" class="drawer hidden">',
        '  <div class="drawer-header">',
        '    <h2 class="drawer-title">🛒 Cửa Hàng Thủy Cung</h2>',
        '    <div class="drawer-balance">',
        '      <span class="pool-item pool-coins"><span class="icon-coin"></span> <span id="aq-shop-coins">0</span></span>',
        '      <span class="pool-item pool-pearls"><span class="icon-pearl"></span> <span id="aq-shop-pearls">0</span></span>',
        '      <button id="aq-close-shop" type="button" class="glass-btn btn-icon" title="Đóng">✕</button>',
        '    </div>',
        '  </div>',
        '  <div class="shop-tabs">',
        '    <button type="button" class="shop-tab-btn active" data-shop-tab="fish">🐠 Cá</button>',
        '    <button type="button" class="shop-tab-btn" data-shop-tab="coral">🪸 San Hô</button>',
        '    <button type="button" class="shop-tab-btn" data-shop-tab="food">🍤 Thức Ăn</button>',
        '    <button type="button" class="shop-tab-btn" data-shop-tab="lab">🧬 Bể & Lai</button>',
        '    <button type="button" class="shop-tab-btn" data-shop-tab="ai">✨ AI Cá</button>',
        '  </div>',
        '  <div id="aq-shop-content" class="drawer-content"></div>',
        '</aside>',

        /* ---------------- Leaderboard & Quests Drawer ---------------- */
        '<aside id="aq-lb-drawer" class="drawer hidden">',
        '  <div class="drawer-header">',
        '    <h2 class="drawer-title">🏆 Bảng Vinh Danh & Nhiệm Vụ</h2>',
        '    <button id="aq-close-lb" type="button" class="glass-btn btn-icon" title="Đóng">✕</button>',
        '  </div>',
        '  <div class="shop-tabs" id="aq-lb-tabs">',
        '    <button type="button" class="shop-tab-btn active" data-lb-tab="rank">🏆 Xếp Hạng</button>',
        '    <button type="button" class="shop-tab-btn" data-lb-tab="quests">🎯 Nhiệm Vụ</button>',
        '    <button type="button" class="shop-tab-btn" data-lb-tab="encyclopedia">📖 Sổ Tay</button>',
        '  </div>',
        '  <div id="aq-lb-content" class="drawer-content"></div>',
        '</aside>',

        /* ---------------- Fish Profile Modal ---------------- */
        '<div id="aq-fish-modal" class="lobby-overlay hidden">',
        '  <div class="lobby-card fish-profile-card" id="aq-fish-modal-body"></div>',
        '</div>',

        /* ---------------- Photo Flash, Fish Tooltip & Toasts ---------------- */
        '<div id="aq-photo-flash" class="photo-flash hidden"></div>',
        '<div id="aq-fish-tooltip" class="fish-tooltip hidden"></div>',
        '<div id="aq-toast-stack" class="toast-stack"></div>'
      ].join('\n');

      refs = {
        lobby: document.getElementById('aq-lobby'),
        lobbyModePill: document.getElementById('aq-lobby-mode-pill'),
        lobbyModeText: document.getElementById('aq-lobby-mode-text'),
        lobbyTip: document.getElementById('aq-lobby-tip'),
        nameInput: document.getElementById('aq-name-input'),
        roomInput: document.getElementById('aq-room-input'),
        createBtn: document.getElementById('aq-create-btn'),
        joinBtn: document.getElementById('aq-join-btn'),

        hudLayer: document.getElementById('aq-hud-layer'),
        zenRestoreBtn: document.getElementById('aq-zen-restore'),
        roomBadge: document.getElementById('aq-room-badge'),
        copyCodeBtn: document.getElementById('aq-copy-code'),
        copyLinkBtn: document.getElementById('aq-copy-link'),
        modeBadge: document.getElementById('aq-mode-badge'),
        fpsBadge: document.getElementById('aq-fps-badge'),
        avatarStack: document.getElementById('aq-avatar-stack'),
        playersCount: document.getElementById('aq-players-count'),
        poolCoins: document.getElementById('aq-pool-coins'),
        poolPearls: document.getElementById('aq-pool-pearls'),

        btnMute: document.getElementById('aq-btn-mute'),
        btnTime: document.getElementById('aq-btn-time'),
        btnPhoto: document.getElementById('aq-btn-photo'),
        btnStudio: document.getElementById('aq-btn-studio'),
        studioPopover: document.getElementById('aq-studio-popover'),
        togAerator: document.getElementById('aq-tog-aerator'),
        togHoop: document.getElementById('aq-tog-hoop'),
        togMusic: document.getElementById('aq-tog-music'),
        pomoPill: document.getElementById('aq-pomo-pill'),
        pomoStopBtn: document.getElementById('aq-pomo-stop'),
        btnBots: document.getElementById('aq-btn-bots'),
        btnShop: document.getElementById('aq-btn-shop'),
        btnLb: document.getElementById('aq-btn-lb'),
        btnZen: document.getElementById('aq-btn-zen'),
        btnLeave: document.getElementById('aq-btn-leave'),
        eventBanner: document.getElementById('aq-event-banner'),

        chatPanel: document.getElementById('aq-chat-panel'),
        chatHeader: document.getElementById('aq-chat-header'),
        chatUnread: document.getElementById('aq-chat-unread'),
        chatChevron: document.getElementById('aq-chat-chevron'),
        chatMessages: document.getElementById('aq-chat-messages'),
        chatForm: document.getElementById('aq-chat-form'),
        chatInput: document.getElementById('aq-chat-input'),
        chatAiBtn: document.getElementById('aq-chat-ai-btn'),

        modeGroup: document.getElementById('aq-mode-group'),
        foodGroup: document.getElementById('aq-food-group'),
        emoteGroup: document.getElementById('aq-emote-group'),

        shopDrawer: document.getElementById('aq-shop-drawer'),
        shopCoins: document.getElementById('aq-shop-coins'),
        shopPearls: document.getElementById('aq-shop-pearls'),
        shopContent: document.getElementById('aq-shop-content'),
        closeShopBtn: document.getElementById('aq-close-shop'),

        lbDrawer: document.getElementById('aq-lb-drawer'),
        lbTabs: document.getElementById('aq-lb-tabs'),
        lbContent: document.getElementById('aq-lb-content'),
        closeLbBtn: document.getElementById('aq-close-lb'),

        fishModal: document.getElementById('aq-fish-modal'),
        fishModalBody: document.getElementById('aq-fish-modal-body'),
        photoFlash: document.getElementById('aq-photo-flash'),
        fishTooltip: document.getElementById('aq-fish-tooltip'),
        toastStack: document.getElementById('aq-toast-stack')
      };
    }

    function bindEvents() {
      // Unlock Web Audio on first user interaction anywhere
      const unlockOnce = function () {
        AudioEngine.unlock();
        document.removeEventListener('pointerdown', unlockOnce);
        document.removeEventListener('keydown', unlockOnce);
      };
      document.addEventListener('pointerdown', unlockOnce, { passive: true });
      document.addEventListener('keydown', unlockOnce, { passive: true });

      function getCleanPlayerName() {
        const raw = (refs.nameInput.value || '').trim();
        const name = raw || getSavedName();
        refs.nameInput.value = name;
        saveName(name);
        return name;
      }

      refs.createBtn.addEventListener('click', function () {
        AudioEngine.unlock();
        const name = getCleanPlayerName();
        if (handlers.onCreateRoom) handlers.onCreateRoom(name);
      });

      function handleJoinSubmit() {
        AudioEngine.unlock();
        const name = getCleanPlayerName();
        const roomId = (refs.roomInput.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        refs.roomInput.value = roomId;
        if (roomId.length < 4) {
          UIController.showToast('Vui lòng nhập mã phòng gồm 6 ký tự!', 'warn');
          refs.roomInput.focus();
          return;
        }
        if (handlers.onJoinRoom) handlers.onJoinRoom(roomId, name);
      }

      refs.joinBtn.addEventListener('click', handleJoinSubmit);
      refs.roomInput.addEventListener('input', function () {
        refs.roomInput.value = refs.roomInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      });
      refs.roomInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleJoinSubmit();
        }
      });

      refs.copyCodeBtn.addEventListener('click', function () {
        if (!lastRoomId) return;
        copyText(lastRoomId, 'Đã sao chép mã phòng: ' + lastRoomId);
      });

      refs.copyLinkBtn.addEventListener('click', function () {
        if (!lastRoomId) return;
        const url = new URL(window.location.href);
        url.searchParams.set('room', lastRoomId);
        copyText(url.toString(), 'Đã sao chép link mời bạn vào phòng!');
      });

      refs.btnMute.addEventListener('click', function () {
        AudioEngine.unlock();
        AudioEngine.setMuted(!AudioEngine.isMuted());
        updateMuteButtonVisual();
      });

      refs.btnBots.addEventListener('click', function () {
        botsUiState = !botsUiState;
        refs.btnBots.classList.toggle('active', botsUiState);
        if (handlers.onToggleBots) handlers.onToggleBots(botsUiState);
      });

      refs.btnShop.addEventListener('click', function () {
        AudioEngine.unlock();
        openDrawer('shop');
      });
      refs.closeShopBtn.addEventListener('click', function () {
        activeDrawer = null;
        syncDrawerVisibility();
      });

      refs.btnLb.addEventListener('click', function () {
        AudioEngine.unlock();
        openDrawer('leaderboard');
      });
      refs.closeLbBtn.addEventListener('click', function () {
        activeDrawer = null;
        syncDrawerVisibility();
      });

      refs.btnZen.addEventListener('click', function () {
        setZenMode(true);
      });
      refs.zenRestoreBtn.addEventListener('click', function () {
        setZenMode(false);
      });

      refs.btnLeave.addEventListener('click', function () {
        if (handlers.onLeaveRoom) handlers.onLeaveRoom();
      });

      // Chat collapse & submit
      refs.chatHeader.addEventListener('click', function () {
        chatCollapsed = !chatCollapsed;
        refs.chatPanel.classList.toggle('collapsed', chatCollapsed);
        refs.chatChevron.textContent = chatCollapsed ? '▲' : '▼';
        if (!chatCollapsed) {
          unreadChatCount = 0;
          refs.chatUnread.classList.add('hidden');
          refs.chatMessages.scrollTop = refs.chatMessages.scrollHeight;
        }
      });

      refs.chatForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const text = (refs.chatInput.value || '').trim();
        if (!text) return;
        refs.chatInput.value = '';
        if (handlers.onSendChat) handlers.onSendChat(text);
      });

      // Bottom Dock: click mode
      refs.modeGroup.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-click-mode]');
        if (!btn) return;
        AudioEngine.unlock();
        const mode = btn.getAttribute('data-click-mode');
        if (handlers.onSelectClickMode) handlers.onSelectClickMode(mode);
      });

      // Bottom Dock: food selector (delegated)
      refs.foodGroup.addEventListener('click', function (e) {
        const pill = e.target.closest('[data-food-id]');
        if (!pill) return;
        AudioEngine.unlock();
        const foodId = pill.getAttribute('data-food-id');
        if (handlers.onSelectFood) handlers.onSelectFood(foodId);
      });

      // Bottom Dock: quick emotes
      refs.emoteGroup.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-emote]');
        if (!btn) return;
        AudioEngine.unlock();
        const emoji = btn.getAttribute('data-emote');
        if (handlers.onSendEmote) handlers.onSendEmote(emoji);
      });

      // Shop tabs
      refs.shopDrawer.querySelector('.shop-tabs').addEventListener('click', function (e) {
        const tabBtn = e.target.closest('[data-shop-tab]');
        if (!tabBtn) return;
        activeShopTab = tabBtn.getAttribute('data-shop-tab');
        refs.shopDrawer.querySelectorAll('.shop-tab-btn').forEach(function (b) {
          b.classList.toggle('active', b === tabBtn);
        });
        if (cachedState) UIController.renderShop(cachedState);
      });

      refs.btnTime.addEventListener('click', function () {
        AudioEngine.unlock();
        if (handlers.onCycleTimeMode) handlers.onCycleTimeMode();
      });

      refs.btnPhoto.addEventListener('click', function () {
        AudioEngine.unlock();
        if (handlers.onCapturePhoto) handlers.onCapturePhoto();
      });

      refs.btnStudio.addEventListener('click', function () {
        AudioEngine.unlock();
        refs.studioPopover.classList.toggle('hidden');
        refs.btnStudio.classList.toggle('active', !refs.studioPopover.classList.contains('hidden'));
      });

      refs.togAerator.addEventListener('click', function () {
        AudioEngine.unlock();
        if (handlers.onToggleAerator) handlers.onToggleAerator();
      });
      refs.togHoop.addEventListener('click', function () {
        AudioEngine.unlock();
        if (handlers.onToggleBubbleHoop) handlers.onToggleBubbleHoop();
      });
      refs.togMusic.addEventListener('click', function () {
        AudioEngine.unlock();
        if (handlers.onToggleMusicBox) handlers.onToggleMusicBox();
      });

      refs.studioPopover.addEventListener('click', function (e) {
        const pBtn = e.target.closest('[data-pomo-start]');
        if (pBtn && handlers.onStartPomodoro) {
          AudioEngine.unlock();
          handlers.onStartPomodoro(Number(pBtn.getAttribute('data-pomo-start')) || 25);
        }
      });

      refs.pomoStopBtn.addEventListener('click', function () {
        if (handlers.onStopPomodoro) handlers.onStopPomodoro();
      });

      refs.studioPopover.addEventListener('input', function (e) {
        const slider = e.target.closest('[data-mix-ch]');
        if (!slider) return;
        const ch = slider.getAttribute('data-mix-ch');
        const val = Number(slider.value) / 100;
        if (handlers.onSetAudioChannel) handlers.onSetAudioChannel(ch, val);
        else AudioEngine.setChannelVolume(ch, val);
      });

      refs.chatAiBtn.addEventListener('click', function () {
        AudioEngine.unlock();
        const q = (refs.chatInput.value || '').trim() || 'Tình hình thủy cung hôm nay thế nào?';
        refs.chatInput.value = '';
        if (handlers.onSendChat) handlers.onSendChat('/ai ' + q);
      });

      refs.lbTabs.addEventListener('click', function (e) {
        const tabBtn = e.target.closest('[data-lb-tab]');
        if (!tabBtn) return;
        activeLbTab = tabBtn.getAttribute('data-lb-tab');
        refs.lbTabs.querySelectorAll('.shop-tab-btn').forEach(function (b) {
          b.classList.toggle('active', b === tabBtn);
        });
        if (cachedState) {
          if (activeLbTab === 'quests') UIController.renderQuests(cachedState);
          else if (activeLbTab === 'encyclopedia') UIController.renderEncyclopedia(cachedState);
          else UIController.renderLeaderboard(cachedState.players, cachedLocalPlayerId);
        }
      });

      refs.lbContent.addEventListener('click', function (e) {
        const btn = e.target.closest('[data-claim-quest]');
        if (btn && !btn.disabled) {
          AudioEngine.unlock();
          if (handlers.onClaimQuest) handlers.onClaimQuest(btn.getAttribute('data-claim-quest'));
          return;
        }
        const sumBtn = e.target.closest('[data-summon-key]');
        if (sumBtn && handlers.onSummonFromEncyclopedia) {
          AudioEngine.unlock();
          handlers.onSummonFromEncyclopedia(sumBtn.getAttribute('data-summon-key'));
        }
      });

      refs.fishModal.addEventListener('click', function (e) {
        if (e.target === refs.fishModal || e.target.closest('[data-close-fish-modal]')) {
          refs.fishModal.classList.add('hidden');
          activeModalFishId = null;
          return;
        }
        const accBtn = e.target.closest('[data-fish-acc]');
        if (accBtn && activeModalFishId && handlers.onUpdateFishMeta) {
          const acc = accBtn.getAttribute('data-fish-acc');
          handlers.onUpdateFishMeta(activeModalFishId, { accessory: acc });
          const st = cachedState;
          if (st && st.fishes && st.fishes[activeModalFishId]) {
            UIController.showFishModal(st.fishes[activeModalFishId]);
          }
          return;
        }
        const askBtn = e.target.closest('[data-fish-ai-talk]');
        if (askBtn && activeModalFishId && handlers.onAskAI) {
          refs.fishModal.classList.add('hidden');
          handlers.onAskAI('Bạn đang nghĩ gì thế?', activeModalFishId);
          UIController.showToast('✨ Lắng nghe tiếng lòng trong khung chat!', 'info');
          return;
        }
        const saveBtn = e.target.closest('[data-save-fish-name]');
        if (saveBtn && activeModalFishId && handlers.onUpdateFishMeta) {
          const input = document.getElementById('aq-fish-rename-input');
          if (input && input.value.trim()) {
            handlers.onUpdateFishMeta(activeModalFishId, { name: input.value.trim() });
            refs.fishModal.classList.add('hidden');
          }
        }
      });

      // Shop buy & lab & AI actions (delegated)
      refs.shopContent.addEventListener('click', function (e) {
        const buyBtn = e.target.closest('[data-buy-kind]');
        if (buyBtn && !buyBtn.disabled) {
          AudioEngine.unlock();
          const kind = buyBtn.getAttribute('data-buy-kind');
          const id = buyBtn.getAttribute('data-buy-id');
          if (kind === 'fish' && handlers.onBuyFish) handlers.onBuyFish(id);
          else if (kind === 'coral' && handlers.onBuyCoral) handlers.onBuyCoral(id);
          else if (kind === 'food' && handlers.onBuyFood) handlers.onBuyFood(id);
          else if (kind === 'theme' && handlers.onSelectTheme) handlers.onSelectTheme(id);
          else if (kind === 'relic' && handlers.onBuyRelic) handlers.onBuyRelic(id);
          return;
        }
        const breedBtn = e.target.closest('[data-breed-submit]');
        if (breedBtn && handlers.onBreedFishes) {
          AudioEngine.unlock();
          const selA = document.getElementById('aq-breed-a');
          const selB = document.getElementById('aq-breed-b');
          handlers.onBreedFishes(selA ? selA.value : breedSelA, selB ? selB.value : breedSelB);
          return;
        }
        const evBtn = e.target.closest('[data-trigger-event]');
        if (evBtn && handlers.onTriggerEvent) {
          AudioEngine.unlock();
          handlers.onTriggerEvent(evBtn.getAttribute('data-trigger-event'));
          return;
        }
        const chipBtn = e.target.closest('[data-ai-preset]');
        if (chipBtn) {
          aiPromptDraft = chipBtn.getAttribute('data-ai-preset') || '';
          const ta = document.getElementById('aq-ai-prompt');
          if (ta) ta.value = aiPromptDraft;
          return;
        }
        const genBtn = e.target.closest('[data-ai-generate]');
        if (genBtn && handlers.onDesignAIFish && !aiDesigning) {
          AudioEngine.unlock();
          const ta = document.getElementById('aq-ai-prompt');
          aiPromptDraft = ta ? ta.value.trim() : aiPromptDraft;
          aiDesigning = true;
          refs.shopContent.dataset.lastHtml = '';
          if (cachedState) UIController.renderShop(cachedState);
          Promise.resolve(handlers.onDesignAIFish(aiPromptDraft)).then(function (res) {
            aiDesigning = false;
            if (res && res.spec) aiDesignResult = res;
            refs.shopContent.dataset.lastHtml = '';
            if (cachedState) UIController.renderShop(cachedState);
          }).catch(function () {
            aiDesigning = false;
            refs.shopContent.dataset.lastHtml = '';
            if (cachedState) UIController.renderShop(cachedState);
          });
          return;
        }
        const adoptBtn = e.target.closest('[data-ai-adopt]');
        if (adoptBtn && aiDesignResult && aiDesignResult.spec && handlers.onAdoptAIFish) {
          AudioEngine.unlock();
          const ok = handlers.onAdoptAIFish(aiDesignResult.spec);
          if (ok) {
            aiDesignResult = null;
            refs.shopContent.dataset.lastHtml = '';
            if (cachedState) UIController.renderShop(cachedState);
          }
        }
      });

      refs.shopContent.addEventListener('input', function (e) {
        if (e.target && e.target.id === 'aq-ai-prompt') aiPromptDraft = e.target.value;
      });
      refs.shopContent.addEventListener('change', function (e) {
        if (e.target && e.target.id === 'aq-breed-a') breedSelA = e.target.value;
        if (e.target && e.target.id === 'aq-breed-b') breedSelB = e.target.value;
      });

      // Escape closes active drawer or fish modal
      if (onDocKeydown) {
        document.removeEventListener('keydown', onDocKeydown);
      }
      onDocKeydown = function (e) {
        if (e.key === 'Escape') {
          if (refs.fishModal && !refs.fishModal.classList.contains('hidden')) {
            refs.fishModal.classList.add('hidden');
            activeModalFishId = null;
          } else if (activeDrawer) {
            activeDrawer = null;
            syncDrawerVisibility();
          }
        }
      };
      document.addEventListener('keydown', onDocKeydown);
    }

    function renderFoodPills(foodStock, selectedFoodId) {
      const FOODS = Aq.FOODS || {};
      const stock = foodStock || {};
      const SHORT_FOOD_NAMES = {
        basic: 'Cơ bản',
        floating_flakes: 'Cám nổi',
        sinking_wafer: 'Tảo đáy',
        bloodworm: 'Trùng huyết',
        brine_shrimp: 'Tép sống',
        royal_algae: 'Tảo hoàng gia',
        golden_nectar: 'Mật san hô'
      };
      const html = Object.keys(FOODS).map(function (foodId) {
        const f = FOODS[foodId];
        const count = stock[foodId] != null ? stock[foodId] : (foodId === 'basic' ? Infinity : 0);
        const isInfinite = count === Infinity || f.packSize === Infinity;
        const countLabel = isInfinite ? '∞' : String(Math.max(0, Math.floor(count)));
        const activeCls = foodId === selectedFoodId ? ' active' : '';
        const emptyCls = !isInfinite && count <= 0 ? ' empty' : '';
        const label = SHORT_FOOD_NAMES[foodId] || f.name || foodId;
        return (
          '<button type="button" class="food-pill' + activeCls + emptyCls + '" data-food-id="' + esc(foodId) + '" title="' + esc(f.description || f.name || foodId) + '" style="--food-color:' + esc(f.color || '#7dd3fc') + '">' +
            '<span class="food-dot"></span>' +
            '<span>' + esc(label) + '</span>' +
            '<span class="food-stock-badge">' + esc(countLabel) + '</span>' +
          '</button>'
        );
      }).join('');

      if (refs.foodGroup.dataset.lastHtml !== html) {
        refs.foodGroup.innerHTML = html;
        refs.foodGroup.dataset.lastHtml = html;
      }
    }

    return {
      init: function (userHandlers) {
        handlers = userHandlers || {};
        rootEl = document.getElementById('ui-root');
        if (!rootEl) return;
        buildMarkup();
        bindEvents();
        updateMuteButtonVisual();
      },

      showLobby: function (prefillRoomId) {
        if (!refs.lobby) return;
        const firebaseOn = isFirebaseReady();
        refs.lobbyModePill.className = 'mode-pill' + (firebaseOn ? ' is-firebase' : '');
        refs.lobbyModeText.textContent = firebaseOn
          ? 'Chế độ Online (Firebase Realtime)'
          : 'Demo Co-op (Đồng bộ 2 Tab)';
        refs.lobbyTip.textContent = firebaseOn
          ? 'Đã kết nối Firebase! Chia sẻ Mã Phòng hoặc Link để bạn bè cùng chăm sóc thủy cung.'
          : 'Mẹo: Mở 2 tab trình duyệt cùng Mã Phòng để thấy con trỏ, thả thức ăn, chat và bảng xếp hạng đồng bộ trực tiếp!';

        if (prefillRoomId) {
          refs.roomInput.value = String(prefillRoomId).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        }
        refs.lobby.classList.remove('hidden');
        refs.hudLayer.classList.add('hidden');
        refs.zenRestoreBtn.classList.add('hidden');
        activeDrawer = null;
        syncDrawerVisibility();
        UIController.hideFishTooltip();
      },

      hideLobby: function () {
        if (!refs.lobby) return;
        refs.lobby.classList.add('hidden');
        refs.hudLayer.classList.remove('hidden');
        setZenMode(false);
      },

      updateHUD: function (state, localPlayerId, selectedFoodId, clickMode, fps) {
        if (!state || !refs.hudLayer) return;
        cachedState = state;
        cachedLocalPlayerId = localPlayerId;
        cachedSelectedFoodId = selectedFoodId || 'basic';
        cachedClickMode = clickMode || 'feed';
        lastRoomId = state.roomId || '';

        refs.roomBadge.textContent = 'Phòng: ' + (state.roomId || '------');

        const isOnline = state.mode === 'firebase';
        refs.modeBadge.textContent = isOnline ? 'Online' : 'Demo Co-op';
        refs.modeBadge.classList.toggle('is-online', isOnline);

        if (typeof fps === 'number' && !isNaN(fps)) {
          refs.fpsBadge.textContent = Math.max(1, Math.round(fps)) + ' FPS';
        }

        const pool = state.pool || { coins: 0, pearls: 0 };
        refs.poolCoins.textContent = Math.floor(pool.coins || 0);
        refs.poolPearls.textContent = Math.floor(pool.pearls || 0);

        const playersObj = state.players || {};
        const onlinePlayers = Object.keys(playersObj)
          .map(function (id) { return playersObj[id]; })
          .filter(function (p) { return p && p.online !== false; });

        const avatarHtml = onlinePlayers.slice(0, 6).map(function (p) {
          const initial = (p.name || '?').trim().charAt(0).toUpperCase();
          const label = p.name + (p.isBot ? ' (Bot AI)' : '');
          return '<span class="player-avatar-dot" style="background:' + esc(p.color || '#38bdf8') + '" title="' + esc(label) + '">' + esc(initial) + '</span>';
        }).join('');
        if (refs.avatarStack.dataset.lastHtml !== avatarHtml) {
          refs.avatarStack.innerHTML = avatarHtml;
          refs.avatarStack.dataset.lastHtml = avatarHtml;
        }
        refs.playersCount.textContent = onlinePlayers.length + ' người';

        // Bots toggle only shown in demo mode
        refs.btnBots.classList.toggle('hidden', isOnline);
        if (!isOnline) {
          const hasBot = onlinePlayers.some(function (p) { return Boolean(p.isBot); });
          botsUiState = hasBot;
          refs.btnBots.classList.toggle('active', botsUiState);
        }

        // Click mode active state + canvas cursor
        refs.modeGroup.querySelectorAll('[data-click-mode]').forEach(function (btn) {
          btn.classList.toggle('active', btn.getAttribute('data-click-mode') === cachedClickMode);
        });
        document.body.classList.remove('mode-feed', 'mode-ripple', 'mode-heart', 'mode-sponge', 'mode-laser');
        document.body.classList.add('mode-' + cachedClickMode);

        renderFoodPills(state.foodStock, cachedSelectedFoodId);
        updateMuteButtonVisual();

        const care = state.care || {};
        if (refs.togAerator) refs.togAerator.classList.toggle('active', care.aeratorOn !== false);
        if (refs.togHoop) refs.togHoop.classList.toggle('active', Boolean(care.bubbleHoopOn));
        if (refs.togMusic) refs.togMusic.classList.toggle('active', Boolean(care.musicBoxOn));

        // Update Pomodoro pill & stop button
        if (refs.pomoPill) {
          const pomo = state.pomodoro;
          if (pomo && pomo.active && pomo.endsAt > Date.now()) {
            const rem = Math.max(0, Math.ceil((pomo.endsAt - Date.now()) / 1000));
            const mm = String(Math.floor(rem / 60)).padStart(2, '0');
            const ss = String(rem % 60).padStart(2, '0');
            refs.pomoPill.textContent = '🍅 Tập trung: ' + mm + ':' + ss + ' (' + (pomo.startedBy || 'Phòng') + ')';
            refs.pomoPill.classList.remove('hidden');
            if (refs.pomoStopBtn) refs.pomoStopBtn.classList.remove('hidden');
          } else {
            refs.pomoPill.classList.add('hidden');
            if (refs.pomoStopBtn) refs.pomoStopBtn.classList.add('hidden');
          }
        }

        // Update Time-of-Day button icon
        if (refs.btnTime) {
          const modes = Aq.TIME_MODES || [];
          const curTime = (state.environment && state.environment.timeMode) || 'auto';
          const m = modes.find(function (x) { return x.id === curTime; }) || { icon: '🌓', label: 'Tự động' };
          refs.btnTime.textContent = m.icon;
          refs.btnTime.title = 'Ánh sáng: ' + m.label + ' (bấm để đổi)';
        }

        // Update World Event Banner
        if (refs.eventBanner) {
          const ev = state.worldEvent;
          if (ev && !ev.resolved && ev.endsAt > Date.now()) {
            const remSec = Math.max(0, Math.ceil((ev.endsAt - Date.now()) / 1000));
            const title = ev.type === 'pearl_rain' ? '🌧️ Mưa Ngọc Trai Co-op' : '🪼 Sứa Bóng Đêm Ghé Thăm';
            const sub = ev.type === 'pearl_rain'
              ? ('Nhặt ngọc: ' + (ev.progress || 0) + '/' + (ev.target || 6) + ' • Còn ' + remSec + 's')
              : ('Click vào sứa để đẩy lui: ' + (ev.progress || 0) + '/' + (ev.target || 3) + ' • Còn ' + remSec + 's');
            refs.eventBanner.innerHTML = '<span class="event-pill-title">' + esc(title) + '</span><span class="event-pill-sub">' + esc(sub) + '</span>';
            refs.eventBanner.classList.remove('hidden');
          } else {
            refs.eventBanner.classList.add('hidden');
          }
        }

        if (activeDrawer === 'shop') {
          UIController.renderShop(state);
        } else if (activeDrawer === 'leaderboard') {
          if (activeLbTab === 'quests') UIController.renderQuests(state);
          else if (activeLbTab === 'encyclopedia') UIController.renderEncyclopedia(state);
          else UIController.renderLeaderboard(state.players, localPlayerId);
        }
      },

      renderChat: function (messages) {
        if (!refs.chatMessages) return;
        const list = Array.isArray(messages) ? messages : [];
        const prevCount = lastRenderedChatCount;
        lastRenderedChatCount = list.length;

        const html = list.map(function (m) {
          if (m.isSystem) {
            return '<div class="chat-msg is-system">✦ ' + esc(m.text) + '</div>';
          }
          const authorColor = m.color || '#7dd3fc';
          return (
            '<div class="chat-msg' + (m.isAI ? ' is-ai' : '') + '">' +
              '<span class="chat-author" style="color:' + esc(authorColor) + '">' + esc(m.senderName || 'Ẩn danh') + ':</span>' +
              '<span class="chat-text">' + esc(m.text) + '</span>' +
            '</div>'
          );
        }).join('');

        if (refs.chatMessages.dataset.lastHtml !== html) {
          const nearBottom = refs.chatMessages.scrollHeight - refs.chatMessages.scrollTop - refs.chatMessages.clientHeight < 48;
          refs.chatMessages.innerHTML = html;
          refs.chatMessages.dataset.lastHtml = html;
          if (nearBottom || prevCount === 0) {
            refs.chatMessages.scrollTop = refs.chatMessages.scrollHeight;
          }
        }

        if (chatCollapsed && list.length > prevCount && prevCount > 0) {
          unreadChatCount += (list.length - prevCount);
          refs.chatUnread.textContent = unreadChatCount > 9 ? '9+' : String(unreadChatCount);
          refs.chatUnread.classList.remove('hidden');
        }
      },

      renderShop: function (state) {
        if (!refs.shopContent || !state) return;
        const activeEl = document.activeElement;
        if (activeEl && refs.shopContent.contains(activeEl) && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
          return;
        }
        const pool = state.pool || { coins: 0, pearls: 0 };
        const coins = Math.floor(pool.coins || 0);
        const pearls = Math.floor(pool.pearls || 0);
        refs.shopCoins.textContent = coins;
        refs.shopPearls.textContent = pearls;

        let html = '';

        if (activeShopTab === 'fish') {
          const SPECIES = Aq.SPECIES || {};
          const unlockedMythics = Array.isArray(state.unlockedMythics) ? state.unlockedMythics : [];
          html = Object.keys(SPECIES).map(function (id) {
            const sp = SPECIES[id];
            const pal = sp.palette || {};
            const rarity = formatRarity(sp.rarity);
            const lockedByQuest = Boolean(sp.questId && unlockedMythics.indexOf(id) === -1);
            const canBuy = !lockedByQuest && coins >= (sp.priceCoins || 0) && pearls >= (sp.pricePearls || 0);
            const swatch = 'linear-gradient(135deg, ' + (pal.primary || '#38bdf8') + ' 0%, ' + (pal.secondary || '#0ea5e9') + ' 55%, ' + (pal.accent || '#fbbf24') + ' 100%)';

            return (
              '<div class="shop-card">' +
                '<div class="shop-card-top">' +
                  '<div class="swatch-box" style="background:' + esc(swatch) + '"></div>' +
                  '<div class="shop-info">' +
                    '<div class="shop-name-row">' +
                      '<span class="shop-item-name">' + esc(sp.name) + '</span>' +
                      '<span class="rarity-badge ' + rarity.cls + '">' + esc(rarity.label) + '</span>' +
                    '</div>' +
                    '<div class="shop-item-sub">' + esc(sp.subtitle || '') + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="shop-stats-row">' +
                  '<span class="stat-chip">⚡ Tốc độ: ' + esc(Math.round((sp.speed || 0.08) * 100)) + '</span>' +
                  '<span class="stat-chip">🪙 +' + esc(sp.coinValue || 10) + ' Xu</span>' +
                  '<span class="stat-chip">🫧 Ngọc: ' + esc(Math.round((sp.pearlChance || 0) * 100)) + '%</span>' +
                  (sp.waterZone === 'bottom' ? '<span class="stat-chip">🏖️ Đáy cát</span>' : (sp.waterZone === 'coral' ? '<span class="stat-chip">🪸 San hô</span>' : (sp.waterZone === 'top' ? '<span class="stat-chip">🌊 Tầng mặt</span>' : ''))) +
                  (sp.favoriteFood && Aq.FOODS && Aq.FOODS[sp.favoriteFood] ? '<span class="stat-chip">♥ ' + esc(Aq.FOODS[sp.favoriteFood].name) + '</span>' : '') +
                '</div>' +
                '<div class="shop-card-bottom">' +
                  '<div class="price-tag">' + renderPriceHtml(sp.priceCoins, sp.pricePearls) + '</div>' +
                  (lockedByQuest
                    ? '<button type="button" class="glass-btn" disabled title="Hoàn thành Nhiệm Vụ Cộng Tác để mở khóa">🔒 Theo Nhiệm Vụ</button>'
                    : '<button type="button" class="glass-btn btn-primary" data-buy-kind="fish" data-buy-id="' + esc(id) + '"' + (canBuy ? '' : ' disabled') + '>Mua Cá</button>') +
                '</div>' +
              '</div>'
            );
          }).join('');
        } else if (activeShopTab === 'coral') {
          const CORALS = Aq.CORALS || {};
          const owned = new Set(state.corals || []);
          html = '<div class="shop-note-banner">💡 Mẹo: Kéo thả trực tiếp các rạn san hô dưới đáy bể để sắp xếp theo ý thích!</div>' + Object.keys(CORALS).map(function (id) {
            const c = CORALS[id];
            const isOwned = owned.has(id);
            const canBuy = !isOwned && coins >= (c.priceCoins || 0) && pearls >= (c.pricePearls || 0);
            const swatch = 'radial-gradient(circle at 35% 35%, ' + (c.glowColor || '#7dd3fc') + ', ' + (c.color || '#0284c7') + ')';

            return (
              '<div class="shop-card">' +
                '<div class="shop-card-top">' +
                  '<div class="swatch-box" style="background:' + esc(swatch) + '; box-shadow: 0 0 14px ' + esc(c.glowColor || '#38bdf8') + '55"></div>' +
                  '<div class="shop-info">' +
                    '<div class="shop-name-row">' +
                      '<span class="shop-item-name">' + esc(c.name) + '</span>' +
                      (isOwned ? '<span class="rarity-badge rarity-rare">Đã sở hữu</span>' : '') +
                    '</div>' +
                    '<div class="shop-item-sub">' + esc(c.description || '') + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="shop-card-bottom">' +
                  '<div class="price-tag">' + renderPriceHtml(c.priceCoins, c.pricePearls) + '</div>' +
                  (isOwned
                    ? '<button type="button" class="glass-btn" disabled>Đã Trồng</button>'
                    : '<button type="button" class="glass-btn btn-primary" data-buy-kind="coral" data-buy-id="' + esc(id) + '"' + (canBuy ? '' : ' disabled') + '>Mua San Hô</button>') +
                '</div>' +
              '</div>'
            );
          }).join('');
        } else if (activeShopTab === 'food') {
          const FOODS = Aq.FOODS || {};
          const stock = state.foodStock || {};
          html = Object.keys(FOODS).map(function (id) {
            const f = FOODS[id];
            const isInfinite = f.packSize === Infinity || (!f.priceCoins && !f.pricePearls);
            const current = stock[id] != null ? stock[id] : (isInfinite ? Infinity : 0);
            const canBuy = !isInfinite && coins >= (f.priceCoins || 0) && pearls >= (f.pricePearls || 0);
            const swatch = 'radial-gradient(circle at 35% 35%, ' + (f.glowColor || '#bae6fd') + ', ' + (f.color || '#38bdf8') + ')';

            return (
              '<div class="shop-card">' +
                '<div class="shop-card-top">' +
                  '<div class="swatch-box" style="background:' + esc(swatch) + '"></div>' +
                  '<div class="shop-info">' +
                    '<div class="shop-name-row">' +
                      '<span class="shop-item-name">' + esc(f.name) + '</span>' +
                      '<span class="stat-chip">Kho: ' + (current === Infinity ? '∞' : Math.floor(current)) + '</span>' +
                    '</div>' +
                    '<div class="shop-item-sub">' + esc(f.description || '') + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="shop-stats-row">' +
                  (f.buoyancy === 'float' ? '<span class="stat-chip">🌊 Nổi mặt nước</span>' : (f.buoyancy === 'fast_sink' ? '<span class="stat-chip">⬇️ Chìm đáy</span>' : (f.buoyancy === 'swim' ? '<span class="stat-chip">🦐 Bơi sống</span>' : '<span class="stat-chip">✨ Lơ lửng</span>'))) +
                  (f.growthBoost ? '<span class="stat-chip">📈 Tăng trưởng +' + esc(Math.round(f.growthBoost * 100)) + '%</span>' : '') +
                  (f.vibrancyBoost ? '<span class="stat-chip">✨ Sắc màu +' + esc(Math.round(f.vibrancyBoost * 100)) + '%</span>' : '') +
                  (!isInfinite ? '<span class="stat-chip">📦 Gói +' + esc(f.packSize) + ' viên</span>' : '') +
                '</div>' +
                '<div class="shop-card-bottom">' +
                  '<div class="price-tag">' + (isInfinite ? '<span class="stat-chip">Luôn có sẵn</span>' : renderPriceHtml(f.priceCoins, f.pricePearls)) + '</div>' +
                  (isInfinite
                    ? '<button type="button" class="glass-btn" disabled>Miễn phí ∞</button>'
                    : '<button type="button" class="glass-btn btn-primary" data-buy-kind="food" data-buy-id="' + esc(id) + '"' + (canBuy ? '' : ' disabled') + '>Mua +' + esc(f.packSize) + '</button>') +
                '</div>' +
              '</div>'
            );
          }).join('');
        } else if (activeShopTab === 'lab') {
          const THEMES = Aq.THEMES || {};
          const env = state.environment || {};
          const unlockedThemes = Array.isArray(env.unlockedThemes) ? env.unlockedThemes : ['deep_ocean'];
          const activeTheme = env.theme || 'deep_ocean';
          const fishesList = Object.values(state.fishes || {});
          const eligible = fishesList.filter(function (f) { return (f.growth || 0) >= 0.95 && (f.vibrancy || 0) >= 0.75; });
          if (!breedSelA && eligible[0]) breedSelA = eligible[0].id;
          if ((!breedSelB || breedSelB === breedSelA) && eligible[1]) breedSelB = eligible[1].id;
          else if (!breedSelB && eligible[0]) breedSelB = eligible[0].id;

          const themeCards = Object.keys(THEMES).map(function (tid) {
            const th = THEMES[tid];
            const isUnlocked = unlockedThemes.indexOf(tid) !== -1;
            const isActive = activeTheme === tid;
            const canBuy = isUnlocked || (coins >= (th.priceCoins || 0) && pearls >= (th.pricePearls || 0));
            return (
              '<div class="shop-card">' +
                '<div class="shop-card-top">' +
                  '<div class="swatch-box" style="background:' + esc(th.previewGrad) + '"></div>' +
                  '<div class="shop-info">' +
                    '<div class="shop-name-row"><span class="shop-item-name">' + esc(th.name) + '</span>' + (isActive ? '<span class="rarity-badge rarity-rare">Đang dùng</span>' : '') + '</div>' +
                    '<div class="shop-item-sub">' + esc(th.description) + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="shop-card-bottom">' +
                  '<div class="price-tag">' + (isUnlocked ? '<span class="stat-chip">Đã mở khóa</span>' : renderPriceHtml(th.priceCoins, th.pricePearls)) + '</div>' +
                  '<button type="button" class="glass-btn ' + (isActive ? '' : 'btn-primary') + '" data-buy-kind="theme" data-buy-id="' + esc(tid) + '"' + (isActive || !canBuy ? ' disabled' : '') + '>' + (isActive ? 'Đang bật' : (isUnlocked ? 'Áp dụng' : 'Mở khóa')) + '</button>' +
                '</div>' +
              '</div>'
            );
          }).join('');

          const breedOptionsA = eligible.map(function (f) {
            const sel = f.id === breedSelA ? ' selected' : '';
            return '<option value="' + esc(f.id) + '"' + sel + '>' + esc(f.name) + ' (' + Math.round((f.growth || 1) * 100) + '%)</option>';
          }).join('');
          const breedOptionsB = eligible.map(function (f) {
            const sel = f.id === breedSelB ? ' selected' : '';
            return '<option value="' + esc(f.id) + '"' + sel + '>' + esc(f.name) + ' (' + Math.round((f.growth || 1) * 100) + '%)</option>';
          }).join('');

          const RELICS = Aq.RELICS || {};
          const ownedRelics = new Set((state.care && state.care.relics) || []);
          const relicCards = Object.keys(RELICS).map(function (rid) {
            const rl = RELICS[rid];
            const isOwned = ownedRelics.has(rid);
            const canBuy = !isOwned && coins >= (rl.priceCoins || 0) && pearls >= (rl.pricePearls || 0);
            return (
              '<div class="shop-card">' +
                '<div class="shop-name-row"><span class="shop-item-name">' + esc(rl.name) + '</span>' + (isOwned ? '<span class="rarity-badge rarity-rare">Đã đặt</span>' : '') + '</div>' +
                '<div class="shop-item-sub" style="margin:4px 0 8px;">' + esc(rl.description) + '</div>' +
                '<div class="shop-card-bottom">' +
                  '<div class="price-tag">' + (isOwned ? '<span class="stat-chip">Đang trang trí đáy bể</span>' : renderPriceHtml(rl.priceCoins, rl.pricePearls)) + '</div>' +
                  (isOwned
                    ? '<button type="button" class="glass-btn" disabled>Đã Sở Hữu</button>'
                    : '<button type="button" class="glass-btn btn-primary" data-buy-kind="relic" data-buy-id="' + esc(rid) + '"' + (canBuy ? '' : ' disabled') + '>Đặt Xuống Bể</button>') +
                '</div>' +
              '</div>'
            );
          }).join('');

          const canBreed = eligible.length >= 2 && coins >= 100 && pearls >= 2;
          html =
            '<div class="shop-section-title">🧬 Phòng Lai Tạo Cá (100 Xu + 2 Ngọc)</div>' +
            '<div class="shop-card">' +
              '<div class="shop-item-sub" style="margin-bottom:8px;">Chọn 2 chú cá trưởng thành (≥95% kích thước, ≥75% sắc màu) để ấp Trứng Cá Lai độc nhất:</div>' +
              (eligible.length < 2
                ? '<div class="shop-note-banner">Hiện có ' + eligible.length + '/2 cá đủ điều kiện. Hãy cho cá ăn thêm để lớn nhanh nhé!</div>'
                : ('<div class="breed-select-row">' +
                    '<select id="aq-breed-a" class="glass-input">' + breedOptionsA + '</select>' +
                    '<span style="opacity:0.7;">×</span>' +
                    '<select id="aq-breed-b" class="glass-input">' + breedOptionsB + '</select>' +
                  '</div>')) +
              '<div class="shop-card-bottom" style="margin-top:8px;">' +
                '<span class="stat-chip">🥚 Đang ấp: ' + Object.keys(state.eggs || {}).length + '</span>' +
                '<button type="button" class="glass-btn btn-primary" data-breed-submit="1"' + (canBreed ? '' : ' disabled') + '>🥚 Ấp Trứng Lai</button>' +
              '</div>' +
            '</div>' +
            '<div class="shop-section-title" style="margin-top:10px;">⚓ Di Tích Đáy Biển</div>' +
            relicCards +
            '<div class="shop-section-title" style="margin-top:10px;">🌊 Chủ Đề Bể Cá & Sự Kiện Co-op</div>' +
            themeCards +
            '<div class="shop-card">' +
              '<div class="shop-item-name" style="margin-bottom:6px;">⚡ Kích hoạt Sự Kiện Co-op ngay</div>' +
              '<div class="breed-select-row">' +
                '<button type="button" class="glass-btn" data-trigger-event="pearl_rain">🌧️ Mưa Ngọc Trai</button>' +
                '<button type="button" class="glass-btn" data-trigger-event="shadow_jelly">🪼 Sứa Bóng Đêm</button>' +
              '</div>' +
            '</div>';
        } else if (activeShopTab === 'ai') {
          const credits = Number(state.aiFreeCredits) || 0;
          const canAdopt = credits > 0 || (coins >= 90 && pearls >= 1);
          const previewHtml = aiDesignResult && aiDesignResult.spec ? (function () {
            const sp = aiDesignResult.spec;
            const pal = sp.palette || {};
            const sw = 'linear-gradient(135deg, ' + (pal.primary || '#6366f1') + ', ' + (pal.secondary || '#38bdf8') + ', ' + (pal.accent || '#fde047') + ')';
            return (
              '<div class="shop-card ai-preview-card">' +
                '<div class="shop-card-top">' +
                  '<div class="swatch-box" style="background:' + esc(sw) + '"></div>' +
                  '<div class="shop-info">' +
                    '<div class="shop-name-row"><span class="shop-item-name">' + esc(sp.name) + '</span><span class="rarity-badge rarity-epic">' + (aiDesignResult.source === 'gemini' ? 'Gemini AI' : 'Phác Thảo AI') + '</span></div>' +
                    '<div class="shop-item-sub">' + esc(sp.subtitle) + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="shop-item-sub" style="margin:6px 0;">“' + esc(sp.backstory) + '”</div>' +
                '<div class="shop-card-bottom">' +
                  '<div class="price-tag">' + (credits > 0 ? '<span class="stat-chip">🎁 Lượt miễn phí: ' + credits + '</span>' : renderPriceHtml(90, 1)) + '</div>' +
                  '<button type="button" class="glass-btn btn-primary" data-ai-adopt="1"' + (canAdopt ? '' : ' disabled') + '>🐠 Thả Vào Bể</button>' +
                '</div>' +
              '</div>'
            );
          })() : '';

          html =
            '<div class="shop-card">' +
              '<div class="shop-item-name" style="margin-bottom:4px;">✨ Thiết Kế Loài Cá Độc Bản (AI)</div>' +
              '<div class="shop-item-sub" style="margin-bottom:8px;">Mô tả hình dáng, màu sắc hoặc ý tưởng — Gemini sẽ tạo hình loài cá mới cho cả phòng!</div>' +
              '<textarea id="aq-ai-prompt" class="glass-input ai-prompt-box" rows="2" placeholder="VD: Cá betta ngân hà tím băng tuyết, vây dài phát sáng vàng...">' + esc(aiPromptDraft) + '</textarea>' +
              '<div class="ai-presets-row">' +
                '<button type="button" class="stat-chip ai-chip-btn" data-ai-preset="Cá Betta ngân hà tím băng tuyết vây lụa phát sáng">🌌 Betta Ngân Hà</button>' +
                '<button type="button" class="stat-chip ai-chip-btn" data-ai-preset="Rồng biển lá ngọc bích phát quang rực rỡ">🐉 Rồng Biển Ngọc</button>' +
                '<button type="button" class="stat-chip ai-chip-btn" data-ai-preset="Cá đuối Manta hoàng hôn ánh vàng kim">🌅 Manta Hoàng Hôn</button>' +
              '</div>' +
              '<div class="shop-card-bottom" style="margin-top:8px;">' +
                '<span class="stat-chip">' + (credits > 0 ? '🎁 Còn ' + credits + ' lượt miễn phí' : '90 Xu + 1 Ngọc / cá') + '</span>' +
                '<button type="button" class="glass-btn btn-primary" data-ai-generate="1"' + (aiDesigning ? ' disabled' : '') + '>' + (aiDesigning ? '⏳ Đang thiết kế...' : '✨ Thiết Kế Cá') + '</button>' +
              '</div>' +
            '</div>' + previewHtml;
        }

        if (refs.shopContent.dataset.lastHtml !== html) {
          const prevScroll = refs.shopContent.scrollTop;
          refs.shopContent.innerHTML = html;
          refs.shopContent.dataset.lastHtml = html;
          refs.shopContent.scrollTop = prevScroll;
        }
      },

      renderQuests: function (state) {
        if (!refs.lbContent || !state) return;
        const quests = Aq.QUESTS || [];
        const qState = state.quests || { progress: {}, claimed: {} };
        const progMap = qState.progress || {};
        const claimedMap = qState.claimed || {};

        const html = quests.map(function (q) {
          const cur = Math.min(q.target, Number(progMap[q.metric]) || 0);
          const pct = Math.round((cur / q.target) * 100);
          const isDone = cur >= q.target;
          const isClaimed = Boolean(claimedMap[q.id]);
          return (
            '<div class="shop-card">' +
              '<div class="shop-name-row" style="margin-bottom:4px;">' +
                '<span class="shop-item-name">' + esc(q.title) + '</span>' +
                '<span class="rarity-badge ' + (isClaimed ? 'rarity-rare' : (isDone ? 'rarity-legendary' : '')) + '">' + (isClaimed ? 'Đã nhận' : (cur + '/' + q.target)) + '</span>' +
              '</div>' +
              '<div class="shop-item-sub">' + esc(q.description) + '</div>' +
              '<div class="tooltip-track" style="margin:8px 0;"><div class="tooltip-fill is-happy" style="width:' + pct + '%"></div></div>' +
              '<div class="shop-card-bottom">' +
                '<div class="price-tag">' + renderPriceHtml(q.rewardCoins, q.rewardPearls) + '</div>' +
                '<button type="button" class="glass-btn ' + (isDone && !isClaimed ? 'btn-primary' : '') + '" data-claim-quest="' + esc(q.id) + '"' + (isDone && !isClaimed ? '' : ' disabled') + '>' + (isClaimed ? '✓ Hoàn tất' : (isDone ? '🎁 Nhận Thưởng' : 'Đang thực hiện')) + '</button>' +
              '</div>' +
            '</div>'
          );
        }).join('');

        if (refs.lbContent.dataset.lastHtml !== html) {
          refs.lbContent.innerHTML = html;
          refs.lbContent.dataset.lastHtml = html;
        }
      },

      showFishModal: function (fish) {
        if (!refs.fishModal || !refs.fishModalBody || !fish) return;
        activeModalFishId = fish.id;
        const SPECIES = Aq.SPECIES || {};
        const sp = SPECIES[fish.speciesId] || {};
        const spName = (fish.customSpec && fish.customSpec.subtitle) || sp.name || fish.speciesId;
        const accs = Aq.ACCESSORIES || {};
        const curAcc = fish.accessory || 'none';
        const care = fish.careStats || {};
        const careList = Object.keys(care).sort(function (a, b) { return care[b] - care[a]; }).slice(0, 3)
          .map(function (n) { return esc(n) + ' (' + care[n] + '💖)'; }).join(', ') || 'Chưa có — hãy thả tim cho bé!';
        const behaviorText = (Aq.BEHAVIOR_LABELS && Aq.BEHAVIOR_LABELS[fish.behavior]) || '🌊 Đang bơi thư giãn';
        const favFoodName = (sp.favoriteFood && Aq.FOODS && Aq.FOODS[sp.favoriteFood]) ? Aq.FOODS[sp.favoriteFood].name : 'Cám Cơ Bản';

        refs.fishModalBody.innerHTML =
          '<div class="drawer-header" style="padding:0 0 10px 0;border-bottom:1px solid var(--glass-border);">' +
            '<h3 class="drawer-title">🐟 Hồ Sơ: ' + esc(fish.name) + '</h3>' +
            '<button type="button" class="glass-btn btn-icon" data-close-fish-modal="1">✕</button>' +
          '</div>' +
          '<div class="shop-item-sub" style="margin:8px 0;">' + esc(spName) + ' • <strong>' + esc(behaviorText) + '</strong> • ♥ Khoái khẩu: ' + esc(favFoodName) + (fish.backstory ? '<br><em>“' + esc(fish.backstory) + '”</em>' : '') + '</div>' +
          '<div class="lobby-field" style="margin-top:8px;">' +
            '<label class="lobby-label">Đổi tên cá</label>' +
            '<div class="lobby-join-row">' +
              '<input id="aq-fish-rename-input" class="glass-input" type="text" maxlength="24" value="' + esc(fish.name || '') + '">' +
              '<button type="button" class="glass-btn btn-primary" data-save-fish-name="1">Lưu Tên</button>' +
            '</div>' +
          '</div>' +
          '<div class="lobby-field" style="margin-top:8px;">' +
            '<label class="lobby-label">Phụ kiện trang trí</label>' +
            '<div class="breed-select-row">' +
              Object.keys(accs).map(function (aid) {
                const a = accs[aid];
                return '<button type="button" class="glass-btn' + (curAcc === aid ? ' active' : '') + '" data-fish-acc="' + esc(aid) + '">' + esc(a.icon + ' ' + a.name) + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="shop-item-sub" style="margin-top:10px;">💖 Người chăm tích cực: ' + careList + '</div>' +
          '<button type="button" class="glass-btn btn-primary" style="width:100%;margin-top:12px;" data-fish-ai-talk="1">💬 Nghe "Tiếng Lòng" của ' + esc(fish.name) + ' (AI)</button>';

        refs.fishModal.classList.remove('hidden');
      },

      flashCamera: function () {
        if (!refs.photoFlash) return;
        refs.photoFlash.classList.remove('hidden');
        setTimeout(function () {
          if (refs.photoFlash) refs.photoFlash.classList.add('hidden');
        }, 220);
      },

      renderEncyclopedia: function (state) {
        if (!refs.lbContent || !state) return;
        const enc = state.encyclopedia || {};
        const entries = Object.values(enc);
        const totalStd = Object.keys(Aq.SPECIES || {}).length;
        const unlockedStd = entries.filter(function (e) { return !e.customSpec && Aq.SPECIES && Aq.SPECIES[e.speciesId]; }).length;

        const cards = entries.map(function (e) {
          const sp = Aq.SPECIES && Aq.SPECIES[e.speciesId];
          const pal = (e.customSpec && e.customSpec.palette) || (sp && sp.palette) || { primary: '#38bdf8', secondary: '#0284c7', accent: '#fde047' };
          const sw = 'linear-gradient(135deg, ' + pal.primary + ', ' + pal.secondary + ', ' + (pal.accent || '#fde047') + ')';
          const tag = e.customSpec ? (e.customSpec.isHybrid ? '🧬 Cá Lai' : '✨ AI') : ((sp && sp.rarity) || 'Cá cảnh');
          return (
            '<div class="shop-card">' +
              '<div class="shop-card-top">' +
                '<div class="swatch-box" style="background:' + esc(sw) + '"></div>' +
                '<div class="shop-info">' +
                  '<div class="shop-name-row"><span class="shop-item-name">' + esc(e.name) + '</span><span class="rarity-badge rarity-rare">' + esc(tag) + '</span></div>' +
                  '<div class="shop-item-sub">Đã nuôi: ' + (e.count || 1) + ' • Kỷ lục lớn: ' + Math.round((e.maxGrowth || 1) * 100) + '%</div>' +
                '</div>' +
              '</div>' +
              '<div class="shop-card-bottom">' +
                '<span class="stat-chip">' + (e.customSpec ? '110 Xu + 1 Ngọc' : 'Mua từ Sổ Tay') + '</span>' +
                '<button type="button" class="glass-btn btn-primary" data-summon-key="' + esc(e.key) + '">✨ Triệu Hồi</button>' +
              '</div>' +
            '</div>'
          );
        }).join('');

        const html = '<div class="shop-note-banner">📖 Bộ sưu tập: <strong>' + unlockedStd + '/' + totalStd + '</strong> loài chuẩn • Tổng đã ghi nhận: <strong>' + entries.length + '</strong> loài</div>' + (cards || '<div class="shop-item-sub" style="text-align:center;padding:24px;">Hãy nuôi thêm cá để mở khóa Sổ Tay!</div>');
        if (refs.lbContent.dataset.lastHtml !== html) {
          refs.lbContent.innerHTML = html;
          refs.lbContent.dataset.lastHtml = html;
        }
      },

      renderLeaderboard: function (players, localPlayerId) {
        if (!refs.lbContent) return;
        const map = players || {};
        const list = Object.keys(map)
          .map(function (id) { return map[id]; })
          .filter(Boolean)
          .sort(function (a, b) {
            const sa = (a.stats && a.stats.score) || 0;
            const sb = (b.stats && b.stats.score) || 0;
            return sb - sa;
          });

        // Aquarium Level XP Banner
        const st = cachedState || {};
        const totalScore = list.reduce(function (acc, p) { return acc + ((p.stats && p.stats.score) || 0); }, 0);
        const xp = Math.round(
          totalScore +
          Object.keys(st.fishes || {}).length * 25 +
          ((st.corals || []).length * 35) +
          (((st.care && st.care.relics) || []).length * 45) +
          (Object.keys((st.quests && st.quests.claimed) || {}).length * 60)
        );
        const levels = Aq.AQUARIUM_LEVELS || [{ level: 1, minXp: 0, title: 'Bể Thủy Sinh Mini' }];
        let curLv = levels[0];
        let nextLv = null;
        for (let i = 0; i < levels.length; i++) {
          if (xp >= levels[i].minXp) {
            curLv = levels[i];
            nextLv = levels[i + 1] || null;
          }
        }
        const lvPct = nextLv ? Math.min(100, Math.round(((xp - curLv.minXp) / Math.max(1, nextLv.minXp - curLv.minXp)) * 100)) : 100;
        const levelCard =
          '<div class="shop-card level-card">' +
            '<div class="shop-name-row"><span class="shop-item-name">🏰 Cấp ' + curLv.level + ': ' + esc(curLv.title) + '</span><span class="rarity-badge rarity-legendary">' + xp + ' XP</span></div>' +
            '<div class="tooltip-track" style="margin-top:6px;"><div class="tooltip-fill" style="width:' + lvPct + '%"></div></div>' +
            '<div class="shop-item-sub" style="margin-top:4px;">' + (nextLv ? ('Còn ' + (nextLv.minXp - xp) + ' XP lên ' + esc(nextLv.title)) : 'Đã đạt đẳng cấp tối đa!') + '</div>' +
          '</div>';

        const html = levelCard + (list.map(function (p, idx) {
          const rank = idx + 1;
          const ps = p.stats || { feeds: 0, collects: 0, hearts: 0, cleans: 0, score: 0 };
          const isLocal = p.id === localPlayerId;
          const initial = (p.name || '?').trim().charAt(0).toUpperCase();
          const rankCls = rank <= 3 ? ' rank-' + rank : '';
          let titleTag = 'Tập Sự';
          if ((ps.cleans || 0) >= 3) titleTag = 'Nghệ Nhân Lau Kính';
          else if ((ps.collects || 0) >= 5) titleTag = 'Thợ Săn Kho Báu';
          else if ((ps.feeds || 0) >= 6) titleTag = 'Đầu Bếp Biển Cả';
          else if ((ps.hearts || 0) >= 5) titleTag = 'Bạn Thân Của Cá';

          return (
            '<div class="lb-row' + (isLocal ? ' is-local' : '') + '">' +
              '<div class="lb-rank' + rankCls + '">#' + rank + '</div>' +
              '<div class="lb-avatar" style="background:' + esc(p.color || '#38bdf8') + '">' + esc(initial) + '</div>' +
              '<div class="lb-main">' +
                '<div class="lb-name-line">' +
                  '<span>' + esc(p.name || 'Người chơi') + '</span>' +
                  '<span class="lb-tag">' + esc(titleTag) + '</span>' +
                  (isLocal ? '<span class="lb-tag">Bạn</span>' : '') +
                  (p.isBot ? '<span class="lb-tag is-bot">Bot AI</span>' : '') +
                '</div>' +
                '<div class="lb-metrics">🍤 ' + (ps.feeds || 0) + ' · 🪙 ' + (ps.collects || 0) + ' · 💖 ' + (ps.hearts || 0) + ' · 🧽 ' + (ps.cleans || 0) + '</div>' +
              '</div>' +
              '<div class="lb-score">' + Math.floor(ps.score || 0) + '<small>Điểm</small></div>' +
            '</div>'
          );
        }).join('') || '<div class="shop-item-sub" style="text-align:center;padding:24px;">Chưa có dữ liệu đóng góp.</div>');

        if (refs.lbContent.dataset.lastHtml !== html) {
          refs.lbContent.innerHTML = html;
          refs.lbContent.dataset.lastHtml = html;
        }
      },

      showToast: function (message, type) {
        if (!refs.toastStack) return;
        const kind = type === 'success' ? 'toast-success' : (type === 'warn' || type === 'error' ? 'toast-warn' : 'toast-info');
        const el = document.createElement('div');
        el.className = 'toast-item ' + kind;
        el.textContent = String(message || '');
        refs.toastStack.appendChild(el);

        while (refs.toastStack.children.length > 4) {
          refs.toastStack.removeChild(refs.toastStack.firstChild);
        }

        setTimeout(function () {
          el.classList.add('leaving');
          setTimeout(function () {
            if (el.parentNode) el.parentNode.removeChild(el);
          }, 220);
        }, 3000);
      },

      showFishTooltip: function (fish, screenX, screenY) {
        if (!refs.fishTooltip || !fish) return;
        const SPECIES = Aq.SPECIES || {};
        const sp = SPECIES[fish.speciesId] || {};
        const speciesName = sp.name || fish.speciesId || 'Cá cảnh';

        const growthPct = Math.round((fish.growth || 1) * 100);
        const growthBar = Math.max(12, Math.min(100, Math.round(((fish.growth || 1) / 1.35) * 100)));

        const rawVib = fish.vibrancy != null ? fish.vibrancy : 0.75;
        const vibPct = rawVib <= 1.05 ? Math.round(rawVib * 100) : Math.round(rawVib);
        const happyPct = Math.max(0, Math.min(100, Math.round(fish.happiness != null ? fish.happiness : 80)));
        const energyPct = Math.max(0, Math.min(100, Math.round(fish.energy != null ? fish.energy : 85)));
        const behaviorText = (Aq.BEHAVIOR_LABELS && Aq.BEHAVIOR_LABELS[fish.behavior]) || '🌊 Đang bơi thư giãn';

        refs.fishTooltip.innerHTML =
          '<div class="tooltip-header">' +
            '<span class="tooltip-fish-name">' + esc(fish.name || speciesName) + '</span>' +
            '<span class="tooltip-species">' + esc(speciesName) + '</span>' +
          '</div>' +
          '<div class="tooltip-behavior">' + esc(behaviorText) + '</div>' +
          '<div class="tooltip-bars">' +
            '<div class="tooltip-bar-row"><span>Kích thước</span><div class="tooltip-track"><div class="tooltip-fill" style="width:' + growthBar + '%"></div></div><span>' + growthPct + '%</span></div>' +
            '<div class="tooltip-bar-row"><span>Sắc màu</span><div class="tooltip-track"><div class="tooltip-fill is-vibrancy" style="width:' + Math.min(100, vibPct) + '%"></div></div><span>' + vibPct + '%</span></div>' +
            '<div class="tooltip-bar-row"><span>Vui vẻ</span><div class="tooltip-track"><div class="tooltip-fill is-happy" style="width:' + happyPct + '%"></div></div><span>' + happyPct + '%</span></div>' +
            '<div class="tooltip-bar-row"><span>Năng lượng</span><div class="tooltip-track"><div class="tooltip-fill is-energy" style="width:' + energyPct + '%"></div></div><span>' + energyPct + '%</span></div>' +
          '</div>' +
          '<div class="tooltip-hint">💡 Nháy đúp để đổi tên, phụ kiện & hỏi AI</div>';

        refs.fishTooltip.classList.remove('hidden');

        const pad = 14;
        const rect = refs.fishTooltip.getBoundingClientRect();
        let left = (screenX || 0) + 16;
        let top = (screenY || 0) - 18;
        if (left + rect.width > window.innerWidth - pad) {
          left = Math.max(pad, (screenX || 0) - rect.width - 16);
        }
        if (top + rect.height > window.innerHeight - pad) {
          top = Math.max(pad, window.innerHeight - rect.height - pad);
        }
        if (top < pad) top = pad;

        refs.fishTooltip.style.left = left + 'px';
        refs.fishTooltip.style.top = top + 'px';
      },

      hideFishTooltip: function () {
        if (refs.fishTooltip) {
          refs.fishTooltip.classList.add('hidden');
        }
      },

      destroy: function () {
        if (onDocKeydown) {
          document.removeEventListener('keydown', onDocKeydown);
          onDocKeydown = null;
        }
        if (rootEl) {
          rootEl.innerHTML = '';
        }
        refs = {};
        handlers = {};
        cachedState = null;
        activeDrawer = null;
      }
    };
  })();

  Aq.Audio = AudioEngine;
  Aq.UI = UIController;
})();

export {};
