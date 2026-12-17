(function (global) {
  'use strict';

  const Aquarium = global.Aquarium = global.Aquarium || {};

  const TWO_PI = Math.PI * 2;
  const MAX_JOINTS = 8;

  // Deterministic pseudo-random helper from integer/float seed
  function hash01(seed, idx) {
    const x = Math.sin((seed || 1) * 12.9898 + idx * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= TWO_PI;
    while (a < -Math.PI) a += TWO_PI;
    return a;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Color parsing & caching to avoid regex/string churn in hot loops
  const _rgbCache = Object.create(null);
  function parseColorRGB(color) {
    if (!color) return [255, 255, 255];
    const cached = _rgbCache[color];
    if (cached) return cached;

    let rgb = [255, 255, 255];
    if (color[0] === '#') {
      if (color.length === 4) {
        rgb = [
          parseInt(color[1] + color[1], 16) || 0,
          parseInt(color[2] + color[2], 16) || 0,
          parseInt(color[3] + color[3], 16) || 0
        ];
      } else if (color.length >= 7) {
        rgb = [
          parseInt(color.slice(1, 3), 16) || 0,
          parseInt(color.slice(3, 5), 16) || 0,
          parseInt(color.slice(5, 7), 16) || 0
        ];
      }
    } else if (color.indexOf('rgb') === 0) {
      const m = color.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
      if (m) {
        rgb = [parseInt(m[1], 10) || 0, parseInt(m[2], 10) || 0, parseInt(m[3], 10) || 0];
      }
    }
    _rgbCache[color] = rgb;
    return rgb;
  }

  function rgbaStr(color, alpha) {
    const rgb = parseColorRGB(color);
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(3) + ')';
  }

  function mixHex(c1, c2, t) {
    const a = parseColorRGB(c1);
    const b = parseColorRGB(c2);
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  // Species anatomical profiles: body length multiplier, dorsal/ventral half-width profiles (0..1 along spine)
  const SPECIES_ANATOMY = {
    betta_halfmoon: {
      lenMult: 2.15,
      dorsal: [0.10, 0.21, 0.22, 0.17, 0.11, 0.06, 0.04],
      ventral: [0.10, 0.21, 0.20, 0.15, 0.09, 0.055, 0.038],
      tailSize: 0.78,
      eyeForward: 0.28,
      eyeUp: 0.22
    },
    betta_galaxy: {
      lenMult: 2.15,
      dorsal: [0.10, 0.21, 0.22, 0.17, 0.11, 0.06, 0.04],
      ventral: [0.10, 0.21, 0.20, 0.15, 0.09, 0.055, 0.038],
      tailSize: 0.80,
      eyeForward: 0.28,
      eyeUp: 0.22
    },
    ranchu_goldfish: {
      lenMult: 1.85,
      dorsal: [0.17, 0.31, 0.33, 0.26, 0.15, 0.075, 0.05],
      ventral: [0.16, 0.35, 0.39, 0.30, 0.16, 0.075, 0.05],
      tailSize: 0.56,
      eyeForward: 0.34,
      eyeUp: 0.18
    },
    koi_kohaku: {
      lenMult: 2.40,
      dorsal: [0.11, 0.22, 0.24, 0.20, 0.14, 0.08, 0.05],
      ventral: [0.11, 0.22, 0.23, 0.19, 0.13, 0.075, 0.048],
      tailSize: 0.48,
      eyeForward: 0.32,
      eyeUp: 0.24
    },
    koi_tancho: {
      lenMult: 2.42,
      dorsal: [0.11, 0.22, 0.24, 0.20, 0.14, 0.08, 0.05],
      ventral: [0.11, 0.22, 0.23, 0.19, 0.13, 0.075, 0.048],
      tailSize: 0.50,
      eyeForward: 0.32,
      eyeUp: 0.24
    },
    angelfish_altum: {
      lenMult: 1.72,
      dorsal: [0.13, 0.38, 0.48, 0.31, 0.14, 0.065, 0.045],
      ventral: [0.13, 0.36, 0.48, 0.31, 0.14, 0.065, 0.045],
      tailSize: 0.54,
      eyeForward: 0.30,
      eyeUp: 0.22
    },
    arowana_red: {
      lenMult: 2.75,
      dorsal: [0.085, 0.145, 0.16, 0.155, 0.135, 0.105, 0.075, 0.05],
      ventral: [0.095, 0.175, 0.19, 0.18, 0.15, 0.11, 0.075, 0.05],
      tailSize: 0.42,
      eyeForward: 0.34,
      eyeUp: 0.25
    },
    arowana_gold: {
      lenMult: 2.78,
      dorsal: [0.085, 0.145, 0.16, 0.155, 0.135, 0.105, 0.075, 0.05],
      ventral: [0.095, 0.175, 0.19, 0.18, 0.15, 0.11, 0.075, 0.05],
      tailSize: 0.44,
      eyeForward: 0.34,
      eyeUp: 0.25
    },
    leafy_seadragon: {
      lenMult: 2.65,
      dorsal: [0.07, 0.13, 0.17, 0.16, 0.12, 0.08, 0.045],
      ventral: [0.07, 0.14, 0.18, 0.16, 0.11, 0.07, 0.042],
      tailSize: 0.56,
      eyeForward: 0.32,
      eyeUp: 0.22
    },
    moonlight_manta: {
      lenMult: 1.92,
      dorsal: [0.12, 0.22, 0.24, 0.17, 0.10, 0.06, 0.035],
      ventral: [0.12, 0.22, 0.24, 0.17, 0.10, 0.06, 0.035],
      tailSize: 0.72,
      eyeForward: 0.30,
      eyeUp: 0.26
    },
    clownfish_nemo: {
      lenMult: 2.02,
      dorsal: [0.13, 0.26, 0.27, 0.22, 0.15, 0.09, 0.06],
      ventral: [0.13, 0.25, 0.27, 0.21, 0.14, 0.085, 0.055],
      tailSize: 0.44,
      eyeForward: 0.30,
      eyeUp: 0.24
    },
    corydoras_panda: {
      lenMult: 2.08,
      dorsal: [0.12, 0.24, 0.25, 0.20, 0.13, 0.08, 0.05],
      ventral: [0.06, 0.10, 0.11, 0.10, 0.08, 0.055, 0.04],
      tailSize: 0.48,
      eyeForward: 0.32,
      eyeUp: 0.28
    },
    puffer_golden: {
      lenMult: 1.82,
      dorsal: [0.18, 0.30, 0.31, 0.24, 0.15, 0.08, 0.05],
      ventral: [0.18, 0.31, 0.33, 0.25, 0.15, 0.08, 0.05],
      tailSize: 0.38,
      eyeForward: 0.35,
      eyeUp: 0.24
    },
    discus_turquoise: {
      lenMult: 1.68,
      dorsal: [0.16, 0.40, 0.46, 0.36, 0.20, 0.09, 0.055],
      ventral: [0.16, 0.39, 0.45, 0.35, 0.19, 0.09, 0.055],
      tailSize: 0.42,
      eyeForward: 0.32,
      eyeUp: 0.24
    },
    lionfish_royal: {
      lenMult: 2.15,
      dorsal: [0.13, 0.25, 0.26, 0.21, 0.14, 0.08, 0.05],
      ventral: [0.12, 0.23, 0.24, 0.19, 0.13, 0.08, 0.05],
      tailSize: 0.54,
      eyeForward: 0.31,
      eyeUp: 0.25
    },
    pleco_cleaner: {
      lenMult: 2.32,
      dorsal: [0.10, 0.22, 0.24, 0.19, 0.12, 0.075, 0.045],
      ventral: [0.05, 0.09, 0.10, 0.09, 0.07, 0.05, 0.035],
      tailSize: 0.46,
      eyeForward: 0.30,
      eyeUp: 0.28
    }
  };

  function getRenderTemplateId(fish) {
    if (fish && fish.customSpec && fish.customSpec.baseTemplate) {
      return fish.customSpec.baseTemplate;
    }
    return (fish && fish.speciesId) || 'betta_halfmoon';
  }

  function getFishPalette(fish, species) {
    if (fish && fish.customSpec && fish.customSpec.palette) {
      return fish.customSpec.palette;
    }
    return (species && species.palette) || {
      primary: '#38bdf8',
      secondary: '#0284c7',
      accent: '#fde047',
      fin: 'rgba(56,189,248,0.7)',
      glow: '#38bdf8'
    };
  }

  function sampleProfile(arr, u) {
    const maxIdx = arr.length - 1;
    const f = clamp(u, 0, 1) * maxIdx;
    const i0 = Math.floor(f);
    const i1 = Math.min(maxIdx, i0 + 1);
    return arr[i0] + (arr[i1] - arr[i0]) * (f - i0);
  }

  // Spine rig per fish (reused across frames, zero per-frame allocations)
  function createSpineRig(fish, px, py, heading) {
    return {
      id: fish.id,
      headX: px,
      headY: py,
      heading: heading,
      facing: Math.cos(heading) >= 0 ? 1 : -1,
      swimPhase: hash01(fish.seed || 1, 3) * TWO_PI,
      wiggleTimer: 0,
      lastBodyLen: 0,
      initialized: false,
      bx: new Float64Array(MAX_JOINTS),
      by: new Float64Array(MAX_JOINTS),
      ba: new Float64Array(MAX_JOINTS),
      rx: new Float64Array(MAX_JOINTS),
      ry: new Float64Array(MAX_JOINTS),
      ra: new Float64Array(MAX_JOINTS),
      dnx: new Float64Array(MAX_JOINTS),
      dny: new Float64Array(MAX_JOINTS),
      dx: new Float64Array(MAX_JOINTS),
      dy: new Float64Array(MAX_JOINTS),
      vx: new Float64Array(MAX_JOINTS),
      vy: new Float64Array(MAX_JOINTS),
      joints: 7,
      hitRadius: 24
    };
  }

  class ArtEngine {
    constructor(canvasEl) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d', { alpha: false });
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;
      this.viewScale = 1;

      this._time = 0;
      this._lastPerfNow = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      this._fpsAccum = 0;
      this._fpsFrames = 0;
      this._fps = 60;

      this._lastState = null;

      // Simulation & FX state
      this.rigs = new Map();
      this.remoteCursors = new Map();
      this.ripples = [];
      this.sparkles = [];
      this.emotes = [];
      this.floatingTexts = [];
      this.microBubbles = [];
      this._hoopFlashTimer = 0;
      this._localLaser = { nx: 0.5, ny: 0.5, active: false };
      this._aeratorBubbles = [];
      for (let i = 0; i < 14; i++) {
        this._aeratorBubbles.push({
          dx: (Math.random() - 0.5) * 0.018,
          ny: 0.12 + (i / 14) * 0.74,
          r: 1.8 + Math.random() * 2.8,
          speed: 0.16 + Math.random() * 0.12,
          phase: i * 0.65
        });
      }

      // Ambient ocean particles & Boids school
      this.plankton = [];
      this.bubbles = [];
      this.causticRays = [];
      this.seaweeds = [];
      this.pebbles = [];
      this.seabedFront = [];
      this.seabedBack = [];
      this.boids = [];
      this.lilyPads = [];
      this.synergyZones = [];
      this._draggingCoralId = null;

      // Dynamic lighting / theme state
      this._lastBackdropKey = '';
      this._nightFactor = 0;
      this._activeTheme = 'deep_ocean';
      this._causticTintAlpha = 1;

      // Cached gradients & glow sprites
      this._glowSprites = new Map();
      this._bgGrad = null;
      this._surfaceGrad = null;
      this._causticGrad = null;
      this._sandGrad = null;
      this._sandBackGrad = null;
      this._vignetteGrad = null;

      // Reusable scratch arrays for Catmull-Rom body spline
      this._polyX = new Float64Array(MAX_JOINTS * 2 + 4);
      this._polyY = new Float64Array(MAX_JOINTS * 2 + 4);
      this._fishDrawOrder = [];

      this._initAmbientEntities();
      this.resize();
    }

    _initAmbientEntities() {
      this.plankton.length = 0;
      for (let i = 0; i < 46; i++) {
        this.plankton.push({
          nx: Math.random(),
          ny: 0.08 + Math.random() * 0.80,
          size: 0.9 + Math.random() * 2.0,
          phase: Math.random() * TWO_PI,
          speedX: (Math.random() - 0.5) * 0.008,
          speedY: -0.002 - Math.random() * 0.006,
          alpha: 0.16 + Math.random() * 0.42,
          tint: i % 5 === 0 ? '#7dd3fc' : (i % 7 === 0 ? '#a7f3d0' : '#e0f2fe')
        });
      }

      this.bubbles.length = 0;
      for (let i = 0; i < 24; i++) {
        this.bubbles.push({
          nx: 0.04 + Math.random() * 0.92,
          ny: 0.12 + Math.random() * 0.78,
          r: 2.0 + Math.random() * 4.8,
          speed: 0.032 + Math.random() * 0.055,
          phase: Math.random() * TWO_PI,
          wobbleAmp: 0.003 + Math.random() * 0.007
        });
      }

      this.causticRays.length = 0;
      for (let i = 0; i < 7; i++) {
        this.causticRays.push({
          anchorNx: 0.08 + (i / 6) * 0.84 + (Math.random() - 0.5) * 0.05,
          topWidth: 0.035 + Math.random() * 0.045,
          bottomWidth: 0.12 + Math.random() * 0.11,
          skew: 0.06 + Math.random() * 0.09,
          phase: Math.random() * TWO_PI,
          speed: 0.35 + Math.random() * 0.35,
          alpha: 0.045 + Math.random() * 0.045
        });
      }

      this.seaweeds.length = 0;
      const seaweedAnchors = [0.05, 0.09, 0.14, 0.25, 0.29, 0.43, 0.47, 0.61, 0.64, 0.77, 0.89, 0.94];
      for (let i = 0; i < seaweedAnchors.length; i++) {
        const layer = i % 2; // 0 = far, 1 = mid
        this.seaweeds.push({
          nx: seaweedAnchors[i],
          layer: layer,
          heightFrac: layer === 0 ? (0.14 + (i % 3) * 0.035) : (0.19 + (i % 4) * 0.04),
          blades: 2 + (i % 3),
          phase: i * 1.37,
          hue: layer === 0 ? 'rgba(13, 74, 86, 0.62)' : 'rgba(16, 112, 108, 0.78)',
          tipHue: layer === 0 ? 'rgba(45, 212, 191, 0.26)' : 'rgba(52, 211, 153, 0.46)'
        });
      }

      this.pebbles.length = 0;
      for (let i = 0; i < 28; i++) {
        this.pebbles.push({
          nx: 0.02 + (i / 27) * 0.96 + (hash01(7, i) - 0.5) * 0.025,
          yOff: 6 + hash01(11, i) * 26,
          rx: 5 + hash01(13, i) * 11,
          ry: 3 + hash01(17, i) * 5.5,
          rot: (hash01(19, i) - 0.5) * 0.5,
          shade: i % 3 === 0 ? '#1e3a4c' : (i % 3 === 1 ? '#29485c' : '#152a38'),
          highlight: 'rgba(125, 211, 252, 0.14)'
        });
      }

      this.boids.length = 0;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * TWO_PI;
        this.boids.push({
          nx: 0.25 + (i % 5) * 0.04 + Math.random() * 0.04,
          ny: 0.28 + Math.floor(i / 5) * 0.05 + Math.random() * 0.04,
          vx: Math.cos(ang) * 0.06,
          vy: Math.sin(ang) * 0.02,
          phase: i * 0.7
        });
      }

      this.lilyPads.length = 0;
      const padAnchors = [0.11, 0.22, 0.36, 0.65, 0.78, 0.89];
      for (let i = 0; i < padAnchors.length; i++) {
        this.lilyPads.push({
          nx: padAnchors[i],
          rx: 26 + (i % 3) * 9,
          ry: 8 + (i % 2) * 2.5,
          rot: (i % 2 === 0 ? 0.3 : -0.4),
          hasLotus: i === 1 || i === 4,
          phase: i * 1.4
        });
      }
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || this.canvas.clientWidth || global.innerWidth || 1280));
      const h = Math.max(1, Math.round(rect.height || this.canvas.clientHeight || global.innerHeight || 720));
      const dpr = Math.min(global.devicePixelRatio || 1, 2);

      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.viewScale = clamp(Math.min(w, h) / 740, 0.78, 1.14);

      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      this._lastBackdropKey = '';
      this._rebuildCachedBackdrop(this._lastState);
    }

    _getSeabedY(nx) {
      const h = this.height;
      return h * (0.905 + 0.018 * Math.sin(nx * 5.8 + 0.4) + 0.009 * Math.cos(nx * 12.2 - 0.8));
    }

    _computeDayNightState(state) {
      const env = (state && state.environment) || {};
      const theme = env.theme || 'deep_ocean';
      const timeMode = env.timeMode || 'auto';

      let phase = 0.25; // 0 = dawn, 0.28 = day, 0.58 = sunset, 0.82 = night
      if (timeMode === 'dawn') phase = 0.04;
      else if (timeMode === 'day') phase = 0.30;
      else if (timeMode === 'sunset') phase = 0.56;
      else if (timeMode === 'night') phase = 0.84;
      else phase = (this._time / 160) % 1;

      // Quantize phase smoothly so gradients cache cleanly at 60 FPS
      const qPhase = Math.round(phase * 36) / 36;
      const nightFactor = clamp(Math.sin((qPhase - 0.56) * Math.PI * 1.45), 0, 1);
      const sunsetFactor = clamp(1 - Math.abs(qPhase - 0.55) * 6.5, 0, 1);
      const dawnFactor = clamp(1 - Math.abs(qPhase - 0.06) * 6.5, 0, 1);
      return { theme, qPhase, nightFactor, sunsetFactor, dawnFactor };
    }

    _rebuildCachedBackdrop(state) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const { theme, qPhase, nightFactor, sunsetFactor, dawnFactor } = this._computeDayNightState(state);

      this._nightFactor = nightFactor;
      this._activeTheme = theme;
      const key = theme + '|' + qPhase.toFixed(3) + '|' + w + 'x' + h;
      if (this._lastBackdropKey === key && this._bgGrad) return;
      this._lastBackdropKey = key;

      let topHex = '#072a47';
      let midHex = '#051f38';
      let botHex = '#010a15';
      let sandTop = '#163549';
      let sandBot = '#06111c';
      let causticHex = '#7dd3fc';

      if (theme === 'koi_pond') {
        topHex = '#0b3d3b';
        midHex = '#072a2a';
        botHex = '#021213';
        sandTop = '#1a3a35';
        sandBot = '#061412';
        causticHex = '#6ee7b7';
      } else if (theme === 'tropical_reef') {
        topHex = '#084c75';
        midHex = '#063354';
        botHex = '#021324';
        sandTop = '#244d63';
        sandBot = '#0a1c29';
        causticHex = '#38bdf8';
      }

      if (dawnFactor > 0.05) {
        topHex = mixHex(topHex, '#1e3a5f', dawnFactor * 0.45);
        causticHex = mixHex(causticHex, '#fda4af', dawnFactor * 0.45);
      }
      if (sunsetFactor > 0.05) {
        topHex = mixHex(topHex, '#4c1d4b', sunsetFactor * 0.55);
        midHex = mixHex(midHex, '#1e1b4b', sunsetFactor * 0.35);
        causticHex = mixHex(causticHex, '#fb923c', sunsetFactor * 0.6);
      }
      if (nightFactor > 0.05) {
        topHex = mixHex(topHex, '#020817', nightFactor * 0.72);
        midHex = mixHex(midHex, '#020612', nightFactor * 0.75);
        botHex = mixHex(botHex, '#01030a', nightFactor * 0.8);
        sandTop = mixHex(sandTop, '#081221', nightFactor * 0.6);
        causticHex = mixHex(causticHex, '#818cf8', nightFactor * 0.5);
      }
      this._causticTintAlpha = 1 - nightFactor * 0.58;

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, topHex);
      bg.addColorStop(0.26, midHex);
      bg.addColorStop(0.66, mixHex(midHex, botHex, 0.55));
      bg.addColorStop(1, botHex);
      this._bgGrad = bg;

      const surf = ctx.createLinearGradient(0, 0, 0, h * 0.22);
      surf.addColorStop(0, rgbaStr(causticHex, 0.22 * this._causticTintAlpha));
      surf.addColorStop(0.35, rgbaStr(causticHex, 0.07 * this._causticTintAlpha));
      surf.addColorStop(1, rgbaStr(causticHex, 0));
      this._surfaceGrad = surf;

      const caustic = ctx.createLinearGradient(0, 0, 0, h * 0.88);
      caustic.addColorStop(0, rgbaStr(causticHex, 0.13 * this._causticTintAlpha));
      caustic.addColorStop(0.45, rgbaStr(causticHex, 0.052 * this._causticTintAlpha));
      caustic.addColorStop(1, rgbaStr(causticHex, 0));
      this._causticGrad = caustic;

      const sandBack = ctx.createLinearGradient(0, h * 0.83, 0, h);
      sandBack.addColorStop(0, mixHex(sandTop, '#040e18', 0.35));
      sandBack.addColorStop(1, '#040e18');
      this._sandBackGrad = sandBack;

      const sand = ctx.createLinearGradient(0, h * 0.87, 0, h);
      sand.addColorStop(0, sandTop);
      sand.addColorStop(0.38, mixHex(sandTop, sandBot, 0.45));
      sand.addColorStop(1, sandBot);
      this._sandGrad = sand;

      const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(1, 7, 15, ' + (0.44 + nightFactor * 0.18).toFixed(2) + ')');
      this._vignetteGrad = vig;

      this.seabedBack.length = 0;
      this.seabedFront.length = 0;
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const nx = i / steps;
        const x = nx * w;
        const yBack = h * (0.87 + 0.018 * Math.sin(nx * 4.5 + 2.1) + 0.008 * Math.cos(nx * 9.5));
        const yFront = this._getSeabedY(nx);
        this.seabedBack.push(x, yBack);
        this.seabedFront.push(x, yFront);
      }
    }

    _getGlowSprite(color) {
      const key = color || '#38bdf8';
      let sprite = this._glowSprites.get(key);
      if (sprite) return sprite;

      if (this._glowSprites.size > 40) {
        const firstKey = this._glowSprites.keys().next().value;
        this._glowSprites.delete(firstKey);
      }

      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const gctx = c.getContext('2d');
      const grad = gctx.createRadialGradient(32, 32, 1, 32, 32, 32);
      grad.addColorStop(0, rgbaStr(key, 0.85));
      grad.addColorStop(0.32, rgbaStr(key, 0.36));
      grad.addColorStop(0.7, rgbaStr(key, 0.09));
      grad.addColorStop(1, rgbaStr(key, 0));
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 64, 64);

      this._glowSprites.set(key, c);
      return c;
    }

    _drawGlow(color, x, y, radius, alpha) {
      const sprite = this._getGlowSprite(color);
      const prevAlpha = this.ctx.globalAlpha;
      this.ctx.globalAlpha = prevAlpha * alpha;
      this.ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
      this.ctx.globalAlpha = prevAlpha;
    }

    screenToNorm(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        return { nx: 0.5, ny: 0.5 };
      }
      return {
        nx: clamp((clientX - rect.left) / rect.width, 0, 1),
        ny: clamp((clientY - rect.top) / rect.height, 0, 1)
      };
    }

    hitTestDrop(nx, ny) {
      const state = this._lastState;
      if (!state || !state.drops) return null;

      const px = nx * this.width;
      const py = ny * this.height;
      let bestId = null;
      let bestDistSq = 28 * 28;

      const drops = state.drops;
      const keys = Object.keys(drops);
      for (let i = 0; i < keys.length; i++) {
        const drop = drops[keys[i]];
        if (!drop || drop.collectedBy) continue;
        const dx = drop.nx * this.width - px;
        const dy = drop.ny * this.height - py;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestDistSq) {
          bestDistSq = d2;
          bestId = drop.id || keys[i];
        }
      }
      return bestId;
    }

    hitTestFish(nx, ny) {
      const state = this._lastState;
      if (!state || !state.fishes) return null;

      const px = nx * this.width;
      const py = ny * this.height;
      let bestId = null;
      let bestScore = Infinity;

      const fishes = state.fishes;
      const keys = Object.keys(fishes);
      for (let i = keys.length - 1; i >= 0; i--) {
        const fishId = keys[i];
        const fish = fishes[fishId];
        if (!fish) continue;

        const rig = this.rigs.get(fishId);
        if (rig && rig.initialized) {
          const hitR = rig.hitRadius;
          const hitRSq = hitR * hitR;
          let minD2 = Infinity;
          for (let j = 0; j < rig.joints; j++) {
            const dx = rig.rx[j] - px;
            const dy = rig.ry[j] - py;
            const d2 = dx * dx + dy * dy;
            if (d2 < minD2) minD2 = d2;
          }
          if (minD2 <= hitRSq) {
            const normDist = minD2 / hitRSq;
            if (normDist < bestScore) {
              bestScore = normDist;
              bestId = fishId;
            }
          }
        } else {
          const dx = fish.nx * this.width - px;
          const dy = fish.ny * this.height - py;
          const d2 = dx * dx + dy * dy;
          if (d2 <= 32 * 32 && d2 < bestScore) {
            bestScore = d2;
            bestId = fishId;
          }
        }
      }
      return bestId;
    }

    hitTestCoral(nx, ny, state) {
      const st = state || this._lastState;
      if (!st || !Array.isArray(st.corals)) return null;
      const coralMap = Aquarium.CORALS || {};
      const customPos = (st.environment && st.environment.coralPositions) || {};
      const px = nx * this.width;
      const py = ny * this.height;
      let bestId = null;
      let bestDistSq = (46 * this.viewScale) * (46 * this.viewScale);

      for (let i = 0; i < st.corals.length; i++) {
        const cid = st.corals[i];
        const coral = coralMap[cid];
        if (!coral) continue;
        const ax = clamp(customPos[cid] != null ? customPos[cid] : (coral.anchorX || 0.5), 0.08, 0.92);
        const cx = ax * this.width;
        const cy = this._getSeabedY(ax) - 22 * this.viewScale;
        const d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
        if (d2 <= bestDistSq) {
          bestDistSq = d2;
          bestId = cid;
        }
      }
      return bestId;
    }

    hitTestEgg(nx, ny, state) {
      const st = state || this._lastState;
      if (!st || !st.eggs) return null;
      const px = nx * this.width;
      const py = ny * this.height;
      const eggs = st.eggs;
      const keys = Object.keys(eggs);
      let bestId = null;
      let bestD2 = (30 * this.viewScale) * (30 * this.viewScale);
      for (let i = 0; i < keys.length; i++) {
        const egg = eggs[keys[i]];
        if (!egg) continue;
        const ex = clamp(egg.nx || 0.5, 0.1, 0.9) * this.width;
        const ey = this._getSeabedY(egg.nx || 0.5) - 10 * this.viewScale;
        const d2 = (ex - px) * (ex - px) + (ey - py) * (ey - py);
        if (d2 <= bestD2) {
          bestD2 = d2;
          bestId = egg.id || keys[i];
        }
      }
      return bestId;
    }

    hitTestWorldEntity(nx, ny, state) {
      const st = state || this._lastState;
      if (!st || !st.worldEvent || !Array.isArray(st.worldEvent.entities)) return null;
      const px = nx * this.width;
      const py = ny * this.height;
      const entities = st.worldEvent.entities;
      let bestId = null;
      let bestD2 = (44 * this.viewScale) * (44 * this.viewScale);
      for (let i = 0; i < entities.length; i++) {
        const ent = entities[i];
        if (!ent || ent.hp <= 0) continue;
        const ex = ent.nx * this.width;
        const ey = ent.ny * this.height;
        const d2 = (ex - px) * (ex - px) + (ey - py) * (ey - py);
        if (d2 <= bestD2) {
          bestD2 = d2;
          bestId = ent.id;
        }
      }
      return bestId;
    }

    setDraggingCoral(coralId) {
      this._draggingCoralId = coralId || null;
    }

    setSynergyZones(zones) {
      this.synergyZones = Array.isArray(zones) ? zones : [];
    }

    capturePhoto(state, meta) {
      const st = state || this._lastState;
      this.render(st, null);

      const srcW = this.canvas.width;
      const srcH = this.canvas.height;
      const footerH = Math.round(92 * this.dpr);
      const out = document.createElement('canvas');
      out.width = srcW;
      out.height = srcH + footerH;
      const octx = out.getContext('2d');
      octx.drawImage(this.canvas, 0, 0);

      // Commemorative Deep Ocean Glass footer
      const fGrad = octx.createLinearGradient(0, srcH, 0, srcH + footerH);
      fGrad.addColorStop(0, '#041629');
      fGrad.addColorStop(1, '#020b16');
      octx.fillStyle = fGrad;
      octx.fillRect(0, srcH, srcW, footerH);

      octx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
      octx.lineWidth = Math.max(1, this.dpr);
      octx.beginPath();
      octx.moveTo(0, srcH);
      octx.lineTo(srcW, srcH);
      octx.stroke();

      const scale = this.dpr;
      const pad = 24 * scale;
      const info = meta || {};
      const roomCode = info.roomId || 'AQUA';
      const fishCount = st && st.fishes ? Object.keys(st.fishes).length : 0;
      const players = st && st.players ? Object.values(st.players).filter((p) => p && p.online).map((p) => p.name) : [];

      octx.fillStyle = '#f0f9ff';
      octx.font = '700 ' + Math.round(18 * scale) + 'px system-ui, -apple-system, sans-serif';
      octx.textAlign = 'left';
      octx.textBaseline = 'middle';
      octx.fillText('Thủy Cung Cộng Tác • Phòng ' + roomCode, pad, srcH + footerH * 0.36);

      octx.fillStyle = '#7dd3fc';
      octx.font = '500 ' + Math.round(13 * scale) + 'px system-ui, -apple-system, sans-serif';
      const membersStr = players.length ? players.slice(0, 5).join(', ') : 'Chế độ Thủy Cung';
      octx.fillText(fishCount + ' cá • Thành viên: ' + membersStr, pad, srcH + footerH * 0.68);

      octx.textAlign = 'right';
      octx.fillStyle = 'rgba(186, 230, 253, 0.72)';
      octx.fillText(new Date().toLocaleDateString('vi-VN'), srcW - pad, srcH + footerH * 0.52);

      return out.toDataURL('image/png');
    }

    hitTestAlgae(nx, ny, state) {
      const st = state || this._lastState;
      const spots = st && st.care && Array.isArray(st.care.algaeSpots) ? st.care.algaeSpots : [];
      if (spots.length === 0) return null;
      const px = nx * this.width;
      const py = ny * this.height;
      for (let i = spots.length - 1; i >= 0; i--) {
        const sp = spots[i];
        if (!sp) continue;
        const sx = sp.nx * this.width;
        const sy = sp.ny * this.height;
        const hitR = (sp.r || 28) * this.viewScale + 16;
        const d2 = (sx - px) * (sx - px) + (sy - py) * (sy - py);
        if (d2 <= hitR * hitR) return sp.id;
      }
      return null;
    }

    hitTestRelic(nx, ny, state) {
      const st = state || this._lastState;
      const relics = st && st.care && Array.isArray(st.care.relics) ? st.care.relics : [];
      if (relics.length === 0) return null;
      const RELICS = Aquarium.RELICS || {};
      const px = nx * this.width;
      const py = ny * this.height;
      for (let i = 0; i < relics.length; i++) {
        const rid = relics[i];
        const rDef = RELICS[rid];
        if (!rDef) continue;
        const ax = rDef.anchorX || 0.5;
        const rx = ax * this.width;
        const ry = this._getSeabedY(ax) - 24 * this.viewScale;
        const d2 = (rx - px) * (rx - px) + (ry - py) * (ry - py);
        if (d2 <= (44 * this.viewScale) * (44 * this.viewScale)) return rid;
      }
      return null;
    }

    triggerHoopFlash() {
      this._hoopFlashTimer = 0.85;
    }

    setLocalLaser(nx, ny, active) {
      this._localLaser.nx = clamp(nx || 0.5, 0, 1);
      this._localLaser.ny = clamp(ny || 0.5, 0, 1);
      this._localLaser.active = Boolean(active);
    }

    spawnRipple(nx, ny, color, strength) {
      if (this.ripples.length > 36) this.ripples.shift();
      this.ripples.push({
        nx: clamp(nx, 0, 1),
        ny: clamp(ny, 0, 1),
        color: color || '#7dd3fc',
        strength: clamp(strength || 1, 0.3, 2.5),
        age: 0,
        maxAge: 1.15
      });
    }

    spawnEmote(nx, ny, emoji, label) {
      if (this.emotes.length > 24) this.emotes.shift();
      this.emotes.push({
        nx: clamp(nx, 0.04, 0.96),
        ny: clamp(ny, 0.08, 0.92),
        emoji: emoji || '✨',
        label: label || '',
        age: 0,
        maxAge: 1.85,
        swaySeed: Math.random() * TWO_PI
      });
    }

    spawnSparkle(nx, ny, color, count) {
      const n = Math.min(24, Math.max(3, count || 10));
      for (let i = 0; i < n; i++) {
        if (this.sparkles.length >= 140) this.sparkles.shift();
        const ang = (i / n) * TWO_PI + (Math.random() - 0.5) * 0.6;
        const spd = 28 + Math.random() * 88;
        this.sparkles.push({
          x: nx * this.width,
          y: ny * this.height,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 14,
          size: 2.5 + Math.random() * 4.2,
          color: color || '#fde047',
          age: 0,
          maxAge: 0.55 + Math.random() * 0.45,
          rot: Math.random() * Math.PI
        });
      }
    }

    spawnFloatingText(nx, ny, text, color) {
      if (this.floatingTexts.length > 28) this.floatingTexts.shift();
      this.floatingTexts.push({
        nx: clamp(nx, 0.05, 0.95),
        ny: clamp(ny, 0.08, 0.90),
        text: String(text || ''),
        color: color || '#fde047',
        age: 0,
        maxAge: 1.35
      });
    }

    triggerFishWiggle(fishId) {
      const rig = this.rigs.get(fishId);
      if (rig) {
        rig.wiggleTimer = 1.25;
      }
      const state = this._lastState;
      const fish = state && state.fishes && state.fishes[fishId];
      if (fish) {
        this.spawnSparkle(fish.nx, fish.ny - 0.02, '#f472b6', 6);
      }
    }

    spawnFishBubble(nx, ny, size) {
      if (this.microBubbles.length > 36) this.microBubbles.shift();
      this.microBubbles.push({
        nx: clamp(nx, 0.03, 0.97),
        ny: clamp(ny, 0.06, 0.90),
        r: clamp(size || 2.4, 1.4, 4.5),
        speed: 0.045 + Math.random() * 0.035,
        phase: Math.random() * TWO_PI,
        age: 0,
        maxAge: 2.2
      });
    }

    getFPS() {
      return this._fps;
    }

    update(dt, state, localPlayerId) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const rawDt = Math.max(0.001, (now - this._lastPerfNow) / 1000);
      this._lastPerfNow = now;
      if (rawDt < 0.5) {
        this._fpsAccum += rawDt;
        this._fpsFrames += 1;
        if (this._fpsAccum >= 0.45) {
          this._fps = Math.round(this._fpsFrames / this._fpsAccum);
          this._fpsAccum = 0;
          this._fpsFrames = 0;
        }
      }

      const stepDt = clamp(dt || rawDt, 0.001, 0.08);
      this._time += stepDt;
      this._lastState = state || null;

      // Update ambient plankton
      for (let i = 0; i < this.plankton.length; i++) {
        const p = this.plankton[i];
        p.nx += (p.speedX + Math.sin(this._time * 0.45 + p.phase) * 0.004) * stepDt;
        p.ny += p.speedY * stepDt;
        if (p.ny < 0.05) p.ny = 0.89;
        if (p.nx < 0) p.nx += 1;
        if (p.nx > 1) p.nx -= 1;
      }

      // Update rising bubbles
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        b.ny -= b.speed * stepDt;
        if (b.ny < 0.03) {
          b.ny = 0.88 + Math.random() * 0.05;
          b.nx = 0.04 + Math.random() * 0.92;
        }
      }

      // Update ephemeral ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.age += stepDt;
        if (r.age >= r.maxAge) {
          this.ripples.splice(i, 1);
        }
      }

      // Update sparkles
      const drag = Math.exp(-3.8 * stepDt);
      for (let i = this.sparkles.length - 1; i >= 0; i--) {
        const s = this.sparkles[i];
        s.age += stepDt;
        if (s.age >= s.maxAge) {
          this.sparkles.splice(i, 1);
          continue;
        }
        s.vx *= drag;
        s.vy = s.vy * drag - 12 * stepDt;
        s.x += s.vx * stepDt;
        s.y += s.vy * stepDt;
        s.rot += 3.2 * stepDt;
      }

      // Update floating emotes
      for (let i = this.emotes.length - 1; i >= 0; i--) {
        const e = this.emotes[i];
        e.age += stepDt;
        e.ny -= 0.042 * stepDt;
        if (e.age >= e.maxAge) {
          this.emotes.splice(i, 1);
        }
      }

      // Update floating texts
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.age += stepDt;
        ft.ny -= 0.048 * stepDt;
        if (ft.age >= ft.maxAge) {
          this.floatingTexts.splice(i, 1);
        }
      }

      // Update mouth micro-bubbles & hoop flash & aerator column
      if (this._hoopFlashTimer > 0) {
        this._hoopFlashTimer = Math.max(0, this._hoopFlashTimer - stepDt);
      }
      for (let i = 0; i < this._aeratorBubbles.length; i++) {
        const ab = this._aeratorBubbles[i];
        ab.ny -= ab.speed * stepDt;
        if (ab.ny < 0.08) {
          ab.ny = 0.87;
          ab.dx = (Math.random() - 0.5) * 0.022;
        }
      }
      for (let i = this.microBubbles.length - 1; i >= 0; i--) {
        const mb = this.microBubbles[i];
        mb.age += stepDt;
        mb.ny -= mb.speed * stepDt;
        mb.nx += Math.sin(this._time * 6 + mb.phase) * 0.004 * stepDt;
        if (mb.age >= mb.maxAge || mb.ny < 0.04) {
          this.microBubbles.splice(i, 1);
        }
      }

      if (!state) return;

      // Update Neon Tetra Boids School
      this._updateBoids(stepDt, state, localPlayerId);

      // Update spine kinematics for all fish
      const fishes = state.fishes || {};
      const activeFishKeys = Object.keys(fishes);
      for (let i = 0; i < activeFishKeys.length; i++) {
        const fid = activeFishKeys[i];
        const fish = fishes[fid];
        if (fish) {
          this._updateFishRig(fish, stepDt);
        }
      }
      // Prune deleted fish rigs
      if (this.rigs.size > activeFishKeys.length) {
        this.rigs.forEach((_, fid) => {
          if (!fishes[fid]) this.rigs.delete(fid);
        });
      }

      // Smooth LERP interpolation for remote player cursors
      const players = state.players || {};
      const cursorAlpha = 1 - Math.exp(-18 * stepDt);
      const pKeys = Object.keys(players);
      for (let i = 0; i < pKeys.length; i++) {
        const pid = pKeys[i];
        const player = players[pid];
        if (!player || pid === localPlayerId || !player.online || !player.cursor || !player.cursor.active) {
          continue;
        }
        let c = this.remoteCursors.get(pid);
        const tx = player.cursor.nx * this.width;
        const ty = player.cursor.ny * this.height;
        if (!c) {
          c = { x: tx, y: ty, alpha: 0 };
          this.remoteCursors.set(pid, c);
        } else {
          c.x = lerp(c.x, tx, cursorAlpha);
          c.y = lerp(c.y, ty, cursorAlpha);
        }
        c.alpha = Math.min(1, c.alpha + stepDt * 6);
      }
      this.remoteCursors.forEach((c, pid) => {
        const p = players[pid];
        if (!p || pid === localPlayerId || !p.online || !p.cursor || !p.cursor.active) {
          c.alpha -= stepDt * 5;
          if (c.alpha <= 0) this.remoteCursors.delete(pid);
        }
      });
    }

    _updateFishRig(fish, dt) {
      const speciesMap = Aquarium.SPECIES || {};
      const species = speciesMap[fish.speciesId] || speciesMap.betta_halfmoon || {
        baseSize: 28,
        segments: 6,
        speed: 0.075
      };
      const renderTemplate = getRenderTemplateId(fish);
      const anatomy = SPECIES_ANATOMY[renderTemplate] || SPECIES_ANATOMY.betta_halfmoon;
      const growth = clamp(fish.growth || 1, 0.65, 1.45);
      const customLenMult = fish.customSpec && fish.customSpec.lenMult ? fish.customSpec.lenMult : anatomy.lenMult;
      const bodyLen = (species.baseSize || 28) * growth * customLenMult * this.viewScale;
      const segments = clamp(Math.round(species.segments || (renderTemplate === 'leafy_seadragon' ? 7 : 6)), 5, 7);
      const joints = segments + 1;

      const px = clamp(fish.nx || 0.5, 0.02, 0.98) * this.width;
      const py = clamp(fish.ny || 0.5, 0.06, 0.92) * this.height;
      const vx = fish.vx || 0;
      const vy = fish.vy || 0;
      const speedNorm = Math.hypot(vx, vy);

      let rig = this.rigs.get(fish.id);
      if (!rig) {
        const initHeading = speedNorm > 0.001 ? Math.atan2(vy, vx) : ((fish.seed || 1) % 2 === 0 ? 0 : Math.PI);
        rig = createSpineRig(fish, px, py, initHeading);
        this.rigs.set(fish.id, rig);
      }
      rig.joints = joints;
      const peakHalfW = Math.max(anatomy.dorsal[1] || 0.2, anatomy.dorsal[2] || 0.2, anatomy.ventral[2] || 0.2);
      rig.hitRadius = Math.max(18, bodyLen * peakHalfW * 1.15 + 10);

      // Initialize spine chain behind head on first frame or after teleport
      const dxJump = px - rig.headX;
      const dyJump = py - rig.headY;
      if (!rig.initialized || (dxJump * dxJump + dyJump * dyJump) > (bodyLen * bodyLen * 9)) {
        const h0 = speedNorm > 0.001 ? Math.atan2(vy, vx) : rig.heading;
        rig.headX = px;
        rig.headY = py;
        rig.heading = h0;
        rig.facing = Math.cos(h0) >= 0 ? 1 : -1;
        const segLen0 = bodyLen / segments;
        for (let i = 0; i < joints; i++) {
          rig.bx[i] = px - Math.cos(h0) * segLen0 * i;
          rig.by[i] = py - Math.sin(h0) * segLen0 * i;
          rig.ba[i] = h0;
        }
        rig.initialized = true;
      }

      // Smooth head tracking (prevents 4.5Hz snapshot micro-stutter)
      const headAlpha = 1 - Math.exp(-22 * dt);
      rig.headX = lerp(rig.headX, px, headAlpha);
      rig.headY = lerp(rig.headY, py, headAlpha);

      // Smooth angular heading
      if (speedNorm > 0.002) {
        const targetHeading = Math.atan2(vy, vx);
        const turnDiff = wrapAngle(targetHeading - rig.heading);
        rig.heading = wrapAngle(rig.heading + turnDiff * (1 - Math.exp(-8.5 * dt)));
      }

      const cosH = Math.cos(rig.heading);
      if (cosH > 0.14) rig.facing = 1;
      else if (cosH < -0.14) rig.facing = -1;

      if (rig.wiggleTimer > 0) {
        rig.wiggleTimer = Math.max(0, rig.wiggleTimer - dt);
      }

      // Advance swimming phase (gentle slow idle when sleeping)
      const isSleeping = fish.behavior === 'sleeping';
      const speedFactor = isSleeping ? 0.12 : clamp(speedNorm / (species.speed || 0.08), 0.15, 2.4);
      const wiggleBoost = rig.wiggleTimer > 0 ? 10.5 * (rig.wiggleTimer / 1.25) : 0;
      rig.swimPhase += dt * ((isSleeping ? 1.8 : 4.0) + speedFactor * 5.0 + wiggleBoost);

      // Neutral Spine Kinematics: distance + angular constraints + gentle straightening spring
      rig.bx[0] = rig.headX;
      rig.by[0] = rig.headY;
      rig.ba[0] = rig.heading;

      const avgSeg = bodyLen / segments;
      const straighten = Math.exp(-5.0 * dt);
      for (let i = 1; i < joints; i++) {
        // Slightly fuller head segment, gracefully tapering tail segments
        const weight = 0.88 + 0.24 * (1 - (i - 1) / segments);
        const segLen = avgSeg * weight;

        const toParentAngle = Math.atan2(rig.by[i - 1] - rig.by[i], rig.bx[i - 1] - rig.bx[i]);
        let diff = wrapAngle(toParentAngle - rig.ba[i - 1]);
        diff *= straighten;
        const maxBend = 0.20 + i * 0.055;
        if (diff > maxBend) diff = maxBend;
        else if (diff < -maxBend) diff = -maxBend;

        const jointAngle = wrapAngle(rig.ba[i - 1] + diff);
        rig.ba[i] = jointAngle;
        rig.bx[i] = rig.bx[i - 1] - Math.cos(jointAngle) * segLen;
        rig.by[i] = rig.by[i - 1] - Math.sin(jointAngle) * segLen;
      }

      // Superimpose travelling sinusoidal tail wave along spine normals
      const waveScale = bodyLen * (0.045 + 0.065 * speedFactor + (rig.wiggleTimer > 0 ? 0.075 : 0));
      for (let i = 0; i < joints; i++) {
        const u = i / (joints - 1);
        const amp = waveScale * (0.06 + u * u * 0.94);
        const wave = Math.sin(rig.swimPhase - i * 0.72) * amp;
        const nx = -Math.sin(rig.ba[i]);
        const ny = Math.cos(rig.ba[i]);
        rig.rx[i] = rig.bx[i] + nx * wave;
        rig.ry[i] = rig.by[i] + ny * wave;
      }

      // Compute rendered tangents, dorsal normals, and left/right body contour coordinates
      const dorsalSign = rig.facing >= 0 ? -1 : 1;
      for (let i = 0; i < joints; i++) {
        let ang;
        if (i === 0) {
          const seg0 = Math.atan2(rig.ry[0] - rig.ry[1], rig.rx[0] - rig.rx[1]);
          ang = wrapAngle(rig.heading + wrapAngle(seg0 - rig.heading) * 0.4);
        } else if (i === joints - 1) {
          ang = Math.atan2(rig.ry[i - 1] - rig.ry[i], rig.rx[i - 1] - rig.rx[i]);
        } else {
          ang = Math.atan2(rig.ry[i - 1] - rig.ry[i + 1], rig.rx[i - 1] - rig.rx[i + 1]);
        }
        rig.ra[i] = ang;

        const dnx = dorsalSign * -Math.sin(ang);
        const dny = dorsalSign * Math.cos(ang);
        rig.dnx[i] = dnx;
        rig.dny[i] = dny;

        const u = i / (joints - 1);
        const puffScale = (renderTemplate === 'puffer_golden' && fish.puffTimer > 0)
          ? (1 + 0.78 * clamp(fish.puffTimer / 1.2, 0, 1))
          : 1;
        const dw = sampleProfile(anatomy.dorsal, u) * bodyLen * puffScale;
        const vw = sampleProfile(anatomy.ventral, u) * bodyLen * puffScale;

        rig.dx[i] = rig.rx[i] + dnx * dw;
        rig.dy[i] = rig.ry[i] + dny * dw;
        rig.vx[i] = rig.rx[i] - dnx * vw;
        rig.vy[i] = rig.ry[i] - dny * vw;
      }
      rig.lastBodyLen = bodyLen;
    }

    render(state, localPlayerId) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect && rect.width > 10 && rect.height > 10 &&
          (Math.abs(rect.width - this.width) > 2 || Math.abs(rect.height - this.height) > 2)) {
        this.resize();
      }

      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const t = this._time;

      this._rebuildCachedBackdrop(state);

      // 1. Deep Ocean / Pond / Reef Dynamic Day-Night Gradient
      ctx.fillStyle = this._bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Water Surface Shimmer & Volumetric Caustic Light Rays
      this._renderSurfaceAndCaustics(ctx, w, h, t);

      // 2b. Koi Pond Surface Lily Pads & Lotus Flowers
      if (this._activeTheme === 'koi_pond') {
        this._renderLilyPads(ctx, w, h, t);
      }

      // 3. Distant Seabed Ridge & Far Seaweed
      this._renderFarSeabed(ctx, w, h, t);

      // 4. Floating Plankton Motes (twinkle brighter at night)
      this._renderPlankton(ctx, w, h, t);

      // 4b. Neon Tetra Schooling Boids
      this._renderBoids(ctx, w, h, t);

      // 5. Midground Swaying Seaweed
      this._renderMidSeaweed(ctx, w, h, t);

      // 6. Foreground Sandy Seabed + Caustic Sand Shimmer + Pebbles
      this._renderForegroundSeabed(ctx, w, h, t);

      // 7. Unlocked Bioluminescent Corals (draggable positions) & Sunken Relics
      if (state && state.care && Array.isArray(state.care.relics) && state.care.relics.length > 0) {
        this._renderRelics(ctx, state.care, w, h, t);
      }
      if (state && state.care && state.care.aeratorOn !== false) {
        this._renderAerator(ctx, w, h, t);
      }
      if (state && Array.isArray(state.corals)) {
        const coralPos = (state.environment && state.environment.coralPositions) || {};
        this._renderCorals(ctx, state.corals, coralPos, w, h, t);
      }

      // 7b. Hybrid Breeding Eggs resting on seabed & Bubble Hoop toy
      if (state && state.eggs) {
        this._renderEggs(ctx, state.eggs, w, h, t);
      }
      if (state && state.care && state.care.bubbleHoopOn) {
        this._renderBubbleHoop(ctx, w, h, t);
      }

      // 8. Sinking Food Pellets
      if (state && state.foods) {
        this._renderFoods(ctx, state.foods, w, h, t);
      }

      // 9. Collectible Coins & Pearls
      if (state && state.drops) {
        this._renderDrops(ctx, state.drops, w, h, t);
      }

      // 9b. Cursor Synergy Resonance Zones
      if (this.synergyZones.length > 0) {
        this._renderSynergyZones(ctx, w, h, t);
      }

      // 10. Multi-Segment Spine-Animated Fishes
      if (state && state.fishes) {
        this._renderFishes(ctx, state.fishes, t);
      }

      // 10b. Active Co-op World Events (Pearl Rain / Shadow Jellyfish)
      if (state && state.worldEvent) {
        this._renderWorldEvent(ctx, state.worldEvent, w, h, t);
      }

      // 11. Rising Reflective Air Bubbles & Fish Micro-Bubbles
      this._renderBubbles(ctx, w, h, t);
      this._renderMicroBubbles(ctx, w, h);

      // 12. Ripples, Sparkles, Emotes, Floating Texts
      this._renderRipples(ctx, w, h);
      this._renderSparkles(ctx);
      this._renderEmotes(ctx, w, h);
      this._renderFloatingTexts(ctx, w, h);

      // 13. Subtle Abyssal Vignette & Glass Algae Spots
      ctx.fillStyle = this._vignetteGrad;
      ctx.fillRect(0, 0, w, h);

      if (state && state.care && Array.isArray(state.care.algaeSpots) && state.care.algaeSpots.length > 0) {
        this._renderGlassAlgae(ctx, state.care.algaeSpots, w, h, t);
      }

      // 14. Laser Pointers & Live Multiplayer Remote Cursors
      this._renderLaserPointers(ctx, state ? state.players : null, w, h, t);
      if (state && state.players) {
        this._renderRemoteCursors(ctx, state.players, localPlayerId, t);
      }
    }

    _renderSurfaceAndCaustics(ctx, w, h, t) {
      ctx.fillStyle = this._surfaceGrad;
      ctx.fillRect(0, 0, w, h * 0.22);

      // Caustic volumetric light rays (cached gradient + default source-over for locked 60 FPS)
      ctx.fillStyle = this._causticGrad;
      const botY = h * 0.88;
      for (let i = 0; i < this.causticRays.length; i++) {
        const ray = this.causticRays[i];
        const sway = Math.sin(t * ray.speed + ray.phase) * 0.035;
        const xTop = (ray.anchorNx + sway) * w;
        const topHalf = ray.topWidth * w * 0.5;
        const botX = xTop + ray.skew * w + Math.cos(t * ray.speed * 0.7 + ray.phase) * 24;
        const botHalf = ray.bottomWidth * w * 0.5;

        ctx.globalAlpha = clamp((ray.alpha / 0.07) * (0.72 + 0.28 * Math.sin(t * 0.9 + ray.phase)), 0.2, 1.0);
        ctx.beginPath();
        ctx.moveTo(xTop - topHalf, 0);
        ctx.lineTo(xTop + topHalf, 0);
        ctx.lineTo(botX + botHalf, botY);
        ctx.lineTo(botX - botHalf, botY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Subtle shimmering water surface ripple horizon at top
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const surfSteps = 24;
      for (let i = 0; i <= surfSteps; i++) {
        const nx = i / surfSteps;
        const x = nx * w;
        const y = 7 + Math.sin(nx * 14 + t * 1.9) * 2.5 + Math.cos(nx * 23 - t * 1.3) * 1.4;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.12)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      for (let i = 0; i <= surfSteps; i++) {
        const nx = i / surfSteps;
        const x = nx * w;
        const y = 13 + Math.cos(nx * 12 - t * 1.5) * 2.2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    _renderFarSeabed(ctx, w, h, t) {
      // Far dune silhouette
      const pts = this.seabedBack;
      ctx.fillStyle = this._sandBackGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < pts.length; i += 2) {
        ctx.lineTo(pts[i], pts[i + 1]);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Far seaweed layer
      for (let i = 0; i < this.seaweeds.length; i++) {
        const sw = this.seaweeds[i];
        if (sw.layer === 0) this._drawSeaweedCluster(ctx, sw, w, h, t);
      }
    }

    _renderMidSeaweed(ctx, w, h, t) {
      for (let i = 0; i < this.seaweeds.length; i++) {
        const sw = this.seaweeds[i];
        if (sw.layer === 1) this._drawSeaweedCluster(ctx, sw, w, h, t);
      }
    }

    _drawSeaweedCluster(ctx, sw, w, h, t) {
      const baseX = sw.nx * w;
      const baseY = this._getSeabedY(sw.nx) + 6;
      const baseLen = sw.heightFrac * h;

      for (let b = 0; b < sw.blades; b++) {
        const bx = baseX + (b - (sw.blades - 1) * 0.5) * 9 * this.viewScale;
        const len = baseLen * (0.76 + (b % 2) * 0.28);
        const sway1 = Math.sin(t * 1.15 + sw.phase + b * 0.9) * 14 * this.viewScale;
        const sway2 = Math.sin(t * 1.45 + sw.phase + b * 0.9 - 1.1) * 24 * this.viewScale;
        const tipX = bx + sway2;
        const tipY = baseY - len;
        const width = (4.5 - b * 0.5) * this.viewScale;

        ctx.fillStyle = sw.hue;
        ctx.beginPath();
        ctx.moveTo(bx - width, baseY);
        ctx.bezierCurveTo(
          bx - width * 0.8 + sway1 * 0.45, baseY - len * 0.35,
          bx - width * 0.45 + sway1, baseY - len * 0.72,
          tipX, tipY
        );
        ctx.bezierCurveTo(
          bx + width * 0.45 + sway1, baseY - len * 0.72,
          bx + width * 0.8 + sway1 * 0.45, baseY - len * 0.35,
          bx + width, baseY
        );
        ctx.closePath();
        ctx.fill();

        // Subtle luminous edge along one side of the blade
        ctx.strokeStyle = sw.tipHue;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(bx - width * 0.5, baseY - 2);
        ctx.quadraticCurveTo(bx + sway1 * 0.7, baseY - len * 0.55, tipX, tipY);
        ctx.stroke();
      }
    }

    _renderForegroundSeabed(ctx, w, h, t) {
      const pts = this.seabedFront;
      ctx.fillStyle = this._sandGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < pts.length; i += 2) {
        ctx.lineTo(pts[i], pts[i + 1]);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Top sand rim highlight
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        if (i === 0) ctx.moveTo(pts[i], pts[i + 1]);
        else ctx.lineTo(pts[i], pts[i + 1]);
      }
      ctx.stroke();

      // Animated underwater caustic shimmer patches on seabed
      for (let i = 0; i < 6; i++) {
        const cx = ((i + 0.5) / 6) * w + Math.sin(t * 0.65 + i * 1.8) * 35;
        const cy = this._getSeabedY(cx / w) + 14 + (i % 2) * 8;
        const rx = (42 + Math.sin(t * 1.1 + i) * 14) * this.viewScale;
        const ry = 6.5 * this.viewScale;
        ctx.fillStyle = 'rgba(56, 189, 248, ' + (0.045 + 0.025 * Math.sin(t * 1.4 + i)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, TWO_PI);
        ctx.fill();
      }

      // Smooth pebbles
      for (let i = 0; i < this.pebbles.length; i++) {
        const p = this.pebbles[i];
        const px = p.nx * w;
        const py = Math.min(h - 4, this._getSeabedY(p.nx) + p.yOff * this.viewScale);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.shade;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.rx * this.viewScale, p.ry * this.viewScale, 0, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = p.highlight;
        ctx.beginPath();
        ctx.ellipse(-p.rx * 0.22 * this.viewScale, -p.ry * 0.28 * this.viewScale, p.rx * 0.45 * this.viewScale, p.ry * 0.3 * this.viewScale, 0, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
    }

    _renderPlankton(ctx, w, h, t) {
      for (let i = 0; i < this.plankton.length; i++) {
        const p = this.plankton[i];
        const pulse = 0.55 + 0.45 * Math.sin(t * 1.6 + p.phase);
        ctx.globalAlpha = p.alpha * pulse;
        ctx.fillStyle = p.tint;
        ctx.beginPath();
        ctx.arc(p.nx * w, p.ny * h, p.size * this.viewScale, 0, TWO_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    _renderBubbles(ctx, w, h, t) {
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        const x = (b.nx + Math.sin(t * 2.1 + b.phase) * b.wobbleAmp) * w;
        const y = b.ny * h;
        const r = b.r * this.viewScale;

        ctx.fillStyle = 'rgba(186, 230, 253, 0.12)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TWO_PI);
        ctx.fill();

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TWO_PI);
        ctx.stroke();

        // Specular catchlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(x - r * 0.34, y - r * 0.34, Math.max(0.8, r * 0.28), 0, TWO_PI);
        ctx.fill();
      }
    }

    _renderCorals(ctx, coralIds, coralPos, w, h, t) {
      const coralMap = Aquarium.CORALS || {};
      const nightBoost = 1 + this._nightFactor * 0.75;
      for (let i = 0; i < coralIds.length; i++) {
        const cid = coralIds[i];
        const coral = coralMap[cid];
        if (!coral) continue;

        const rawAx = coralPos && coralPos[cid] != null ? coralPos[cid] : (coral.anchorX || 0.5);
        const ax = clamp(rawAx, 0.08, 0.92);
        const cx = ax * w;
        const cy = this._getSeabedY(ax) + 4;
        const s = this.viewScale;
        const color = coral.color || '#22d3ee';
        const glowPulse = 0.65 + 0.25 * Math.sin(t * 1.8 + i * 1.4);

        // Soft bioluminescent radial halo (brightens dramatically at night)
        this._drawGlow(color, cx, cy - 28 * s, 68 * s * (1 + this._nightFactor * 0.28), Math.min(0.88, 0.42 * glowPulse * nightBoost));

        if (this._draggingCoralId === cid) {
          ctx.save();
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.ellipse(cx, cy - 4 * s, 36 * s, 12 * s, 0, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }

        if (cid === 'neon_staghorn') {
          this._drawStaghornCoral(ctx, cx, cy, s, color, t);
        } else if (cid === 'moon_anemone') {
          this._drawMoonAnemone(ctx, cx, cy, s, color, t);
        } else if (cid === 'sunset_fan') {
          this._drawSunsetFan(ctx, cx, cy, s, color, t);
        } else if (cid === 'pearl_clam') {
          this._drawPearlClam(ctx, cx, cy, s, color, t);
        } else if (cid === 'starlight_kelp') {
          this._drawStarlightKelp(ctx, cx, cy, s, color, t);
        } else {
          this._drawStaghornCoral(ctx, cx, cy, s, color, t);
        }
      }
    }

    _updateBoids(dt, state) {
      const boids = this.boids;
      const n = boids.length;
      if (n === 0) return;

      const foods = state && state.foods ? Object.values(state.foods).filter((f) => f && !f.eaten) : [];
      const players = state && state.players ? Object.values(state.players) : [];

      for (let i = 0; i < n; i++) {
        const b = boids[i];
        let cohX = 0, cohY = 0, aliX = 0, aliY = 0, sepX = 0, sepY = 0, neighbors = 0;

        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const o = boids[j];
          const dx = o.nx - b.nx;
          const dy = o.ny - b.ny;
          const d2 = dx * dx + dy * dy;
          if (d2 < 0.022) {
            cohX += o.nx;
            cohY += o.ny;
            aliX += o.vx;
            aliY += o.vy;
            neighbors++;
            if (d2 < 0.0018 && d2 > 0.000001) {
              const inv = 1 / Math.sqrt(d2);
              sepX -= dx * inv;
              sepY -= dy * inv;
            }
          }
        }

        let ax = 0, ay = 0;
        if (neighbors > 0) {
          ax += (cohX / neighbors - b.nx) * 0.42;
          ay += (cohY / neighbors - b.ny) * 0.42;
          ax += (aliX / neighbors - b.vx) * 1.4;
          ay += (aliY / neighbors - b.vy) * 1.4;
        }
        ax += sepX * 0.045;
        ay += sepY * 0.045;

        // Soft gentle wave drift
        ax += Math.cos(this._time * 0.6 + b.phase) * 0.02;
        ay += Math.sin(this._time * 0.8 + b.phase) * 0.012;

        // Seek nearest food gently
        if (foods.length > 0) {
          const f = foods[0];
          const fdx = f.nx - b.nx;
          const fdy = f.ny - b.ny;
          if (fdx * fdx + fdy * fdy < 0.16) {
            ax += fdx * 0.45;
            ay += fdy * 0.45;
          }
        }

        // Scatter playfully away from active cursors
        for (let p = 0; p < players.length; p++) {
          const pl = players[p];
          if (!pl || !pl.online || !pl.cursor || !pl.cursor.active) continue;
          const cdx = b.nx - pl.cursor.nx;
          const cdy = b.ny - pl.cursor.ny;
          const cd2 = cdx * cdx + cdy * cdy;
          if (cd2 < 0.012 && cd2 > 0.00001) {
            const inv = 1 / Math.sqrt(cd2);
            ax += cdx * inv * 0.18;
            ay += cdy * inv * 0.18;
          }
        }

        // Soft tank bounds
        if (b.nx < 0.08) ax += 0.16;
        else if (b.nx > 0.92) ax -= 0.16;
        if (b.ny < 0.14) ay += 0.14;
        else if (b.ny > 0.78) ay -= 0.14;

        b.vx += ax * dt;
        b.vy += ay * dt;
        const spd = Math.hypot(b.vx, b.vy);
        const minSpd = 0.042;
        const maxSpd = 0.125;
        if (spd > maxSpd) {
          b.vx = (b.vx / spd) * maxSpd;
          b.vy = (b.vy / spd) * maxSpd;
        } else if (spd < minSpd && spd > 0.0001) {
          b.vx = (b.vx / spd) * minSpd;
          b.vy = (b.vy / spd) * minSpd;
        }
        b.nx = clamp(b.nx + b.vx * dt, 0.04, 0.96);
        b.ny = clamp(b.ny + b.vy * dt, 0.10, 0.84);
      }
    }

    _renderBoids(ctx, w, h, t) {
      const s = this.viewScale;
      const nightGlow = 0.72 + this._nightFactor * 0.28;
      for (let i = 0; i < this.boids.length; i++) {
        const b = this.boids[i];
        const x = b.nx * w;
        const y = b.ny * h;
        const ang = Math.atan2(b.vy, b.vx);
        const wag = Math.sin(t * 14 + b.phase) * 0.22;
        const len = 10.5 * s;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.globalAlpha = nightGlow;

        // Neon cyan iridescent top stripe + crimson tail accent
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(len * 0.55, 0);
        ctx.quadraticCurveTo(0, -len * 0.34, -len * 0.5, wag * len * 0.25);
        ctx.lineTo(-len * 0.82, -len * 0.26 + wag * len * 0.4);
        ctx.lineTo(-len * 0.65, wag * len * 0.25);
        ctx.lineTo(-len * 0.82, len * 0.26 + wag * len * 0.4);
        ctx.lineTo(-len * 0.5, wag * len * 0.25);
        ctx.quadraticCurveTo(0, len * 0.34, len * 0.55, 0);
        ctx.fill();

        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.moveTo(len * 0.35, -len * 0.08);
        ctx.lineTo(-len * 0.35, wag * len * 0.16);
        ctx.stroke();

        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(-len * 0.32, wag * len * 0.18, 1.8 * s, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
    }

    _renderLilyPads(ctx, w, h, t) {
      const s = this.viewScale;
      for (let i = 0; i < this.lilyPads.length; i++) {
        const pad = this.lilyPads[i];
        const x = pad.nx * w + Math.sin(t * 0.7 + pad.phase) * 5 * s;
        const y = 14 * s + Math.cos(t * 1.1 + pad.phase) * 2 * s;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(22, 101, 52, 0.78)';
        ctx.beginPath();
        ctx.ellipse(0, 0, pad.rx * s, pad.ry * s, 0, 0.25, TWO_PI - 0.15);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(134, 239, 172, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        if (pad.hasLotus) {
          ctx.fillStyle = '#fbcfe8';
          for (let p = -2; p <= 2; p++) {
            ctx.beginPath();
            ctx.ellipse(p * 3.5 * s, -4 * s, 4.5 * s, 6.5 * s, p * 0.22, 0, TWO_PI);
            ctx.fill();
          }
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(0, -3 * s, 3 * s, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _renderEggs(ctx, eggs, w, h, t) {
      const keys = Object.keys(eggs);
      const now = Date.now();
      const s = this.viewScale;
      for (let i = 0; i < keys.length; i++) {
        const egg = eggs[keys[i]];
        if (!egg) continue;
        const ax = clamp(egg.nx || 0.5, 0.1, 0.9);
        const ex = ax * w;
        const ey = this._getSeabedY(ax) - 10 * s;
        const total = Math.max(1000, (egg.hatchAt || now) - (egg.createdAt || now));
        const prog = clamp(1 - ((egg.hatchAt - now) / total), 0, 1);
        const pulse = Math.sin(t * 4 + i) * 1.4 * s;
        const pal = (egg.customSpec && egg.customSpec.palette) || { glow: '#f472b6', primary: '#fbcfe8', accent: '#fde047' };

        this._drawGlow(pal.glow || '#f472b6', ex, ey, 34 * s, 0.55);

        ctx.save();
        ctx.translate(ex, ey + pulse * 0.4);
        const grad = ctx.createRadialGradient(-4 * s, -5 * s, 2, 0, 0, 16 * s);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, pal.primary || '#fbcfe8');
        grad.addColorStop(1, pal.glow || '#c084fc');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, 11 * s, 14 * s, 0, 0, TWO_PI);
        ctx.fill();

        // Hatch progress ring
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 18 * s, 0, TWO_PI);
        ctx.stroke();

        ctx.strokeStyle = pal.accent || '#fde047';
        ctx.beginPath();
        ctx.arc(0, 0, 18 * s, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * prog);
        ctx.stroke();
        ctx.restore();
      }
    }

    _renderWorldEvent(ctx, ev, w, h, t) {
      if (!ev || ev.resolved) return;
      const s = this.viewScale;

      if (ev.type === 'pearl_rain') {
        ctx.save();
        ctx.globalAlpha = 0.22 + 0.1 * Math.sin(t * 3);
        ctx.fillStyle = '#fde68a';
        for (let i = 0; i < 10; i++) {
          const rx = ((i + 0.5) / 10) * w + Math.sin(t * 2 + i) * 18;
          const ry = ((t * 95 + i * 70) % (h * 0.72));
          ctx.beginPath();
          ctx.ellipse(rx, ry, 2.2 * s, 12 * s, 0, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      } else if (ev.type === 'shadow_jelly' && Array.isArray(ev.entities)) {
        for (let i = 0; i < ev.entities.length; i++) {
          const ent = ev.entities[i];
          if (!ent || ent.hp <= 0) continue;
          const jx = ent.nx * w;
          const jy = ent.ny * h + Math.sin(t * 2.6 + i * 2) * 8 * s;
          const r = 24 * s;
          this._drawGlow('#a855f7', jx, jy, 52 * s, 0.52);

          ctx.save();
          ctx.translate(jx, jy);
          // Trailing sine tentacles
          ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
          ctx.lineWidth = 2.0 * s;
          for (let k = -2; k <= 2; k++) {
            const tx = k * 7 * s;
            const wave = Math.sin(t * 5 + k + i) * 7 * s;
            ctx.beginPath();
            ctx.moveTo(tx, r * 0.2);
            ctx.quadraticCurveTo(tx + wave, r * 1.1, tx - wave * 0.7, r * 1.9);
            ctx.stroke();
          }

          // Translucent Jellyfish Bell
          const bellGrad = ctx.createRadialGradient(0, -r * 0.25, 2, 0, 0, r);
          bellGrad.addColorStop(0, '#f3e8ff');
          bellGrad.addColorStop(0.6, 'rgba(168, 85, 247, 0.85)');
          bellGrad.addColorStop(1, 'rgba(88, 28, 135, 0.65)');
          ctx.fillStyle = bellGrad;
          ctx.beginPath();
          ctx.arc(0, 0, r, Math.PI, TWO_PI);
          ctx.quadraticCurveTo(r, r * 0.35, 0, r * 0.22);
          ctx.quadraticCurveTo(-r, r * 0.35, -r, 0);
          ctx.fill();

          // HP bar above Jellyfish
          const barW = 38 * s;
          const hpFrac = clamp(ent.hp / (ent.maxHp || 3), 0, 1);
          ctx.fillStyle = 'rgba(2, 12, 24, 0.78)';
          ctx.fillRect(-barW * 0.5, -r - 12 * s, barW, 5 * s);
          ctx.fillStyle = '#e879f9';
          ctx.fillRect(-barW * 0.5, -r - 12 * s, barW * hpFrac, 5 * s);
          ctx.restore();
        }
      }
    }

    _renderRelics(ctx, care, w, h, t) {
      const RELICS = Aquarium.RELICS || {};
      const s = this.viewScale;
      const now = Date.now();
      for (let i = 0; i < care.relics.length; i++) {
        const rid = care.relics[i];
        const rDef = RELICS[rid];
        if (!rDef) continue;
        const ax = rDef.anchorX || 0.5;
        const cx = ax * w;
        const cy = this._getSeabedY(ax) + 4;

        if (rid === 'treasure_chest') {
          const isOpen = (care.chestOpenUntil || 0) > now || (Math.sin(t * 0.5) > 0.65);
          if (isOpen) {
            this._drawGlow('#fbbf24', cx, cy - 22 * s, 54 * s, 0.55);
          }
          ctx.save();
          ctx.translate(cx, cy - 2 * s);
          // Chest base
          ctx.fillStyle = '#78350f';
          this._roundRectPath(ctx, -24 * s, -20 * s, 48 * s, 22 * s, 4 * s);
          ctx.fill();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2.2 * s;
          ctx.stroke();
          // Gold treasure glint when open
          if (isOpen) {
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.ellipse(0, -20 * s, 17 * s, 5 * s, 0, Math.PI, TWO_PI);
            ctx.fill();
          }
          // Hinged lid
          ctx.save();
          ctx.translate(-22 * s, -20 * s);
          ctx.rotate(isOpen ? -0.52 : 0);
          ctx.fillStyle = '#92400e';
          this._roundRectPath(ctx, 0, -13 * s, 44 * s, 13 * s, 5 * s);
          ctx.fill();
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();
          ctx.restore();
          ctx.restore();
        } else if (rid === 'torii_gate') {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.fillStyle = '#b91c1c';
          // Twin pillars
          ctx.fillRect(-26 * s, -72 * s, 7 * s, 72 * s);
          ctx.fillRect(19 * s, -72 * s, 7 * s, 72 * s);
          // Lower tie beam (Nuki)
          ctx.fillRect(-34 * s, -54 * s, 68 * s, 6 * s);
          // Curved top lintel (Kasagi)
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.moveTo(-42 * s, -74 * s);
          ctx.quadraticCurveTo(0, -68 * s, 42 * s, -74 * s);
          ctx.lineTo(44 * s, -81 * s);
          ctx.quadraticCurveTo(0, -75 * s, -44 * s, -81 * s);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (rid === 'sunken_ship') {
          ctx.save();
          ctx.translate(cx, cy - 4 * s);
          ctx.rotate(-0.14);
          // Wooden hull
          ctx.fillStyle = '#451a03';
          ctx.beginPath();
          ctx.moveTo(-44 * s, -22 * s);
          ctx.lineTo(46 * s, -26 * s);
          ctx.quadraticCurveTo(36 * s, 4 * s, 18 * s, 6 * s);
          ctx.lineTo(-28 * s, 6 * s);
          ctx.quadraticCurveTo(-42 * s, -4 * s, -44 * s, -22 * s);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.45)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          // Broken mast & tattered sail
          ctx.fillStyle = '#78350f';
          ctx.fillRect(-4 * s, -72 * s, 4.5 * s, 50 * s);
          ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
          ctx.beginPath();
          ctx.moveTo(0, -68 * s);
          ctx.quadraticCurveTo(22 * s, -54 * s, 16 * s, -34 * s);
          ctx.lineTo(0, -38 * s);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }

    _renderAerator(ctx, w, h, t) {
      const s = this.viewScale;
      const ax = 0.14;
      const sx = ax * w;
      const sy = this._getSeabedY(ax) + 2;

      // Volcanic porous air stone
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 4 * s, 14 * s, 7 * s, 0, Math.PI, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Rising oxygen column bubbles
      for (let i = 0; i < this._aeratorBubbles.length; i++) {
        const ab = this._aeratorBubbles[i];
        const bx = (ax + ab.dx + Math.sin(t * 4.5 + ab.phase) * 0.004) * w;
        const by = ab.ny * h;
        const br = ab.r * s;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.68)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
    }

    _renderBubbleHoop(ctx, w, h, t) {
      const s = this.viewScale;
      const hx = 0.50 * w;
      const hy = 0.40 * h + Math.sin(t * 1.8) * 5 * s;
      const rad = 42 * s;
      const flash = this._hoopFlashTimer > 0 ? clamp(this._hoopFlashTimer / 0.85, 0, 1) : 0;

      this._drawGlow(flash > 0 ? '#fde047' : '#38bdf8', hx, hy, rad * (1.35 + flash * 0.4), 0.28 + flash * 0.45);
      ctx.save();
      ctx.strokeStyle = flash > 0 ? '#fef08a' : 'rgba(125, 211, 252, 0.72)';
      ctx.lineWidth = (2.5 + flash * 2) * s;
      ctx.beginPath();
      ctx.ellipse(hx, hy, rad * 0.48, rad, 0, 0, TWO_PI);
      ctx.stroke();

      // Orbiting ring micro-bubbles
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      for (let i = 0; i < 10; i++) {
        const a = t * 1.8 + (i / 10) * TWO_PI;
        const bx = hx + Math.cos(a) * rad * 0.48;
        const by = hy + Math.sin(a) * rad;
        ctx.beginPath();
        ctx.arc(bx, by, (2.2 + flash * 1.2) * s, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    _renderGlassAlgae(ctx, spots, w, h, t) {
      const s = this.viewScale;
      ctx.save();
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        if (!sp) continue;
        const x = sp.nx * w;
        const y = sp.ny * h;
        const r = (sp.r || 28) * s;
        ctx.globalAlpha = 0.26 + 0.04 * Math.sin(t * 1.2 + i);
        ctx.fillStyle = '#365314';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TWO_PI);
        ctx.arc(x + r * 0.45, y - r * 0.2, r * 0.68, 0, TWO_PI);
        ctx.arc(x - r * 0.42, y + r * 0.25, r * 0.62, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#65a30d';
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.arc(x - r * 0.15, y - r * 0.1, r * 0.52, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    _renderLaserPointers(ctx, players, w, h, t) {
      const dots = [];
      if (this._localLaser.active) {
        dots.push({ nx: this._localLaser.nx, ny: this._localLaser.ny });
      }
      if (players) {
        const pVals = Object.values(players);
        for (let i = 0; i < pVals.length; i++) {
          const p = pVals[i];
          if (p && p.online && p.cursor && p.cursor.active && p.cursor.laserActive) {
            dots.push({ nx: p.cursor.nx, ny: p.cursor.ny });
          }
        }
      }
      if (dots.length === 0) return;

      const s = this.viewScale;
      for (let i = 0; i < dots.length; i++) {
        const x = dots[i].nx * w;
        const y = dots[i].ny * h;
        const pulse = 5.5 + Math.sin(t * 14) * 1.5;
        this._drawGlow('#f43f5e', x, y, 28 * s, 0.78);

        ctx.save();
        ctx.fillStyle = '#ffe4e6';
        ctx.beginPath();
        ctx.arc(x, y, pulse * s, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, (pulse + 4) * s, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
    }

    _renderSynergyZones(ctx, w, h, t) {
      const s = this.viewScale;
      for (let i = 0; i < this.synergyZones.length; i++) {
        const z = this.synergyZones[i];
        const x = z.nx * w;
        const y = z.ny * h;
        const rad = (54 + Math.sin(t * 4 + i) * 6) * s;
        this._drawGlow('#38bdf8', x, y, rad * 1.4, 0.32);

        ctx.save();
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.58)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(x, y, rad, t * 0.8, t * 0.8 + TWO_PI);
        ctx.stroke();

        ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
        ctx.font = '700 ' + Math.round(11 * s) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✨ Cộng Hưởng x2', x, y - rad - 8 * s);
        ctx.restore();
      }
    }

    _drawStaghornCoral(ctx, cx, cy, s, color, t) {
      const sway = Math.sin(t * 1.2 + 0.4) * 3 * s;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const branches = [
        [0, 0, -8 * s, -28 * s, -22 * s + sway * 0.7, -56 * s, 7 * s],
        [-8 * s, -28 * s, -2 * s, -44 * s, -5 * s + sway, -68 * s, 5.5 * s],
        [0, 0, 10 * s, -24 * s, 26 * s + sway * 0.8, -50 * s, 6.5 * s],
        [10 * s, -24 * s, 6 * s, -42 * s, 14 * s + sway, -64 * s, 5 * s],
        [0, 0, 0, -18 * s, 3 * s + sway * 0.5, -42 * s, 6 * s]
      ];

      for (let i = 0; i < branches.length; i++) {
        const b = branches[i];
        ctx.strokeStyle = mixHex(color, '#083344', 0.35);
        ctx.lineWidth = b[6] + 2;
        ctx.beginPath();
        ctx.moveTo(cx + b[0], cy + b[1]);
        ctx.quadraticCurveTo(cx + b[2], cy + b[3], cx + b[4], cy + b[5]);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.lineWidth = b[6] * 0.65;
        ctx.beginPath();
        ctx.moveTo(cx + b[0], cy + b[1]);
        ctx.quadraticCurveTo(cx + b[2], cy + b[3], cx + b[4], cy + b[5]);
        ctx.stroke();

        // Bioluminescent tip bud
        ctx.fillStyle = '#ecfeff';
        ctx.beginPath();
        ctx.arc(cx + b[4], cy + b[5], 2.5 * s, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawMoonAnemone(ctx, cx, cy, s, color, t) {
      ctx.save();
      // Cushion base
      ctx.fillStyle = mixHex(color, '#1e1b4b', 0.55);
      ctx.beginPath();
      ctx.ellipse(cx, cy - 4 * s, 22 * s, 10 * s, 0, Math.PI, TWO_PI);
      ctx.fill();

      // Waving tentacles
      const count = 13;
      ctx.lineCap = 'round';
      for (let i = 0; i < count; i++) {
        const frac = (i / (count - 1)) - 0.5;
        const bx = cx + frac * 34 * s;
        const by = cy - 7 * s;
        const hLen = (28 + (1 - Math.abs(frac) * 1.4) * 20) * s;
        const wave = Math.sin(t * 2.1 + i * 0.7) * 7 * s;
        const tx = bx + frac * 22 * s + wave;
        const ty = by - hLen;

        ctx.strokeStyle = rgbaStr(color, 0.78);
        ctx.lineWidth = 3.2 * s;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + wave * 0.4, by - hLen * 0.55, tx, ty);
        ctx.stroke();

        ctx.fillStyle = '#f5d0fe';
        ctx.beginPath();
        ctx.arc(tx, ty, 2.6 * s, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawSunsetFan(ctx, cx, cy, s, color, t) {
      const sway = Math.sin(t * 1.35 + 1.2) * 5 * s;
      ctx.save();
      ctx.lineCap = 'round';

      // Translucent coral fan glow web
      ctx.fillStyle = rgbaStr(color, 0.18);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.bezierCurveTo(cx - 34 * s, cy - 22 * s, cx - 38 * s + sway, cy - 66 * s, cx + sway, cy - 72 * s);
      ctx.bezierCurveTo(cx + 38 * s + sway, cy - 66 * s, cx + 34 * s, cy - 22 * s, cx, cy);
      ctx.fill();

      // Delicate branching ribs
      const ribs = 7;
      for (let i = 0; i < ribs; i++) {
        const ang = -Math.PI * 0.5 + ((i / (ribs - 1)) - 0.5) * 1.35;
        const len = (48 + (1 - Math.abs(i - 3) * 0.2) * 18) * s;
        const tx = cx + Math.cos(ang) * len + sway;
        const ty = cy + Math.sin(ang) * len;

        ctx.strokeStyle = rgbaStr(color, 0.85);
        ctx.lineWidth = 2.1 * s;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 2 * s);
        ctx.quadraticCurveTo(cx + Math.cos(ang) * len * 0.5, cy + Math.sin(ang) * len * 0.5, tx, ty);
        ctx.stroke();

        // Cross veinlets
        if (i < ribs - 1) {
          const ang2 = -Math.PI * 0.5 + (((i + 1) / (ribs - 1)) - 0.5) * 1.35;
          ctx.strokeStyle = rgbaStr('#fde68a', 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * len * 0.6 + sway * 0.5, cy + Math.sin(ang) * len * 0.6);
          ctx.lineTo(cx + Math.cos(ang2) * len * 0.6 + sway * 0.5, cy + Math.sin(ang2) * len * 0.6);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawPearlClam(ctx, cx, cy, s, color, t) {
      const openAmt = 0.55 + 0.25 * Math.sin(t * 1.1);
      ctx.save();
      ctx.translate(cx, cy - 4 * s);

      // Lower fluted shell
      ctx.fillStyle = mixHex(color, '#31102f', 0.45);
      ctx.beginPath();
      ctx.ellipse(0, 0, 24 * s, 9 * s, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgbaStr(color, 0.65);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner luminous giant pearl
      this._drawGlow('#fbcfe8', 0, -6 * s, 20 * s, 0.75);
      const pGrad = ctx.createRadialGradient(-2.5 * s, -8.5 * s, 1 * s, 0, -6 * s, 8 * s);
      pGrad.addColorStop(0, '#ffffff');
      pGrad.addColorStop(0.45, '#fce7f3');
      pGrad.addColorStop(0.85, '#93c5fd');
      pGrad.addColorStop(1, '#c084fc');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(0, -6 * s, 7.5 * s, 0, TWO_PI);
      ctx.fill();

      // Upper hinged shell
      ctx.save();
      ctx.translate(0, 0);
      ctx.rotate(-openAmt * 0.65);
      ctx.fillStyle = mixHex(color, '#4a1d48', 0.35);
      ctx.beginPath();
      ctx.ellipse(0, -4 * s, 23 * s, 9.5 * s, 0, Math.PI, TWO_PI);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgbaStr('#fbcfe8', 0.55);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _drawStarlightKelp(ctx, cx, cy, s, color, t) {
      ctx.save();
      for (let b = 0; b < 3; b++) {
        const bx = cx + (b - 1) * 11 * s;
        const len = (58 + (b === 1 ? 18 : 0)) * s;
        const sway = Math.sin(t * 1.5 + b * 1.1) * 11 * s;
        const tipX = bx + sway;
        const tipY = cy - len;

        ctx.strokeStyle = rgbaStr(color, 0.8);
        ctx.lineWidth = 3 * s;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, cy);
        ctx.bezierCurveTo(bx - sway * 0.4, cy - len * 0.35, bx + sway * 0.8, cy - len * 0.7, tipX, tipY);
        ctx.stroke();

        // Glowing starlight air-bladders along stem
        for (let k = 1; k <= 3; k++) {
          const f = k / 3.3;
          const kx = lerp(bx, tipX, f) + Math.sin(f * 3 + b) * 4 * s;
          const ky = lerp(cy, tipY, f);
          const pulse = 0.7 + 0.3 * Math.sin(t * 2.5 + k + b);
          ctx.fillStyle = rgbaStr('#a7f3d0', 0.85 * pulse);
          ctx.beginPath();
          ctx.arc(kx, ky, (2.6 + (k === 3 ? 1 : 0)) * s, 0, TWO_PI);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _renderMicroBubbles(ctx, w, h) {
      if (this.microBubbles.length === 0) return;
      for (let i = 0; i < this.microBubbles.length; i++) {
        const mb = this.microBubbles[i];
        const alpha = 1 - mb.age / mb.maxAge;
        const x = mb.nx * w;
        const y = mb.ny * h;
        const r = mb.r * this.viewScale;
        ctx.globalAlpha = clamp(alpha * 0.85, 0, 1);
        ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.7)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    _renderFoods(ctx, foods, w, h, t) {
      const foodMap = Aquarium.FOODS || {};
      const keys = Object.keys(foods);
      for (let i = 0; i < keys.length; i++) {
        const pellet = foods[keys[i]];
        if (!pellet || pellet.eaten) continue;

        const cfg = foodMap[pellet.foodId] || foodMap.basic || { color: '#fbbf24' };
        const x = pellet.nx * w + Math.sin(t * 2.8 + i) * 1.5;
        const y = pellet.ny * h;
        const s = this.viewScale;

        this._drawGlow(cfg.color || '#fbbf24', x, y, (pellet.foodId === 'golden_nectar' ? 20 : 13) * s, pellet.foodId === 'golden_nectar' ? 0.68 : 0.52);

        if (pellet.foodId === 'bloodworm') {
          ctx.strokeStyle = cfg.color || '#fb7185';
          ctx.lineWidth = 2.8 * s;
          ctx.lineCap = 'round';
          ctx.beginPath();
          const wriggle = Math.sin(t * 9 + i) * 3 * s;
          ctx.moveTo(x - 5 * s, y - 1.5 * s);
          ctx.quadraticCurveTo(x, y + wriggle, x + 5 * s, y + 1.5 * s);
          ctx.stroke();
        } else if (pellet.foodId === 'brine_shrimp') {
          // Tiny lively darting orange-pink shrimp
          const flip = Math.sin(t * 10 + i) >= 0 ? 1 : -1;
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(flip, 1);
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2.4 * s;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-4.5 * s, 1 * s);
          ctx.quadraticCurveTo(0, -3.5 * s, 4.5 * s, 0.5 * s);
          ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(3.5 * s, -0.5 * s, 1.1 * s, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        } else if (pellet.foodId === 'floating_flakes') {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(Math.sin(t * 2 + i) * 0.35);
          ctx.fillStyle = cfg.color || '#fb923c';
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.2 * s, 2.2 * s, 0, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.ellipse(-1 * s, -0.5 * s, 2 * s, 0.8 * s, 0, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        } else if (pellet.foodId === 'sinking_wafer') {
          ctx.fillStyle = cfg.color || '#10b981';
          ctx.beginPath();
          ctx.ellipse(x, y, 5.5 * s, 2.8 * s, 0, 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = '#a7f3d0';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        } else if (pellet.foodId === 'golden_nectar') {
          const pulse = 4.6 + Math.sin(t * 5 + i) * 0.9;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(x, y, pulse * s, 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x, y, (pulse + 4) * s, 0, TWO_PI);
          ctx.stroke();
        } else if (pellet.foodId === 'royal_algae') {
          ctx.fillStyle = cfg.color || '#2dd4bf';
          ctx.beginPath();
          ctx.arc(x, y, 4.5 * s, 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.fillStyle = cfg.color || '#fbbf24';
          ctx.beginPath();
          ctx.arc(x, y, 3.8 * s, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.beginPath();
          ctx.arc(x - 1.1 * s, y - 1.1 * s, 1.2 * s, 0, TWO_PI);
          ctx.fill();
        }
      }
    }

    _renderDrops(ctx, drops, w, h, t) {
      const keys = Object.keys(drops);
      const s = this.viewScale;
      for (let i = 0; i < keys.length; i++) {
        const drop = drops[keys[i]];
        if (!drop || drop.collectedBy) continue;

        const x = drop.nx * w;
        const bob = Math.sin(t * 2.8 + i * 1.3) * 3.5 * s;
        const y = drop.ny * h + bob;

        if (drop.kind === 'pearl') {
          this._drawGlow('#e879f9', x, y, 24 * s, 0.62);

          const r = 9.5 * s;
          const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 1, x, y, r);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, '#fdf2f8');
          grad.addColorStop(0.72, '#bae6fd');
          grad.addColorStop(1, '#c084fc');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TWO_PI);
          ctx.fill();

          // Iridescent nacre rim
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Crisp specular star glint
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.24, 0, TWO_PI);
          ctx.fill();
        } else {
          // Rotating 3D-style shimmering Gold Coin
          this._drawGlow('#fbbf24', x, y, 22 * s, 0.55);

          const spin = Math.cos(t * 3.4 + i * 0.9);
          const rx = Math.max(2.6 * s, Math.abs(spin) * 10.5 * s);
          const ry = 10.5 * s;

          // Coin rim edge thickness
          ctx.fillStyle = '#b45309';
          ctx.beginPath();
          ctx.ellipse(x + (spin >= 0 ? 1.8 : -1.8), y, rx, ry, 0, 0, TWO_PI);
          ctx.fill();

          // Coin face gradient
          const grad = ctx.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
          grad.addColorStop(0, '#fef08a');
          grad.addColorStop(0.5, '#fbbf24');
          grad.addColorStop(1, '#d97706');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(x, y, rx, ry, 0, 0, TWO_PI);
          ctx.fill();

          ctx.strokeStyle = '#fef9c3';
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Embossed inner diamond glint
          if (rx > 4.5 * s) {
            ctx.fillStyle = 'rgba(255, 251, 235, 0.65)';
            ctx.beginPath();
            ctx.moveTo(x, y - 4.5 * s);
            ctx.lineTo(x + rx * 0.38, y);
            ctx.lineTo(x, y + 4.5 * s);
            ctx.lineTo(x - rx * 0.38, y);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    _renderFishes(ctx, fishes, t) {
      const keys = Object.keys(fishes);
      if (keys.length === 0) return;

      // Sort lightly by y/id for natural depth overlap without per-frame object allocations
      const order = this._fishDrawOrder;
      order.length = 0;
      for (let i = 0; i < keys.length; i++) {
        order.push(keys[i]);
      }
      order.sort(function (a, b) {
        const fa = fishes[a];
        const fb = fishes[b];
        if (!fa || !fb) return 0;
        return (fa.ny || 0) - (fb.ny || 0);
      });

      const speciesMap = Aquarium.SPECIES || {};
      for (let i = 0; i < order.length; i++) {
        const fid = order[i];
        const fish = fishes[fid];
        const rig = this.rigs.get(fid);
        if (!fish || !rig || !rig.initialized) continue;
        const species = speciesMap[fish.speciesId] || speciesMap.betta_halfmoon || {
          id: 'betta_halfmoon',
          palette: { primary: '#ef4444', secondary: '#fb7185', accent: '#fde047', fin: 'rgba(244,63,94,0.72)', glow: '#fb7185' }
        };
        this._drawSingleFish(ctx, fish, rig, species, t);
      }
    }

    _traceBodyContour(ctx, rig) {
      const N = rig.joints;
      const px = this._polyX;
      const py = this._polyY;
      let count = 0;

      // Snout tip slightly ahead of joint 0
      const snoutLen = rig.lastBodyLen * 0.085;
      px[count] = rig.rx[0] + Math.cos(rig.ra[0]) * snoutLen;
      py[count] = rig.ry[0] + Math.sin(rig.ra[0]) * snoutLen;
      count++;

      // Dorsal contour (head -> tail)
      for (let i = 0; i < N; i++) {
        px[count] = rig.dx[i];
        py[count] = rig.dy[i];
        count++;
      }

      // Tail peduncle cap
      px[count] = rig.rx[N - 1] - Math.cos(rig.ra[N - 1]) * (rig.lastBodyLen * 0.025);
      py[count] = rig.ry[N - 1] - Math.sin(rig.ra[N - 1]) * (rig.lastBodyLen * 0.025);
      count++;

      // Ventral contour (tail -> head)
      for (let i = N - 1; i >= 0; i--) {
        px[count] = rig.vx[i];
        py[count] = rig.vy[i];
        count++;
      }

      // Trace smooth closed Catmull-Rom -> Cubic Bezier loop
      ctx.beginPath();
      ctx.moveTo(px[0], py[0]);
      for (let i = 0; i < count; i++) {
        const p0 = (i - 1 + count) % count;
        const p1 = i;
        const p2 = (i + 1) % count;
        const p3 = (i + 2) % count;

        const cp1x = px[p1] + (px[p2] - px[p0]) / 6;
        const cp1y = py[p1] + (py[p2] - py[p0]) / 6;
        const cp2x = px[p2] - (px[p3] - px[p1]) / 6;
        const cp2y = py[p2] - (py[p3] - py[p1]) / 6;

        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, px[p2], py[p2]);
      }
      ctx.closePath();
    }

    _drawFlowingFin(ctx, baseX, baseY, tipX, tipY, ctrl1X, ctrl1Y, ctrl2X, ctrl2Y, endX, endY, fillStyle, rayCount, rayColor) {
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(ctrl1X, ctrl1Y, tipX, tipY);
      ctx.quadraticCurveTo(ctrl2X, ctrl2Y, endX, endY);
      ctx.closePath();
      ctx.fill();

      if (rayCount > 0) {
        ctx.strokeStyle = rayColor;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (let r = 1; r <= rayCount; r++) {
          const f = r / (rayCount + 1);
          const bx = lerp(baseX, endX, f * 0.65);
          const by = lerp(baseY, endY, f * 0.65);
          const tx = lerp(tipX, endX, f * 0.72);
          const ty = lerp(tipY, endY, f * 0.72);
          const mx = lerp(bx, tx, 0.5) + (ctrl1X - baseX) * 0.25;
          const my = lerp(by, ty, 0.5) + (ctrl1Y - baseY) * 0.25;
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(mx, my, tx, ty);
        }
        ctx.stroke();
      }
    }

    _drawSingleFish(ctx, fish, rig, species, t) {
      const sid = getRenderTemplateId(fish);
      const anatomy = SPECIES_ANATOMY[sid] || SPECIES_ANATOMY.betta_halfmoon;
      const pal = getFishPalette(fish, species);
      const vibrancy = clamp(fish.vibrancy !== undefined ? fish.vibrancy : 0.7, 0, 1);
      const bodyLen = rig.lastBodyLen;
      const N = rig.joints;

      // Joyful heart aura when recently petted/wiggled
      if (rig.wiggleTimer > 0) {
        const auraAlpha = Math.min(0.45, rig.wiggleTimer * 0.4);
        this._drawGlow('#f472b6', rig.rx[1], rig.ry[1], bodyLen * 0.85, auraAlpha);
      }

      // Bioluminescent glow (stronger at night and for mythic / AI / hybrid / galaxy fish)
      const isSpecialGlow = Boolean(fish.customSpec || sid === 'betta_galaxy' || sid === 'arowana_gold' || sid === 'leafy_seadragon' || sid === 'moonlight_manta');
      if (vibrancy > 0.50 || isSpecialGlow || this._nightFactor > 0.25) {
        const gBase = (isSpecialGlow ? 0.26 : 0.14) + vibrancy * 0.16 + this._nightFactor * 0.22;
        this._drawGlow(pal.glow || pal.accent, rig.rx[Math.floor(N * 0.45)], rig.ry[Math.floor(N * 0.45)], bodyLen * (0.65 + this._nightFactor * 0.18), Math.min(0.72, gBase));
      }

      // Moonlight Manta sweeping flapping wing membranes (drawn behind body)
      if (sid === 'moonlight_manta') {
        this._drawMantaWings(ctx, rig, pal, bodyLen, vibrancy, t);
      }

      const tailX = rig.rx[N - 1];
      const tailY = rig.ry[N - 1];
      const tailDir = wrapAngle(rig.ra[N - 1] + Math.PI); // points backward from tail
      const waveTail = Math.sin(rig.swimPhase - (N - 1) * 0.72 - 0.6);

      // 1. CAUDAL (TAIL) FIN & POSTERIOR VEIL FINS (drawn behind body peduncle)
      this._drawCaudalFin(ctx, sid, rig, anatomy, pal, bodyLen, tailX, tailY, tailDir, waveTail, vibrancy, t, fish.customSpec);

      // 2. DORSAL & ANAL FINS (species-specific)
      this._drawDorsalAndAnalFins(ctx, sid, rig, pal, bodyLen, vibrancy, t);

      // 3. BODY SILHOUETTE + MULTI-STOP GRADIENT + SPECIES MARKINGS + SCALES
      this._traceBodyContour(ctx, rig);

      // Dorsal-to-ventral + head-to-tail body shading
      const midIdx = Math.floor(N * 0.4);
      const bodyGrad = ctx.createLinearGradient(
        rig.dx[midIdx], rig.dy[midIdx],
        rig.vx[midIdx], rig.vy[midIdx]
      );
      bodyGrad.addColorStop(0, mixHex(pal.primary, '#0f172a', 0.15));
      bodyGrad.addColorStop(0.45, pal.primary);
      bodyGrad.addColorStop(0.82, mixHex(pal.secondary, pal.primary, 0.45));
      bodyGrad.addColorStop(1, mixHex(pal.secondary, '#ffffff', 0.25));
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Crisp delicate body outline while contour path is active (avoids expensive ctx.clip())
      ctx.strokeStyle = rgbaStr(pal.secondary, 0.45);
      ctx.lineWidth = 1.05;
      ctx.stroke();

      this._drawBodyMarkingsAndScales(ctx, sid, fish, rig, pal, bodyLen, vibrancy, t);

      // Smooth top-edge caustic/specular rim highlight inset just inside dorsal curve
      ctx.strokeStyle = rgbaStr('#ffffff', 0.22 + vibrancy * 0.18);
      ctx.lineWidth = Math.max(1.2, bodyLen * 0.026);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lerp(rig.dx[0], rig.rx[0], 0.22), lerp(rig.dy[0], rig.ry[0], 0.22));
      for (let i = 1; i < N - 1; i++) {
        ctx.lineTo(lerp(rig.dx[i], rig.rx[i], 0.18), lerp(rig.dy[i], rig.ry[i], 0.18));
      }
      ctx.stroke();

      // 4. SPECIES HEAD DETAILS (Ranchu Wen, Koi/Arowana Barbels, Arowana Jaw)
      this._drawHeadFeatures(ctx, sid, rig, pal, bodyLen);

      // 5. FOREGROUND PECTORAL & VENTRAL FINS
      this._drawPectoralAndVentralFins(ctx, sid, rig, pal, bodyLen);

      // 6. EXPRESSIVE GLOSSY EYE
      this._drawFishEye(ctx, rig, anatomy, pal, bodyLen);

      // 7. OPTIONAL ACCESSORY (crown, halo, bowtie)
      if (fish.accessory && fish.accessory !== 'none') {
        this._drawFishAccessory(ctx, fish.accessory, rig, bodyLen, t);
      }

      // 8. NATURAL LIVING BEHAVIOR CUES (sleeping zZz, hungry bubble, greeting note)
      if (fish.behavior === 'sleeping') {
        const floatY = ((t * 14) % 14);
        ctx.save();
        ctx.globalAlpha = 0.72 * (1 - floatY / 16);
        ctx.fillStyle = '#bae6fd';
        ctx.font = '700 ' + Math.round(10 * this.viewScale) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('zZz', rig.dx[0], rig.dy[0] - 12 * this.viewScale - floatY);
        ctx.restore();
      } else if (fish.behavior === 'greeting') {
        ctx.save();
        ctx.fillStyle = '#fde047';
        ctx.font = '700 ' + Math.round(12 * this.viewScale) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♪', rig.dx[0], rig.dy[0] - 14 * this.viewScale);
        ctx.restore();
      } else if ((fish.hunger != null ? fish.hunger : 80) < 28) {
        const bob = Math.sin(t * 4 + (fish.seed || 0)) * 2;
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = 'rgba(6, 20, 38, 0.72)';
        ctx.beginPath();
        ctx.arc(rig.dx[0], rig.dy[0] - 16 * this.viewScale + bob, 8.5 * this.viewScale, 0, TWO_PI);
        ctx.fill();
        ctx.font = Math.round(10 * this.viewScale) + 'px "Segoe UI Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🍤', rig.dx[0], rig.dy[0] - 15.5 * this.viewScale + bob);
        ctx.restore();
      }
    }

    _drawMantaWings(ctx, rig, pal, bodyLen, vibrancy, t) {
      const flap = Math.sin(rig.swimPhase * 0.7) * bodyLen * 0.22;
      const wingSpan = bodyLen * 0.92;
      const backDir = rig.ra[1] + Math.PI;
      const tipTopX = rig.rx[2] + rig.dnx[2] * (wingSpan + flap) + Math.cos(backDir) * bodyLen * 0.25;
      const tipTopY = rig.ry[2] + rig.dny[2] * (wingSpan + flap) + Math.sin(backDir) * bodyLen * 0.25;
      const tipBotX = rig.rx[2] - rig.dnx[2] * (wingSpan - flap) + Math.cos(backDir) * bodyLen * 0.25;
      const tipBotY = rig.ry[2] - rig.dny[2] * (wingSpan - flap) + Math.sin(backDir) * bodyLen * 0.25;

      const wingGrad = ctx.createLinearGradient(tipTopX, tipTopY, tipBotX, tipBotY);
      wingGrad.addColorStop(0, pal.fin);
      wingGrad.addColorStop(0.5, pal.primary);
      wingGrad.addColorStop(1, pal.fin);
      ctx.fillStyle = wingGrad;

      ctx.beginPath();
      ctx.moveTo(rig.dx[0], rig.dy[0]);
      ctx.quadraticCurveTo(rig.dx[1] + rig.dnx[1] * wingSpan * 0.65, rig.dy[1] + rig.dny[1] * wingSpan * 0.65, tipTopX, tipTopY);
      ctx.quadraticCurveTo(rig.dx[3] + rig.dnx[3] * wingSpan * 0.35, rig.dy[3] + rig.dny[3] * wingSpan * 0.35, rig.dx[4], rig.dy[4]);
      ctx.lineTo(rig.vx[4], rig.vy[4]);
      ctx.quadraticCurveTo(rig.vx[3] - rig.dnx[3] * wingSpan * 0.35, rig.vy[3] - rig.dny[3] * wingSpan * 0.35, tipBotX, tipBotY);
      ctx.quadraticCurveTo(rig.vx[1] - rig.dnx[1] * wingSpan * 0.65, rig.vy[1] - rig.dny[1] * wingSpan * 0.65, rig.vx[0], rig.vy[0]);
      ctx.closePath();
      ctx.fill();

      // Luminous wing rim & constellation speckles
      ctx.strokeStyle = rgbaStr(pal.accent || '#e0f2fe', 0.45 + vibrancy * 0.35);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    _drawFishAccessory(ctx, accessory, rig, bodyLen, t) {
      const headX = rig.dx[0];
      const headY = rig.dy[0];
      const upX = rig.dnx[0];
      const upY = rig.dny[0];
      ctx.save();
      if (accessory === 'crown') {
        const cx = headX + upX * bodyLen * 0.12;
        const cy = headY + upY * bodyLen * 0.12;
        ctx.translate(cx, cy);
        ctx.rotate(rig.ra[0] + (rig.facing < 0 ? Math.PI : 0));
        const sz = Math.max(6, bodyLen * 0.12);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-sz, sz * 0.45);
        ctx.lineTo(-sz * 0.85, -sz * 0.55);
        ctx.lineTo(-sz * 0.3, 0);
        ctx.lineTo(0, -sz * 0.8);
        ctx.lineTo(sz * 0.3, 0);
        ctx.lineTo(sz * 0.85, -sz * 0.55);
        ctx.lineTo(sz, sz * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (accessory === 'halo') {
        const hx = headX + upX * bodyLen * 0.22;
        const hy = headY + upY * bodyLen * 0.22 + Math.sin(t * 4) * 1.5;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(hx, hy, Math.max(6, bodyLen * 0.13), Math.max(2.5, bodyLen * 0.045), rig.ra[0], 0, TWO_PI);
        ctx.stroke();
      } else if (accessory === 'bowtie') {
        const bx = rig.vx[1] - rig.dnx[1] * bodyLen * 0.04;
        const by = rig.vy[1] - rig.dny[1] * bodyLen * 0.04;
        const sz = Math.max(4, bodyLen * 0.08);
        ctx.translate(bx, by);
        ctx.rotate(rig.ra[1]);
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-sz, -sz * 0.6);
        ctx.lineTo(-sz, sz * 0.6);
        ctx.closePath();
        ctx.moveTo(0, 0);
        ctx.lineTo(sz, -sz * 0.6);
        ctx.lineTo(sz, sz * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawCaudalFin(ctx, sid, rig, anatomy, pal, bodyLen, tx, ty, tailDir, waveTail, vibrancy, t, customSpec) {
      const N = rig.joints;
      const tailLen = bodyLen * ((customSpec && customSpec.tailSize) ? customSpec.tailSize : anatomy.tailSize);
      const dnx = rig.dnx[N - 1];
      const dny = rig.dny[N - 1];
      const flutter = waveTail * 0.22;

      if (sid === 'moonlight_manta') {
        // Long graceful whip tail
        ctx.strokeStyle = pal.accent || '#e0f2fe';
        ctx.lineWidth = Math.max(1.6, bodyLen * 0.03);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(
          tx + Math.cos(tailDir + flutter) * tailLen * 0.55,
          ty + Math.sin(tailDir + flutter) * tailLen * 0.55,
          tx + Math.cos(tailDir - flutter * 0.6) * tailLen,
          ty + Math.sin(tailDir - flutter * 0.6) * tailLen
        );
        ctx.stroke();
        return;
      }

      if (sid === 'leafy_seadragon') {
        // Leafy sea-frond ribbon tail
        const frondAngles = [-0.45, 0, 0.45];
        for (let f = 0; f < frondAngles.length; f++) {
          const a = tailDir + frondAngles[f] + flutter * 0.9;
          const r = tailLen * (f === 1 ? 1.05 : 0.78);
          const lx = tx + Math.cos(a) * r;
          const ly = ty + Math.sin(a) * r;
          this._drawFlowingFin(
            ctx, tx, ty, lx, ly,
            tx + Math.cos(a - 0.3) * r * 0.5, ty + Math.sin(a - 0.3) * r * 0.5,
            tx + Math.cos(a + 0.3) * r * 0.5, ty + Math.sin(a + 0.3) * r * 0.5,
            tx, ty, pal.fin, 2, rgbaStr(pal.accent, 0.45)
          );
        }
        return;
      }

      if (sid === 'betta_halfmoon' || sid === 'betta_galaxy') {
        // Sweeping pleated 180-degree Halfmoon Caudal Veil
        const pleats = 8;
        const spread = 1.42; // ~162 deg fan
        const grad = ctx.createRadialGradient(tx, ty, bodyLen * 0.05, tx, ty, tailLen);
        grad.addColorStop(0, mixHex(pal.primary, pal.accent, 0.2));
        grad.addColorStop(0.55, pal.fin);
        grad.addColorStop(0.88, rgbaStr(pal.accent, 0.48 + vibrancy * 0.22));
        grad.addColorStop(1, rgbaStr(pal.fin, 0.16));

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        for (let p = 0; p <= pleats; p++) {
          const frac = p / pleats - 0.5;
          const a = tailDir + frac * spread * 2 + flutter * (0.4 + Math.abs(frac));
          const r = tailLen * (0.92 + 0.08 * Math.sin(p * Math.PI * 0.5 + t * 2.5));
          const px = tx + Math.cos(a) * r;
          const py = ty + Math.sin(a) * r;
          if (p === 0) {
            ctx.lineTo(px, py);
          } else {
            const prevFrac = (p - 0.5) / pleats - 0.5;
            const midA = tailDir + prevFrac * spread * 2 + flutter * 0.6;
            const midR = tailLen * 1.06;
            ctx.quadraticCurveTo(tx + Math.cos(midA) * midR, ty + Math.sin(midA) * midR, px, py);
          }
        }
        ctx.closePath();
        ctx.fill();

        // Delicate radiating fin rays
        ctx.strokeStyle = rgbaStr('#ffffff', 0.20 + vibrancy * 0.14);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let r = 0; r <= 12; r++) {
          const frac = r / 12 - 0.5;
          const a = tailDir + frac * spread * 1.85 + flutter * 0.7;
          const len = tailLen * 0.94;
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(
            tx + Math.cos(a - flutter * 0.35) * len * 0.52,
            ty + Math.sin(a - flutter * 0.35) * len * 0.52,
            tx + Math.cos(a) * len,
            ty + Math.sin(a) * len
          );
        }
        ctx.stroke();

        // Galaxy starlight speckles on caudal veil (batched single path)
        if (sid === 'betta_galaxy') {
          ctx.fillStyle = rgbaStr('#ffffff', 0.65 + vibrancy * 0.3);
          ctx.beginPath();
          for (let s = 0; s < 10; s++) {
            const frac = (s / 9 - 0.5) * 2.0;
            const a = tailDir + frac + flutter * 0.6;
            const dist = tailLen * (0.35 + ((s * 37) % 10) * 0.055);
            const sx = tx + Math.cos(a) * dist;
            const sy = ty + Math.sin(a) * dist;
            ctx.moveTo(sx + 1.3, sy);
            ctx.arc(sx, sy, 1.3, 0, TWO_PI);
          }
          ctx.fill();
        }
      } else if (sid === 'ranchu_goldfish') {
        // Delicate split double-lobed flowing veil tail
        for (let lobe = -1; lobe <= 1; lobe += 2) {
          const baseAng = tailDir + lobe * 0.32 + flutter * 0.85;
          const lobeGrad = ctx.createRadialGradient(tx, ty, 2, tx, ty, tailLen);
          lobeGrad.addColorStop(0, pal.fin);
          lobeGrad.addColorStop(0.7, rgbaStr(pal.secondary, 0.52));
          lobeGrad.addColorStop(1, rgbaStr('#ffffff', 0.14));

          const tip1X = tx + Math.cos(baseAng - 0.36) * tailLen;
          const tip1Y = ty + Math.sin(baseAng - 0.36) * tailLen;
          const tip2X = tx + Math.cos(baseAng + 0.36) * tailLen * 0.92;
          const tip2Y = ty + Math.sin(baseAng + 0.36) * tailLen * 0.92;
          const midX = tx + Math.cos(baseAng) * tailLen * 1.12;
          const midY = ty + Math.sin(baseAng) * tailLen * 1.12;

          ctx.fillStyle = lobeGrad;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(tx + Math.cos(baseAng - 0.45) * tailLen * 0.55, ty + Math.sin(baseAng - 0.45) * tailLen * 0.55, tip1X, tip1Y);
          ctx.quadraticCurveTo(midX, midY, tip2X, tip2Y);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = rgbaStr('#ffffff', 0.22);
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          for (let r = -1; r <= 1; r++) {
            const ra = baseAng + r * 0.16;
            ctx.moveTo(tx, ty);
            ctx.lineTo(tx + Math.cos(ra) * tailLen * 0.92, ty + Math.sin(ra) * tailLen * 0.92);
          }
          ctx.stroke();
        }
      } else if (sid === 'koi_kohaku' || sid === 'koi_tancho' || sid === 'angelfish_altum') {
        // Gracefully forked caudal tail
        const forkAngle = sid === 'angelfish_altum' ? 0.62 : 0.54;
        const grad = ctx.createLinearGradient(tx, ty, tx + Math.cos(tailDir) * tailLen, ty + Math.sin(tailDir) * tailLen);
        grad.addColorStop(0, pal.fin);
        grad.addColorStop(0.65, rgbaStr(pal.accent, 0.45));
        grad.addColorStop(1, rgbaStr(pal.fin, 0.12));

        const topX = tx + Math.cos(tailDir - forkAngle + flutter) * tailLen;
        const topY = ty + Math.sin(tailDir - forkAngle + flutter) * tailLen;
        const botX = tx + Math.cos(tailDir + forkAngle + flutter) * tailLen;
        const botY = ty + Math.sin(tailDir + forkAngle + flutter) * tailLen;
        const notchX = tx + Math.cos(tailDir + flutter * 0.6) * tailLen * 0.48;
        const notchY = ty + Math.sin(tailDir + flutter * 0.6) * tailLen * 0.48;

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tx + dnx * bodyLen * 0.04, ty + dny * bodyLen * 0.04);
        ctx.quadraticCurveTo(tx + Math.cos(tailDir - forkAngle * 0.6) * tailLen * 0.6, ty + Math.sin(tailDir - forkAngle * 0.6) * tailLen * 0.6, topX, topY);
        ctx.quadraticCurveTo(notchX, notchY, botX, botY);
        ctx.quadraticCurveTo(tx + Math.cos(tailDir + forkAngle * 0.6) * tailLen * 0.6, ty + Math.sin(tailDir + forkAngle * 0.6) * tailLen * 0.6, tx - dnx * bodyLen * 0.04, ty - dny * bodyLen * 0.04);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = rgbaStr('#ffffff', 0.24);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let r = -2; r <= 2; r++) {
          const ra = tailDir + r * (forkAngle * 0.36) + flutter * 0.85;
          const rLen = tailLen * (r === 0 ? 0.48 : 0.88);
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + Math.cos(ra) * rLen, ty + Math.sin(ra) * rLen);
        }
        ctx.stroke();
      } else {
        // Arowana: majestic rounded paddle-fan caudal tail
        const grad = ctx.createRadialGradient(tx, ty, 2, tx, ty, tailLen);
        grad.addColorStop(0, pal.primary);
        grad.addColorStop(0.55, pal.fin);
        grad.addColorStop(1, rgbaStr(pal.accent, 0.32));

        const spread = 0.64;
        const p1x = tx + Math.cos(tailDir - spread + flutter) * tailLen * 0.92;
        const p1y = ty + Math.sin(tailDir - spread + flutter) * tailLen * 0.92;
        const p2x = tx + Math.cos(tailDir + spread + flutter) * tailLen * 0.92;
        const p2y = ty + Math.sin(tailDir + spread + flutter) * tailLen * 0.92;
        const apexX = tx + Math.cos(tailDir + flutter * 1.1) * tailLen * 1.18;
        const apexY = ty + Math.sin(tailDir + flutter * 1.1) * tailLen * 1.18;

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + Math.cos(tailDir - spread * 0.5) * tailLen * 0.5, ty + Math.sin(tailDir - spread * 0.5) * tailLen * 0.5, p1x, p1y);
        ctx.quadraticCurveTo(apexX, apexY, p2x, p2y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = rgbaStr(pal.accent, 0.35);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let r = -3; r <= 3; r++) {
          const ra = tailDir + r * 0.17 + flutter;
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + Math.cos(ra) * tailLen * 0.96, ty + Math.sin(ra) * tailLen * 0.96);
        }
        ctx.stroke();
      }
    }

    _drawDorsalAndAnalFins(ctx, sid, rig, pal, bodyLen, vibrancy, t) {
      const N = rig.joints;
      const finColor = pal.fin || 'rgba(125,211,252,0.65)';
      const rayColor = rgbaStr('#ffffff', 0.22 + vibrancy * 0.15);

      if (sid === 'moonlight_manta') return;

      if (sid === 'leafy_seadragon') {
        // Organic leafy appendages sprouting along dorsal & ventral spine
        const wave = Math.sin((t || 0) * 3.5 + rig.swimPhase * 0.5) * bodyLen * 0.08;
        for (let i = 1; i < N - 1; i++) {
          const bx = rig.dx[i];
          const by = rig.dy[i];
          const tipX = bx + rig.dnx[i] * bodyLen * (0.24 + (i % 2) * 0.1) + wave;
          const tipY = by + rig.dny[i] * bodyLen * (0.24 + (i % 2) * 0.1);
          this._drawFlowingFin(
            ctx, bx, by, tipX, tipY,
            bx + rig.dnx[i] * bodyLen * 0.18 - Math.cos(rig.ra[i]) * bodyLen * 0.08,
            by + rig.dny[i] * bodyLen * 0.18 - Math.sin(rig.ra[i]) * bodyLen * 0.08,
            bx + rig.dnx[i] * bodyLen * 0.18 + Math.cos(rig.ra[i]) * bodyLen * 0.08,
            by + rig.dny[i] * bodyLen * 0.18 + Math.sin(rig.ra[i]) * bodyLen * 0.08,
            bx, by, finColor, 1, rayColor
          );
        }
        return;
      }

      if (sid === 'lionfish_royal') {
        // Sweeping feathery dorsal & anal plume spines
        const wave = Math.sin((t || 0) * 3.2 + rig.swimPhase * 0.4) * bodyLen * 0.08;
        const spineCount = 6;
        for (let k = 0; k < spineCount; k++) {
          const j = Math.min(N - 2, 1 + Math.floor((k / spineCount) * (N - 2)));
          const len = bodyLen * (0.48 - k * 0.04);
          const ang = rig.ra[j] + (rig.facing >= 0 ? -1.4 : 1.4) + (k - 2) * 0.14;
          const sx = rig.dx[j];
          const sy = rig.dy[j];
          const tx = sx + Math.cos(ang) * len + wave * 0.5;
          const ty = sy + Math.sin(ang) * len;
          ctx.strokeStyle = k % 2 === 0 ? pal.primary : pal.secondary;
          ctx.lineWidth = Math.max(1.8, bodyLen * 0.036);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(lerp(sx, tx, 0.5) - Math.cos(rig.ra[j]) * bodyLen * 0.06, lerp(sy, ty, 0.5), tx, ty);
          ctx.stroke();
        }
        return;
      }

      if (sid === 'discus_turquoise') {
        const dTipX = rig.dx[N - 2] + rig.dnx[N - 2] * bodyLen * 0.28;
        const dTipY = rig.dy[N - 2] + rig.dny[N - 2] * bodyLen * 0.28;
        this._drawFlowingFin(ctx, rig.dx[1], rig.dy[1], dTipX, dTipY, rig.dx[2] + rig.dnx[2] * bodyLen * 0.34, rig.dy[2] + rig.dny[2] * bodyLen * 0.34, dTipX, dTipY, rig.dx[N - 1], rig.dy[N - 1], finColor, 5, rayColor);
        const vTipX = rig.vx[N - 2] - rig.dnx[N - 2] * bodyLen * 0.28;
        const vTipY = rig.vy[N - 2] - rig.dny[N - 2] * bodyLen * 0.28;
        this._drawFlowingFin(ctx, rig.vx[1], rig.vy[1], vTipX, vTipY, rig.vx[2] - rig.dnx[2] * bodyLen * 0.34, rig.vy[2] - rig.dny[2] * bodyLen * 0.34, vTipX, vTipY, rig.vx[N - 1], rig.vy[N - 1], finColor, 5, rayColor);
        return;
      }

      if (sid === 'clownfish_nemo' || sid === 'corydoras_panda' || sid === 'puffer_golden' || sid === 'pleco_cleaner') {
        const bx = rig.dx[1];
        const by = rig.dy[1];
        const tipX = rig.dx[2] + rig.dnx[2] * bodyLen * (sid === 'pleco_cleaner' ? 0.34 : 0.22);
        const tipY = rig.dy[2] + rig.dny[2] * bodyLen * (sid === 'pleco_cleaner' ? 0.34 : 0.22);
        const dFill = sid === 'corydoras_panda' ? '#1e293b' : finColor;
        this._drawFlowingFin(ctx, bx, by, tipX, tipY, rig.dx[2] + rig.dnx[2] * bodyLen * 0.28, rig.dy[2] + rig.dny[2] * bodyLen * 0.28, tipX, tipY, rig.dx[sid === 'pleco_cleaner' ? 4 : 3], rig.dy[sid === 'pleco_cleaner' ? 4 : 3], dFill, 4, rayColor);
        return;
      }

      if (sid === 'ranchu_goldfish') {
        // Authentic Ranchu has NO dorsal fin, only small rounded anal fin
        const idx = N - 2;
        const bx = rig.vx[idx];
        const by = rig.vy[idx];
        const backA = rig.ra[idx] + Math.PI;
        const tipX = bx - rig.dnx[idx] * bodyLen * 0.15 + Math.cos(backA) * bodyLen * 0.14;
        const tipY = by - rig.dny[idx] * bodyLen * 0.15 + Math.sin(backA) * bodyLen * 0.14;
        this._drawFlowingFin(ctx, rig.vx[idx - 1], rig.vy[idx - 1], tipX, tipY, bx - rig.dnx[idx] * bodyLen * 0.18, by - rig.dny[idx] * bodyLen * 0.18, tipX, tipY, rig.vx[N - 1], rig.vy[N - 1], finColor, 3, rayColor);
        return;
      }

      if (sid === 'angelfish_altum') {
        // Tall sweeping dorsal & anal sail extensions with trailing filaments
        const wave = Math.sin(rig.swimPhase - 2.1) * bodyLen * 0.12;
        const backDir = rig.ra[2] + Math.PI;

        // Dorsal sail
        const dStartX = rig.dx[1];
        const dStartY = rig.dy[1];
        const dEndX = rig.dx[N - 1];
        const dEndY = rig.dy[N - 1];
        const dTipX = rig.dx[2] + rig.dnx[2] * bodyLen * 0.85 + Math.cos(backDir) * bodyLen * 0.58 + wave * 0.4;
        const dTipY = rig.dy[2] + rig.dny[2] * bodyLen * 0.85 + Math.sin(backDir) * bodyLen * 0.58;

        const dGrad = ctx.createLinearGradient(dStartX, dStartY, dTipX, dTipY);
        dGrad.addColorStop(0, pal.primary);
        dGrad.addColorStop(0.55, finColor);
        dGrad.addColorStop(1, rgbaStr(pal.accent, 0.25));
        this._drawFlowingFin(
          ctx, dStartX, dStartY, dTipX, dTipY,
          rig.dx[1] + rig.dnx[1] * bodyLen * 0.55, rig.dy[1] + rig.dny[1] * bodyLen * 0.55,
          rig.dx[3] + rig.dnx[3] * bodyLen * 0.32 + Math.cos(backDir) * bodyLen * 0.28, rig.dy[3] + rig.dny[3] * bodyLen * 0.32 + Math.sin(backDir) * bodyLen * 0.28,
          dEndX, dEndY, dGrad, 6, rayColor
        );

        // Anal sail
        const vStartX = rig.vx[1];
        const vStartY = rig.vy[1];
        const vEndX = rig.vx[N - 1];
        const vEndY = rig.vy[N - 1];
        const vTipX = rig.vx[2] - rig.dnx[2] * bodyLen * 0.88 + Math.cos(backDir) * bodyLen * 0.62 - wave * 0.4;
        const vTipY = rig.vy[2] - rig.dny[2] * bodyLen * 0.88 + Math.sin(backDir) * bodyLen * 0.62;

        const vGrad = ctx.createLinearGradient(vStartX, vStartY, vTipX, vTipY);
        vGrad.addColorStop(0, pal.primary);
        vGrad.addColorStop(0.55, finColor);
        vGrad.addColorStop(1, rgbaStr(pal.accent, 0.25));
        this._drawFlowingFin(
          ctx, vStartX, vStartY, vTipX, vTipY,
          rig.vx[1] - rig.dnx[1] * bodyLen * 0.55, rig.vy[1] - rig.dny[1] * bodyLen * 0.55,
          rig.vx[3] - rig.dnx[3] * bodyLen * 0.32 + Math.cos(backDir) * bodyLen * 0.28, rig.vy[3] - rig.dny[3] * bodyLen * 0.32 + Math.sin(backDir) * bodyLen * 0.28,
          vEndX, vEndY, vGrad, 6, rayColor
        );
        return;
      }

      if (sid === 'betta_halfmoon' || sid === 'betta_galaxy') {
        // Flowing ribbon dorsal & sweeping anal veils
        const wave = Math.sin(rig.swimPhase - 2.0) * bodyLen * 0.08;
        const backDir = rig.ra[N - 2] + Math.PI;
        const dTipX = rig.dx[N - 2] + rig.dnx[N - 2] * bodyLen * 0.38 + Math.cos(backDir) * bodyLen * 0.34 + wave;
        const dTipY = rig.dy[N - 2] + rig.dny[N - 2] * bodyLen * 0.38 + Math.sin(backDir) * bodyLen * 0.34;
        this._drawFlowingFin(
          ctx, rig.dx[2], rig.dy[2], dTipX, dTipY,
          rig.dx[2] + rig.dnx[2] * bodyLen * 0.36, rig.dy[2] + rig.dny[2] * bodyLen * 0.36,
          rig.dx[N - 1] + rig.dnx[N - 1] * bodyLen * 0.24, rig.dy[N - 1] + rig.dny[N - 1] * bodyLen * 0.24,
          rig.dx[N - 1], rig.dy[N - 1], finColor, 6, rayColor
        );

        const vTipX = rig.vx[N - 2] - rig.dnx[N - 2] * bodyLen * 0.44 + Math.cos(backDir) * bodyLen * 0.36 - wave;
        const vTipY = rig.vy[N - 2] - rig.dny[N - 2] * bodyLen * 0.44 + Math.sin(backDir) * bodyLen * 0.36;
        this._drawFlowingFin(
          ctx, rig.vx[2], rig.vy[2], vTipX, vTipY,
          rig.vx[2] - rig.dnx[2] * bodyLen * 0.38, rig.vy[2] - rig.dny[2] * bodyLen * 0.38,
          rig.vx[N - 1] - rig.dnx[N - 1] * bodyLen * 0.28, rig.vy[N - 1] - rig.dny[N - 1] * bodyLen * 0.28,
          rig.vx[N - 1], rig.vy[N - 1], finColor, 7, rayColor
        );
        return;
      }

      if (sid === 'arowana_red' || sid === 'arowana_gold') {
        // Posterior sweeping dorsal & anal fins set back near tail
        const sIdx = Math.max(2, N - 4);
        const backDir = rig.ra[N - 2] + Math.PI;
        const dTipX = rig.dx[N - 1] + rig.dnx[N - 1] * bodyLen * 0.16 + Math.cos(backDir) * bodyLen * 0.15;
        const dTipY = rig.dy[N - 1] + rig.dny[N - 1] * bodyLen * 0.16 + Math.sin(backDir) * bodyLen * 0.15;
        this._drawFlowingFin(
          ctx, rig.dx[sIdx], rig.dy[sIdx], dTipX, dTipY,
          rig.dx[N - 2] + rig.dnx[N - 2] * bodyLen * 0.16, rig.dy[N - 2] + rig.dny[N - 2] * bodyLen * 0.16,
          dTipX, dTipY, rig.dx[N - 1], rig.dy[N - 1], finColor, 5, rayColor
        );

        const vTipX = rig.vx[N - 1] - rig.dnx[N - 1] * bodyLen * 0.20 + Math.cos(backDir) * bodyLen * 0.16;
        const vTipY = rig.vy[N - 1] - rig.dny[N - 1] * bodyLen * 0.20 + Math.sin(backDir) * bodyLen * 0.16;
        this._drawFlowingFin(
          ctx, rig.vx[sIdx - 1], rig.vy[sIdx - 1], vTipX, vTipY,
          rig.vx[N - 2] - rig.dnx[N - 2] * bodyLen * 0.20, rig.vy[N - 2] - rig.dny[N - 2] * bodyLen * 0.20,
          vTipX, vTipY, rig.vx[N - 1], rig.vy[N - 1], finColor, 6, rayColor
        );
        return;
      }

      // Koi Kohaku / Koi Tancho: clean graceful dorsal ridge fin
      const dMid = 2;
      const backDir = rig.ra[dMid] + Math.PI;
      const dTipX = rig.dx[dMid + 1] + rig.dnx[dMid + 1] * bodyLen * 0.21 + Math.cos(backDir) * bodyLen * 0.12;
      const dTipY = rig.dy[dMid + 1] + rig.dny[dMid + 1] * bodyLen * 0.21 + Math.sin(backDir) * bodyLen * 0.12;
      this._drawFlowingFin(
        ctx, rig.dx[1], rig.dy[1], dTipX, dTipY,
        rig.dx[dMid] + rig.dnx[dMid] * bodyLen * 0.22, rig.dy[dMid] + rig.dny[dMid] * bodyLen * 0.22,
        rig.dx[N - 2] + rig.dnx[N - 2] * bodyLen * 0.11, rig.dy[N - 2] + rig.dny[N - 2] * bodyLen * 0.11,
        rig.dx[N - 2], rig.dy[N - 2], finColor, 4, rayColor
      );
    }

    _drawBodyMarkingsAndScales(ctx, sid, fish, rig, pal, bodyLen, vibrancy, t) {
      const N = rig.joints;
      const seed = fish.seed || 1;

      if (sid === 'koi_kohaku') {
        // Organic crisp vermilion-crimson patches sized cleanly inside body bounds (no clip needed)
        ctx.fillStyle = pal.secondary || '#ef4444';
        const patchJoints = [1, 2, 4];
        for (let p = 0; p < patchJoints.length; p++) {
          const j = Math.min(N - 2, patchJoints[p]);
          const localHalfH = Math.hypot(rig.dx[j] - rig.vx[j], rig.dy[j] - rig.vy[j]) * 0.5;
          const off = (hash01(seed, p + 10) - 0.5) * bodyLen * 0.05;
          const ry = Math.min(localHalfH * 0.72, bodyLen * (0.10 + hash01(seed, p + 20) * 0.05));
          const rx = ry * 1.38;
          ctx.beginPath();
          ctx.ellipse(
            rig.rx[j] + rig.dnx[j] * (localHalfH * 0.14) + Math.cos(rig.ra[j]) * off,
            rig.ry[j] + rig.dny[j] * (localHalfH * 0.14) + Math.sin(rig.ra[j]) * off,
            rx,
            ry,
            rig.ra[j],
            0,
            TWO_PI
          );
          ctx.fill();
        }
      } else if (sid === 'clownfish_nemo') {
        // 3 crisp pearl-white vertical saddle bands with charcoal border
        const bands = [1, 2, 4];
        ctx.lineCap = 'butt';
        for (let b = 0; b < bands.length; b++) {
          const j = Math.min(N - 1, bands[b]);
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = bodyLen * (b === 1 ? 0.088 : 0.068);
          ctx.beginPath();
          ctx.moveTo(lerp(rig.dx[j], rig.vx[j], 0.06), lerp(rig.dy[j], rig.vy[j], 0.06));
          ctx.lineTo(lerp(rig.vx[j], rig.dx[j], 0.06), lerp(rig.vy[j], rig.dy[j], 0.06));
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = bodyLen * (b === 1 ? 0.062 : 0.044);
          ctx.beginPath();
          ctx.moveTo(lerp(rig.dx[j], rig.vx[j], 0.08), lerp(rig.dy[j], rig.vy[j], 0.08));
          ctx.lineTo(lerp(rig.vx[j], rig.dx[j], 0.08), lerp(rig.vy[j], rig.dy[j], 0.08));
          ctx.stroke();
        }
      } else if (sid === 'corydoras_panda') {
        // Velvety panda eye-mask band + caudal peduncle patch
        ctx.strokeStyle = '#0f172a';
        ctx.lineCap = 'butt';
        ctx.lineWidth = bodyLen * 0.09;
        ctx.beginPath();
        ctx.moveTo(lerp(rig.dx[0], rig.vx[0], 0.08), lerp(rig.dy[0], rig.vy[0], 0.08));
        ctx.lineTo(lerp(rig.vx[0], rig.dx[0], 0.14), lerp(rig.vy[0], rig.dy[0], 0.14));
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(rig.rx[N - 2], rig.ry[N - 2], bodyLen * 0.07, 0, TWO_PI);
        ctx.fill();
      } else if (sid === 'puffer_golden') {
        // Adorable olive-gold speckles + radiating spines when puffed!
        ctx.fillStyle = rgbaStr('#78350f', 0.45);
        for (let s = 0; s < 6; s++) {
          const j = 1 + (s % (N - 2));
          const lat = ((s % 2 === 0 ? 1 : -1) * 0.07) * bodyLen;
          ctx.beginPath();
          ctx.arc(rig.rx[j] + rig.dnx[j] * lat, rig.ry[j] + rig.dny[j] * lat, bodyLen * 0.025, 0, TWO_PI);
          ctx.fill();
        }
        if (fish.puffTimer > 0) {
          ctx.strokeStyle = '#fef9c3';
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let j = 1; j < N - 1; j++) {
            const spLen = bodyLen * 0.085;
            ctx.moveTo(rig.dx[j], rig.dy[j]);
            ctx.lineTo(rig.dx[j] + rig.dnx[j] * spLen, rig.dy[j] + rig.dny[j] * spLen);
            ctx.moveTo(rig.vx[j], rig.vy[j]);
            ctx.lineTo(rig.vx[j] - rig.dnx[j] * spLen, rig.vy[j] - rig.dny[j] * spLen);
          }
          ctx.stroke();
        }
      } else if (sid === 'discus_turquoise') {
        // Luminous electric turquoise horizontal wavy striations
        ctx.strokeStyle = rgbaStr('#5eead4', 0.65 + vibrancy * 0.25);
        ctx.lineWidth = Math.max(1.2, bodyLen * 0.024);
        ctx.lineCap = 'round';
        for (let row = -2; row <= 2; row++) {
          ctx.beginPath();
          for (let j = 0; j < N - 1; j++) {
            const frac = row * 0.075;
            const px = rig.rx[j] + rig.dnx[j] * bodyLen * frac;
            const py = rig.ry[j] + rig.dny[j] * bodyLen * frac;
            if (j === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      } else if (sid === 'pleco_cleaner') {
        // Golden-amber spotted armored pleco bands
        ctx.fillStyle = rgbaStr(pal.secondary || '#78350f', 0.62);
        for (let s = 0; s < 7; s++) {
          const j = 1 + (s % (N - 2));
          const lat = (s % 2 === 0 ? 0.05 : -0.05) * bodyLen;
          ctx.beginPath();
          ctx.arc(rig.rx[j] + rig.dnx[j] * lat, rig.ry[j] + rig.dny[j] * lat, bodyLen * 0.032, 0, TWO_PI);
          ctx.fill();
        }
      } else if (sid === 'lionfish_royal') {
        // Dramatic crimson & cream vertical zebra stripes
        const stripes = [0, 1, 2, 3, 4];
        ctx.strokeStyle = '#fff1f2';
        ctx.lineCap = 'butt';
        for (let b = 0; b < stripes.length; b++) {
          const j = Math.min(N - 1, stripes[b]);
          ctx.lineWidth = bodyLen * 0.036;
          ctx.beginPath();
          ctx.moveTo(lerp(rig.dx[j], rig.vx[j], 0.08), lerp(rig.dy[j], rig.vy[j], 0.08));
          ctx.lineTo(lerp(rig.vx[j], rig.dx[j], 0.08), lerp(rig.vy[j], rig.dy[j], 0.08));
          ctx.stroke();
        }
      } else if (sid === 'koi_tancho') {
        // Iconic crimson Tancho crown circle centered on head
        const hx = lerp(rig.rx[0], rig.rx[1], 0.22) + rig.dnx[0] * bodyLen * 0.04;
        const hy = lerp(rig.ry[0], rig.ry[1], 0.22) + rig.dny[0] * bodyLen * 0.04;
        const cr = bodyLen * 0.075;
        ctx.fillStyle = pal.accent || '#ef4444';
        ctx.beginPath();
        ctx.arc(hx, hy, cr, 0, TWO_PI);
        ctx.fill();
      } else if (sid === 'angelfish_altum') {
        // 3 subtle vertical dusk bands cleanly inset inside diamond body (lineCap: butt)
        const bandJoints = [1, 2, 3];
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.30)';
        ctx.lineCap = 'butt';
        for (let b = 0; b < bandJoints.length; b++) {
          const j = bandJoints[b];
          ctx.lineWidth = bodyLen * (b === 1 ? 0.062 : 0.042);
          ctx.beginPath();
          ctx.moveTo(lerp(rig.dx[j], rig.vx[j], 0.08), lerp(rig.dy[j], rig.vy[j], 0.08));
          ctx.lineTo(lerp(rig.vx[j], rig.dx[j], 0.08), lerp(rig.vy[j], rig.dy[j], 0.08));
          ctx.stroke();
        }
      } else if (sid === 'betta_galaxy' || sid === 'moonlight_manta' || fish.customSpec) {
        // Marble patches + bioluminescent galaxy starlight speckles kept inside body bounds
        ctx.fillStyle = rgbaStr(pal.secondary, 0.52);
        for (let p = 0; p < 3; p++) {
          const j = 1 + p * 2;
          if (j >= N - 1) break;
          const localHalfH = Math.hypot(rig.dx[j] - rig.vx[j], rig.dy[j] - rig.vy[j]) * 0.5;
          ctx.beginPath();
          ctx.arc(rig.rx[j], rig.ry[j], Math.min(localHalfH * 0.75, bodyLen * 0.10), 0, TWO_PI);
          ctx.fill();
        }
        const twinkle = 0.65 + 0.35 * Math.sin(t * 4.2 + (seed % 7));
        const starR = bodyLen * 0.017;
        ctx.fillStyle = rgbaStr('#ffffff', (0.65 + vibrancy * 0.32) * twinkle);
        ctx.beginPath();
        for (let s = 0; s < 12; s += 2) {
          const u = 0.12 + hash01(seed, s + 40) * 0.72;
          const j = Math.min(N - 2, Math.floor(u * (N - 1)));
          const localHalfH = Math.hypot(rig.dx[j] - rig.vx[j], rig.dy[j] - rig.vy[j]) * 0.5;
          const lat = (hash01(seed, s + 60) - 0.5) * localHalfH * 1.15;
          const sx = rig.rx[j] + rig.dnx[j] * lat;
          const sy = rig.ry[j] + rig.dny[j] * lat;
          ctx.moveTo(sx + starR, sy);
          ctx.arc(sx, sy, starR, 0, TWO_PI);
        }
        ctx.fill();

        ctx.fillStyle = rgbaStr(pal.accent, (0.55 + vibrancy * 0.38) * twinkle);
        ctx.beginPath();
        for (let s = 1; s < 12; s += 2) {
          const u = 0.12 + hash01(seed, s + 40) * 0.72;
          const j = Math.min(N - 2, Math.floor(u * (N - 1)));
          const localHalfH = Math.hypot(rig.dx[j] - rig.vx[j], rig.dy[j] - rig.vy[j]) * 0.5;
          const lat = (hash01(seed, s + 60) - 0.5) * localHalfH * 1.15;
          const sx = rig.rx[j] + rig.dnx[j] * lat;
          const sy = rig.ry[j] + rig.dny[j] * lat;
          ctx.moveTo(sx + starR, sy);
          ctx.arc(sx, sy, starR, 0, TWO_PI);
        }
        ctx.fill();
      }

      // Iridescent Metallic Scale Highlights along flanks (strongest on Arowana, Ranchu, Betta, Koi)
      const scaleAlpha = (sid === 'arowana_red' || sid === 'arowana_gold')
        ? 0.32 + vibrancy * 0.34
        : 0.12 + vibrancy * 0.20;
      const rows = (sid === 'arowana_red' || sid === 'arowana_gold') ? 3 : 2;
      const scaleR = (sid === 'arowana_red' || sid === 'arowana_gold') ? bodyLen * 0.044 : bodyLen * 0.032;

      ctx.strokeStyle = rgbaStr(pal.accent || '#ffffff', scaleAlpha);
      ctx.lineWidth = (sid === 'arowana_red' || sid === 'arowana_gold') ? 1.35 : 0.9;
      ctx.beginPath();
      for (let j = 1; j < N - 1; j++) {
        for (let row = 0; row < rows; row++) {
          const latFrac = rows === 3 ? (row - 1) * 0.055 : (row === 0 ? 0.04 : -0.04);
          const sx = rig.rx[j] + rig.dnx[j] * (bodyLen * latFrac);
          const sy = rig.ry[j] + rig.dny[j] * (bodyLen * latFrac);
          const a = rig.ra[j] + Math.PI;
          ctx.moveTo(sx + Math.cos(a - 0.9) * scaleR, sy + Math.sin(a - 0.9) * scaleR);
          ctx.arc(sx, sy, scaleR, a - 0.9, a + 0.9);
        }
      }
      ctx.stroke();
    }

    _drawHeadFeatures(ctx, sid, rig, pal, bodyLen) {
      const fwdX = Math.cos(rig.ra[0]);
      const fwdY = Math.sin(rig.ra[0]);
      const snoutX = rig.rx[0] + fwdX * bodyLen * 0.08;
      const snoutY = rig.ry[0] + fwdY * bodyLen * 0.08;

      // Subtle gill operculum curve behind eye
      const gillX = lerp(rig.rx[0], rig.rx[1], 0.72);
      const gillY = lerp(rig.ry[0], rig.ry[1], 0.72);
      const gillR = bodyLen * 0.11;
      const gillAng = rig.ra[0] + Math.PI;
      ctx.strokeStyle = rgbaStr(pal.secondary, 0.36);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(gillX, gillY, gillR, gillAng - 0.65, gillAng + 0.65);
      ctx.stroke();

      if (sid === 'ranchu_goldfish') {
        // Characteristic soft bubbly Wen headcap lobes around forehead
        const wenColor = mixHex(pal.primary, '#ef4444', 0.25);
        for (let k = 0; k < 5; k++) {
          const u = k / 4;
          const wx = rig.rx[0] + fwdX * bodyLen * (0.04 - u * 0.06) + rig.dnx[0] * bodyLen * (0.08 + Math.sin(u * Math.PI) * 0.06);
          const wy = rig.ry[0] + fwdY * bodyLen * (0.04 - u * 0.06) + rig.dny[0] * bodyLen * (0.08 + Math.sin(u * Math.PI) * 0.06);
          const wr = bodyLen * (0.048 + (k % 2) * 0.015);
          ctx.fillStyle = wenColor;
          ctx.beginPath();
          ctx.arc(wx, wy, wr, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.beginPath();
          ctx.arc(wx - wr * 0.25, wy - wr * 0.25, wr * 0.35, 0, TWO_PI);
          ctx.fill();
        }
      } else if (sid === 'koi_kohaku' || sid === 'koi_tancho' || sid === 'corydoras_panda' || sid === 'pleco_cleaner') {
        // Subtle twin whisker barbels
        ctx.strokeStyle = rgbaStr(pal.secondary, 0.72);
        ctx.lineWidth = 1.1;
        ctx.lineCap = 'round';
        for (let side = -1; side <= 1; side += 2) {
          const bx = snoutX - rig.dnx[0] * bodyLen * 0.025;
          const by = snoutY - rig.dny[0] * bodyLen * 0.025;
          const tipX = bx + fwdX * bodyLen * 0.07 - rig.dnx[0] * bodyLen * (0.055 + side * 0.02);
          const tipY = by + fwdY * bodyLen * 0.07 - rig.dny[0] * bodyLen * (0.055 + side * 0.02);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + fwdX * bodyLen * 0.04, by + fwdY * bodyLen * 0.04, tipX, tipY);
          ctx.stroke();
        }
      } else if (sid === 'arowana_red' || sid === 'arowana_gold') {
        // Upturned dragon jaw + twin forward whisker barbels
        ctx.strokeStyle = pal.accent || '#fde047';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        for (let side = -1; side <= 1; side += 2) {
          const bx = snoutX + rig.dnx[0] * bodyLen * 0.015;
          const by = snoutY + rig.dny[0] * bodyLen * 0.015;
          const tipX = bx + fwdX * bodyLen * 0.11 + rig.dnx[0] * bodyLen * (0.025 * side);
          const tipY = by + fwdY * bodyLen * 0.11 + rig.dny[0] * bodyLen * (0.025 * side);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + fwdX * bodyLen * 0.06, by + fwdY * bodyLen * 0.06, tipX, tipY);
          ctx.stroke();
        }
      }
    }

    _drawPectoralAndVentralFins(ctx, sid, rig, pal, bodyLen) {
      const finColor = pal.fin || 'rgba(125,211,252,0.68)';
      const backDir = rig.ra[1] + Math.PI;
      const flutter = Math.sin(rig.swimPhase * 1.15) * 0.28;

      // Pectoral fin anchored at gill/joint 1
      const px = rig.rx[1] - rig.dnx[1] * bodyLen * 0.05;
      const py = rig.ry[1] - rig.dny[1] * bodyLen * 0.05;
      const pecLen = sid === 'lionfish_royal' ? bodyLen * 0.48
        : (sid === 'arowana_red' || sid === 'arowana_gold') ? bodyLen * 0.34
        : (sid === 'koi_kohaku' || sid === 'koi_tancho') ? bodyLen * 0.28
        : bodyLen * 0.22;

      const pecAngle = backDir - rig.facing * (0.55 + flutter);
      const tipX = px + Math.cos(pecAngle) * pecLen;
      const tipY = py + Math.sin(pecAngle) * pecLen;
      const endX = px + Math.cos(backDir) * pecLen * 0.45;
      const endY = py + Math.sin(backDir) * pecLen * 0.45;

      this._drawFlowingFin(
        ctx, px, py, tipX, tipY,
        px + Math.cos(pecAngle - rig.facing * 0.35) * pecLen * 0.65,
        py + Math.sin(pecAngle - rig.facing * 0.35) * pecLen * 0.65,
        tipX, tipY, endX, endY,
        finColor, 3, rgbaStr('#ffffff', 0.25)
      );

      // Long trailing ventral ribbons for Betta & Altum
      if (sid === 'betta_halfmoon' || sid === 'betta_galaxy' || sid === 'angelfish_altum') {
        const vx = rig.vx[1];
        const vy = rig.vy[1];
        const vLen = sid === 'angelfish_altum' ? bodyLen * 0.56 : bodyLen * 0.38;
        const vTipX = vx - rig.dnx[1] * vLen * 0.55 + Math.cos(backDir + flutter * 0.5) * vLen * 0.78;
        const vTipY = vy - rig.dny[1] * vLen * 0.55 + Math.sin(backDir + flutter * 0.5) * vLen * 0.78;

        ctx.strokeStyle = rgbaStr(pal.accent || '#ffffff', 0.65);
        ctx.lineWidth = sid === 'angelfish_altum' ? 1.3 : 2.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx - rig.dnx[1] * vLen * 0.35, vy - rig.dny[1] * vLen * 0.35, vTipX, vTipY);
        ctx.stroke();
      }
    }

    _drawFishEye(ctx, rig, anatomy, pal, bodyLen) {
      const fwdX = Math.cos(rig.ra[0]);
      const fwdY = Math.sin(rig.ra[0]);
      const ex = rig.rx[0] + fwdX * bodyLen * 0.03 + rig.dnx[0] * bodyLen * 0.045;
      const ey = rig.ry[0] + fwdY * bodyLen * 0.03 + rig.dny[0] * bodyLen * 0.045;
      const er = Math.max(2.6, bodyLen * 0.046);

      // Outer iris ring
      ctx.fillStyle = mixHex(pal.accent || '#fde047', '#ffffff', 0.35);
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, TWO_PI);
      ctx.fill();

      // Glossy pupil
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(ex + fwdX * er * 0.12, ey + fwdY * er * 0.12, er * 0.66, 0, TWO_PI);
      ctx.fill();

      // Primary bright catchlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - er * 0.25, ey - er * 0.28, Math.max(0.9, er * 0.28), 0, TWO_PI);
      ctx.fill();
    }

    _renderRipples(ctx, w, h) {
      for (let i = 0; i < this.ripples.length; i++) {
        const r = this.ripples[i];
        const p = r.age / r.maxAge;
        const ease = 1 - Math.pow(1 - p, 2.5);
        const cx = r.nx * w;
        const cy = r.ny * h;
        const maxR = 68 * r.strength * this.viewScale;

        for (let ring = 0; ring < 3; ring++) {
          const rp = clamp(ease - ring * 0.16, 0, 1);
          if (rp <= 0) continue;
          const rad = 6 + rp * maxR;
          const alpha = (1 - rp) * (0.58 - ring * 0.14);
          if (alpha <= 0.01) continue;

          ctx.strokeStyle = rgbaStr(r.color, alpha);
          ctx.lineWidth = Math.max(0.8, (2.2 - ring * 0.5) * (1 - rp * 0.5));
          ctx.beginPath();
          ctx.ellipse(cx, cy, rad, rad * 0.72, 0, 0, TWO_PI);
          ctx.stroke();
        }
      }
    }

    _renderSparkles(ctx) {
      for (let i = 0; i < this.sparkles.length; i++) {
        const s = this.sparkles[i];
        const p = s.age / s.maxAge;
        const alpha = p < 0.2 ? (p / 0.2) : (1 - (p - 0.2) / 0.8);
        const sz = s.size * (1 - p * 0.35) * this.viewScale;

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.28, -sz * 0.28);
        ctx.lineTo(sz, 0);
        ctx.lineTo(sz * 0.28, sz * 0.28);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.28, sz * 0.28);
        ctx.lineTo(-sz, 0);
        ctx.lineTo(-sz * 0.28, -sz * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    _renderEmotes(ctx, w, h) {
      for (let i = 0; i < this.emotes.length; i++) {
        const e = this.emotes[i];
        const p = e.age / e.maxAge;
        const pop = p < 0.14 ? (p / 0.14) : 1;
        const fade = p > 0.72 ? (1 - (p - 0.72) / 0.28) : 1;
        const x = e.nx * w + Math.sin(e.age * 3.5 + e.swaySeed) * 10;
        const y = e.ny * h;
        const scale = pop * (0.9 + 0.15 * Math.sin(p * Math.PI));

        ctx.save();
        ctx.globalAlpha = clamp(fade, 0, 1);
        ctx.translate(x, y);
        ctx.scale(scale, scale);

        // Soft glowing bubble backdrop
        ctx.fillStyle = 'rgba(10, 32, 58, 0.55)';
        ctx.beginPath();
        ctx.arc(0, 0, 18 * this.viewScale, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.font = Math.round(20 * this.viewScale) + 'px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.emoji, 0, 1);

        if (e.label) {
          ctx.font = '600 ' + Math.round(11 * this.viewScale) + 'px system-ui, -apple-system, sans-serif';
          ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
          ctx.fillText(e.label, 0, 24 * this.viewScale);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    _renderFloatingTexts(ctx, w, h) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fontSize = Math.round(14 * this.viewScale);
      ctx.font = '700 ' + fontSize + 'px system-ui, -apple-system, sans-serif';

      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        const p = ft.age / ft.maxAge;
        const alpha = p < 0.15 ? (p / 0.15) : (p > 0.65 ? (1 - (p - 0.65) / 0.35) : 1);
        const x = ft.nx * w;
        const y = ft.ny * h;

        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(2, 12, 24, 0.85)';
        ctx.strokeText(ft.text, x, y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, x, y);
      }
      ctx.restore();
    }

    _renderRemoteCursors(ctx, players, localPlayerId, t) {
      const pKeys = Object.keys(players);
      ctx.save();
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < pKeys.length; i++) {
        const pid = pKeys[i];
        if (pid === localPlayerId) continue;
        const player = players[pid];
        const c = this.remoteCursors.get(pid);
        if (!player || !c || c.alpha <= 0.02) continue;

        const color = player.color || '#38bdf8';
        const x = c.x;
        const y = c.y;

        ctx.globalAlpha = c.alpha;

        // Soft pulsing ring reticle
        const pulseR = 9 + Math.sin(t * 4 + i) * 2;
        this._drawGlow(color, x, y, 22, 0.45 * c.alpha);

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, pulseR, 0, TWO_PI);
        ctx.stroke();

        // Crisp pointer arrow dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Player name pill
        const label = player.name || 'Khách';
        const textW = ctx.measureText(label).width;
        const pillW = textW + 16;
        const pillH = 20;
        const px = x + 12;
        const py = y + 10;

        ctx.fillStyle = 'rgba(6, 20, 38, 0.78)';
        this._roundRectPath(ctx, px, py, pillW, pillH, 10);
        ctx.fill();
        ctx.strokeStyle = rgbaStr(color, 0.65);
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px + 8, py + pillH * 0.5, 2.8, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.fillText(label, px + 14, py + pillH * 0.5 + 0.5);
      }
      ctx.restore();
    }

    _roundRectPath(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }
  }

  Aquarium.ArtEngine = ArtEngine;
})(window);

export {};
