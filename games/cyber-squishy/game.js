/**
 * 《治愈捏捏乐 / Taba Squishy Studio》 — 2.5D Volumetric Soft-Body Canvas 2D Engine
 * Designed for Douyin Xiaozhan (抖音小站) & Mobile/Desktop Browsers:
 * - 100% Canvas 2D rendering (zero DOM UI inside the stage)
 * - Real-time 144x144 2.5D heightfield + lateral displacement soft-body physics:
 *   * Deep finger indentation pits with real-time 3D normal-mapped lighting & AO
 *   * Volume-conserving bulge ring & silhouette expansion
 *   * Single-finger kneading / stretching & multi-touch two-finger pinch/squeeze
 *   * True slow-rebound (慢回弹), sticky Taba silicone, ultra-jiggly pudding, & crackable wax shell
 * - Optional "隔袋捏" clear PVC zip-bag overlay with reactive crinkle lines & rustle ASMR
 * - Action-driven zero-latency WebAudio ASMR (with `new Audio()` pool fallback for Douyin Xiaozhan)
 */
(() => {
  'use strict';

  const W = 450;
  const H = 800;
  const CENTER_X = W / 2;
  const TOY_CY = 416;
  const DRAW_SIZE = 376;
  const DRAW_X = CENTER_X - DRAW_SIZE / 2;
  const DRAW_Y = TOY_CY - DRAW_SIZE / 2;

  const GRID = 144;
  const N = GRID * GRID;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // Offscreen 2.5D normal-mapped squishy render buffer
  const simCanvas = document.createElement('canvas');
  simCanvas.width = GRID;
  simCanvas.height = GRID;
  const simCtx = simCanvas.getContext('2d');
  const simImg = simCtx.createImageData(GRID, GRID);
  const simPixels = simImg.data;

  // ---------- HiDPI Resize ----------
  let dpr = 1;
  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // ---------- Math Helpers ----------
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function smin(a, b, k) {
    const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
    return lerp(b, a, h) - k * h * (1 - h);
  }
  function hitRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }
  function hash2D(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function valueNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2D(ix, iy);
    const b = hash2D(ix + 1, iy);
    const c = hash2D(ix, iy + 1);
    const d = hash2D(ix + 1, iy + 1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
  }
  function drawRoundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // ---------- Action-Driven ASMR Sound Manager ----------
  const SOUND_FILES = {
    silicone_press: './assets/audio/silicone_press.wav',
    silicone_release: './assets/audio/silicone_release.wav',
    foam_squish: './assets/audio/foam_squish.wav',
    wax_crack_1: './assets/audio/wax_crack_1.wav',
    wax_crack_2: './assets/audio/wax_crack_2.wav',
    wax_crack_3: './assets/audio/wax_crack_3.wav',
    pudding_boing: './assets/audio/pudding_boing.wav',
    bag_crinkle_1: './assets/audio/bag_crinkle_1.wav',
    bag_crinkle_2: './assets/audio/bag_crinkle_2.wav',
  };

  class SoundManager {
    constructor() {
      this.muted = false;
      this.pools = {};
      this.indices = {};
      this.buffers = {};
      this.ctx = null;
      this.unlocked = false;
      this.decodingStarted = false;
      this.preferHtmlAudio = typeof window.dy !== 'undefined' || typeof window.tt !== 'undefined';

      if (this.preferHtmlAudio) {
        for (const [key, relPath] of Object.entries(SOUND_FILES)) {
          const pool = [];
          for (let i = 0; i < 4; i++) {
            const a = new Audio(relPath);
            a.preload = 'auto';
            pool.push(a);
          }
          this.pools[key] = pool;
          this.indices[key] = 0;
        }
      }
      this._bindUnlock();
      try { this._ensureCtx(); } catch (_) {}
    }

    _ensureCtx() {
      if (this.preferHtmlAudio) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          try { this.ctx = new AC({ latencyHint: 'interactive' }); }
          catch (_) { try { this.ctx = new AC(); } catch (__) {} }
        }
      }
      if (this.ctx && !this.decodingStarted) {
        this.decodingStarted = true;
        this._decodeAll();
      }
      return this.ctx;
    }

    async _decodeAll() {
      const ac = this.ctx;
      if (!ac) return;
      for (const [key, relPath] of Object.entries(SOUND_FILES)) {
        try {
          const resp = await fetch(relPath);
          const ab = await resp.arrayBuffer();
          const buf = await new Promise((resolve, reject) => {
            const p = ac.decodeAudioData(ab.slice(0), resolve, reject);
            if (p && typeof p.then === 'function') p.then(resolve, reject);
          });
          this.buffers[key] = buf;
        } catch (_) {
          if (!this.pools[key]) {
            const a = new Audio(relPath);
            a.preload = 'auto';
            this.pools[key] = [a];
            this.indices[key] = 0;
          }
        }
      }
    }

    unlock() {
      if (this.preferHtmlAudio) return;
      const ac = this._ensureCtx();
      if (!ac) return;
      try {
        if (ac.state === 'suspended') {
          const p = ac.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
        if (!this.unlocked) {
          const silent = ac.createBuffer(1, 1, 22050);
          const node = ac.createBufferSource();
          node.buffer = silent;
          node.connect(ac.destination);
          node.start(0);
          this.unlocked = true;
        }
      } catch (_) {}
    }

    _bindUnlock() {
      const onGesture = () => this.unlock();
      window.addEventListener('touchstart', onGesture, { passive: true, capture: true });
      window.addEventListener('pointerdown', onGesture, { passive: true, capture: true });
      window.addEventListener('mousedown', onGesture, { passive: true, capture: true });
    }

    play(key, volume = 0.8, rate = 1.0) {
      if (this.muted) return;
      if (!this.preferHtmlAudio) {
        const ac = this._ensureCtx();
        if (ac) {
          if (ac.state === 'suspended') {
            try { ac.resume().catch(() => {}); } catch (_) {}
          }
          const buf = this.buffers[key];
          if (buf) {
            try {
              const src = ac.createBufferSource();
              src.buffer = buf;
              src.playbackRate.value = clamp(rate, 0.55, 1.75);
              const gain = ac.createGain();
              gain.gain.value = clamp(volume, 0, 1);
              src.connect(gain);
              gain.connect(ac.destination);
              src.start(0);
              return;
            } catch (_) {}
          }
        }
      }
      let pool = this.pools[key];
      if (!pool) {
        const src = SOUND_FILES[key];
        if (!src) return;
        const a = new Audio(src);
        a.preload = 'auto';
        pool = [a];
        this.pools[key] = pool;
        this.indices[key] = 0;
      }
      const idx = this.indices[key] % pool.length;
      this.indices[key] = idx + 1;
      const audio = pool[idx];
      try {
        audio.volume = clamp(volume, 0, 1);
        audio.currentTime = 0;
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }

    playCrack(intensity = 1) {
      const keys = ['wax_crack_1', 'wax_crack_2', 'wax_crack_3'];
      const k = keys[Math.floor(Math.random() * keys.length)];
      this.play(k, clamp(0.65 + intensity * 0.3, 0, 0.98), 0.92 + Math.random() * 0.22);
    }

    playBag(intensity = 0.7) {
      const k = Math.random() > 0.5 ? 'bag_crinkle_1' : 'bag_crinkle_2';
      this.play(k, clamp(0.38 + intensity * 0.32, 0, 0.8), 0.9 + Math.random() * 0.24);
    }
  }

  const sfx = new SoundManager();

  function haptic(ms = 8) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch (_) {}
  }

  // ---------- Toy Definitions & Physics Profiles ----------
  const TOYS = [
    {
      id: 'catpaw',
      name: '粉嫩猫爪',
      subtitle: 'Taba 超软硅胶 · 戳肉垫',
      short: '猫爪',
      bgTop: '#fff4f6',
      bgBot: '#fce2e9',
      accent: '#f0789c',
      shadowRgb: [195, 118, 140],
      sssRgb: [255, 175, 200],
      physics: {
        kRestore: 15.0,
        kSpread: 30.0,
        damping: 0.87,
        latRestore: 11.5,
        latSpread: 26.0,
        latDamp: 0.85,
        pressStrength: 0.78,
        dragStick: 0.52,
        zScale: 13.5,
        pressSfx: 'silicone_press',
        releaseSfx: 'silicone_release',
      },
    },
    {
      id: 'daifuku',
      name: '草莓大福',
      subtitle: '软糯慢回弹 · 留指印',
      short: '大福',
      bgTop: '#fff8f1',
      bgBot: '#fae8da',
      accent: '#e67474',
      shadowRgb: [186, 134, 112],
      sssRgb: [255, 224, 212],
      physics: {
        kRestore: 1.55,
        kSpread: 6.5,
        damping: 0.78,
        latRestore: 2.6,
        latSpread: 14.0,
        latDamp: 0.80,
        pressStrength: 0.88,
        dragStick: 0.36,
        zScale: 14.5,
        pressSfx: 'foam_squish',
        releaseSfx: null,
      },
    },
    {
      id: 'crisp',
      name: '脆皮爆浆',
      subtitle: '咔嚓碎蜡壳 · 软糯流心',
      short: '脆皮',
      bgTop: '#f5f2ff',
      bgBot: '#e8e0fa',
      accent: '#9174e8',
      shadowRgb: [132, 112, 178],
      sssRgb: [255, 196, 175],
      physics: {
        kRestore: 11.5,
        kSpread: 32.0,
        damping: 0.86,
        latRestore: 10.5,
        latSpread: 24.0,
        latDamp: 0.84,
        pressStrength: 0.84,
        dragStick: 0.48,
        zScale: 14.0,
        pressSfx: 'silicone_press',
        releaseSfx: 'silicone_release',
      },
    },
    {
      id: 'pudding',
      name: '焦糖布丁',
      subtitle: 'Duang~ Q弹果冻波纹',
      short: '布丁',
      bgTop: '#fff9eb',
      bgBot: '#fae9c5',
      accent: '#d98c38',
      shadowRgb: [176, 132, 74],
      sssRgb: [255, 222, 132],
      physics: {
        kRestore: 24.0,
        kSpread: 54.0,
        damping: 0.945,
        latRestore: 20.0,
        latSpread: 38.0,
        latDamp: 0.925,
        pressStrength: 0.72,
        dragStick: 0.42,
        zScale: 13.5,
        pressSfx: 'pudding_boing',
        releaseSfx: 'pudding_boing',
      },
    },
  ];

  // Feel overrides so user can tune softness on any toy
  const FEEL_MODES = [
    { id: 'default', label: '原厂手感' },
    { id: 'slow', label: '超慢回弹' },
    { id: 'jiggly', label: '超级Q弹' },
  ];

  // ---------- 2.5D Soft-Body Grid Arrays ----------
  const restH = new Float32Array(N);
  const maskMap = new Float32Array(N);
  const baseR = new Float32Array(N);
  const baseG = new Float32Array(N);
  const baseB = new Float32Array(N);
  const innerR = new Float32Array(N);
  const innerG = new Float32Array(N);
  const innerB = new Float32Array(N);
  const glossMap = new Float32Array(N);
  const sssMap = new Float32Array(N);
  const shellMap = new Float32Array(N);
  const crackNoise = new Float32Array(N);

  const defH = new Float32Array(N);
  const velH = new Float32Array(N);
  const dispX = new Float32Array(N);
  const dispY = new Float32Array(N);
  const velX = new Float32Array(N);
  const velY = new Float32Array(N);
  const nextDefH = new Float32Array(N);
  const nextDispX = new Float32Array(N);
  const nextDispY = new Float32Array(N);

  // Precompute organic fracture noise once
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const i = y * GRID + x;
      const n1 = valueNoise(x * 0.16, y * 0.16);
      const n2 = valueNoise(x * 0.38 + 11.3, y * 0.38 + 7.1);
      crackNoise[i] = n1 * 0.65 + n2 * 0.35;
    }
  }

  // ---------- App State ----------
  const state = {
    time: 0,
    toyIndex: 0,
    feelIndex: 0,
    bagMode: false,
    hintAlpha: 1.0,
    squishCount: 0,
    totalCompression: 0,
    shellIntactRatio: 1.0,
    faceSquint: 0,
    bagCrinkleEnergy: 0,
    bagFocusX: CENTER_X,
    bagFocusY: TOY_CY,
    rubAccum: 0,
    crackCooldown: 0,
  };

  // Multi-touch active pointer map: id -> { x, y, gx, gy, prevGx, prevGy, holdTime, onToy }
  const pointers = new Map();

  // Subtle decorative particles (wax shards, micro-glitters)
  const shards = [];
  const sparkles = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2 + 0.3;
    const rad = 0.08 + ((i * 37) % 100) / 100 * 0.25;
    return {
      nx: Math.cos(a) * rad,
      ny: Math.sin(a) * rad + 0.03,
      size: 2.0 + (i % 3) * 1.1,
      phase: i * 1.3,
    };
  });

  function currentToy() {
    return TOYS[state.toyIndex];
  }

  function getActivePhysics() {
    const base = currentToy().physics;
    const feel = FEEL_MODES[state.feelIndex].id;
    if (feel === 'slow') {
      return {
        ...base,
        kRestore: 1.4,
        kSpread: 6.5,
        damping: 0.77,
        latRestore: 2.4,
        latDamp: 0.79,
        pressStrength: 0.90,
      };
    }
    if (feel === 'jiggly') {
      return {
        ...base,
        kRestore: 25.0,
        kSpread: 56.0,
        damping: 0.945,
        latRestore: 21.0,
        latDamp: 0.925,
        pressStrength: 0.76,
      };
    }
    return base;
  }

  // ---------- Toy Procedural 2.5D Sculptors ----------
  function buildToyGeometry(toyId) {
    defH.fill(0);
    velH.fill(0);
    dispX.fill(0);
    dispY.fill(0);
    velX.fill(0);
    velY.fill(0);
    shards.length = 0;

    let shellCells = 0;

    for (let y = 0; y < GRID; y++) {
      const ny = (y / (GRID - 1) - 0.5) * 2.0; // -1..1
      for (let x = 0; x < GRID; x++) {
        const nx = (x / (GRID - 1) - 0.5) * 2.0; // -1..1
        const i = y * GRID + x;
        let h = 0;
        let mask = 0;
        let r = 255, g = 220, b = 230;
        let ir = 255, ig = 180, ib = 195;
        let gl = 0.55;
        let sss = 0.45;
        let sh = 0;

        if (toyId === 'catpaw') {
          // Iconic plump Taba Cat Paw: smooth-blended palm + 4 rounded toes
          const dPalm = Math.hypot(nx / 0.62, (ny - 0.16) / 0.50) - 1.0;
          const dT1 = Math.hypot((nx + 0.50) / 0.24, (ny + 0.20) / 0.27) - 1.0;
          const dT2 = Math.hypot((nx + 0.18) / 0.25, (ny + 0.44) / 0.28) - 1.0;
          const dT3 = Math.hypot((nx - 0.18) / 0.25, (ny + 0.44) / 0.28) - 1.0;
          const dT4 = Math.hypot((nx - 0.50) / 0.24, (ny + 0.20) / 0.27) - 1.0;
          let d = smin(dPalm, dT1, 0.22);
          d = smin(d, dT2, 0.22);
          d = smin(d, dT3, 0.22);
          d = smin(d, dT4, 0.22);

          if (d < 0.03) {
            mask = smoothstep(0.025, -0.035, d);
            // Smooth plump silicone dome
            const dome = Math.sqrt(clamp(Math.max(0, -d) * 1.45, 0, 1));
            h = 0.78 * Math.pow(dome, 0.72);
            // Milky semi-translucent pink-white body
            const grad = clamp((ny + 0.8) * 0.55, 0, 1);
            r = lerp(255, 255, grad);
            g = lerp(242, 224, grad);
            b = lerp(246, 234, grad);
            gl = 0.62;
            sss = 0.58;

            // Raised juicy coral-pink heart palm pad
            const px = nx;
            const py = ny - 0.20;
            const dMainPad = Math.hypot(px / 0.34, (py - 0.03) / 0.24) - 1.0;
            const dLobeL = Math.hypot((px + 0.14) / 0.20, (py + 0.07) / 0.19) - 1.0;
            const dLobeR = Math.hypot((px - 0.14) / 0.20, (py + 0.07) / 0.19) - 1.0;
            const dHeart = smin(dMainPad, Math.min(dLobeL, dLobeR), 0.14);

            // 4 raised toe beans
            const b1 = Math.hypot((nx + 0.49) / 0.135, (ny + 0.20) / 0.155) - 1.0;
            const b2 = Math.hypot((nx + 0.18) / 0.14, (ny + 0.43) / 0.165) - 1.0;
            const b3 = Math.hypot((nx - 0.18) / 0.14, (ny + 0.43) / 0.165) - 1.0;
            const b4 = Math.hypot((nx - 0.49) / 0.135, (ny + 0.20) / 0.155) - 1.0;
            const dBean = Math.min(dHeart, b1, b2, b3, b4);

            if (dBean < 0.06) {
              const padMask = smoothstep(0.06, -0.14, dBean);
              const padLift = Math.sqrt(clamp(-dBean * 2.2, 0, 1)) * 0.22;
              h += padLift * padMask;
              r = lerp(r, 255, padMask);
              g = lerp(g, 138, padMask);
              b = lerp(b, 174, padMask);
              gl = lerp(gl, 0.92, padMask);
              sss = lerp(sss, 0.72, padMask);
            }
          }
        } else if (toyId === 'daifuku') {
          // Plump Japanese Strawberry Mochi (草莓大福)
          const dMochi = Math.hypot(nx / 0.78, (ny - 0.06) / 0.66) - 1.0;
          // Cute glossy strawberry nestled on top
          const sx = nx;
          const sy = ny + 0.56;
          const strawW = 0.26 - sy * 0.14;
          const dStraw = Math.hypot(sx / Math.max(0.08, strawW), sy / 0.27) - 1.0;

          if (dMochi < 0.03 || dStraw < 0.03) {
            mask = Math.max(smoothstep(0.025, -0.035, dMochi), sy < 0.18 ? smoothstep(0.025, -0.035, dStraw) : 0);
            if (dMochi < 0.03) {
              const dm = Math.min(0, dMochi);
              const dome = Math.sqrt(clamp(1.0 - Math.pow(dm + 1.0, 2.1), 0, 1));
              h = 0.88 * Math.pow(dome, 0.78);
              // Soft velvety mochi cream-peach tint
              const blushL = Math.exp(-((nx + 0.34) * (nx + 0.34) + (ny - 0.12) * (ny - 0.12)) / 0.025);
              const blushR = Math.exp(-((nx - 0.34) * (nx - 0.34) + (ny - 0.12) * (ny - 0.12)) / 0.025);
              const blush = clamp(blushL + blushR, 0, 1);
              r = lerp(255, 255, blush);
              g = lerp(248, 178, blush * 0.75);
              b = lerp(242, 188, blush * 0.75);
              // Matte powdery mochi sheen!
              gl = 0.18;
              sss = 0.34;
            }
            if (dStraw < 0.03 && sy < 0.18) {
              const sDome = Math.sqrt(clamp(Math.max(0, -dStraw) * 1.9, 0, 1));
              const strawH = 0.62 + 0.34 * sDome;
              if (strawH > h * 0.82 || dMochi >= 0) {
                h = Math.max(h, strawH);
                // Glossy ripe strawberry red + tiny golden seeds
                const seed = valueNoise(nx * 24.0, ny * 24.0) > 0.84 ? 1 : 0;
                r = seed ? 255 : 238;
                g = seed ? 228 : 66;
                b = seed ? 148 : 88;
                gl = 0.90;
                sss = 0.40;
              }
            }
            // Tiny green leaf calyx at strawberry base
            const lx = nx;
            const ly = ny + 0.35;
            const leafAngle = Math.atan2(ly, lx);
            const leafRad = 0.20 + 0.09 * Math.cos(leafAngle * 5.0);
            const dLeaf = Math.hypot(lx, ly * 1.8) - leafRad;
            if (dLeaf < 0 && ny < -0.24 && ny > -0.45) {
              h = Math.max(h, 0.76 + (-dLeaf) * 0.4);
              r = 104;
              g = 192;
              b = 112;
              gl = 0.38;
              sss = 0.22;
            }
          }
        } else if (toyId === 'crisp') {
          // 脆皮爆浆球: Glossy pastel sugar-wax crust over translucent strawberry-mango jam core
          const dBall = Math.hypot(nx / 0.74, ny / 0.72) - 1.0;
          if (dBall < 0.03) {
            mask = smoothstep(0.025, -0.035, dBall);
            const db = Math.min(0, dBall);
            const dome = Math.sqrt(clamp(1.0 - Math.pow(db + 1.0, 2.0), 0, 1));
            h = 0.92 * Math.pow(dome, 0.76);
            // Outer glossy pastel lavender-mint sugar wax
            const swirl = 0.5 + 0.5 * Math.sin(nx * 3.5 + ny * 2.8);
            r = lerp(212, 182, swirl);
            g = lerp(202, 232, swirl);
            b = lerp(255, 255, swirl);
            gl = 0.92;
            sss = 0.35;
            sh = 1.0;
            shellCells++;

            // Inner rich translucent peach-strawberry jam core (revealed when cracked!)
            const jamSwirl = valueNoise(nx * 4.2 + 5.0, ny * 4.2 + 2.0);
            ir = lerp(255, 255, jamSwirl);
            ig = lerp(112, 186, jamSwirl);
            ib = lerp(148, 128, jamSwirl);
          }
        } else if (toyId === 'pudding') {
          // 焦糖布丁 (Japanese Purin): Trapezoid-domed vanilla custard + dripping amber caramel cap
          const py = ny - 0.04;
          const widthAtY = clamp(0.76 + py * 0.22, 0.48, 0.86);
          const dX = Math.abs(nx) / widthAtY;
          const dY = Math.abs(py) / 0.66;
          // Superellipse for cute rounded trapezoid pudding
          const dPurin = Math.pow(Math.pow(dX, 3.2) + Math.pow(dY, 3.2), 1 / 3.2) - 1.0;
          if (dPurin < 0.03) {
            mask = smoothstep(0.025, -0.035, dPurin);
            const dome = Math.sqrt(clamp(Math.max(0, -dPurin) * 1.55, 0, 1));
            h = 0.90 * Math.pow(dome, 0.72);
            // Creamy vanilla custard
            r = 255;
            g = 229;
            b = 148;
            gl = 0.86;
            sss = 0.68;

            // Dripping glossy amber caramel cap on top!
            const dripLine = -0.18 + 0.12 * Math.sin(nx * 9.5) + 0.06 * Math.cos(nx * 16.0);
            if (py < dripLine) {
              const capMask = smoothstep(dripLine, dripLine - 0.07, py);
              h += 0.06 * capMask;
              const carGrad = clamp((py + 0.7) * 1.2, 0, 1);
              const cr = lerp(156, 122, carGrad);
              const cg = lerp(74, 46, carGrad);
              const cb = lerp(28, 18, carGrad);
              r = lerp(r, cr, capMask);
              g = lerp(g, cg, capMask);
              b = lerp(b, cb, capMask);
              gl = lerp(gl, 0.98, capMask);
              sss = lerp(sss, 0.28, capMask);
            }
          }
        }

        restH[i] = h;
        maskMap[i] = mask;
        baseR[i] = r;
        baseG[i] = g;
        baseB[i] = b;
        innerR[i] = ir;
        innerG[i] = ig;
        innerB[i] = ib;
        glossMap[i] = gl;
        sssMap[i] = sss;
        shellMap[i] = sh;
      }
    }

    state.shellIntactRatio = shellCells > 0 ? 1.0 : 0;
  }

  buildToyGeometry(currentToy().id);

  // ---------- Pointer / Multi-Touch Handling ----------
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  function logicalToGrid(x, y) {
    return {
      gx: ((x - DRAW_X) / DRAW_SIZE) * (GRID - 1),
      gy: ((y - DRAW_Y) / DRAW_SIZE) * (GRID - 1),
    };
  }

  function isPointOnToy(gx, gy) {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    if (ix < 0 || ix >= GRID || iy < 0 || iy >= GRID) return false;
    return restH[iy * GRID + ix] > 0.04;
  }

  // ---------- Minimal UI Hitboxes ----------
  const UI = {
    bagBtn: { x: 326, y: 42, w: 46, h: 46 },
    soundBtn: { x: 382, y: 42, w: 46, h: 46 },
    feelPill: { x: CENTER_X - 68, y: 634, w: 136, h: 34 },
    recoatPill: { x: CENTER_X + 78, y: 634, w: 96, h: 34 },
    dockSlots: TOYS.map((t, i) => ({
      index: i,
      id: t.id,
      x: 34 + i * 97,
      y: 686,
      w: 88,
      h: 86,
    })),
  };

  function spawnWaxShards(lx, ly, count = 7) {
    const palette = ['#e2dcff', '#c8eaff', '#ffffff', '#d4c6ff'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      shards.push({
        x: lx + (Math.random() - 0.5) * 20,
        y: ly + (Math.random() - 0.5) * 20,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 65,
        size: 3 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        life: 0.65 + Math.random() * 0.4,
        maxLife: 1.05,
        color: palette[i % palette.length],
      });
    }
  }

  function handlePointerDown(e) {
    e.preventDefault();
    const pt = toLogical(e.clientX, e.clientY);

    // 1. Top utility buttons
    if (hitRect(pt.x, pt.y, UI.soundBtn)) {
      sfx.muted = !sfx.muted;
      if (!sfx.muted) sfx.play('silicone_release', 0.6, 1.15);
      return;
    }
    if (hitRect(pt.x, pt.y, UI.bagBtn)) {
      state.bagMode = !state.bagMode;
      sfx.playBag(0.9);
      haptic(6);
      return;
    }

    // 2. Context pills (Softness feel & Recoat wax)
    if (hitRect(pt.x, pt.y, UI.feelPill)) {
      state.feelIndex = (state.feelIndex + 1) % FEEL_MODES.length;
      sfx.play('silicone_release', 0.55, 1.08);
      haptic(5);
      return;
    }
    if (currentToy().id === 'crisp' && state.shellIntactRatio < 0.96 && hitRect(pt.x, pt.y, UI.recoatPill)) {
      buildToyGeometry('crisp');
      sfx.play('silicone_release', 0.7, 1.25);
      haptic(10);
      return;
    }

    // 3. Bottom 4-toy dock
    for (const slot of UI.dockSlots) {
      if (hitRect(pt.x, pt.y, slot)) {
        if (state.toyIndex !== slot.index) {
          state.toyIndex = slot.index;
          buildToyGeometry(currentToy().id);
          sfx.play(currentToy().physics.pressSfx, 0.7, 1.08);
          haptic(8);
        }
        return;
      }
    }

    // 4. Squishy touch registration
    const { gx, gy } = logicalToGrid(pt.x, pt.y);
    const onToy = isPointOnToy(gx, gy) || (pt.x > DRAW_X && pt.x < DRAW_X + DRAW_SIZE && pt.y > DRAW_Y && pt.y < DRAW_Y + DRAW_SIZE);
    pointers.set(e.pointerId, {
      x: pt.x,
      y: pt.y,
      gx,
      gy,
      prevGx: gx,
      prevGy: gy,
      holdTime: 0,
      onToy,
    });

    if (onToy) {
      state.hintAlpha = Math.max(0, state.hintAlpha - 0.65);
      state.squishCount += 1;
      state.bagFocusX = pt.x;
      state.bagFocusY = pt.y;
      state.bagCrinkleEnergy = Math.min(1, state.bagCrinkleEnergy + 0.75);
      const phys = getActivePhysics();
      sfx.play(phys.pressSfx, 0.78, 0.94 + Math.random() * 0.14);
      if (state.bagMode) sfx.playBag(0.75);
      haptic(10);
    }
  }

  function handlePointerMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const pt = toLogical(e.clientX, e.clientY);
    const { gx, gy } = logicalToGrid(pt.x, pt.y);
    const moveDist = Math.hypot(gx - p.gx, gy - p.gy);
    p.prevGx = p.gx;
    p.prevGy = p.gy;
    p.x = pt.x;
    p.y = pt.y;
    p.gx = gx;
    p.gy = gy;

    if (p.onToy && moveDist > 0.2) {
      state.bagFocusX = pt.x;
      state.bagFocusY = pt.y;
      state.bagCrinkleEnergy = Math.min(1, state.bagCrinkleEnergy + moveDist * 0.06);
      state.rubAccum += moveDist;
      if (state.rubAccum > 14) {
        state.rubAccum = 0;
        const speedNorm = clamp(moveDist / 8, 0, 1);
        const phys = getActivePhysics();
        sfx.play(phys.pressSfx, 0.28 + speedNorm * 0.28, 0.88 + speedNorm * 0.32);
        if (state.bagMode) sfx.playBag(0.45 + speedNorm * 0.45);
      }
    }
  }

  function handlePointerUp(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (p.onToy && p.holdTime > 0.06) {
      const phys = getActivePhysics();
      if (phys.releaseSfx) {
        const depthBonus = clamp(p.holdTime * 1.4, 0, 1);
        sfx.play(phys.releaseSfx, 0.48 + depthBonus * 0.32, 0.92 + depthBonus * 0.22);
      }
      if (state.bagMode) sfx.playBag(0.5);
      haptic(6);
    }
    pointers.delete(e.pointerId);
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);

  // ---------- 2.5D Soft-Body Physics Step ----------
  function stepPhysics(dt) {
    const phys = getActivePhysics();
    const isCrisp = currentToy().id === 'crisp';
    if (state.crackCooldown > 0) state.crackCooldown -= dt;

    // 1. Apply active pointer forces (single-finger deep press + knead, multi-touch pinch!)
    const activeList = [];
    for (const p of pointers.values()) {
      p.holdTime += dt;
      if (p.onToy) activeList.push(p);
    }

    for (const p of activeList) {
      const gx = p.gx;
      const gy = p.gy;
      const mdx = clamp(gx - p.prevGx, -6, 6);
      const mdy = clamp(gy - p.prevGy, -6, 6);
      // Gradually clear prev delta so holding still doesn't keep shearing
      p.prevGx = lerp(p.prevGx, gx, 0.55);
      p.prevGy = lerp(p.prevGy, gy, 0.55);

      // Hold-to-press-deeper ramp (feels like sinking thumb into real silicone/mochi!)
      const holdDepth = 0.48 + 0.52 * smoothstep(0.0, 0.36, p.holdTime);
      const pressR = 23.0;
      const outerR = 39.0;

      const minX = Math.max(1, Math.floor(gx - outerR));
      const maxX = Math.min(GRID - 2, Math.ceil(gx + outerR));
      const minY = Math.max(1, Math.floor(gy - outerR));
      const maxY = Math.min(GRID - 2, Math.ceil(gy + outerR));

      let crackedThisFrame = 0;

      for (let y = minY; y <= maxY; y++) {
        const dy = y - gy;
        const dy2 = dy * dy;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - gx;
          const d2 = dx * dx + dy2;
          if (d2 > outerR * outerR) continue;
          const i = y * GRID + x;
          if (restH[i] <= 0.01) continue;

          const d = Math.sqrt(d2);

          // Crisp wax shell fracture under finger pressure!
          if (isCrisp && shellMap[i] > 0.05 && d < pressR * 0.92) {
            const crackForce = (1.0 - d / (pressR * 0.92)) * holdDepth * (0.65 + crackNoise[i] * 0.9);
            if (crackForce > 0.36) {
              const prevSh = shellMap[i];
              shellMap[i] = Math.max(0, shellMap[i] - crackForce * dt * 8.5);
              if (prevSh > 0.45 && shellMap[i] <= 0.45) {
                crackedThisFrame++;
              }
            }
          }

          // Intact wax resists slightly until cracked; exposed jam is ultra-soft
          const shellStiff = isCrisp ? (1.0 - shellMap[i] * 0.42) : 1.0;

          if (d < pressR) {
            const u = d / pressR;
            const falloff = (1 - u * u) * (1 - u * u);
            const targetDip = -phys.pressStrength * holdDepth * falloff * shellStiff;
            // Smoothly sink down into finger pit
            const diff = targetDip - defH[i];
            if (diff < 0) {
              defH[i] += diff * Math.min(1, dt * 22);
              velH[i] *= 0.65;
            }
            // Radial outward squeeze (volume conservation!) + sticky lateral drag
            if (d > 0.5) {
              const pushOut = falloff * holdDepth * 2.2 * shellStiff;
              dispX[i] = clamp(dispX[i] + ((dx / d) * pushOut * dt * 7 + mdx * falloff * phys.dragStick), -18, 18);
              dispY[i] = clamp(dispY[i] + ((dy / d) * pushOut * dt * 7 + mdy * falloff * phys.dragStick), -18, 18);
            }
          } else {
            // Outer volume-conservation bulge ring!
            const u = (d - pressR) / (outerR - pressR);
            const ring = Math.sin(u * Math.PI);
            const bulge = 0.24 * phys.pressStrength * holdDepth * ring * shellStiff;
            if (defH[i] < bulge) {
              defH[i] += (bulge - defH[i]) * Math.min(1, dt * 11);
            }
            const pushOut = ring * holdDepth * 1.4 * shellStiff;
            dispX[i] = clamp(dispX[i] + (dx / d) * pushOut * dt * 5, -18, 18);
            dispY[i] = clamp(dispY[i] + (dy / d) * pushOut * dt * 5, -18, 18);
          }
        }
      }

      if (crackedThisFrame > 2 && state.crackCooldown <= 0) {
        state.crackCooldown = 0.095;
        sfx.playCrack(clamp(crackedThisFrame / 18, 0.3, 1));
        spawnWaxShards(p.x, p.y, Math.min(10, 4 + Math.floor(crackedThisFrame / 5)));
        haptic(14);
      }
    }

    // 2. Two-finger Pinch & Squeeze (real Poisson volume deformation!)
    if (activeList.length >= 2) {
      const p1 = activeList[0];
      const p2 = activeList[1];
      const mx = (p1.gx + p2.gx) * 0.5;
      const my = (p1.gy + p2.gy) * 0.5;
      const vx = p2.gx - p1.gx;
      const vy = p2.gy - p1.gy;
      const span = Math.max(12, Math.hypot(vx, vy));
      const ax = vx / span;
      const ay = vy / span;
      // Perpendicular axis (bulge direction!)
      const px = -ay;
      const py = ax;
      const pinchStrength = clamp((88 - span) / 68, 0, 1);

      if (pinchStrength > 0.02) {
        const rad = 52;
        const minX = Math.max(1, Math.floor(mx - rad));
        const maxX = Math.min(GRID - 2, Math.ceil(mx + rad));
        const minY = Math.max(1, Math.floor(my - rad));
        const maxY = Math.min(GRID - 2, Math.ceil(my + rad));
        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const dx = x - mx;
            const dy = y - my;
            const d = Math.hypot(dx, dy);
            if (d > rad) continue;
            const i = y * GRID + x;
            if (restH[i] <= 0.01) continue;
            const falloff = (1 - d / rad);
            const along = dx * ax + dy * ay;
            const perp = dx * px + dy * py;
            // Compress along pinch axis, bulge outward along perpendicular axis & upward!
            const targetUx = (-along * ax * 0.34 + perp * px * 0.28) * pinchStrength * falloff;
            const targetUy = (-along * ay * 0.34 + perp * py * 0.28) * pinchStrength * falloff;
            dispX[i] = lerp(dispX[i], clamp(targetUx, -18, 18), Math.min(1, dt * 10));
            dispY[i] = lerp(dispY[i], clamp(targetUy, -18, 18), Math.min(1, dt * 10));
            defH[i] += 0.28 * pinchStrength * falloff * falloff * dt * 6;
          }
        }
      }
    }

    // 3. Spring-Wave Integration + Neighbor Coupling (Height + Lateral)
    const kR = phys.kRestore;
    const kS = phys.kSpread;
    const dampH = Math.pow(phys.damping, dt * 60);
    const lR = phys.latRestore;
    const lS = phys.latSpread;
    const dampL = Math.pow(phys.latDamp, dt * 60);

    let compSum = 0;
    let shellTotal = 0;
    let shellNow = 0;

    for (let y = 1; y < GRID - 1; y++) {
      const row = y * GRID;
      for (let x = 1; x < GRID - 1; x++) {
        const i = row + x;
        if (restH[i] <= 0.005) {
          nextDefH[i] = 0;
          nextDispX[i] = 0;
          nextDispY[i] = 0;
          continue;
        }

        // Laplacian neighbor average for silky continuous soft-body wave
        const lapH = (defH[i - 1] + defH[i + 1] + defH[i - GRID] + defH[i + GRID]) * 0.25 - defH[i];
        const accH = -defH[i] * kR + lapH * kS;
        velH[i] = (velH[i] + accH * dt) * dampH;
        nextDefH[i] = clamp(defH[i] + velH[i] * dt, -0.92, 0.55);

        const lapX = (dispX[i - 1] + dispX[i + 1] + dispX[i - GRID] + dispX[i + GRID]) * 0.25 - dispX[i];
        const lapY = (dispY[i - 1] + dispY[i + 1] + dispY[i - GRID] + dispY[i + GRID]) * 0.25 - dispY[i];
        velX[i] = (velX[i] + (-dispX[i] * lR + lapX * lS) * dt) * dampL;
        velY[i] = (velY[i] + (-dispY[i] * lR + lapY * lS) * dt) * dampL;
        nextDispX[i] = clamp(dispX[i] + velX[i] * dt, -20, 20);
        nextDispY[i] = clamp(dispY[i] + velY[i] * dt, -20, 20);

        if (nextDefH[i] < 0) compSum += -nextDefH[i];
        if (isCrisp) {
          shellTotal++;
          shellNow += shellMap[i];
        }
      }
    }

    defH.set(nextDefH);
    dispX.set(nextDispX);
    dispY.set(nextDispY);

    state.totalCompression = lerp(state.totalCompression, clamp(compSum / 260, 0, 1.4), Math.min(1, dt * 10));
    if (isCrisp && shellTotal > 0) {
      state.shellIntactRatio = shellNow / shellTotal;
    }

    // Reactive kawaii face squint when pressed
    const targetSquint = state.totalCompression > 0.16 ? 1 : 0;
    state.faceSquint = lerp(state.faceSquint, targetSquint, Math.min(1, dt * 14));
    state.bagCrinkleEnergy = Math.max(0, state.bagCrinkleEnergy - dt * 2.4);

    // Update falling wax shards
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.life -= dt;
      if (s.life <= 0) {
        shards.splice(i, 1);
        continue;
      }
      s.vy += 420 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vrot * dt;
    }
  }

  // ---------- 2.5D Per-Pixel Studio Normal-Mapped Renderer ----------
  // Normalized key light (top-left-front) & warm rim light (bottom-right)
  const L1X = -0.44, L1Y = -0.54, L1Z = 0.718;
  const H1X = -0.24, H1Y = -0.30, H1Z = 0.923; // Half-vector for Blinn-Phong
  const L2X = 0.56, L2Y = 0.46, L2Z = 0.688;

  function renderSquishyBuffer() {
    const toy = currentToy();
    const isCrisp = toy.id === 'crisp';
    const zScale = toy.physics.zScale;
    const sssR = toy.sssRgb[0];
    const sssG = toy.sssRgb[1];
    const sssB = toy.sssRgb[2];

    for (let y = 0; y < GRID; y++) {
      const row = y * GRID;
      for (let x = 0; x < GRID; x++) {
        const i = row + x;
        const p = i * 4;

        // Inverse-warp sample coordinate using lateral displacement field!
        const sx = x - dispX[i];
        const sy = y - dispY[i];
        const ix = sx | 0;
        const iy = sy | 0;
        if (ix < 1 || ix >= GRID - 2 || iy < 1 || iy >= GRID - 2) {
          simPixels[p + 3] = 0;
          continue;
        }
        const fx = sx - ix;
        const fy = sy - iy;
        const si = iy * GRID + ix;
        // Bilinear alpha coverage for buttery-smooth anti-aliased silhouettes!
        const m00 = maskMap[si];
        const m10 = maskMap[si + 1];
        const m01 = maskMap[si + GRID];
        const m11 = maskMap[si + GRID + 1];
        const cov = (m00 * (1 - fx) + m10 * fx) * (1 - fy) + (m01 * (1 - fx) + m11 * fx) * fy;
        if (cov <= 0.01) {
          simPixels[p + 3] = 0;
          continue;
        }

        // Effective deformed height & 3D surface normal from neighbors
        const dh = defH[i];
        const hL = restH[si - 1] + defH[i - 1];
        const hR = restH[si + 1] + defH[i + 1];
        const hU = restH[si - GRID] + defH[i - GRID];
        const hD = restH[si + GRID] + defH[i + GRID];

        let nx = (hL - hR) * zScale;
        let ny = (hU - hD) * zScale;
        let nz = 1.0;
        const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.0);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        // Material albedo + gloss (handles Crisp Wax shell vs exposed jam core!)
        let ar = baseR[si];
        let ag = baseG[si];
        let ab = baseB[si];
        let gl = glossMap[si];
        let sss = sssMap[si];

        if (isCrisp) {
          const sh = shellMap[si];
          if (sh < 0.99) {
            // Smooth reveal of translucent jam core + bright crisp fracture edge
            const edgeGlow = sh > 0.12 && sh < 0.86 ? (1.0 - Math.abs(sh - 0.5) * 2.5) : 0;
            ar = lerp(innerR[si], ar, sh) + Math.max(0, edgeGlow) * 65;
            ag = lerp(innerG[si], ag, sh) + Math.max(0, edgeGlow) * 65;
            ab = lerp(innerB[si], ab, sh) + Math.max(0, edgeGlow) * 65;
            gl = lerp(0.86, gl, sh);
            sss = lerp(0.72, sss, sh);
          }
        }

        // Diffuse lighting (soft wrapped Lambert for plush silicone/mochi look)
        const ndl1 = Math.max(0, (nx * L1X + ny * L1Y + nz * L1Z + 0.34) / 1.34);
        const ndl2 = Math.max(0, nx * L2X + ny * L2Y + nz * L2Z);

        // Ambient occlusion inside deep finger indentation pits!
        const pitAO = dh < 0 ? clamp(1.0 + dh * 0.44, 0.56, 1.0) : 1.0;

        // Subsurface scattering & Fresnel rim glow
        const fresnel = (1.0 - nz) * (1.0 - nz);
        const sssAmt = sss * (0.22 + fresnel * 0.55 + Math.max(0, dh) * 0.35);

        // Blinn-Phong dual-lobe specular (broad satin sheen + crisp glossy highlight)
        const ndh = Math.max(0, nx * H1X + ny * H1Y + nz * H1Z);
        const specBroad = Math.pow(ndh, 12) * gl * 0.24;
        const specCrisp = Math.pow(ndh, 48) * gl * 0.68;
        const spec = (specBroad + specCrisp) * 255;

        const light = (0.48 + ndl1 * 0.52 + ndl2 * 0.14) * pitAO;
        const outR = ar * light + sssR * sssAmt * 0.32 + spec;
        const outG = ag * light + sssG * sssAmt * 0.32 + spec;
        const outB = ab * light + sssB * sssAmt * 0.32 + spec;

        simPixels[p] = outR > 255 ? 255 : outR < 0 ? 0 : outR;
        simPixels[p + 1] = outG > 255 ? 255 : outG < 0 ? 0 : outG;
        simPixels[p + 2] = outB > 255 ? 255 : outB < 0 ? 0 : outB;
        simPixels[p + 3] = cov * 255;
      }
    }

    simCtx.putImageData(simImg, 0, 0);
  }

  // ---------- Main Canvas Render Layers ----------
  function drawBackground() {
    const toy = currentToy();
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, toy.bgTop);
    bg.addColorStop(1, toy.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Soft studio overhead vignette / tabletop glow
    const spot = ctx.createRadialGradient(CENTER_X, TOY_CY - 20, 30, CENTER_X, TOY_CY, 290);
    spot.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    spot.addColorStop(0.65, 'rgba(255, 255, 255, 0.18)');
    spot.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);
  }

  function drawContactShadow() {
    const toy = currentToy();
    const [sr, sg, sb] = toy.shadowRgb;
    const spread = 1 + state.totalCompression * 0.10;
    const alpha = 0.24 + state.totalCompression * 0.08;
    ctx.save();
    ctx.translate(CENTER_X, TOY_CY + 108);
    ctx.scale(spread, 0.42 * spread);
    const g = ctx.createRadialGradient(0, 0, 18, 0, 0, 148);
    g.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, ${alpha})`);
    g.addColorStop(0.65, `rgba(${sr}, ${sg}, ${sb}, ${alpha * 0.38})`);
    g.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 148, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function sampleDisplacementAt(nx, ny) {
    const gx = clamp(Math.round((nx * 0.5 + 0.5) * (GRID - 1)), 0, GRID - 1);
    const gy = clamp(Math.round((ny * 0.5 + 0.5) * (GRID - 1)), 0, GRID - 1);
    const i = gy * GRID + gx;
    const scale = DRAW_SIZE / (GRID - 1);
    return {
      dx: dispX[i] * scale,
      dy: dispY[i] * scale,
      dh: defH[i],
    };
  }

  function drawToyDetails() {
    const toy = currentToy();
    ctx.save();

    if (toy.id === 'catpaw') {
      // Suspended micro-glitter sparkles that move with the silicone!
      for (const sp of sparkles) {
        const d = sampleDisplacementAt(sp.nx, sp.ny);
        const sx = CENTER_X + sp.nx * (DRAW_SIZE * 0.48) + d.dx;
        const sy = TOY_CY + sp.ny * (DRAW_SIZE * 0.48) + d.dy;
        const tw = 0.45 + 0.55 * Math.sin(state.time * 3.2 + sp.phase);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.72 * tw})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sp.size * (0.8 + tw * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (toy.id === 'daifuku' || toy.id === 'pudding') {
      // Cute reactive kawaii face warped by the soft-body displacement!
      const faceNy = toy.id === 'daifuku' ? 0.14 : 0.18;
      const d = sampleDisplacementAt(0, faceNy);
      const fx = CENTER_X + d.dx * 0.9;
      const fy = TOY_CY + faceNy * (DRAW_SIZE * 0.5) + d.dy * 0.9;
      const squishY = clamp(1.0 + d.dh * 0.45, 0.65, 1.2);
      const squishX = clamp(1.0 - d.dh * 0.25, 0.85, 1.3);

      ctx.translate(fx, fy);
      ctx.scale(squishX, squishY);
      ctx.strokeStyle = '#5c3c36';
      ctx.fillStyle = '#5c3c36';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';

      if (state.faceSquint > 0.45) {
        // Happy > < squint when being squished!
        ctx.beginPath();
        ctx.moveTo(-36, -8);
        ctx.lineTo(-24, -1);
        ctx.lineTo(-36, 6);
        ctx.moveTo(36, -8);
        ctx.lineTo(24, -1);
        ctx.lineTo(36, 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 6, 7.5, 0, Math.PI);
        ctx.stroke();
      } else {
        // Glossy cute eyes
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(side * 28, -2, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(side * 28 - 2, -4, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#5c3c36';
        }
        // Soft w-smile
        ctx.beginPath();
        ctx.arc(-5, 6, 5, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.arc(5, 6, 5, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }
    }

    // Falling wax shards for 脆皮爆浆
    for (const s of shards) {
      ctx.save();
      ctx.globalAlpha = clamp(s.life / s.maxLife, 0, 1);
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.moveTo(0, -s.size);
      ctx.lineTo(s.size * 0.85, s.size * 0.4);
      ctx.lineTo(-s.size * 0.65, s.size * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawPvcBagOverlay() {
    if (!state.bagMode) return;
    ctx.save();
    const bx = 34;
    const by = 188;
    const bw = W - 68;
    const bh = 424;

    // 1. Subtle translucent plastic bag body
    drawRoundRect(bx, by, bw, bh, 22);
    const bagGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bagGrad.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
    bagGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.04)');
    bagGrad.addColorStop(0.7, 'rgba(225, 245, 255, 0.14)');
    bagGrad.addColorStop(1, 'rgba(255, 255, 255, 0.26)');
    ctx.fillStyle = bagGrad;
    ctx.fill();

    // Heat-sealed outer & inner seams
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.stroke();

    drawRoundRect(bx + 9, by + 34, bw - 18, bh - 43, 14);
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.stroke();

    // Top zip-lock rail + red/pink accent line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(bx + 12, by + 24);
    ctx.lineTo(bx + bw - 12, by + 24);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(240, 120, 156, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx + 12, by + 28);
    ctx.lineTo(bx + bw - 12, by + 28);
    ctx.stroke();

    // Glossy diagonal specular ribbons across the PVC pouch
    ctx.save();
    drawRoundRect(bx, by, bw, bh, 22);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.moveTo(bx - 20, by + 110);
    ctx.lineTo(bx + 135, by - 10);
    ctx.lineTo(bx + 185, by - 10);
    ctx.lineTo(bx - 20, by + 170);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.moveTo(bx + bw - 150, by + bh + 10);
    ctx.lineTo(bx + bw + 20, by + bh - 140);
    ctx.lineTo(bx + bw + 20, by + bh - 95);
    ctx.lineTo(bx + bw - 105, by + bh + 10);
    ctx.closePath();
    ctx.fill();

    // Dynamic finger-centered plastic crinkle reflections when squishing!
    if (state.bagCrinkleEnergy > 0.03) {
      const e = state.bagCrinkleEnergy;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * e})`;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2 + 0.4;
        const r1 = 22 + (k % 2) * 8;
        const r2 = 58 + e * 44 + (k % 3) * 14;
        ctx.beginPath();
        ctx.moveTo(state.bagFocusX + Math.cos(ang) * r1, state.bagFocusY + Math.sin(ang) * r1);
        ctx.quadraticCurveTo(
          state.bagFocusX + Math.cos(ang + 0.14) * ((r1 + r2) * 0.52),
          state.bagFocusY + Math.sin(ang + 0.14) * ((r1 + r2) * 0.52),
          state.bagFocusX + Math.cos(ang) * r2,
          state.bagFocusY + Math.sin(ang) * r2
        );
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.restore();
  }

  // ---------- Minimalist Zero-Anxiety HUD ----------
  function drawDockMiniIcon(id, x, y) {
    ctx.save();
    if (id === 'catpaw') {
      ctx.fillStyle = '#ffe5ee';
      ctx.strokeStyle = '#f09cb6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y + 5, 15, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8bb0';
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 8, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      const toes = [[-12, -5], [-4.5, -11], [4.5, -11], [12, -5]];
      for (const [tx, ty] of toes) {
        ctx.beginPath();
        ctx.arc(x + tx, y + ty, 4.0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'daifuku') {
      ctx.fillStyle = '#fff9f2';
      ctx.strokeStyle = '#e8c4b4';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y + 5, 17, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4d63';
      ctx.beginPath();
      ctx.arc(x, y - 6, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6ec478';
      ctx.beginPath();
      ctx.ellipse(x, y - 1.5, 6.5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'crisp') {
      const g = ctx.createLinearGradient(x - 14, y - 12, x + 14, y + 14);
      g.addColorStop(0, '#c8eaff');
      g.addColorStop(1, '#cbbdff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y + 2, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 6);
      ctx.lineTo(x + 1, y + 1);
      ctx.lineTo(x - 4, y + 9);
      ctx.moveTo(x + 1, y + 1);
      ctx.lineTo(x + 8, y - 3);
      ctx.stroke();
    } else if (id === 'pudding') {
      ctx.fillStyle = '#ffe28a';
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 13);
      ctx.lineTo(x - 12, y - 8);
      ctx.quadraticCurveTo(x, y - 14, x + 12, y - 8);
      ctx.lineTo(x + 16, y + 13);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#994b1e';
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 3);
      ctx.quadraticCurveTo(x - 6, y + 2, x, y - 2);
      ctx.quadraticCurveTo(x + 6, y + 2, x + 12, y - 3);
      ctx.lineTo(x + 11, y - 9);
      ctx.quadraticCurveTo(x, y - 14, x - 11, y - 9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHUD() {
    const toy = currentToy();
    ctx.save();

    // 1. Clean Top-Left Title & Subtle Tactile Subtitle
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5c4146';
    ctx.font = '800 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(toy.name, 28, 56);

    ctx.fillStyle = 'rgba(116, 86, 94, 0.78)';
    ctx.font = '500 13px "PingFang SC", sans-serif';
    ctx.fillText(toy.subtitle, 28, 84);

    // 2. Top-Right Minimal Frosted Buttons: 隔袋捏 & 声音
    const drawIconBtn = (r, icon, active, badge) => {
      drawRoundRect(r.x, r.y, r.w, r.h, 15);
      ctx.fillStyle = active ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.62)';
      ctx.fill();
      ctx.lineWidth = active ? 2 : 1.2;
      ctx.strokeStyle = active ? toy.accent : 'rgba(255, 255, 255, 0.9)';
      ctx.stroke();
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5c4146';
      ctx.fillText(icon, r.x + r.w / 2, r.y + r.h / 2 + 1);
      if (badge) {
        ctx.font = '700 9px "PingFang SC", sans-serif';
        ctx.fillStyle = active ? toy.accent : 'rgba(116, 86, 94, 0.72)';
        ctx.fillText(badge, r.x + r.w / 2, r.y + r.h + 11);
      }
    };
    drawIconBtn(UI.bagBtn, '🛍️', state.bagMode, state.bagMode ? '隔袋中' : '隔袋捏');
    drawIconBtn(UI.soundBtn, sfx.muted ? '🔇' : '🔊', !sfx.muted, sfx.muted ? '静音' : '音效');

    // 3. First-time Gentle Gesture Prompt (fades out cleanly after first squish)
    if (state.hintAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = state.hintAlpha * (0.72 + 0.28 * Math.sin(state.time * 3.2));
      drawRoundRect(CENTER_X - 134, 588, 268, 34, 17);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.fill();
      ctx.fillStyle = '#6e4e54';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('长按压出指印 · 拖动揉捏 · 双指挤扁', CENTER_X, 605);
      ctx.restore();
    }

    // 4. Context Pills (Softness Preset + Crisp Wax Recoat)
    const showRecoat = toy.id === 'crisp' && state.shellIntactRatio < 0.96;
    const feelRect = showRecoat
      ? { x: CENTER_X - 122, y: 634, w: 130, h: 34 }
      : { x: CENTER_X - 68, y: 634, w: 136, h: 34 };
    UI.feelPill.x = feelRect.x;
    UI.feelPill.w = feelRect.w;

    drawRoundRect(feelRect.x, feelRect.y, feelRect.w, feelRect.h, 17);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.stroke();
    ctx.fillStyle = '#6b4f56';
    ctx.font = '600 12.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`手感：${FEEL_MODES[state.feelIndex].label}`, feelRect.x + feelRect.w / 2, feelRect.y + 17);

    if (showRecoat) {
      const rr = { x: CENTER_X + 18, y: 634, w: 104, h: 34 };
      UI.recoatPill.x = rr.x;
      UI.recoatPill.w = rr.w;
      drawRoundRect(rr.x, rr.y, rr.w, rr.h, 17);
      ctx.fillStyle = toy.accent;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12.5px "PingFang SC", sans-serif';
      ctx.fillText('✨ 重新裹蜡', rr.x + rr.w / 2, rr.y + 17);
    }

    // 5. Bottom 4-Squishy Frosted Cream Dock
    drawRoundRect(22, 678, W - 44, 102, 26);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.stroke();

    UI.dockSlots.forEach((slot, idx) => {
      const t = TOYS[idx];
      const active = state.toyIndex === idx;
      drawRoundRect(slot.x, slot.y, slot.w, slot.h, 18);
      ctx.fillStyle = active ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.36)';
      ctx.fill();
      ctx.lineWidth = active ? 2.2 : 1.0;
      ctx.strokeStyle = active ? t.accent : 'rgba(255, 255, 255, 0.72)';
      ctx.stroke();

      drawDockMiniIcon(t.id, slot.x + slot.w / 2, slot.y + 34);
      ctx.font = active ? '700 13.5px "PingFang SC", sans-serif' : '500 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#4f353b' : 'rgba(116, 86, 94, 0.8)';
      ctx.fillText(t.short, slot.x + slot.w / 2, slot.y + 70);
    });

    ctx.restore();
  }

  // ---------- Main Animation Loop ----------
  let lastTs = performance.now();

  function loop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    state.time += dt;

    stepPhysics(dt);
    renderSquishyBuffer();

    drawBackground();
    drawContactShadow();

    // Draw smooth bilinearly-upscaled 2.5D volumetric squishy
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(simCanvas, DRAW_X, DRAW_Y, DRAW_SIZE, DRAW_SIZE);
    ctx.restore();

    drawToyDetails();
    drawPvcBagOverlay();
    drawHUD();

    requestAnimationFrame(loop);
  }

  // Verification / Audit Hook
  window.__SQUISHY_STUDIO__ = {
    getState: () => ({
      toy: currentToy().id,
      feel: FEEL_MODES[state.feelIndex].id,
      bagMode: state.bagMode,
      squishCount: state.squishCount,
      totalCompression: Number(state.totalCompression.toFixed(3)),
      shellIntactRatio: Number(state.shellIntactRatio.toFixed(3)),
    }),
    selectToy: (id) => {
      const idx = TOYS.findIndex((t) => t.id === id);
      if (idx >= 0) {
        state.toyIndex = idx;
        buildToyGeometry(id);
      }
    },
    toggleBag: (val) => {
      state.bagMode = typeof val === 'boolean' ? val : !state.bagMode;
    },
  };

  requestAnimationFrame(loop);
})();
