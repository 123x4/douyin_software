/**
 * 《赛博捏捏乐 / 解压泡泡工坊》 — Pure Canvas 2D 9:16 Vertical Game
 * Designed for Douyin Xiaozhan (抖音小站):
 * - 100% Canvas 2D rendering (zero DOM UI inside the game)
 * - Polyphonic `new Audio(src)` sound pool (compatible with real Douyin devices)
 * - 4 tactile materials: 脆皮果冻 (24-node soft-body), 彩虹气泡 (5x6 honeycomb),
 *   赛博木鱼 (zen percussion), 荧光史莱姆 (32-node viscous elastic blob)
 * - 30s Challenge Mode + Endless Free Mode + Fever x2 + Shareable Result Card
 */
(() => {
  'use strict';

  const W = 450;
  const H = 800;
  const CENTER_X = W / 2;
  const CENTER_Y = 420;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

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

  // ---------- Audio Manager (Douyin Xiaozhan `new Audio` compatible) ----------
  const SOUND_FILES = {
    jelly: './assets/audio/jelly_squish.wav',
    crack: './assets/audio/crisp_crack.wav',
    pop1: './assets/audio/bubble_pop_1.wav',
    pop2: './assets/audio/bubble_pop_2.wav',
    pop3: './assets/audio/bubble_pop_3.wav',
    woodfish: './assets/audio/woodfish_knock.wav',
    slime: './assets/audio/slime_squelch.wav',
    fever: './assets/audio/fever_fanfare.wav',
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
      // Inside Douyin Xiaozhan runtime, prefer native `new Audio(path)` adapter;
      // in mobile/desktop browsers, use WebAudio AudioBuffer for <5ms zero-latency polyphony.
      this.preferHtmlAudio = typeof window.dy !== 'undefined' || typeof window.tt !== 'undefined';

      const embedded = window.__EMBEDDED_AUDIO__ || {};
      this.sources = {};
      for (const [key, relPath] of Object.entries(SOUND_FILES)) {
        const src = embedded[key] || relPath;
        this.sources[key] = src;
        if (this.preferHtmlAudio) {
          const pool = [];
          const poolSize = key.startsWith('pop') ? 5 : 3;
          for (let i = 0; i < poolSize; i++) {
            const a = new Audio(src);
            a.preload = 'auto';
            pool.push(a);
          }
          this.pools[key] = pool;
          this.indices[key] = 0;
        }
      }

      this._bindUnlock();
      // Pre-decode all 8 WAV buffers into RAM immediately (works even while AudioContext is suspended)
      // so the very first tap on mobile is 0ms instant!
      try { this._ensureCtx(); } catch (_) {}
    }

    _ensureCtx() {
      if (this.preferHtmlAudio) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          try {
            this.ctx = new AC({ latencyHint: 'interactive' });
          } catch (_) {
            try { this.ctx = new AC(); } catch (__) {}
          }
        }
      }
      if (this.ctx && !this.decodingStarted) {
        this.decodingStarted = true;
        this._decodeAll();
      }
      return this.ctx;
    }

    _dataUriToArrayBuffer(dataUri) {
      const comma = dataUri.indexOf(',');
      const b64 = comma >= 0 ? dataUri.slice(comma + 1) : dataUri;
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return bytes.buffer;
    }

    async _decodeAll() {
      const ac = this.ctx;
      if (!ac) return;
      for (const [key, src] of Object.entries(this.sources)) {
        try {
          let ab;
          if (src.startsWith('data:')) {
            ab = this._dataUriToArrayBuffer(src);
          } else {
            const resp = await fetch(src);
            ab = await resp.arrayBuffer();
          }
          // Callback-compatible decodeAudioData for older iOS Safari
          const buf = await new Promise((resolve, reject) => {
            const p = ac.decodeAudioData(ab.slice(0), resolve, reject);
            if (p && typeof p.then === 'function') p.then(resolve, reject);
          });
          this.buffers[key] = buf;
        } catch (_) {
          // Fallback to HTMLAudio for this key if decode fails
          if (!this.pools[key]) {
            const a = new Audio(src);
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
          // Play 1-sample silent buffer synchronously in user gesture to unlock iOS/WeChat WebAudio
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
      window.addEventListener('click', onGesture, { passive: true, capture: true });
    }

    play(key, volume = 0.85, rate = 1.0) {
      if (this.muted) return;

      // Primary path for Web / Mobile browsers: zero-latency AudioBufferSourceNode
      if (!this.preferHtmlAudio) {
        const ac = this._ensureCtx();
        if (ac) {
          if (ac.state === 'suspended') {
            try { ac.resume().catch(() => {}); } catch (_) {}
          }
          const buf = this.buffers[key];
          if (buf) {
            try {
              const srcNode = ac.createBufferSource();
              srcNode.buffer = buf;
              srcNode.playbackRate.value = rate;
              const gainNode = ac.createGain();
              gainNode.gain.value = Math.max(0, Math.min(1, volume));
              srcNode.connect(gainNode);
              gainNode.connect(ac.destination);
              srcNode.start(0);
              return;
            } catch (_) {}
          }
        }
      }

      // Douyin Xiaozhan native adapter path or fallback HTMLAudio pool
      let pool = this.pools[key];
      if (!pool) {
        const src = this.sources[key];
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
        audio.volume = Math.max(0, Math.min(1, volume));
        audio.currentTime = 0;
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }

    playPop(combo = 0) {
      const keys = ['pop1', 'pop2', 'pop3'];
      const pitchShift = 0.96 + (combo % 6) * 0.025;
      this.play(keys[combo % 3], 0.85, pitchShift);
    }
  }

  const sfx = new SoundManager();

  // ---------- Utility Helpers ----------
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }
  function rand(min, max) {
    return min + Math.random() * (max - min);
  }
  function hitRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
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

  // ---------- Game State ----------
  const MATERIALS = [
    { id: 'jelly', label: '果冻', color: '#ff5eb8', accent: '#62f5ff' },
    { id: 'bubble', label: '气泡', color: '#7cf5ff', accent: '#d87bff' },
    { id: 'woodfish', label: '木鱼', color: '#ffd466', accent: '#48f7b8' },
    { id: 'slime', label: '史莱姆', color: '#45f7b0', accent: '#6ea8ff' },
  ];

  const state = {
    time: 0,
    material: 'jelly',
    mode: 'challenge', // 'challenge' (30s) | 'free' (endless)
    started: false,
    finished: false,
    timeLeft: 30.0,
    score: 0,
    displayScore: 0,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    comboPopScale: 1,
    fever: 0, // 0..100
    feverActive: false,
    feverTimer: 0,
    autoPlay: false,
    autoTimer: 0,
    shake: 0,
    meritCount: 0,
    materialHits: { jelly: 0, bubble: 0, woodfish: 0, slime: 0 },
    pointer: { down: false, x: CENTER_X, y: CENTER_Y, prevX: CENTER_X, prevY: CENTER_Y, draggingSlime: false },
    hintAlpha: 1,
    resultAnim: 0,
  };

  // ---------- Ambient Particles / Effects ----------
  const bgMotes = Array.from({ length: 28 }, () => ({
    x: rand(0, W),
    y: rand(0, H),
    r: rand(1.2, 3.6),
    vy: rand(-14, -4),
    vx: rand(-5, 5),
    alpha: rand(0.15, 0.5),
    hue: rand(180, 330),
  }));

  const particles = [];
  const ripples = [];
  const floatTexts = [];
  const confetti = [];

  function spawnRipple(x, y, color, maxR = 78) {
    ripples.push({ x, y, r: 8, maxR, alpha: 0.95, color });
  }

  let floatLane = 0;
  function spawnFloatText(x, y, text, color = '#ffffff', size = 22) {
    // Spread rapid popups cleanly across 3 horizontal lanes and avoid vertical overlap
    const laneOffsets = [-38, 0, 38];
    let fx = clamp(x + laneOffsets[floatLane % 3] + rand(-8, 8), 72, W - 72);
    let fy = y;
    floatLane += 1;
    for (const existing of floatTexts) {
      if (Math.abs(existing.x - fx) < 76 && Math.abs(existing.y - fy) < 28) {
        fy -= 28;
      }
    }
    fy = Math.max(216, fy);
    floatTexts.push({
      x: fx,
      y: fy,
      vy: -64,
      text,
      color,
      size,
      life: 0.92,
      maxLife: 0.92,
      scale: 0.62,
    });
  }

  function spawnBurst(x, y, colors, count = 14, speedMin = 70, speedMax = 240, shape = 'circle') {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + rand(-0.22, 0.22);
      const spd = rand(speedMin, speedMax);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - rand(10, 50),
        size: rand(3.2, 8.2),
        color: colors[i % colors.length],
        life: rand(0.45, 0.85),
        maxLife: 0.85,
        rot: rand(0, Math.PI * 2),
        vrot: rand(-8, 8),
        shape: i % 3 === 0 ? 'star' : shape,
      });
    }
  }

  function spawnConfetti() {
    confetti.length = 0;
    const palette = ['#ff5eb8', '#62f5ff', '#ffd466', '#45f7b0', '#b784ff', '#ffffff'];
    for (let i = 0; i < 65; i++) {
      confetti.push({
        x: rand(30, W - 30),
        y: rand(-120, 140),
        vx: rand(-65, 65),
        vy: rand(80, 220),
        w: rand(6, 12),
        h: rand(4, 8),
        rot: rand(0, Math.PI * 2),
        vrot: rand(-9, 9),
        color: palette[i % palette.length],
      });
    }
  }

  // ---------- Score & Combo Engine ----------
  function registerHit(x, y, basePoints, matId, customText, textColor) {
    if (state.finished) return;
    if (!state.started) {
      state.started = true;
    }
    state.hintAlpha = Math.max(0, state.hintAlpha - 0.5);
    state.combo += 1;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    state.comboTimer = 2.0;
    state.comboPopScale = 1.38;
    state.materialHits[matId] = (state.materialHits[matId] || 0) + 1;

    const mult = (state.feverActive ? 2 : 1) * (1 + Math.min(2.0, Math.floor(state.combo / 10) * 0.25));
    const pts = Math.round(basePoints * mult);
    state.score += pts;

    if (!state.feverActive) {
      state.fever = Math.min(100, state.fever + (basePoints >= 50 ? 11 : 4.2));
      if (state.fever >= 100) {
        triggerFever();
      }
    }

    const label = customText || `+${pts}`;
    spawnFloatText(x, y - 16, label, textColor || (state.feverActive ? '#ffe66d' : '#ffffff'), customText ? 21 : 20);
  }

  function triggerFever() {
    state.feverActive = true;
    state.feverTimer = 5.5;
    state.shake = 10;
    sfx.play('fever', 0.9);
    spawnRipple(CENTER_X, CENTER_Y, '#ffe66d', 230);
    spawnBurst(CENTER_X, CENTER_Y, ['#ff5eb8', '#62f5ff', '#ffe66d', '#45f7b0'], 28, 120, 340, 'star');
    spawnFloatText(CENTER_X, CENTER_Y - 120, '🌈 狂热解压 x2 !', '#ffe66d', 28);
  }

  // ---------- MATERIAL 1: 脆皮果冻 (24-Node Soft-Body + Outer Ring Bubbles) ----------
  const JELLY_NODES = 24;
  const JELLY_RADIUS = 104;
  const jelly = {
    cx: CENTER_X,
    cy: CENTER_Y - 6,
    nodes: [],
    shellHp: 3, // 3..0 crisp sugar shell integrity
    shellRegenTimer: 0,
    squintTimer: 0,
    blinkTimer: 2.5,
    blinking: false,
    ringBubbles: [],
  };

  function initJelly() {
    jelly.nodes = [];
    for (let i = 0; i < JELLY_NODES; i++) {
      const ang = (Math.PI * 2 * i) / JELLY_NODES;
      // Squircle shape (n=3.4) for juicy jelly cube look
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const r = JELLY_RADIUS / Math.pow(Math.pow(Math.abs(ca), 3.4) + Math.pow(Math.abs(sa), 3.4), 1 / 3.4);
      const bx = jelly.cx + ca * r;
      const by = jelly.cy + sa * r;
      jelly.nodes.push({ x: bx, y: by, bx, by, vx: 0, vy: 0 });
    }
    // 10 decorative interactive iridescent bubbles framing the jelly cube
    const ringAngles = [
      -2.55, -2.05, -1.08, -0.58,
      -0.12, 0.42, 0.96, 2.18, 2.72, 3.26
    ];
    jelly.ringBubbles = ringAngles.map((ang, i) => {
      const rad = i % 2 === 0 ? 172 : 162;
      return {
        x: jelly.cx + Math.cos(ang) * rad * 0.96,
        y: jelly.cy + Math.sin(ang) * rad * 1.06,
        baseX: jelly.cx + Math.cos(ang) * rad * 0.96,
        baseY: jelly.cy + Math.sin(ang) * rad * 1.06,
        r: rand(22, 30),
        phase: rand(0, Math.PI * 2),
        popped: false,
        respawn: 0,
        scale: 1,
        hue: (i * 36 + 180) % 360,
      };
    });
  }
  initJelly();

  function squishJelly(px, py, strength = 1.0, isDrag = false) {
    let hit = false;
    for (const n of jelly.nodes) {
      const dx = n.x - px;
      const dy = n.y - py;
      const d = Math.hypot(dx, dy);
      if (d < 135) {
        hit = true;
        const falloff = Math.pow(1 - d / 135, 1.4);
        const nx = d > 1 ? dx / d : 0;
        const ny = d > 1 ? dy / d : 0;
        // Push outward/inward for real soft-body ripple
        const push = (isDrag ? 160 : 540) * falloff * strength;
        n.vx += nx * push + (jelly.cx - px) * 0.65 * falloff;
        n.vy += ny * push + (jelly.cy - py) * 0.65 * falloff;
      }
    }
    if (!hit) return false;

    jelly.squintTimer = 0.34;
    if (!isDrag) {
      state.shake = Math.max(state.shake, 4.5);
      spawnRipple(px, py, '#62f5ff', 85);
      if (jelly.shellHp > 0) {
        jelly.shellHp -= 1;
        if (jelly.shellHp === 0) {
          // Crisp shell shatter!
          sfx.play('crack', 0.95);
          jelly.shellRegenTimer = 3.2;
          state.shake = 8.5;
          spawnBurst(jelly.cx, jelly.cy, ['#ffffff', '#9df9ff', '#ffb3e6', '#ffe66d'], 24, 110, 310, 'shard');
          registerHit(px, py, 80, 'jelly', '✨ 脆皮暴击 +80', '#ffe66d');
        } else {
          sfx.play('crack', 0.72);
          sfx.play('jelly', 0.65);
          spawnBurst(px, py, ['#ffffff', '#9df9ff', '#ff77c8'], 10, 60, 180, 'shard');
          registerHit(px, py, 25, 'jelly', '咔嚓!', '#9df9ff');
        }
      } else {
        sfx.play('jelly', 0.88);
        spawnBurst(px, py, ['#ff6ec7', '#62f5ff', '#ffe66d', '#ffffff'], 12, 65, 195, 'circle');
        registerHit(px, py, 18, 'jelly');
      }
    }
    return true;
  }

  function updateJelly(dt) {
    const t = state.time;
    // Breathing idle animation
    const breathe = 1 + Math.sin(t * 2.6) * 0.025;
    // Spring-mass physics
    const kBase = 155;
    const kNeighbor = 95;
    const damping = Math.pow(0.06, dt);

    for (let i = 0; i < JELLY_NODES; i++) {
      const n = jelly.nodes[i];
      const prev = jelly.nodes[(i - 1 + JELLY_NODES) % JELLY_NODES];
      const next = jelly.nodes[(i + 1) % JELLY_NODES];
      const targetX = jelly.cx + (n.bx - jelly.cx) * breathe;
      const targetY = jelly.cy + (n.by - jelly.cy) * breathe;

      let fx = (targetX - n.x) * kBase;
      let fy = (targetY - n.y) * kBase;

      // Neighbor spring smoothing (keeps surface silky & rubbery)
      const midX = (prev.x + next.x) * 0.5;
      const midY = (prev.y + next.y) * 0.5;
      const restMidX = (prev.bx + next.bx) * 0.5;
      const restMidY = (prev.by + next.by) * 0.5;
      fx += ((midX - n.x) - (restMidX - n.bx)) * kNeighbor;
      fy += ((midY - n.y) - (restMidY - n.by)) * kNeighbor;

      n.vx = (n.vx + fx * dt) * damping;
      n.vy = (n.vy + fy * dt) * damping;
    }
    for (const n of jelly.nodes) {
      n.x += n.vx * dt;
      n.y += n.vy * dt;
    }

    if (jelly.squintTimer > 0) jelly.squintTimer -= dt;
    jelly.blinkTimer -= dt;
    if (jelly.blinkTimer <= 0) {
      jelly.blinking = !jelly.blinking;
      jelly.blinkTimer = jelly.blinking ? 0.13 : rand(2.2, 4.4);
    }

    if (jelly.shellHp === 0) {
      jelly.shellRegenTimer -= dt;
      if (jelly.shellRegenTimer <= 0) {
        jelly.shellHp = 3;
        spawnRipple(jelly.cx, jelly.cy, '#9df9ff', 135);
      }
    }

    // Surrounding ring bubbles
    for (const b of jelly.ringBubbles) {
      b.x = b.baseX + Math.cos(t * 1.4 + b.phase) * 5;
      b.y = b.baseY + Math.sin(t * 1.8 + b.phase) * 6;
      if (b.popped) {
        b.respawn -= dt;
        if (b.respawn <= 0) {
          b.popped = false;
          b.scale = 0.05;
        }
      } else if (b.scale < 1) {
        b.scale = Math.min(1, b.scale + dt * 4.2);
      }
    }
  }

  function drawJelly() {
    // 1. Draw surrounding iridescent bubbles
    for (const b of jelly.ringBubbles) {
      if (!b.popped) drawSoapBubble(b.x, b.y, b.r * b.scale, b.hue, false);
    }

    // 2. Soft floor glow shadow
    ctx.save();
    const glow = ctx.createRadialGradient(jelly.cx, jelly.cy + 16, 20, jelly.cx, jelly.cy + 16, 158);
    glow.addColorStop(0, state.feverActive ? 'rgba(255, 224, 102, 0.42)' : 'rgba(255, 94, 184, 0.36)');
    glow.addColorStop(0.6, 'rgba(98, 245, 255, 0.14)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(jelly.cx, jelly.cy + 16, 158, 0, Math.PI * 2);
    ctx.fill();

    // 3. Smooth closed quadratic spline around the 24 soft-body nodes
    const traceSoftBody = (scale = 1, ox = 0, oy = 0) => {
      const pts = jelly.nodes.map((n) => ({
        x: jelly.cx + (n.x - jelly.cx) * scale + ox,
        y: jelly.cy + (n.y - jelly.cy) * scale + oy,
      }));
      ctx.beginPath();
      const firstMidX = (pts[pts.length - 1].x + pts[0].x) * 0.5;
      const firstMidY = (pts[pts.length - 1].y + pts[0].y) * 0.5;
      ctx.moveTo(firstMidX, firstMidY);
      for (let i = 0; i < pts.length; i++) {
        const next = pts[(i + 1) % pts.length];
        const mx = (pts[i].x + next.x) * 0.5;
        const my = (pts[i].y + next.y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.closePath();
    };

    // Main translucent jelly body
    traceSoftBody(1, 0, 0);
    const bodyGrad = ctx.createLinearGradient(jelly.cx - 110, jelly.cy - 110, jelly.cx + 110, jelly.cy + 110);
    if (state.feverActive) {
      bodyGrad.addColorStop(0, 'rgba(130, 250, 255, 0.92)');
      bodyGrad.addColorStop(0.5, 'rgba(255, 110, 205, 0.92)');
      bodyGrad.addColorStop(1, 'rgba(255, 224, 102, 0.92)');
    } else {
      bodyGrad.addColorStop(0, 'rgba(116, 245, 255, 0.86)');
      bodyGrad.addColorStop(0.35, 'rgba(255, 128, 208, 0.88)');
      bodyGrad.addColorStop(0.75, 'rgba(246, 72, 166, 0.92)');
      bodyGrad.addColorStop(1, 'rgba(148, 86, 255, 0.92)');
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Rim lighting
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.stroke();

    // Inner subsurface translucent core (gives 3D jelly cube depth)
    traceSoftBody(0.72, 0, 4);
    const coreGrad = ctx.createRadialGradient(jelly.cx - 22, jelly.cy - 26, 8, jelly.cx, jelly.cy, 85);
    coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    coreGrad.addColorStop(0.55, 'rgba(255, 122, 204, 0.28)');
    coreGrad.addColorStop(1, 'rgba(98, 245, 255, 0.12)');
    ctx.fillStyle = coreGrad;
    ctx.fill();

    // Glossy top-left specular crescent
    ctx.save();
    traceSoftBody(0.95, 0, 0);
    ctx.clip();
    const specGrad = ctx.createLinearGradient(jelly.cx - 95, jelly.cy - 105, jelly.cx + 20, jelly.cy + 10);
    specGrad.addColorStop(0, 'rgba(255,255,255,0.68)');
    specGrad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    specGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = specGrad;
    ctx.beginPath();
    ctx.ellipse(jelly.cx - 34, jelly.cy - 62, 62, 24, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Sugar Shell glaze + crack lines when shellHp > 0
    if (jelly.shellHp > 0) {
      ctx.strokeStyle = 'rgba(220, 252, 255, 0.55)';
      ctx.lineWidth = 2.2;
      if (jelly.shellHp <= 2) {
        // Draw sparkling sugar crack lines
        ctx.beginPath();
        ctx.moveTo(jelly.cx - 65, jelly.cy - 55);
        ctx.lineTo(jelly.cx - 28, jelly.cy - 22);
        ctx.lineTo(jelly.cx - 42, jelly.cy + 12);
        ctx.moveTo(jelly.cx - 28, jelly.cy - 22);
        ctx.lineTo(jelly.cx + 8, jelly.cy - 34);
        ctx.stroke();
      }
      if (jelly.shellHp === 1) {
        ctx.beginPath();
        ctx.moveTo(jelly.cx + 58, jelly.cy - 40);
        ctx.lineTo(jelly.cx + 24, jelly.cy + 4);
        ctx.lineTo(jelly.cx + 46, jelly.cy + 48);
        ctx.moveTo(jelly.cx + 24, jelly.cy + 4);
        ctx.lineTo(jelly.cx - 12, jelly.cy + 36);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Crisp shell status mini badge right above jelly
    if (jelly.shellHp > 0) {
      ctx.font = 'bold 12px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(205, 250, 255, 0.85)';
      const dots = '◆'.repeat(jelly.shellHp) + '◇'.repeat(3 - jelly.shellHp);
      ctx.fillText(`脆皮糖壳 ${dots}`, jelly.cx, jelly.cy - 122);
    }

    // 4. Cute reactive kawaii face (tracks average node center)
    let avgX = 0, avgY = 0;
    for (const n of jelly.nodes) { avgX += n.x; avgY += n.y; }
    avgX /= JELLY_NODES;
    avgY /= JELLY_NODES;

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 92, 168, 0.45)';
    ctx.beginPath();
    ctx.ellipse(avgX - 38, avgY + 12, 13, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(avgX + 38, avgY + 12, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.strokeStyle = '#2d114d';
    ctx.fillStyle = '#2d114d';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    if (jelly.squintTimer > 0) {
      // Happy > < squint when squished!
      ctx.beginPath();
      ctx.moveTo(avgX - 32, avgY - 12);
      ctx.lineTo(avgX - 20, avgY - 5);
      ctx.lineTo(avgX - 32, avgY + 2);
      ctx.moveTo(avgX + 32, avgY - 12);
      ctx.lineTo(avgX + 20, avgY - 5);
      ctx.lineTo(avgX + 32, avgY + 2);
      ctx.stroke();
    } else if (jelly.blinking) {
      ctx.beginPath();
      ctx.moveTo(avgX - 32, avgY - 5);
      ctx.lineTo(avgX - 18, avgY - 5);
      ctx.moveTo(avgX + 18, avgY - 5);
      ctx.lineTo(avgX + 32, avgY - 5);
      ctx.stroke();
    } else {
      for (const side of [-1, 1]) {
        const ex = avgX + side * 25;
        const ey = avgY - 6;
        ctx.beginPath();
        ctx.arc(ex, ey, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 2.6, ey - 2.6, 3.1, 0, Math.PI * 2);
        ctx.arc(ex + 2.5, ey + 2.2, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d114d';
      }
    }
    // Cute mouth
    ctx.beginPath();
    if (jelly.squintTimer > 0) {
      ctx.arc(avgX, avgY + 8, 9, 0, Math.PI);
    } else {
      ctx.arc(avgX - 5, avgY + 9, 5, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.arc(avgX + 5, avgY + 9, 5, 0.1 * Math.PI, 0.9 * Math.PI);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ---------- MATERIAL 2: 彩虹解压泡泡膜 (5×6 Honeycomb) ----------
  const bubblePad = {
    cells: [],
    clearedWaves: 0,
    refillTimer: 0,
  };

  function initBubblePad() {
    bubblePad.cells = [];
    const cols = 5;
    const rows = 6;
    const spacingX = 70;
    const spacingY = 60;
    const startY = 264;
    const goldIndex = Math.floor(Math.random() * cols * rows);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const offsetX = r % 2 === 1 ? spacingX * 0.32 : -spacingX * 0.16;
      const startX = CENTER_X - ((cols - 1) * spacingX) / 2 + offsetX;
      for (let c = 0; c < cols; c++) {
        bubblePad.cells.push({
          x: startX + c * spacingX,
          y: startY + r * spacingY,
          r: 28,
          popped: false,
          scale: 0.05,
          delay: (r * 0.045) + (c * 0.025),
          hue: (r * 42 + c * 28 + 190) % 360,
          golden: idx === goldIndex,
        });
        idx++;
      }
    }
  }
  initBubblePad();

  function popBubbleAt(px, py) {
    let poppedAny = false;
    for (const b of bubblePad.cells) {
      if (!b.popped && b.scale > 0.5 && dist(px, py, b.x, b.y) <= b.r + 6) {
        b.popped = true;
        poppedAny = true;
        sfx.playPop(state.combo);
        spawnRipple(b.x, b.y, b.golden ? '#ffe66d' : `hsl(${b.hue}, 95%, 72%)`, 62);
        spawnBurst(
          b.x,
          b.y,
          b.golden ? ['#ffe66d', '#ffffff', '#ff9f43'] : [`hsl(${b.hue}, 95%, 72%)`, '#ffffff', '#62f5ff'],
          b.golden ? 18 : 10,
          60,
          190
        );
        if (b.golden) {
          state.shake = 6;
          registerHit(b.x, b.y, 100, 'bubble', '⭐ 金泡暴击 +100', '#ffe66d');
        } else {
          registerHit(b.x, b.y, 16, 'bubble');
        }
      }
    }
    if (poppedAny && bubblePad.cells.every((c) => c.popped)) {
      bubblePad.clearedWaves += 1;
      bubblePad.refillTimer = 0.55;
      sfx.play('fever', 0.85);
      state.shake = 7.5;
      spawnBurst(CENTER_X, CENTER_Y, ['#62f5ff', '#ff5eb8', '#ffe66d', '#45f7b0'], 24, 100, 300, 'star');
      registerHit(CENTER_X, CENTER_Y - 20, 300, 'bubble', '🎉 全屏清零 +300!', '#ffe66d');
    }
    return poppedAny;
  }

  function updateBubblePad(dt) {
    if (bubblePad.refillTimer > 0) {
      bubblePad.refillTimer -= dt;
      if (bubblePad.refillTimer <= 0) initBubblePad();
    }
    for (const b of bubblePad.cells) {
      if (b.delay > 0) {
        b.delay -= dt;
      } else if (!b.popped && b.scale < 1) {
        b.scale = Math.min(1, b.scale + dt * 5.2);
      }
    }
  }

  function drawSoapBubble(x, y, r, hue, golden) {
    if (r <= 1) return;
    ctx.save();
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.08, x, y, r);
    if (golden) {
      grad.addColorStop(0, 'rgba(255, 255, 240, 0.92)');
      grad.addColorStop(0.45, 'rgba(255, 214, 70, 0.55)');
      grad.addColorStop(0.85, 'rgba(255, 140, 40, 0.65)');
      grad.addColorStop(1, 'rgba(255, 245, 180, 0.95)');
    } else {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
      grad.addColorStop(0.55, `hsla(${hue}, 90%, 65%, 0.16)`);
      grad.addColorStop(0.84, `hsla(${(hue + 55) % 360}, 95%, 72%, 0.44)`);
      grad.addColorStop(1, `hsla(${(hue + 110) % 360}, 100%, 85%, 0.85)`);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Iridescent rim
    ctx.lineWidth = golden ? 2.4 : 1.6;
    ctx.strokeStyle = golden ? 'rgba(255, 242, 160, 0.92)' : `hsla(${hue}, 100%, 82%, 0.72)`;
    ctx.stroke();

    // Glossy specular crescent
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.34, y - r * 0.34, r * 0.28, r * 0.13, -0.75, 0, Math.PI * 2);
    ctx.fill();

    // Secondary bottom-right reflection dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(x + r * 0.34, y + r * 0.36, r * 0.1, 0, Math.PI * 2);
    ctx.fill();

    if (golden) {
      ctx.fillStyle = '#fff9d6';
      ctx.font = `bold ${Math.round(r * 0.8)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', x, y + 1);
    }
    ctx.restore();
  }

  function drawBubblePad() {
    // Glass tray backdrop
    ctx.save();
    drawRoundRect(26, 224, W - 52, 386, 28);
    ctx.fillStyle = 'rgba(28, 20, 62, 0.52)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(130, 220, 255, 0.24)';
    ctx.stroke();

    for (const b of bubblePad.cells) {
      if (b.popped) {
        // Sunken dimple socket
        ctx.fillStyle = 'rgba(12, 8, 30, 0.42)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        drawSoapBubble(b.x, b.y, b.r * b.scale, b.hue, b.golden);
      }
    }
    ctx.restore();
  }

  // ---------- MATERIAL 3: 赛博电子木鱼 (Zen Percussion) ----------
  const ZEN_PHRASES = [
    '功德 +1', '功德 +1', '焦虑 -99', '好运 +1',
    '水逆退散', '暴富 +1', '烦恼清零', '情绪稳定 +10'
  ];

  const woodfish = {
    cx: CENTER_X,
    cy: CENTER_Y + 20,
    scaleX: 1,
    scaleY: 1,
    malletAngle: -0.55,
    malletVel: 0,
    glow: 0,
    holdTimer: 0,
  };

  function strikeWoodfish(px, py) {
    woodfish.scaleX = 1.18;
    woodfish.scaleY = 0.84;
    woodfish.malletAngle = 0.05;
    woodfish.glow = 1.0;
    state.meritCount += 1;
    state.shake = Math.max(state.shake, 3.8);

    const isCrit = state.meritCount % 10 === 0;
    sfx.play('woodfish', isCrit ? 0.98 : 0.84);
    spawnRipple(woodfish.cx, woodfish.cy, isCrit ? '#ffe66d' : '#48f7b8', isCrit ? 175 : 130);
    spawnBurst(
      woodfish.cx,
      woodfish.cy - 28,
      isCrit ? ['#ffe66d', '#ffffff', '#ff9f43'] : ['#48f7b8', '#62f5ff', '#ffe66d'],
      isCrit ? 18 : 9,
      70,
      200,
      'star'
    );
    const phrase = isCrit ? '✨ 暴击 功德 +10' : ZEN_PHRASES[state.meritCount % ZEN_PHRASES.length];
    registerHit(
      px || woodfish.cx,
      (py || woodfish.cy) - 55,
      isCrit ? 60 : 20,
      'woodfish',
      phrase,
      isCrit ? '#ffe66d' : '#7efce0'
    );
  }

  function updateWoodfish(dt) {
    woodfish.scaleX = lerp(woodfish.scaleX, 1, Math.min(1, dt * 14));
    woodfish.scaleY = lerp(woodfish.scaleY, 1, Math.min(1, dt * 14));
    woodfish.malletAngle = lerp(woodfish.malletAngle, -0.58, Math.min(1, dt * 10));
    woodfish.glow = Math.max(0, woodfish.glow - dt * 2.8);

    // Hold-to-rapid-knock
    if (state.pointer.down && !state.finished && state.material === 'woodfish') {
      if (dist(state.pointer.x, state.pointer.y, woodfish.cx, woodfish.cy) < 150) {
        woodfish.holdTimer += dt;
        if (woodfish.holdTimer >= 0.19) {
          woodfish.holdTimer = 0;
          strikeWoodfish(woodfish.cx, woodfish.cy - 10);
        }
      }
    } else {
      woodfish.holdTimer = 0;
    }
  }

  function drawWoodfish() {
    ctx.save();
    // Zen lotus halo behind woodfish
    const haloR = 135 + woodfish.glow * 28 + Math.sin(state.time * 2.5) * 6;
    const halo = ctx.createRadialGradient(woodfish.cx, woodfish.cy, 25, woodfish.cx, woodfish.cy, haloR);
    halo.addColorStop(0, `rgba(72, 247, 184, ${0.28 + woodfish.glow * 0.3})`);
    halo.addColorStop(0.55, `rgba(255, 212, 102, ${0.15 + woodfish.glow * 0.18})`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(woodfish.cx, woodfish.cy, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Rotating sacred cyber ring
    ctx.save();
    ctx.translate(woodfish.cx, woodfish.cy);
    ctx.rotate(state.time * 0.35);
    ctx.strokeStyle = 'rgba(255, 218, 120, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 132, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Woodfish body with squash & stretch
    ctx.save();
    ctx.translate(woodfish.cx, woodfish.cy);
    ctx.scale(woodfish.scaleX, woodfish.scaleY);

    // Base cushion
    ctx.fillStyle = 'rgba(255, 196, 86, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 74, 96, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 218, 120, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main sculpted cyber-jade woodfish dome
    const bodyGrad = ctx.createLinearGradient(-90, -85, 90, 75);
    bodyGrad.addColorStop(0, '#72ffe0');
    bodyGrad.addColorStop(0.45, '#19c2a8');
    bodyGrad.addColorStop(1, '#10586e');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-104, 24);
    ctx.bezierCurveTo(-110, -56, -48, -94, 10, -90);
    ctx.bezierCurveTo(78, -86, 114, -34, 108, 24);
    ctx.bezierCurveTo(104, 62, 64, 72, 0, 72);
    ctx.bezierCurveTo(-68, 72, -100, 62, -104, 24);
    ctx.closePath();
    ctx.fill();

    // Gold neon rim
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(255, 224, 128, 0.88)';
    ctx.stroke();

    // Iconic hollow woodfish slit + round resonance hole
    ctx.fillStyle = '#0c1f30';
    ctx.beginPath();
    ctx.moveTo(-98, 24);
    ctx.quadraticCurveTo(-20, 34, 42, 16);
    ctx.quadraticCurveTo(-20, 12, -98, 16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(44, 14, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd466';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Glossy highlight arc
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-26, -50, 44, 16, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Articulated Wooden Mallet (top-right pivot)
    ctx.save();
    ctx.translate(woodfish.cx + 128, woodfish.cy - 102);
    ctx.rotate(woodfish.malletAngle);
    // Handle
    ctx.strokeStyle = '#f5c77e';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-105, 36);
    ctx.stroke();
    // Glowing striker head
    const headGrad = ctx.createRadialGradient(-110, 34, 4, -106, 38, 22);
    headGrad.addColorStop(0, '#fff7cc');
    headGrad.addColorStop(0.6, '#ffbe55');
    headGrad.addColorStop(1, '#d97228');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(-106, 38, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Live merit counter badge (placed cleanly below woodfish so upward zen popups never overlap it)
    drawRoundRect(woodfish.cx - 122, woodfish.cy + 112, 244, 30, 15);
    ctx.fillStyle = 'rgba(20, 18, 48, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 218, 120, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe89c';
    ctx.fillText(`今日功德：${state.meritCount} · 长按连敲`, woodfish.cx, woodfish.cy + 128);
    ctx.restore();
  }

  // ---------- MATERIAL 4: 流体荧光史莱姆 (32-Node Viscous Stretchable Blob) ----------
  const SLIME_NODES = 32;
  const SLIME_RADIUS = 112;
  const slime = {
    cx: CENTER_X,
    cy: CENTER_Y + 6,
    nodes: [],
    glitters: [],
    pullCooldown: 0,
  };

  function initSlime() {
    slime.nodes = [];
    for (let i = 0; i < SLIME_NODES; i++) {
      const ang = (Math.PI * 2 * i) / SLIME_NODES;
      const r = SLIME_RADIUS * (0.94 + 0.08 * Math.sin(ang * 3));
      const bx = slime.cx + Math.cos(ang) * r;
      const by = slime.cy + Math.sin(ang) * r;
      slime.nodes.push({ x: bx, y: by, bx, by, vx: 0, vy: 0 });
    }
    slime.glitters = Array.from({ length: 22 }, () => {
      const a = rand(0, Math.PI * 2);
      const rad = rand(12, SLIME_RADIUS * 0.72);
      return {
        ox: Math.cos(a) * rad,
        oy: Math.sin(a) * rad,
        size: rand(2.5, 6.2),
        color: Math.random() > 0.45 ? '#ffffff' : Math.random() > 0.5 ? '#ffe66d' : '#ff8ae2',
        phase: rand(0, Math.PI * 2),
      };
    });
  }
  initSlime();

  function interactSlime(px, py, isDrag) {
    let touched = false;
    for (const n of slime.nodes) {
      const d = dist(px, py, n.x, n.y);
      if (d < 130) {
        touched = true;
        const falloff = 1 - d / 130;
        if (isDrag) {
          // Sticky elastic pull toward finger!
          n.vx += (px - n.x) * 14 * falloff;
          n.vy += (py - n.y) * 14 * falloff;
        } else {
          // Wet poke ripple outward
          const ang = Math.atan2(n.y - py, n.x - px);
          n.vx += Math.cos(ang) * 320 * falloff;
          n.vy += Math.sin(ang) * 320 * falloff;
        }
      }
    }
    if (touched && slime.pullCooldown <= 0) {
      slime.pullCooldown = isDrag ? 0.16 : 0.08;
      sfx.play('slime', isDrag ? 0.7 : 0.88);
      spawnRipple(px, py, '#45f7b0', 74);
      spawnBurst(px, py, ['#45f7b0', '#62f5ff', '#ffffff', '#ffe66d'], isDrag ? 6 : 12, 45, 160);
      registerHit(px, py, isDrag ? 12 : 22, 'slime', isDrag ? '拉丝~' : '啵叽!', '#7efce0');
    }
    return touched;
  }

  function updateSlime(dt) {
    if (slime.pullCooldown > 0) slime.pullCooldown -= dt;
    const t = state.time;
    const kBase = 48; // Softer, gooier than jelly
    const kNeighbor = 135;
    const damping = Math.pow(0.08, dt);

    for (let i = 0; i < SLIME_NODES; i++) {
      const n = slime.nodes[i];
      const prev = slime.nodes[(i - 1 + SLIME_NODES) % SLIME_NODES];
      const next = slime.nodes[(i + 1) % SLIME_NODES];
      const wave = 1 + 0.035 * Math.sin(t * 2.2 + i * 0.55);
      const tx = slime.cx + (n.bx - slime.cx) * wave;
      const ty = slime.cy + (n.by - slime.cy) * wave;

      let fx = (tx - n.x) * kBase;
      let fy = (ty - n.y) * kBase;
      const midX = (prev.x + next.x) * 0.5;
      const midY = (prev.y + next.y) * 0.5;
      fx += (midX - n.x) * kNeighbor;
      fy += (midY - n.y) * kNeighbor;

      n.vx = (n.vx + fx * dt) * damping;
      n.vy = (n.vy + fy * dt) * damping;
    }
    for (const n of slime.nodes) {
      n.x += n.vx * dt;
      n.y += n.vy * dt;
    }
  }

  function drawSlime() {
    ctx.save();
    // Ambient neon puddle glow
    const glow = ctx.createRadialGradient(slime.cx, slime.cy, 30, slime.cx, slime.cy, 170);
    glow.addColorStop(0, 'rgba(69, 247, 176, 0.34)');
    glow.addColorStop(0.65, 'rgba(110, 168, 255, 0.14)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(slime.cx, slime.cy, 170, 0, Math.PI * 2);
    ctx.fill();

    // Smooth closed spline
    ctx.beginPath();
    const last = slime.nodes[SLIME_NODES - 1];
    const first = slime.nodes[0];
    ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
    for (let i = 0; i < SLIME_NODES; i++) {
      const curr = slime.nodes[i];
      const next = slime.nodes[(i + 1) % SLIME_NODES];
      ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(slime.cx - 34, slime.cy - 42, 16, slime.cx, slime.cy, 155);
    grad.addColorStop(0, 'rgba(182, 255, 224, 0.94)');
    grad.addColorStop(0.42, 'rgba(56, 238, 178, 0.88)');
    grad.addColorStop(0.78, 'rgba(72, 158, 255, 0.88)');
    grad.addColorStop(1, 'rgba(155, 92, 255, 0.92)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(220, 255, 245, 0.78)';
    ctx.stroke();

    // Suspended glitter stars inside clipped slime
    ctx.save();
    ctx.clip();
    let avgDx = 0, avgDy = 0;
    for (const n of slime.nodes) { avgDx += (n.x - n.bx); avgDy += (n.y - n.by); }
    avgDx /= SLIME_NODES;
    avgDy /= SLIME_NODES;

    for (const g of slime.glitters) {
      const gx = slime.cx + g.ox + avgDx * 1.2 + Math.sin(state.time * 1.7 + g.phase) * 5;
      const gy = slime.cy + g.oy + avgDy * 1.2 + Math.cos(state.time * 1.5 + g.phase) * 5;
      ctx.fillStyle = g.color;
      ctx.globalAlpha = 0.55 + 0.4 * Math.sin(state.time * 4 + g.phase);
      drawStarPath(gx, gy, g.size, g.size * 0.42, 4);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Wet glossy sheen ribbons
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(slime.cx - 38 + avgDx * 0.4, slime.cy - 54 + avgDy * 0.4, 48, 16, -0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(slime.cx + 42 + avgDx * 0.4, slime.cy + 46 + avgDy * 0.4, 28, 10, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.font = 'bold 14px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(182, 255, 224, 0.85)';
    ctx.fillText('按住拖动任意拉扯 · 点击戳泡泡', slime.cx, slime.cy - 134);
    ctx.restore();
  }

  // ---------- UI Layout Hitboxes (Logical 450x800) ----------
  const UI = {
    modeBtn: { x: 382, y: 102, w: 46, h: 46 },
    soundBtn: { x: 382, y: 158, w: 46, h: 46 },
    dockSlots: MATERIALS.map((m, i) => ({
      id: m.id,
      x: 34 + i * 97,
      y: 642,
      w: 88,
      h: 92,
    })),
    autoBtn: { x: 112, y: 748, w: 118, h: 36 },
    resetBtn: { x: 242, y: 748, w: 96, h: 36 },
    // Result modal buttons
    replayBtn: { x: 64, y: 572, w: 152, h: 52 },
    freeModeBtn: { x: 234, y: 572, w: 152, h: 52 },
  };

  // ---------- Reset & Mode Helpers ----------
  function resetGame(targetMode) {
    if (targetMode) state.mode = targetMode;
    state.started = false;
    state.finished = false;
    state.timeLeft = 30.0;
    state.score = 0;
    state.displayScore = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.comboTimer = 0;
    state.fever = 0;
    state.feverActive = false;
    state.feverTimer = 0;
    state.meritCount = 0;
    state.resultAnim = 0;
    state.hintAlpha = 1;
    state.materialHits = { jelly: 0, bubble: 0, woodfish: 0, slime: 0 };
    jelly.shellHp = 3;
    initBubblePad();
  }

  // ---------- Input Handling ----------
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  function handlePointerDown(px, py) {
    state.pointer.down = true;
    state.pointer.x = px;
    state.pointer.y = py;
    state.pointer.prevX = px;
    state.pointer.prevY = py;

    // 1. Result screen buttons
    if (state.finished) {
      if (hitRect(px, py, UI.replayBtn)) {
        sfx.playPop(1);
        resetGame('challenge');
        return;
      }
      if (hitRect(px, py, UI.freeModeBtn)) {
        sfx.playPop(2);
        resetGame('free');
        state.started = true;
        state.hintAlpha = 0;
        return;
      }
      return;
    }

    // 2. Top-right utility buttons
    if (hitRect(px, py, UI.soundBtn)) {
      sfx.muted = !sfx.muted;
      if (!sfx.muted) sfx.playPop(2);
      return;
    }
    if (hitRect(px, py, UI.modeBtn)) {
      sfx.playPop(1);
      resetGame(state.mode === 'challenge' ? 'free' : 'challenge');
      spawnFloatText(CENTER_X, 230, state.mode === 'free' ? '∞ 已切换：自由无限捏' : '⏱️ 已切换：30秒解压挑战', '#62f5ff', 19);
      return;
    }

    // 3. Bottom material dock
    for (const slot of UI.dockSlots) {
      if (hitRect(px, py, slot)) {
        if (state.material !== slot.id) {
          state.material = slot.id;
          sfx.playPop(2);
          spawnRipple(slot.x + slot.w / 2, slot.y + slot.h / 2, '#62f5ff', 58);
        }
        return;
      }
    }

    // 4. Bottom Auto & Reset pills
    if (hitRect(px, py, UI.autoBtn)) {
      state.autoPlay = !state.autoPlay;
      sfx.playPop(0);
      spawnFloatText(CENTER_X, 615, state.autoPlay ? '⚡ 自动解压已开启' : '已关闭自动解压', '#9df9ff', 17);
      return;
    }
    if (hitRect(px, py, UI.resetBtn)) {
      sfx.playPop(1);
      resetGame(state.mode);
      return;
    }

    // 5. Playfield interaction
    if (state.material === 'jelly') {
      // Check ring bubbles first
      for (const b of jelly.ringBubbles) {
        if (!b.popped && dist(px, py, b.x, b.y) <= b.r + 8) {
          b.popped = true;
          b.respawn = 2.6;
          sfx.playPop(state.combo);
          spawnRipple(b.x, b.y, `hsl(${b.hue}, 95%, 74%)`, 58);
          spawnBurst(b.x, b.y, [`hsl(${b.hue}, 95%, 74%)`, '#ffffff'], 10, 55, 160);
          registerHit(b.x, b.y, 15, 'jelly');
          return;
        }
      }
      squishJelly(px, py, 1.0, false);
    } else if (state.material === 'bubble') {
      popBubbleAt(px, py);
    } else if (state.material === 'woodfish') {
      if (py > 210 && py < 620) strikeWoodfish(px, py);
    } else if (state.material === 'slime') {
      state.pointer.draggingSlime = interactSlime(px, py, false);
    }
  }

  function handlePointerMove(px, py) {
    state.pointer.prevX = state.pointer.x;
    state.pointer.prevY = state.pointer.y;
    state.pointer.x = px;
    state.pointer.y = py;
    if (!state.pointer.down || state.finished) return;

    if (state.material === 'jelly') {
      // Swipe across ring bubbles
      for (const b of jelly.ringBubbles) {
        if (!b.popped && dist(px, py, b.x, b.y) <= b.r + 6) {
          b.popped = true;
          b.respawn = 2.6;
          sfx.playPop(state.combo);
          spawnRipple(b.x, b.y, `hsl(${b.hue}, 95%, 74%)`, 55);
          spawnBurst(b.x, b.y, [`hsl(${b.hue}, 95%, 74%)`, '#ffffff'], 8, 50, 150);
          registerHit(b.x, b.y, 15, 'jelly');
        }
      }
      if (dist(px, py, state.pointer.prevX, state.pointer.prevY) > 3) {
        squishJelly(px, py, 0.45, true);
      }
    } else if (state.material === 'bubble') {
      popBubbleAt(px, py);
    } else if (state.material === 'slime') {
      interactSlime(px, py, true);
    }
  }

  function handlePointerUp() {
    state.pointer.down = false;
    state.pointer.draggingSlime = false;
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const pt = toLogical(e.clientX, e.clientY);
    handlePointerDown(pt.x, pt.y);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!state.pointer.down) return;
    e.preventDefault();
    const pt = toLogical(e.clientX, e.clientY);
    handlePointerMove(pt.x, pt.y);
  });
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);

  // ---------- Star Shape Helper ----------
  function drawStarPath(cx, cy, outerR, innerR, points = 4) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI * i) / points - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // ---------- Background Renderer ----------
  function drawBackground() {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (state.feverActive) {
      bg.addColorStop(0, '#32105e');
      bg.addColorStop(0.5, '#1d1659');
      bg.addColorStop(1, '#2f1148');
    } else {
      bg.addColorStop(0, '#271248');
      bg.addColorStop(0.45, '#16133d');
      bg.addColorStop(1, '#1e103b');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle animated curved cyber grid lines
    ctx.save();
    ctx.strokeStyle = state.feverActive ? 'rgba(255, 224, 102, 0.09)' : 'rgba(130, 180, 255, 0.065)';
    ctx.lineWidth = 1;
    const shift = (state.time * 12) % 36;
    for (let y = -36 + shift; y < H + 36; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(W / 2, y + Math.sin(state.time + y * 0.01) * 14, W, y);
      ctx.stroke();
    }
    for (let x = 24; x < W; x += 42) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + Math.cos(state.time * 0.8 + x * 0.01) * 12, H / 2, x, H);
      ctx.stroke();
    }

    // Floating ambient bokeh motes
    for (const m of bgMotes) {
      ctx.fillStyle = `hsla(${m.hue}, 90%, 78%, ${m.alpha})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- HUD Renderer (100% Canvas 2D) ----------
  function drawHUD() {
    ctx.save();

    // 1. Title: 「赛博捏捏乐」 with neon cyan-pink outline
    ctx.font = '900 34px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(28, 12, 68, 0.85)';
    ctx.strokeText('赛博捏捏乐', CENTER_X, 54);
    const titleGrad = ctx.createLinearGradient(CENTER_X - 95, 36, CENTER_X + 95, 72);
    titleGrad.addColorStop(0, '#72f7ff');
    titleGrad.addColorStop(0.5, '#ff8be0');
    titleGrad.addColorStop(1, '#ffe47a');
    ctx.fillStyle = titleGrad;
    ctx.fillText('赛博捏捏乐', CENTER_X, 54);

    // 2. Score Glass Card (Top-Left)
    drawRoundRect(24, 98, 152, 54, 14);
    ctx.fillStyle = 'rgba(34, 24, 72, 0.68)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(140, 195, 255, 0.32)';
    ctx.stroke();

    ctx.fillStyle = '#ffd452';
    ctx.font = 'bold 21px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('★', 36, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px -apple-system, sans-serif';
    ctx.fillText(Math.round(state.displayScore).toLocaleString(), 60, 120);
    ctx.fillStyle = 'rgba(190, 205, 255, 0.72)';
    ctx.font = '600 10px -apple-system, sans-serif';
    ctx.fillText('解压总分 SCORE', 38, 141);

    // 3. COMBO Neon Pill (Top-Center-Right)
    ctx.save();
    ctx.translate(274, 125);
    ctx.scale(state.comboPopScale, state.comboPopScale);
    drawRoundRect(-84, -20, 168, 40, 20);
    const comboGrad = ctx.createLinearGradient(-84, 0, 84, 0);
    comboGrad.addColorStop(0, state.feverActive ? 'rgba(255, 190, 40, 0.42)' : 'rgba(255, 78, 184, 0.34)');
    comboGrad.addColorStop(1, 'rgba(130, 88, 255, 0.34)');
    ctx.fillStyle = comboGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = state.feverActive ? '#ffe66d' : '#ff72cb';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.combo > 0 ? `COMBO x${state.combo}` : '随时开捏!', 0, 1);
    ctx.restore();

    // 4. Countdown + Fever Bar (y=164)
    drawRoundRect(24, 164, 344, 34, 17);
    ctx.fillStyle = 'rgba(22, 16, 52, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = state.feverActive ? '#ffe66d' : 'rgba(104, 232, 255, 0.42)';
    ctx.stroke();

    const barX = 32, barY = 171, barW = 240, barH = 12;
    drawRoundRect(barX, barY, barW, barH, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();

    const timeRatio = state.mode === 'challenge' ? clamp(state.timeLeft / 30, 0, 1) : 1;
    if (timeRatio > 0.01) {
      drawRoundRect(barX, barY, Math.max(12, barW * timeRatio), barH, 6);
      const tGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      tGrad.addColorStop(0, '#5ef5ff');
      tGrad.addColorStop(0.55, '#d47cff');
      tGrad.addColorStop(1, '#ff77b7');
      ctx.fillStyle = tGrad;
      ctx.fill();
    }

    // Fever mini progress line right underneath time bar
    const fRatio = state.feverActive ? clamp(state.feverTimer / 5.5, 0, 1) : clamp(state.fever / 100, 0, 1);
    drawRoundRect(barX, barY + 16, barW, 4, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    if (fRatio > 0.01) {
      drawRoundRect(barX, barY + 16, Math.max(6, barW * fRatio), 4, 2);
      ctx.fillStyle = state.feverActive ? '#ffe66d' : '#ff6ec7';
      ctx.fill();
    }

    // Timer text
    ctx.font = '800 17px monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = state.mode === 'challenge' && state.timeLeft <= 5 ? '#ff7b9c' : '#8ef7ff';
    const secStr = state.mode === 'challenge'
      ? `00:${String(Math.ceil(state.timeLeft)).padStart(2, '0')}`
      : '∞ 自由';
    ctx.fillText(secStr, 356, 182);

    // 5. Right Utility Buttons (Mode & Sound)
    const drawIconBtn = (rect, icon, active) => {
      drawRoundRect(rect.x, rect.y, rect.w, rect.h, 13);
      ctx.fillStyle = active ? 'rgba(98, 245, 255, 0.22)' : 'rgba(34, 24, 72, 0.68)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = active ? '#62f5ff' : 'rgba(140, 195, 255, 0.34)';
      ctx.stroke();
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(icon, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
    };
    drawIconBtn(UI.modeBtn, state.mode === 'challenge' ? '⏱' : '∞', state.mode === 'free');
    drawIconBtn(UI.soundBtn, sfx.muted ? '🔇' : '🔊', !sfx.muted);

    // 6. Bottom 4-Material Selector Dock
    drawRoundRect(22, 632, W - 44, 108, 22);
    ctx.fillStyle = 'rgba(26, 18, 58, 0.72)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(155, 195, 255, 0.28)';
    ctx.stroke();

    UI.dockSlots.forEach((slot, idx) => {
      const m = MATERIALS[idx];
      const active = state.material === m.id;
      drawRoundRect(slot.x, slot.y, slot.w, slot.h, 16);
      ctx.fillStyle = active ? 'rgba(98, 245, 255, 0.16)' : 'rgba(42, 30, 84, 0.56)';
      ctx.fill();
      ctx.lineWidth = active ? 2.4 : 1.2;
      ctx.strokeStyle = active ? '#62f5ff' : 'rgba(160, 190, 255, 0.2)';
      ctx.stroke();

      // Custom mini vector icon for each material
      const ix = slot.x + slot.w / 2;
      const iy = slot.y + 34;
      drawDockIcon(m.id, ix, iy);

      ctx.font = active ? '700 14px "PingFang SC", sans-serif' : '500 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#ffffff' : 'rgba(210, 220, 255, 0.78)';
      ctx.fillText(m.label, ix, slot.y + 75);
    });

    // 7. Bottom Auto & Reset Pills
    const drawPill = (r, label, active) => {
      drawRoundRect(r.x, r.y, r.w, r.h, 18);
      ctx.fillStyle = active ? 'rgba(98, 245, 255, 0.24)' : 'rgba(30, 22, 64, 0.7)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = active ? '#62f5ff' : 'rgba(155, 195, 255, 0.28)';
      ctx.stroke();
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#a4fcff' : 'rgba(220, 230, 255, 0.85)';
      ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
    };
    drawPill(UI.autoBtn, state.autoPlay ? '⚡ AUTO 运行中' : '⚡ AUTO 托管', state.autoPlay);
    drawPill(UI.resetBtn, '↻ 重置', false);

    // 8. First-frame zero-friction touch prompt
    if (state.hintAlpha > 0.02 && !state.finished) {
      ctx.globalAlpha = state.hintAlpha * (0.72 + 0.28 * Math.sin(state.time * 4.2));
      drawRoundRect(CENTER_X - 118, 578, 236, 36, 18);
      ctx.fillStyle = 'rgba(18, 12, 46, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(98, 245, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 14px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👆 点按或滑动，立刻解压', CENTER_X, 597);
    }
    ctx.restore();
  }

  function drawDockIcon(id, x, y) {
    ctx.save();
    if (id === 'jelly') {
      const g = ctx.createLinearGradient(x - 16, y - 16, x + 16, y + 16);
      g.addColorStop(0, '#78f5ff');
      g.addColorStop(0.5, '#ff6ec7');
      g.addColorStop(1, '#b65dff');
      drawRoundRect(x - 17, y - 15, 34, 30, 9);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (id === 'bubble') {
      drawSoapBubble(x - 7, y - 4, 12, 195, false);
      drawSoapBubble(x + 10, y + 5, 10, 305, false);
      drawSoapBubble(x + 8, y - 11, 6, 50, false);
    } else if (id === 'woodfish') {
      const g = ctx.createLinearGradient(x - 16, y - 12, x + 16, y + 14);
      g.addColorStop(0, '#72ffe0');
      g.addColorStop(1, '#127688');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 18, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd466';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#0c1f30';
      ctx.fillRect(x - 14, y + 2, 18, 3.5);
    } else if (id === 'slime') {
      const g = ctx.createRadialGradient(x - 5, y - 5, 2, x, y, 20);
      g.addColorStop(0, '#b6ffe0');
      g.addColorStop(0.6, '#45f7b0');
      g.addColorStop(1, '#4d98ff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 17, y + 12);
      ctx.bezierCurveTo(x - 20, y - 14, x + 20, y - 14, x + 17, y + 12);
      ctx.quadraticCurveTo(x + 8, y + 17, x, y + 12);
      ctx.quadraticCurveTo(x - 8, y + 17, x - 17, y + 12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Shareable Result Card (30s Challenge Complete) ----------
  function getResultProfile() {
    const s = state.score;
    if (s >= 2800) return { rank: 'SSS', title: '赛博捏捏宗师', stress: '99.9%', color: '#ffe66d' };
    if (s >= 1800) return { rank: 'S+', title: '指尖解压战神', stress: '98.6%', color: '#ff72cb' };
    if (s >= 1000) return { rank: 'S', title: '情绪稳如老狗', stress: '95.2%', color: '#62f5ff' };
    return { rank: 'A', title: '佛系摸鱼大师', stress: '88.8%', color: '#45f7b0' };
  }

  function getFavMaterialLabel() {
    let best = 'jelly';
    let bestN = -1;
    for (const m of MATERIALS) {
      const n = state.materialHits[m.id] || 0;
      if (n > bestN) { bestN = n; best = m.id; }
    }
    return (MATERIALS.find((m) => m.id === best) || MATERIALS[0]).label;
  }

  function drawResultCard() {
    if (!state.finished) return;
    ctx.save();
    const a = clamp(state.resultAnim, 0, 1);
    ctx.fillStyle = `rgba(9, 6, 24, ${0.76 * a})`;
    ctx.fillRect(0, 0, W, H);

    // Confetti
    for (const c of confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    const scale = 0.85 + 0.15 * a;
    ctx.translate(CENTER_X, CENTER_Y - 10);
    ctx.scale(scale, scale);
    ctx.translate(-CENTER_X, -(CENTER_Y - 10));

    const prof = getResultProfile();
    drawRoundRect(42, 168, W - 84, 480, 28);
    const cardBg = ctx.createLinearGradient(42, 168, W - 42, 648);
    cardBg.addColorStop(0, 'rgba(38, 22, 82, 0.96)');
    cardBg.addColorStop(1, 'rgba(20, 16, 54, 0.96)');
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = prof.color;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(195, 220, 255, 0.85)';
    ctx.font = '700 15px "PingFang SC", sans-serif';
    ctx.fillText('— 今日解压指数报告 —', CENTER_X, 206);

    // Rank Circle
    ctx.beginPath();
    ctx.arc(CENTER_X, 274, 46, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = prof.color;
    ctx.stroke();

    ctx.fillStyle = prof.color;
    ctx.font = '900 38px -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(prof.rank, CENTER_X, 276);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 26px "PingFang SC", sans-serif';
    ctx.fillText(`「${prof.title}」`, CENTER_X, 348);

    // 2x2 Stats Grid
    const stats = [
      { k: '解压总分', v: state.score.toLocaleString() },
      { k: '最高连击', v: `x${state.maxCombo}` },
      { k: '压力释放', v: prof.stress },
      { k: '本命材质', v: getFavMaterialLabel() },
    ];
    stats.forEach((st, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = 66 + col * 164;
      const sy = 382 + row * 78;
      drawRoundRect(sx, sy, 152, 66, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fill();
      ctx.fillStyle = 'rgba(190, 205, 255, 0.72)';
      ctx.font = '500 12px "PingFang SC", sans-serif';
      ctx.fillText(st.k, sx + 76, sy + 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 20px -apple-system, sans-serif';
      ctx.fillText(st.v, sx + 76, sy + 46);
    });

    ctx.fillStyle = 'rgba(165, 235, 255, 0.75)';
    ctx.font = '500 12px "PingFang SC", sans-serif';
    ctx.fillText('截图发评论区晒出你的解压称号 👇', CENTER_X, 550);

    // Buttons
    drawRoundRect(UI.replayBtn.x, UI.replayBtn.y, UI.replayBtn.w, UI.replayBtn.h, 16);
    const btn1 = ctx.createLinearGradient(UI.replayBtn.x, 0, UI.replayBtn.x + UI.replayBtn.w, 0);
    btn1.addColorStop(0, '#ff5eb8');
    btn1.addColorStop(1, '#7a5cff');
    ctx.fillStyle = btn1;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px "PingFang SC", sans-serif';
    ctx.fillText('再来 30 秒', UI.replayBtn.x + UI.replayBtn.w / 2, UI.replayBtn.y + 27);

    drawRoundRect(UI.freeModeBtn.x, UI.freeModeBtn.y, UI.freeModeBtn.w, UI.freeModeBtn.h, 16);
    ctx.fillStyle = 'rgba(98, 245, 255, 0.18)';
    ctx.fill();
    ctx.strokeStyle = '#62f5ff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#a4fcff';
    ctx.fillText('自由无限捏', UI.freeModeBtn.x + UI.freeModeBtn.w / 2, UI.freeModeBtn.y + 27);

    ctx.restore();
  }

  // ---------- Particles / Ripples / Float Text Renderer ----------
  function updateAndDrawEffects(dt) {
    // Ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.r += (r.maxR - r.r) * Math.min(1, dt * 8.5);
      r.alpha -= dt * 2.1;
      if (r.alpha <= 0) {
        ripples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = r.alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * r.alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'star') {
        drawStarPath(0, 0, p.size * 1.15, p.size * 0.45, 4);
        ctx.fill();
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.8, p.size * 0.4);
        ctx.lineTo(-p.size * 0.6, p.size * 0.7);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating score / zen text
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const f = floatTexts[i];
      f.life -= dt;
      if (f.life <= 0) {
        floatTexts.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.96;
      f.scale = lerp(f.scale, 1.0, Math.min(1, dt * 15));
      const a = clamp(f.life / (f.maxLife * 0.6), 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(f.x, f.y);
      ctx.scale(f.scale, f.scale);
      ctx.font = `800 ${f.size}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(18, 8, 42, 0.85)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  // ---------- Main Update & Render Loop ----------
  let lastTs = performance.now();

  function update(dt) {
    state.time += dt;
    state.displayScore = lerp(state.displayScore, state.score, Math.min(1, dt * 14));
    state.comboPopScale = lerp(state.comboPopScale, 1, Math.min(1, dt * 12));
    state.shake = Math.max(0, state.shake - dt * 26);

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    if (state.feverActive) {
      state.feverTimer -= dt;
      if (state.feverTimer <= 0) {
        state.feverActive = false;
        state.fever = 0;
      }
    }

    if (state.mode === 'challenge' && state.started && !state.finished) {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.finished = true;
        state.autoPlay = false;
        sfx.play('fever', 0.95);
        spawnConfetti();
      }
    }

    if (state.finished) {
      state.resultAnim = Math.min(1, state.resultAnim + dt * 4.5);
      for (const c of confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vrot * dt;
        if (c.y > H + 20) {
          c.y = -15;
          c.x = rand(20, W - 20);
        }
      }
    }

    // Auto-play ASMR mode
    if (state.autoPlay && !state.finished) {
      state.autoTimer -= dt;
      if (state.autoTimer <= 0) {
        state.autoTimer = state.material === 'bubble' ? 0.16 : 0.34;
        if (state.material === 'jelly') {
          squishJelly(jelly.cx + rand(-55, 55), jelly.cy + rand(-55, 55), 0.9, false);
        } else if (state.material === 'bubble') {
          const alive = bubblePad.cells.filter((b) => !b.popped && b.scale > 0.6);
          if (alive.length) {
            const pick = alive[Math.floor(Math.random() * alive.length)];
            popBubbleAt(pick.x, pick.y);
          }
        } else if (state.material === 'woodfish') {
          strikeWoodfish(woodfish.cx, woodfish.cy);
        } else if (state.material === 'slime') {
          interactSlime(slime.cx + rand(-60, 60), slime.cy + rand(-60, 60), false);
        }
      }
    }

    // Ambient motes
    for (const m of bgMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -10) { m.y = H + 10; m.x = rand(0, W); }
      if (m.x < -10) m.x = W + 10;
      if (m.x > W + 10) m.x = -10;
    }

    updateJelly(dt);
    updateBubblePad(dt);
    updateWoodfish(dt);
    updateSlime(dt);
  }

  function render(dt) {
    ctx.save();
    if (state.shake > 0.2) {
      ctx.translate(rand(-state.shake, state.shake), rand(-state.shake, state.shake));
    }
    drawBackground();

    if (state.material === 'jelly') drawJelly();
    else if (state.material === 'bubble') drawBubblePad();
    else if (state.material === 'woodfish') drawWoodfish();
    else if (state.material === 'slime') drawSlime();

    updateAndDrawEffects(dt);
    drawHUD();
    drawResultCard();
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    update(dt);
    render(dt);
    requestAnimationFrame(loop);
  }

  // Expose minimal debug/audit hook for automated playtesting
  window.__CYBER_SQUISHY__ = {
    getState: () => ({
      material: state.material,
      mode: state.mode,
      score: state.score,
      combo: state.combo,
      maxCombo: state.maxCombo,
      timeLeft: state.timeLeft,
      feverActive: state.feverActive,
      finished: state.finished,
      meritCount: state.meritCount,
    }),
    forceFinish: () => {
      state.started = true;
      state.timeLeft = 0.05;
    },
  };

  requestAnimationFrame(loop);
})();
