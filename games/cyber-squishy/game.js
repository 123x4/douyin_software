/**
 * 《超薄蜡 · 脆皮捏捏工坊》 v3.0 — Pure Canvas 2D Fluid Metaball & Crisp Wax Engine
 * Inspired by viral Douyin "超薄蜡脆皮捏捏" mini-games, elevated with:
 * - Warm photorealistic light-oak wooden studio board (pre-rendered offscreen)
 * - Dual-layer physics: Brittle ultra-thin wax crust + cohesive viscous fluid slime blobs
 *   * Swipe horizontally to chain-crack multiple sculpted pieces
 *   * Irregular 3D wax flakes scatter onto the wood AND cling to the slime as you knead
 *   * Real-time 2.5D Metaball heightfield with 3D normal-mapped glossy gel lighting,
 *     grounded drop shadows, dynamic two-tone marble color mixing, and crisp fracture rims
 *   * Elastic glossy slime strands (泥丝) on drag or two-finger stretch + curled tips (泥尖)
 *   * 3D glossy gel splatters onto the wooden board
 * - 6 handcrafted toys + 图鉴 (Collection) + 工坊 (DIY Mix-in & Tint Studio)
 * - Full toolbar: 装袋 / 蜡厚 / 手感 / 调馅 / 震动 / 喜欢 + 上一个 / 重捏 / 下一个
 * - Zero DOM UI inside the stage; dual WebAudio + Douyin `new Audio()` ASMR pool
 */
(() => {
  'use strict';

  const W = 450;
  const H = 800;
  const CX = W / 2;
  const PLAY_X = 25;
  const PLAY_Y = 148;
  const PLAY_W = 400;
  const PLAY_H = 456;
  const PLAY_CX = PLAY_X + PLAY_W / 2;
  const PLAY_CY = PLAY_Y + PLAY_H / 2 - 6;

  // Metaball 2.5D field resolution (fast 60fps on mobile + silky bilinear upscale)
  const MW = 128;
  const MH = 146;
  const MN = MW * MH;

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // Offscreen Metaball buffer
  const metaCanvas = document.createElement('canvas');
  metaCanvas.width = MW;
  metaCanvas.height = MH;
  const metaCtx = metaCanvas.getContext('2d');
  const metaImg = metaCtx.createImageData(MW, MH);
  const metaPx = metaImg.data;

  // Pre-rendered photorealistic warm wood-grain desk
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = W;
  woodCanvas.height = H;
  const woodCtx = woodCanvas.getContext('2d');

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
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
  function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
  function hitRect(px, py, r) { return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; }
  function drawRoundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  // ---------- Pre-render Photorealistic Warm Light-Oak Wood Board ----------
  function buildWoodTexture() {
    const img = woodCtx.createImageData(W, H);
    const d = img.data;
    // Precompute gentle per-row subtle oak plank grain variations
    const rowJitter = new Float32Array(H);
    for (let y = 0; y < H; y++) {
      rowJitter[y] = Math.sin(y * 0.37) * 0.4 + Math.sin(y * 1.13) * 0.25 + Math.sin(y * 2.91) * 0.15;
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Fine, realistic subtle diagonal/horizontal birch-oak wood grain (no sand-dune waves!)
        const u = y * 0.24 + x * 0.032;
        const streak = Math.sin(u + Math.sin(x * 0.006 + y * 0.015) * 1.8) * 0.5 + 0.5;
        const fine = Math.sin(y * 1.45 + x * 0.12 + rowJitter[y]) * 0.5 + 0.5;
        const pore = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
        // Soft overhead studio spotlight + gentle warm vignette
        const vx = (x - W * 0.5) / (W * 0.65);
        const vy = (y - H * 0.45) / (H * 0.65);
        const spot = clamp(1.04 - (vx * vx + vy * vy) * 0.14, 0.85, 1.04);

        const shade = (0.945 + streak * 0.034 + fine * 0.014 + (pore - 0.5) * 0.012) * spot;
        const p = (y * W + x) * 4;
        d[p] = clamp(238 * shade, 0, 255);
        d[p + 1] = clamp(208 * shade, 0, 255);
        d[p + 2] = clamp(174 * shade, 0, 255);
        d[p + 3] = 255;
      }
    }
    woodCtx.putImageData(img, 0, 0);
  }
  buildWoodTexture();

  // ---------- Action-Driven ASMR Sound Manager ----------
  const SOUND_FILES = {
    wax_crack_1: './assets/audio/wax_crack_1.wav',
    wax_crack_2: './assets/audio/wax_crack_2.wav',
    wax_crack_3: './assets/audio/wax_crack_3.wav',
    wax_shatter_big: './assets/audio/wax_shatter_big.wav',
    slime_stretch: './assets/audio/slime_stretch.wav',
    silicone_press: './assets/audio/silicone_press.wav',
    silicone_release: './assets/audio/silicone_release.wav',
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
              src.playbackRate.value = clamp(rate, 0.6, 1.7);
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

    playCrack(big = false) {
      if (big) {
        this.play('wax_shatter_big', 0.92, rand(0.92, 1.12));
      } else {
        const keys = ['wax_crack_1', 'wax_crack_2', 'wax_crack_3'];
        this.play(keys[Math.floor(Math.random() * 3)], rand(0.68, 0.94), rand(0.88, 1.18));
      }
    }

    playSlime(intensity = 0.7) {
      this.play('slime_stretch', clamp(0.35 + intensity * 0.45, 0, 0.88), rand(0.88, 1.18));
    }

    playBag(intensity = 0.6) {
      const k = Math.random() > 0.5 ? 'bag_crinkle_1' : 'bag_crinkle_2';
      this.play(k, clamp(0.32 + intensity * 0.35, 0, 0.75), rand(0.9, 1.18));
    }
  }

  const sfx = new SoundManager();

  // ---------- 6 Handcrafted Crispy-Wax Toys ----------
  const TOYS = [
    {
      id: 'milk_bars',
      num: '01',
      name: '脆皮牛乳棒',
      series: '超薄蜡',
      promptIntact: '横着一划，试试三根连碎',
      promptCrack: '沿着裂口揉一揉，或用双指拉开',
      promptMix: '来回揉匀，拉出草莓牛乳长丝',
      waxColor: [250, 246, 240],
      waxAccent: [252, 190, 206],
      fillA: [252, 232, 236], // Milky cream
      fillB: [242, 108, 146], // Strawberry jam
      previewColor: '#f5a5be',
      buildBlobs() {
        const list = [];
        const xs = [PLAY_CX - 84, PLAY_CX, PLAY_CX + 84];
        xs.forEach((bx, gIdx) => {
          for (let k = 0; k < 5; k++) {
            const by = PLAY_CY - 82 + k * 41;
            const isDip = k >= 3;
            list.push({
              x: bx, y: by, restX: bx, restY: by,
              r: 29, group: gIdx,
              cr: isDip ? 242 : 252, cg: isDip ? 108 : 232, cb: isDip ? 146 : 236,
              sr: isDip ? 252 : 250, sg: isDip ? 196 : 246, sb: isDip ? 210 : 240,
            });
          }
        });
        return list;
      },
      drawIntactOverlay(gIdx, cx, cy, intact) {
        if (intact < 0.72) return;
        ctx.save();
        ctx.globalAlpha = clamp((intact - 0.72) / 0.28, 0, 1);
        // Subtle embossed milk drop + "MILK" on upper bar
        ctx.fillStyle = 'rgba(182, 165, 152, 0.55)';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 52);
        ctx.quadraticCurveTo(cx + 9, cy - 38, cx, cy - 32);
        ctx.quadraticCurveTo(cx - 9, cy - 38, cx, cy - 52);
        ctx.fill();
        ctx.font = '800 11px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MILK', cx, cy - 16);
        // Strawberry crunch speckles on lower dip
        const dots = [[-12, 34], [8, 42], [-6, 58], [13, 66], [-11, 78], [5, 84]];
        ctx.fillStyle = 'rgba(255, 245, 236, 0.78)';
        for (const [dx, dy] of dots) {
          ctx.beginPath();
          ctx.arc(cx + dx, cy + dy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      },
    },
    {
      id: 'snowballs',
      num: '02',
      name: '五颗冰蓝雪团',
      series: '超薄蜡',
      promptIntact: '从上往下划开，五颗脆壳连爆',
      promptCrack: '揉合五颗雪团，双指拉开看拉丝',
      promptMix: '戳戳刚卷起来的冰蓝泥尖',
      waxColor: [246, 250, 255],
      waxAccent: [228, 242, 255],
      fillA: [108, 178, 212], // Icy glacier blue
      fillB: [176, 224, 244], // Frost mist blue
      previewColor: '#7ebed9',
      buildBlobs() {
        const list = [];
        const centers = [
          [PLAY_CX - 34, PLAY_CY - 105],
          [PLAY_CX + 38, PLAY_CY - 62],
          [PLAY_CX - 28, PLAY_CY - 4],
          [PLAY_CX + 32, PLAY_CY + 52],
          [PLAY_CX - 18, PLAY_CY + 108],
        ];
        centers.forEach(([cx, cy], gIdx) => {
          const isLight = gIdx % 2 === 1;
          const offsets = [[0, 0], [-14, -10], [14, -10], [-12, 12], [12, 12]];
          for (const [ox, oy] of offsets) {
            list.push({
              x: cx + ox, y: cy + oy, restX: cx + ox, restY: cy + oy,
              r: 25, group: gIdx,
              cr: isLight ? 156 : 96, cg: isLight ? 214 : 168, cb: isLight ? 236 : 204,
              sr: 246, sg: 250, sb: 255,
            });
          }
        });
        return list;
      },
      drawIntactOverlay(gIdx, cx, cy, intact) {
        if (intact < 0.72) return;
        ctx.save();
        ctx.globalAlpha = clamp((intact - 0.72) / 0.28, 0, 1) * 0.7;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(cx - 10, cy - 11, 10, 5, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
    },
    {
      id: 'peach_paw',
      num: '03',
      name: '脆皮蜜桃猫爪',
      series: '超薄蜡',
      promptIntact: '戳破四颗小肉垫，咔嚓爆浆',
      promptCrack: '把猫爪揉成软糯蜜桃泥团',
      promptMix: '双指拉开，感受粉嫩 Q 弹拉丝',
      waxColor: [255, 244, 246],
      waxAccent: [255, 214, 224],
      fillA: [255, 146, 178], // Coral peach
      fillB: [255, 212, 222], // Blush milk
      previewColor: '#ff9ebb',
      buildBlobs() {
        const list = [];
        // Palm (group 0)
        const palmPts = [
          [0, 32], [-34, 26], [34, 26], [-24, 58], [24, 58], [0, 66], [0, 6],
        ];
        for (const [ox, oy] of palmPts) {
          list.push({
            x: PLAY_CX + ox, y: PLAY_CY + oy, restX: PLAY_CX + ox, restY: PLAY_CY + oy,
            r: 31, group: 0,
            cr: 255, cg: 156, cb: 186,
            sr: 255, sg: 244, sb: 246,
          });
        }
        // 4 toes (groups 1..4)
        const toes = [[-74, -18], [-28, -62], [28, -62], [74, -18]];
        toes.forEach(([tx, ty], idx) => {
          const subs = [[0, 0], [-10, -8], [10, 8]];
          for (const [ox, oy] of subs) {
            list.push({
              x: PLAY_CX + tx + ox, y: PLAY_CY + ty + oy,
              restX: PLAY_CX + tx + ox, restY: PLAY_CY + ty + oy,
              r: 24, group: idx + 1,
              cr: 255, cg: 120, cb: 158,
              sr: 255, sg: 236, sb: 242,
            });
          }
        });
        return list;
      },
      drawIntactOverlay(gIdx, cx, cy, intact) {
        if (intact < 0.72) return;
        ctx.save();
        ctx.globalAlpha = clamp((intact - 0.72) / 0.28, 0, 1) * 0.78;
        ctx.fillStyle = '#ff96b6';
        if (gIdx === 0) {
          ctx.beginPath();
          ctx.ellipse(cx, cy + 4, 26, 18, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.ellipse(cx, cy, 11, 13, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      },
    },
    {
      id: 'matcha_cubes',
      num: '04',
      name: '抹茶厚乳方砖',
      series: '超薄蜡',
      promptIntact: '斜着一划，四块方砖连碎',
      promptCrack: '把抹茶和厚乳揉出大理石花纹',
      promptMix: '拉出丝滑抹茶拿铁长丝',
      waxColor: [248, 250, 240],
      waxAccent: [216, 234, 198],
      fillA: [112, 174, 116], // Uji matcha
      fillB: [246, 238, 214], // Thick milk cream
      previewColor: '#82bc86',
      buildBlobs() {
        const list = [];
        const centers = [
          [PLAY_CX - 56, PLAY_CY - 56],
          [PLAY_CX + 56, PLAY_CY - 56],
          [PLAY_CX - 56, PLAY_CY + 56],
          [PLAY_CX + 56, PLAY_CY + 56],
        ];
        centers.forEach(([cx, cy], gIdx) => {
          const isCream = gIdx === 1 || gIdx === 2;
          const offs = [[-18, -18], [18, -18], [-18, 18], [18, 18], [0, 0]];
          for (const [ox, oy] of offs) {
            list.push({
              x: cx + ox, y: cy + oy, restX: cx + ox, restY: cy + oy,
              r: 27, group: gIdx,
              cr: isCream ? 244 : 108, cg: isCream ? 234 : 172, cb: isCream ? 206 : 114,
              sr: isCream ? 250 : 232, sg: isCream ? 248 : 244, sb: isCream ? 238 : 220,
            });
          }
        });
        return list;
      },
      drawIntactOverlay(gIdx, cx, cy, intact) {
        if (intact < 0.72) return;
        ctx.save();
        ctx.globalAlpha = clamp((intact - 0.72) / 0.28, 0, 1) * 0.65;
        ctx.fillStyle = gIdx === 1 || gIdx === 2 ? '#b89f72' : '#588c5c';
        ctx.font = '700 10px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(gIdx === 1 || gIdx === 2 ? 'CREAM' : 'MATCHA', cx, cy + 3);
        ctx.restore();
      },
    },
    {
      id: 'caramel_trio',
      num: '05',
      name: '焦糖布丁三连球',
      series: '超薄蜡',
      promptIntact: '竖着一划，敲碎焦糖脆壳',
      promptCrack: '把焦糖和奶冻揉成流心泥团',
      promptMix: '戳戳弹起的琥珀焦糖泥尖',
      waxColor: [252, 238, 212],
      waxAccent: [222, 160, 96],
      fillA: [248, 206, 114], // Vanilla custard
      fillB: [188, 102, 46],  // Amber caramel
      previewColor: '#e6ae5c',
      buildBlobs() {
        const list = [];
        const ys = [PLAY_CY - 92, PLAY_CY, PLAY_CY + 92];
        ys.forEach((cy, gIdx) => {
          const offs = [[0, 0], [-20, -10], [20, -10], [-18, 16], [18, 16], [0, -20]];
          offs.forEach(([ox, oy], idx) => {
            const isCaramel = idx === 5 || oy < -8;
            list.push({
              x: PLAY_CX + ox, y: cy + oy, restX: PLAY_CX + ox, restY: cy + oy,
              r: 26, group: gIdx,
              cr: isCaramel ? 186 : 248, cg: isCaramel ? 104 : 208, cb: isCaramel ? 48 : 118,
              sr: isCaramel ? 214 : 252, sg: isCaramel ? 148 : 238, sb: isCaramel ? 88 : 210,
            });
          });
        });
        return list;
      },
      drawIntactOverlay(gIdx, cx, cy, intact) {
        if (intact < 0.72) return;
        ctx.save();
        ctx.globalAlpha = clamp((intact - 0.72) / 0.28, 0, 1) * 0.72;
        ctx.fillStyle = '#a8521e';
        ctx.beginPath();
        ctx.ellipse(cx, cy - 16, 22, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
    },
    {
      id: 'starry_orb',
      num: '06',
      name: '幻彩星空脆球',
      series: '超薄蜡',
      promptIntact: '用力按压，听清脆爆壳声',
      promptCrack: '揉开紫蓝双色星云，拉出极光丝',
      promptMix: '双指慢拉，欣赏珠光星河流动',
      waxColor: [248, 246, 255],
      waxAccent: [224, 214, 255],
      fillA: [148, 114, 232], // Nebula violet
      fillB: [92, 204, 228],  // Aurora cyan
      previewColor: '#a68df0',
      buildBlobs() {
        const list = [];
        for (let ring = 0; ring < 3; ring++) {
          const count = ring === 0 ? 1 : ring === 1 ? 7 : 13;
          const rad = ring === 0 ? 0 : ring === 1 ? 36 : 70;
          for (let k = 0; k < count; k++) {
            const a = (k / count) * Math.PI * 2 + ring * 0.3;
            const bx = PLAY_CX + Math.cos(a) * rad;
            const by = PLAY_CY + Math.sin(a) * rad;
            const isCyan = (k + ring) % 2 === 0;
            list.push({
              x: bx, y: by, restX: bx, restY: by,
              r: 30, group: 0,
              cr: isCyan ? 92 : 154, cg: isCyan ? 202 : 114, cb: isCyan ? 228 : 232,
              sr: 248, sg: 246, sb: 255,
            });
          }
        }
        return list;
      },
      drawIntactOverlay(gIdx, cx, cy, intact) {
        if (intact < 0.72) return;
        ctx.save();
        ctx.globalAlpha = clamp((intact - 0.72) / 0.28, 0, 1) * 0.7;
        ctx.fillStyle = '#c8b4ff';
        const stars = [[-28, -32], [32, -18], [-12, 28], [26, 36]];
        for (const [sx, sy] of stars) {
          ctx.beginPath();
          ctx.arc(cx + sx, cy + sy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      },
    },
  ];

  const WAX_LEVELS = [
    { id: 'thin', label: '超薄', hp: 0.75, flakes: 5 },
    { id: 'normal', label: '原厚', hp: 1.15, flakes: 7 },
    { id: 'thick', label: '厚脆', hp: 1.65, flakes: 9 },
  ];

  const TEXTURE_MODES = [
    { id: 'crisp', label: '纯脆', damp: 0.87, cohesion: 1.0, strandMax: 122 },
    { id: 'soft', label: '软泥', damp: 0.83, cohesion: 1.25, strandMax: 105 },
    { id: 'stretchy', label: '拉丝', damp: 0.90, cohesion: 0.88, strandMax: 162 },
  ];

  const FILL_PRESETS = [
    { name: '草莓牛乳', rgb: [244, 114, 152] },
    { name: '冰川海盐', rgb: [98, 178, 214] },
    { name: '宇治抹茶', rgb: [112, 176, 118] },
    { name: '芒果奶昔', rgb: [248, 194, 92] },
    { name: '香芋星云', rgb: [164, 124, 232] },
  ];

  const TOPPING_TYPES = [
    { id: 'pearl', label: '珠光粉' },
    { id: 'berry', label: '草莓碎' },
    { id: 'sprinkle', label: '彩糖针' },
  ];

  // ---------- Simulation Arrays ----------
  const field = new Float32Array(MN);
  const colR = new Float32Array(MN);
  const colG = new Float32Array(MN);
  const colB = new Float32Array(MN);
  const shField = new Float32Array(MN);
  const shR = new Float32Array(MN);
  const shG = new Float32Array(MN);
  const shB = new Float32Array(MN);

  let blobs = [];
  let flakes = [];      // Crisp wax shards (both tabletop & stuck to slime!)
  let splatters = [];   // Glossy translucent gel droplets splashed on wood!
  let strands = [];     // Active elastic slime ribbons between stretched blobs
  let tips = [];        // Curled rebounding slime tips (泥尖)
  let toppings = [];    // DIY mix-ins (pearls, berry chunks, rainbow sprinkles)

  const state = {
    time: 0,
    toyIdx: 0,
    bagMode: false,
    waxIdx: 0,      // 0: 超薄, 1: 原厚, 2: 厚脆
    texIdx: 0,      // 0: 纯脆, 1: 软泥, 2: 拉丝
    hapticsOn: true,
    favorites: new Set(),
    modal: null,    // null | 'gallery' | 'workshop'
    crackedRatio: 0,
    kneadAmount: 0,
    bagEnergy: 0,
    bagX: PLAY_CX,
    bagY: PLAY_CY,
    crackCooldown: 0,
    slimeSfxCooldown: 0,
    toastText: '',
    toastTimer: 0,
  };

  // Multi-touch pointers: id -> { x, y, prevX, prevY, grabbed: Map<blob, {ox, oy}> }
  const pointers = new Map();

  function currentToy() { return TOYS[state.toyIdx]; }
  function showToast(msg) { state.toastText = msg; state.toastTimer = 1.6; }
  function haptic(ms = 10) {
    if (!state.hapticsOn) return;
    try { if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms); } catch (_) {}
  }

  // ---------- Initialize / Reset Current Toy ----------
  function loadToy(idx) {
    state.toyIdx = (idx + TOYS.length) % TOYS.length;
    const toy = currentToy();
    const waxHp = WAX_LEVELS[state.waxIdx].hp;
    blobs = toy.buildBlobs().map((b, id) => ({
      id,
      x: b.x,
      y: b.y,
      vx: 0,
      vy: 0,
      restX: b.restX,
      restY: b.restY,
      r: b.r,
      group: b.group,
      cr: b.cr,
      cg: b.cg,
      cb: b.cb,
      sr: b.sr,
      sg: b.sg,
      sb: b.sb,
      shell: waxHp,
      maxShell: waxHp,
      cracked: false,
    }));
    flakes = [];
    splatters = [];
    strands = [];
    tips = [];
    toppings = [];
    pointers.clear();
    state.crackedRatio = 0;
    state.kneadAmount = 0;

    // Give星空脆球 built-in stardust pearls!
    if (toy.id === 'starry_orb') {
      addToppings('pearl', 18);
    }
  }

  function addToppings(type, count = 14) {
    if (!blobs.length) return;
    const sprinkleColors = ['#ff7ca8', '#6fd9ff', '#ffd666', '#7ce8a6', '#ffffff'];
    for (let i = 0; i < count; i++) {
      const host = blobs[Math.floor(Math.random() * blobs.length)];
      toppings.push({
        type,
        host,
        ox: rand(-14, 14),
        oy: rand(-14, 14),
        rot: rand(0, Math.PI * 2),
        size: type === 'pearl' ? rand(2.2, 4.2) : type === 'berry' ? rand(3.2, 5.2) : rand(4.5, 6.8),
        color: type === 'pearl' ? '#ffffff' : type === 'berry' ? '#e84366' : sprinkleColors[i % sprinkleColors.length],
      });
    }
    if (toppings.length > 65) toppings.splice(0, toppings.length - 65);
  }

  function spawnWaxFlakes(blob, count, burstVx, burstVy) {
    for (let i = 0; i < count; i++) {
      const sticksToSlime = Math.random() < 0.28;
      const verts = [];
      const nVerts = 4 + Math.floor(Math.random() * 3);
      const baseR = sticksToSlime ? rand(2.0, 4.8) : rand(2.6, 6.4);
      for (let k = 0; k < nVerts; k++) {
        const a = (k / nVerts) * Math.PI * 2 + rand(-0.35, 0.35);
        const rr = baseR * rand(0.55, 1.15);
        verts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      const ang = rand(0, Math.PI * 2);
      const spd = sticksToSlime ? rand(8, 30) : rand(45, 165);
      flakes.push({
        x: blob.x + rand(-14, 14),
        y: blob.y + rand(-14, 14),
        vx: Math.cos(ang) * spd + burstVx * 0.22,
        vy: Math.sin(ang) * spd + burstVy * 0.22,
        rot: rand(0, Math.PI * 2),
        vrot: rand(-7, 7),
        verts,
        r: clamp(blob.sr + rand(-12, 8), 210, 255),
        g: clamp(blob.sg + rand(-12, 8), 205, 255),
        b: clamp(blob.sb + rand(-12, 8), 205, 255),
        host: sticksToSlime ? blob : null,
        ox: rand(-16, 16),
        oy: rand(-16, 16),
        life: 1.0,
      });
    }
    if (flakes.length > 150) flakes.splice(0, flakes.length - 150);
  }

  function spawnSplatter(x, y, cr, cg, cb) {
    const ang = rand(0, Math.PI * 2);
    const d = rand(52, 138);
    const sx = clamp(x + Math.cos(ang) * d, PLAY_X + 18, PLAY_X + PLAY_W - 18);
    const sy = clamp(y + Math.sin(ang) * d, PLAY_Y + 18, PLAY_Y + PLAY_H - 18);
    splatters.push({
      x: sx,
      y: sy,
      rx: rand(5, 14),
      ry: rand(4, 10),
      rot: rand(0, Math.PI),
      cr, cg, cb,
      scale: 0.1,
    });
    if (splatters.length > 16) splatters.shift();
  }

  function spawnTip(x, y, vx, vy, cr, cg, cb) {
    tips.push({
      x, y, vx, vy,
      len: rand(14, 28),
      ang: Math.atan2(vy, vx),
      cr, cg, cb,
      life: 1.1,
      maxLife: 1.1,
    });
    if (tips.length > 10) tips.shift();
  }

  loadToy(0);

  // ---------- UI Layout Hitboxes (450x800) ----------
  const UI = {
    galleryBtn: { x: 24, y: 26, w: 54, h: 54 },
    workshopBtn: { x: W - 78, y: 26, w: 54, h: 54 },
    // 6-button tactile toolbar
    tools: [
      { id: 'bag', label: '装袋' },
      { id: 'wax', label: '超薄' },
      { id: 'tex', label: '纯脆' },
      { id: 'fill', label: '调馅' },
      { id: 'vibe', label: '震动' },
      { id: 'fav', label: '喜欢' },
    ].map((t, i) => ({
      ...t,
      x: 24 + i * 68,
      y: 646,
      w: 60,
      h: 60,
    })),
    // Bottom nav bar
    prevBtn: { x: 24, y: 722, w: 108, h: 52 },
    resetBtn: { x: 142, y: 722, w: 88, h: 52 },
    nextBtn: { x: 240, y: 722, w: 138, h: 52 },
    soundBtn: { x: 388, y: 727, w: 42, h: 42 },
  };

  // ---------- Pointer / Multi-Touch Input ----------
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  function handleModalTap(px, py) {
    if (state.modal === 'gallery') {
      // 2x3 grid of toys inside modal card (x: 34..416, y: 150..620)
      for (let i = 0; i < TOYS.length; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const rx = 50 + col * 182;
        const ry = 224 + row * 124;
        if (hitRect(px, py, { x: rx, y: ry, w: 168, h: 108 })) {
          loadToy(i);
          state.modal = null;
          sfx.play('silicone_release', 0.65, 1.15);
          haptic(8);
          return true;
        }
      }
      state.modal = null;
      return true;
    }
    if (state.modal === 'workshop') {
      // Fill color swatches
      for (let i = 0; i < FILL_PRESETS.length; i++) {
        const sx = 64 + i * 68;
        const sy = 314;
        if (dist(px, py, sx, sy) <= 26) {
          const [nr, ng, nb] = FILL_PRESETS[i].rgb;
          for (const b of blobs) {
            if (b.id % 2 === 0 || b.cracked) {
              b.cr = lerp(b.cr, nr, 0.72);
              b.cg = lerp(b.cg, ng, 0.72);
              b.cb = lerp(b.cb, nb, 0.72);
            }
          }
          sfx.playSlime(0.65);
          showToast(`已调入「${FILL_PRESETS[i].name}」内馅`);
          return true;
        }
      }
      // Topping buttons
      for (let i = 0; i < TOPPING_TYPES.length; i++) {
        const tx = 56 + i * 116;
        const ty = 408;
        if (hitRect(px, py, { x: tx, y: ty, w: 104, h: 44 })) {
          addToppings(TOPPING_TYPES[i].id, 14);
          sfx.play('silicone_release', 0.65, 1.25);
          showToast(`已撒入「${TOPPING_TYPES[i].label}」`);
          return true;
        }
      }
      // Close button or outside
      if (!hitRect(px, py, { x: 34, y: 200, w: W - 68, h: 310 }) || hitRect(px, py, { x: CX - 64, y: 468, w: 128, h: 34 })) {
        state.modal = null;
      }
      return true;
    }
    return false;
  }

  function crackBlobsNear(x, y, vx, vy, radius = 44) {
    const waxCfg = WAX_LEVELS[state.waxIdx];
    let crackedCount = 0;
    for (const b of blobs) {
      const d = dist(x, y, b.x, b.y);
      if (d < radius + b.r * 0.65 && b.shell > 0) {
        const dmg = (1 - d / (radius + b.r)) * (0.9 + Math.hypot(vx, vy) * 0.045);
        b.shell = Math.max(0, b.shell - dmg);
        if (b.shell <= 0.05 && !b.cracked) {
          b.shell = 0;
          b.cracked = true;
          crackedCount++;
          // Gentle outward pop impulse
          const ang = Math.atan2(b.y - y, b.x - x);
          b.vx += Math.cos(ang) * 95 + vx * 0.35;
          b.vy += Math.sin(ang) * 95 + vy * 0.35;
          spawnWaxFlakes(b, waxCfg.flakes, vx, vy);
          if (Math.random() < 0.38) {
            spawnSplatter(b.x, b.y, b.cr, b.cg, b.cb);
          }
        }
      }
    }
    if (crackedCount > 0 && state.crackCooldown <= 0) {
      state.crackCooldown = 0.075;
      sfx.playCrack(crackedCount >= 2);
      haptic(crackedCount >= 2 ? 16 : 9);
    }
    return crackedCount;
  }

  function handlePointerDown(e) {
    e.preventDefault();
    const pt = toLogical(e.clientX, e.clientY);

    if (state.modal) {
      handleModalTap(pt.x, pt.y);
      return;
    }

    // Top buttons
    if (hitRect(pt.x, pt.y, UI.galleryBtn)) {
      state.modal = 'gallery';
      sfx.play('silicone_release', 0.5, 1.2);
      return;
    }
    if (hitRect(pt.x, pt.y, UI.workshopBtn)) {
      state.modal = 'workshop';
      sfx.play('silicone_release', 0.5, 1.2);
      return;
    }

    // Bottom 6-button toolbar
    for (const tb of UI.tools) {
      if (hitRect(pt.x, pt.y, tb)) {
        if (tb.id === 'bag') {
          state.bagMode = !state.bagMode;
          sfx.playBag(0.85);
          showToast(state.bagMode ? '已装入透明自封袋' : '已取出直接揉捏');
        } else if (tb.id === 'wax') {
          state.waxIdx = (state.waxIdx + 1) % WAX_LEVELS.length;
          loadToy(state.toyIdx);
          sfx.playCrack(false);
          showToast(`蜡厚已切换：${WAX_LEVELS[state.waxIdx].label}蜡`);
        } else if (tb.id === 'tex') {
          state.texIdx = (state.texIdx + 1) % TEXTURE_MODES.length;
          sfx.playSlime(0.6);
          showToast(`手感已切换：${TEXTURE_MODES[state.texIdx].label}`);
        } else if (tb.id === 'fill') {
          const preset = FILL_PRESETS[Math.floor(Math.random() * FILL_PRESETS.length)];
          const [nr, ng, nb] = preset.rgb;
          for (const b of blobs) {
            if (Math.random() < 0.55) {
              b.cr = lerp(b.cr, nr, 0.7);
              b.cg = lerp(b.cg, ng, 0.7);
              b.cb = lerp(b.cb, nb, 0.7);
            }
          }
          addToppings(TOPPING_TYPES[Math.floor(Math.random() * TOPPING_TYPES.length)].id, 8);
          sfx.playSlime(0.7);
          showToast(`调馅：融入「${preset.name}」+ 加料`);
        } else if (tb.id === 'vibe') {
          state.hapticsOn = !state.hapticsOn;
          if (state.hapticsOn) haptic(12);
          showToast(state.hapticsOn ? '震动反馈已开启' : '震动反馈已关闭');
        } else if (tb.id === 'fav') {
          const id = currentToy().id;
          if (state.favorites.has(id)) {
            state.favorites.delete(id);
            showToast('已取消收藏');
          } else {
            state.favorites.add(id);
            sfx.play('silicone_release', 0.65, 1.3);
            showToast('已加入我的喜欢 ♥');
          }
        }
        haptic(6);
        return;
      }
    }

    // Bottom navigation
    if (hitRect(pt.x, pt.y, UI.prevBtn)) {
      loadToy(state.toyIdx - 1);
      sfx.play('silicone_release', 0.6, 1.05);
      haptic(8);
      return;
    }
    if (hitRect(pt.x, pt.y, UI.resetBtn)) {
      loadToy(state.toyIdx);
      sfx.play('silicone_release', 0.65, 1.2);
      showToast('已重新裹蜡复原');
      haptic(10);
      return;
    }
    if (hitRect(pt.x, pt.y, UI.nextBtn)) {
      loadToy(state.toyIdx + 1);
      sfx.play('silicone_release', 0.6, 1.15);
      haptic(8);
      return;
    }
    if (hitRect(pt.x, pt.y, UI.soundBtn)) {
      sfx.muted = !sfx.muted;
      if (!sfx.muted) sfx.play('silicone_release', 0.6, 1.2);
      return;
    }

    // Playfield interaction: crack wax & grab slime!
    const grabbed = new Map();
    const cracked = crackBlobsNear(pt.x, pt.y, 0, 0, 48);
    for (const b of blobs) {
      const d = dist(pt.x, pt.y, b.x, b.y);
      if (d < 56) {
        if (b.cracked) {
          grabbed.set(b, { ox: b.x - pt.x, oy: b.y - pt.y, weight: 1 - d / 56 });
        } else {
          // Slight wobble even before cracking
          const ang = Math.atan2(b.y - pt.y, b.x - pt.x);
          b.vx += Math.cos(ang) * 40;
          b.vy += Math.sin(ang) * 40;
        }
      }
    }

    pointers.set(e.pointerId, {
      x: pt.x,
      y: pt.y,
      prevX: pt.x,
      prevY: pt.y,
      grabbed,
      moved: 0,
    });

    state.bagX = pt.x;
    state.bagY = pt.y;
    state.bagEnergy = Math.min(1, state.bagEnergy + 0.65);

    if (cracked === 0 && grabbed.size > 0) {
      sfx.play('silicone_press', 0.72, rand(0.92, 1.12));
      haptic(8);
    }
    if (state.bagMode) sfx.playBag(0.7);
  }

  function handlePointerMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    const pt = toLogical(e.clientX, e.clientY);
    const dx = pt.x - p.x;
    const dy = pt.y - p.y;
    const step = Math.hypot(dx, dy);
    p.prevX = p.x;
    p.prevY = p.y;
    p.x = pt.x;
    p.y = pt.y;
    p.moved += step;

    state.bagX = pt.x;
    state.bagY = pt.y;
    state.bagEnergy = Math.min(1, state.bagEnergy + step * 0.025);

    // Swipe-to-chain-crack!
    const cracked = crackBlobsNear(pt.x, pt.y, dx * 6, dy * 6, 46);

    // Pick up newly cracked or brushed-over slime blobs
    for (const b of blobs) {
      if (!b.cracked) continue;
      const d = dist(pt.x, pt.y, b.x, b.y);
      if (d < 54 && !p.grabbed.has(b) && p.grabbed.size < 10) {
        p.grabbed.set(b, { ox: (b.x - pt.x) * 0.65, oy: (b.y - pt.y) * 0.65, weight: 0.75 });
      }
    }

    if (p.grabbed.size > 0 && step > 2) {
      state.kneadAmount += step * 0.008;
      if (state.slimeSfxCooldown <= 0 && step > 5 && cracked === 0) {
        state.slimeSfxCooldown = 0.17;
        sfx.playSlime(clamp(step / 20, 0.3, 1));
        if (state.bagMode) sfx.playBag(clamp(step / 18, 0.3, 0.9));
      }
    }
  }

  function handlePointerUp(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    // Release snap creates curled slime tips (泥尖)!
    if (p.grabbed.size > 0 && p.moved > 28) {
      let sample = null;
      for (const b of p.grabbed.keys()) { sample = b; break; }
      if (sample) {
        spawnTip(sample.x, sample.y, sample.vx * 0.5, sample.vy * 0.5, sample.cr, sample.cg, sample.cb);
        sfx.play('silicone_release', 0.6, rand(0.95, 1.18));
        if (Math.random() < 0.45) spawnSplatter(sample.x, sample.y, sample.cr, sample.cg, sample.cb);
      }
    }
    pointers.delete(e.pointerId);
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);

  // ---------- Fluid Slime & Strand Physics Step ----------
  function stepPhysics(dt) {
    const tex = TEXTURE_MODES[state.texIdx];
    if (state.crackCooldown > 0) state.crackCooldown -= dt;
    if (state.slimeSfxCooldown > 0) state.slimeSfxCooldown -= dt;
    if (state.toastTimer > 0) state.toastTimer -= dt;
    state.bagEnergy = Math.max(0, state.bagEnergy - dt * 2.2);

    // 1. Pointer pulling forces (single-finger knead & two-finger stretch!)
    for (const p of pointers.values()) {
      for (const [b, g] of p.grabbed.entries()) {
        const tx = clamp(p.x + g.ox, PLAY_X + 26, PLAY_X + PLAY_W - 26);
        const ty = clamp(p.y + g.oy, PLAY_Y + 26, PLAY_Y + PLAY_H - 26);
        const pull = 16.0 * g.weight;
        b.vx += (tx - b.x) * pull * dt * 6;
        b.vy += (ty - b.y) * pull * dt * 6;
        // Slowly relax offset so blob follows finger smoothly
        g.ox = lerp(g.ox, 0, dt * 1.4);
        g.oy = lerp(g.oy, 0, dt * 1.4);
      }
    }

    // 2. Pairwise fluid slime forces + live two-tone marble color mixing + strand detection
    strands.length = 0;
    const n = blobs.length;
    let crackedCount = 0;

    for (let i = 0; i < n; i++) {
      const a = blobs[i];
      if (a.cracked) crackedCount++;

      // Intact blobs hold their crisp sculpted piece shape via rest springs
      if (!a.cracked) {
        a.vx += (a.restX - a.x) * 38 * dt;
        a.vy += (a.restY - a.y) * 38 * dt;
      } else {
        // Gentle centering gravity so slime stays lovingly on the studio table
        a.vx += (PLAY_CX - a.x) * 0.45 * dt;
        a.vy += (PLAY_CY - a.y) * 0.45 * dt;
      }

      for (let j = i + 1; j < n; j++) {
        const b = blobs[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const maxRange = tex.strandMax;
        if (d2 > maxRange * maxRange || d2 < 0.01) continue;

        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const minD = (a.r + b.r) * 0.92;

        if (a.cracked && b.cracked) {
          if (d < minD) {
            // Soft volumetric repulsion keeps kneaded slime plump & lush!
            const push = (minD - d) * 24.0 * dt;
            a.vx -= nx * push;
            a.vy -= ny * push;
            b.vx += nx * push;
            b.vy += ny * push;

            // Live two-tone marble color mixing when kneading/shearing!
            const relV = Math.hypot(b.vx - a.vx, b.vy - a.vy);
            if (relV > 18) {
              const mix = clamp(relV * dt * 0.0016, 0, 0.06);
              const rA = a.cr, gA = a.cg, bA = a.cb;
              a.cr = lerp(rA, b.cr, mix);
              a.cg = lerp(gA, b.cg, mix);
              a.cb = lerp(bA, b.cb, mix);
              b.cr = lerp(b.cr, rA, mix);
              b.cg = lerp(b.cg, gA, mix);
              b.cb = lerp(b.cb, bA, mix);
            }
          } else if (d < 92) {
            // Gentle viscous cohesion holds organic kneaded ribbons without collapsing into a tiny dot
            const pull = (1 - (d - minD) / (92 - minD)) * 2.8 * tex.cohesion * dt;
            a.vx += nx * pull * 10;
            a.vy += ny * pull * 10;
            b.vx -= nx * pull * 10;
            b.vy -= ny * pull * 10;
          }

          // Stretched elastic slime strands (泥丝)!
          if (d > 52 && d < maxRange && strands.length < 34) {
            const el = (d - 52) * 0.55 * dt;
            a.vx += nx * el;
            a.vy += ny * el;
            b.vx -= nx * el;
            b.vy -= ny * el;
            strands.push({ a, b, d, maxD: maxRange });
          }
        }
      }
    }

    state.crackedRatio = n > 0 ? crackedCount / n : 0;

    // 3. Integrate blobs with viscous damping & tabletop walls
    const damp = Math.pow(tex.damp, dt * 60);
    for (const b of blobs) {
      b.vx *= damp;
      b.vy *= damp;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const pad = 32;
      if (b.x < PLAY_X + pad) { b.x = PLAY_X + pad; b.vx *= -0.35; }
      if (b.x > PLAY_X + PLAY_W - pad) { b.x = PLAY_X + PLAY_W - pad; b.vx *= -0.35; }
      if (b.y < PLAY_Y + pad) { b.y = PLAY_Y + pad; b.vy *= -0.35; }
      if (b.y > PLAY_Y + PLAY_H - pad) { b.y = PLAY_Y + PLAY_H - pad; b.vy *= -0.35; }
    }

    // 4. Update wax flakes (tabletop friction + slime-stuck flakes following host!)
    for (const f of flakes) {
      if (f.host) {
        f.x = lerp(f.x, f.host.x + f.ox, Math.min(1, dt * 14));
        f.y = lerp(f.y, f.host.y + f.oy, Math.min(1, dt * 14));
        f.rot += (f.host.vx + f.host.vy) * 0.0005;
      } else {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vx *= Math.pow(0.84, dt * 60);
        f.vy *= Math.pow(0.84, dt * 60);
        f.rot += f.vrot * dt;
        f.vrot *= Math.pow(0.84, dt * 60);
        f.x = clamp(f.x, PLAY_X + 10, PLAY_X + PLAY_W - 10);
        f.y = clamp(f.y, PLAY_Y + 10, PLAY_Y + PLAY_H - 10);
      }
    }

    // 5. Update tabletop gel splatters & curled slime tips
    for (const s of splatters) {
      s.scale = lerp(s.scale, 1, Math.min(1, dt * 12));
    }
    for (let i = tips.length - 1; i >= 0; i--) {
      const t = tips[i];
      t.life -= dt;
      if (t.life <= 0) { tips.splice(i, 1); continue; }
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vx *= 0.90;
      t.vy *= 0.90;
    }
  }

  // ---------- 2.5D Metaball Volumetric Slime & Crisp Wax Renderer ----------
  const L1X = -0.42, L1Y = -0.52, L1Z = 0.744;
  const H1X = -0.22, H1Y = -0.28, H1Z = 0.934;

  function renderMetaballs() {
    field.fill(0);
    colR.fill(0);
    colG.fill(0);
    colB.fill(0);
    shField.fill(0);
    shR.fill(0);
    shG.fill(0);
    shB.fill(0);

    const sxScale = (MW - 1) / PLAY_W;
    const syScale = (MH - 1) / PLAY_H;

    // 1. Splat all slime blobs into the Metaball density & color fields
    for (let bi = 0; bi < blobs.length; bi++) {
      const b = blobs[bi];
      const gx = (b.x - PLAY_X) * sxScale;
      const gy = (b.y - PLAY_Y) * syScale;
      const gr = b.r * 1.48 * sxScale;
      const gr2 = gr * gr;
      const minX = Math.max(1, Math.floor(gx - gr));
      const maxX = Math.min(MW - 2, Math.ceil(gx + gr));
      const minY = Math.max(1, Math.floor(gy - gr));
      const maxY = Math.min(MH - 2, Math.ceil(gy + gr));
      const shRatio = clamp(b.shell / b.maxShell, 0, 1);

      for (let y = minY; y <= maxY; y++) {
        const dy = y - gy;
        const dy2 = dy * dy;
        const row = y * MW;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - gx;
          const d2 = dx * dx + dy2;
          if (d2 >= gr2) continue;
          const u = 1.0 - d2 / gr2;
          const w = u * u;
          const idx = row + x;
          field[idx] += w;
          colR[idx] += w * b.cr;
          colG[idx] += w * b.cg;
          colB[idx] += w * b.cb;
          if (shRatio > 0.01) {
            const sw = w * shRatio;
            shField[idx] += sw;
            shR[idx] += sw * b.sr;
            shG[idx] += sw * b.sg;
            shB[idx] += sw * b.sb;
          }
        }
      }
    }

    // 2. Shade every pixel: grounded tabletop drop-shadow + 3D glossy gel + crisp wax crust!
    const TH = 0.44;
    for (let y = 0; y < MH; y++) {
      const row = y * MW;
      for (let x = 0; x < MW; x++) {
        const i = row + x;
        const p = i * 4;
        const f = field[i];

        if (f < TH - 0.14) {
          // Soft grounded drop shadow offset top-left -> bottom-right
          const sx = x - 2;
          const sy = y - 3;
          if (sx >= 0 && sy >= 0) {
            const sf = field[sy * MW + sx];
            if (sf > TH * 0.72) {
              const sa = clamp((sf - TH * 0.72) * 0.55, 0, 0.30);
              metaPx[p] = 92;
              metaPx[p + 1] = 62;
              metaPx[p + 2] = 38;
              metaPx[p + 3] = sa * 255;
              continue;
            }
          }
          metaPx[p + 3] = 0;
          continue;
        }

        // Smooth anti-aliased edge coverage
        const cov = clamp((f - (TH - 0.14)) / 0.22, 0, 1);
        const invF = 1.0 / (f + 1e-5);
        let ar = colR[i] * invF;
        let ag = colG[i] * invF;
        let ab = colB[i] * invF;

        // Wax shell blending + crisp bright fracture edge!
        const shFrac = clamp(shField[i] * invF, 0, 1);
        let isWax = 0;
        let crackRim = 0;
        if (shFrac > 0.08) {
          const invSh = 1.0 / (shField[i] + 1e-5);
          const wr = shR[i] * invSh;
          const wg = shG[i] * invSh;
          const wb = shB[i] * invSh;
          isWax = clamp((shFrac - 0.18) / 0.45, 0, 1);
          ar = lerp(ar, wr, isWax);
          ag = lerp(ag, wg, isWax);
          ab = lerp(ab, wb, isWax);
          if (shFrac > 0.14 && shFrac < 0.72) {
            crackRim = (1.0 - Math.abs(shFrac - 0.42) * 3.0);
            if (crackRim < 0) crackRim = 0;
          }
        }

        // 3D surface normal from field gradient (compressed dome height)
        const fL = x > 0 ? field[i - 1] : 0;
        const fR = x < MW - 1 ? field[i + 1] : 0;
        const fU = y > 0 ? field[i - MW] : 0;
        const fD = y < MH - 1 ? field[i + MW] : 0;
        let nx = (fL - fR) * 3.2;
        let ny = (fU - fD) * 3.2;
        let nz = 1.0;
        const invL = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.0);
        nx *= invL;
        ny *= invL;
        nz *= invL;

        // Studio lighting: wrapped diffuse + strong wet gel specular + glassy Fresnel rim
        const ndl = Math.max(0, (nx * L1X + ny * L1Y + nz * L1Z + 0.36) / 1.36);
        const ndh = Math.max(0, nx * H1X + ny * H1Y + nz * H1Z);
        const gloss = lerp(0.95, 0.42, isWax);
        const spec = (Math.pow(ndh, 14) * 0.25 + Math.pow(ndh, 52) * 0.85) * gloss * 255;
        const fresnel = (1.0 - nz) * (1.0 - nz);
        const rim = fresnel * (1.0 - isWax * 0.5) * 62;

        const light = 0.46 + ndl * 0.58;
        const outR = ar * light + spec + rim + crackRim * 70;
        const outG = ag * light + spec + rim + crackRim * 70;
        const outB = ab * light + spec + rim + crackRim * 70;

        metaPx[p] = outR > 255 ? 255 : outR < 0 ? 0 : outR;
        metaPx[p + 1] = outG > 255 ? 255 : outG < 0 ? 0 : outG;
        metaPx[p + 2] = outB > 255 ? 255 : outB < 0 ? 0 : outB;
        // Slightly translucent wet slime vs opaque wax
        const alpha = cov * lerp(0.93, 0.99, isWax);
        metaPx[p + 3] = alpha * 255;
      }
    }

    metaCtx.putImageData(metaImg, 0, 0);
  }

  // ---------- Main Canvas Layers ----------
  function drawTabletopSplatters() {
    for (const s of splatters) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.scale(s.scale, s.scale);
      // Soft drop shadow
      ctx.fillStyle = 'rgba(92, 62, 38, 0.18)';
      ctx.beginPath();
      ctx.ellipse(2, 3, s.rx, s.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glossy translucent gel droplet
      const g = ctx.createRadialGradient(-s.rx * 0.3, -s.ry * 0.3, 1, 0, 0, s.rx * 1.1);
      g.addColorStop(0, `rgba(${Math.min(255, s.cr + 55)}, ${Math.min(255, s.cg + 55)}, ${Math.min(255, s.cb + 55)}, 0.85)`);
      g.addColorStop(0.7, `rgba(${s.cr | 0}, ${s.cg | 0}, ${s.cb | 0}, 0.78)`);
      g.addColorStop(1, `rgba(${Math.max(0, s.cr - 35) | 0}, ${Math.max(0, s.cg - 35) | 0}, ${Math.max(0, s.cb - 35) | 0}, 0.85)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Tiny white specular dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-s.rx * 0.32, -s.ry * 0.32, s.rx * 0.28, s.ry * 0.2, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawElasticStrands() {
    for (const st of strands) {
      const { a, b, d, maxD } = st;
      const t = clamp(1 - (d - 48) / (maxD - 48), 0, 1);
      if (t <= 0.04) continue;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 + 4;
      const r = ((a.cr + b.cr) * 0.5) | 0;
      const g = ((a.cg + b.cg) * 0.5) | 0;
      const bl = ((a.cb + b.cb) * 0.5) | 0;
      const width = 2.2 + t * 11.0;

      ctx.save();
      ctx.lineCap = 'round';
      // Strand shadow
      ctx.strokeStyle = 'rgba(92, 62, 38, 0.14)';
      ctx.lineWidth = width + 2;
      ctx.beginPath();
      ctx.moveTo(a.x + 2, a.y + 4);
      ctx.quadraticCurveTo(mx + 2, my + 4, b.x + 2, b.y + 4);
      ctx.stroke();

      // Main translucent glossy ribbon
      ctx.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${0.55 + t * 0.35})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();

      // Crisp specular highlight along strand
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.42 + t * 0.35})`;
      ctx.lineWidth = Math.max(1.2, width * 0.32);
      ctx.beginPath();
      ctx.moveTo(a.x - 1, a.y - 1.5);
      ctx.quadraticCurveTo(mx - 1, my - 1.5, b.x - 1, b.y - 1.5);
      ctx.stroke();
      ctx.restore();
    }

    // Curled rebounding slime tips (泥尖)
    for (const tp of tips) {
      const a = clamp(tp.life / tp.maxLife, 0, 1);
      ctx.save();
      ctx.translate(tp.x, tp.y);
      ctx.rotate(tp.ang);
      ctx.globalAlpha = a * 0.88;
      ctx.fillStyle = `rgb(${tp.cr | 0}, ${tp.cg | 0}, ${tp.cb | 0})`;
      ctx.beginPath();
      ctx.moveTo(0, -5 * a);
      ctx.quadraticCurveTo(tp.len * 0.7 * a, -3 * a, tp.len * a, 0);
      ctx.quadraticCurveTo(tp.len * 0.7 * a, 3 * a, 0, 5 * a);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(tp.len * 0.45 * a, -1.2 * a, 1.8 * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawIntactToyOverlays() {
    const toy = currentToy();
    if (!toy.drawIntactOverlay) return;
    // Compute centroid & intact ratio per group
    const groups = new Map();
    for (const b of blobs) {
      let g = groups.get(b.group);
      if (!g) { g = { x: 0, y: 0, n: 0, sh: 0 }; groups.set(b.group, g); }
      g.x += b.x;
      g.y += b.y;
      g.n++;
      g.sh += b.shell / b.maxShell;
    }
    for (const [gIdx, g] of groups.entries()) {
      toy.drawIntactOverlay(gIdx, g.x / g.n, g.y / g.n, g.sh / g.n);
    }
  }

  function drawToppings() {
    for (const t of toppings) {
      const x = t.host.x + t.ox;
      const y = t.host.y + t.oy;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t.rot);
      if (t.type === 'pearl') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(0, 0, t.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (t.type === 'berry') {
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.moveTo(-t.size, 0);
        ctx.lineTo(0, -t.size * 0.8);
        ctx.lineTo(t.size, 0.5);
        ctx.lineTo(0.2, t.size * 0.85);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = t.color;
        drawRoundRect(ctx, -t.size, -1.7, t.size * 2, 3.4, 1.7);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawWaxFlakes(stickLayer) {
    for (const f of flakes) {
      if (Boolean(f.host) !== stickLayer) continue;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      // Drop shadow
      ctx.fillStyle = 'rgba(84, 54, 28, 0.22)';
      ctx.beginPath();
      f.verts.forEach(([vx, vy], idx) => {
        if (idx === 0) ctx.moveTo(vx + 1.5, vy + 2.2);
        else ctx.lineTo(vx + 1.5, vy + 2.2);
      });
      ctx.closePath();
      ctx.fill();
      // Crisp white/pastel wax shard
      ctx.fillStyle = `rgb(${f.r | 0}, ${f.g | 0}, ${f.b | 0})`;
      ctx.beginPath();
      f.verts.forEach(([vx, vy], idx) => {
        if (idx === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      });
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBagOverlay() {
    if (!state.bagMode) return;
    ctx.save();
    const bx = 28, by = 148, bw = W - 56, bh = 446;
    drawRoundRect(ctx, bx, by, bw, bh, 18);
    const bg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bg.addColorStop(0, 'rgba(255,255,255,0.22)');
    bg.addColorStop(0.4, 'rgba(255,255,255,0.03)');
    bg.addColorStop(0.8, 'rgba(235,248,255,0.14)');
    bg.addColorStop(1, 'rgba(255,255,255,0.24)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Zip-lock track
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx + 10, by + 22);
    ctx.lineTo(bx + bw - 10, by + 22);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 88, 72, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx + 10, by + 26);
    ctx.lineTo(bx + bw - 10, by + 26);
    ctx.stroke();

    // Dynamic crinkle lines around finger
    if (state.bagEnergy > 0.03) {
      ctx.save();
      drawRoundRect(ctx, bx, by, bw, bh, 18);
      ctx.clip();
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 * state.bagEnergy})`;
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + 0.35;
        const r1 = 20;
        const r2 = 54 + state.bagEnergy * 46;
        ctx.beginPath();
        ctx.moveTo(state.bagX + Math.cos(a) * r1, state.bagY + Math.sin(a) * r1);
        ctx.lineTo(state.bagX + Math.cos(a) * r2, state.bagY + Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawTouchIndicators() {
    if (pointers.size < 2) return;
    const colors = ['#4fd8e8', '#f06858'];
    let idx = 0;
    for (const p of pointers.values()) {
      ctx.save();
      ctx.fillStyle = colors[idx % 2];
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      idx++;
    }
  }

  // ---------- Authentic Douyin-Style Clean HUD ----------
  function drawHUD() {
    const toy = currentToy();
    ctx.save();

    // 1. Top Left: 图鉴
    ctx.shadowColor = 'rgba(84, 54, 28, 0.16)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#fbf5ea';
    ctx.beginPath();
    ctx.arc(UI.galleryBtn.x + 27, UI.galleryBtn.y + 27, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#1f5a4a';
    ctx.font = '700 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📖', UI.galleryBtn.x + 27, UI.galleryBtn.y + 20);
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.fillText('图鉴', UI.galleryBtn.x + 27, UI.galleryBtn.y + 38);

    // 2. Top Right: 工坊 (Dark Emerald)
    ctx.shadowColor = 'rgba(20, 68, 56, 0.28)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#1f5c4d';
    ctx.beginPath();
    ctx.arc(UI.workshopBtn.x + 27, UI.workshopBtn.y + 27, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "PingFang SC", sans-serif';
    ctx.fillText('✨', UI.workshopBtn.x + 27, UI.workshopBtn.y + 20);
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.fillText('工坊', UI.workshopBtn.x + 27, UI.workshopBtn.y + 38);

    // 3. Top Center: Series Badge + Counter + Title
    drawRoundRect(ctx, CX - 86, 26, 48, 20, 6);
    ctx.fillStyle = '#d95340';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.fillText(toy.series, CX - 62, 37);

    ctx.fillStyle = '#6c513a';
    ctx.font = '600 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`手作精选 ${toy.num} / 0${TOYS.length}`, CX - 30, 37);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#332418';
    ctx.font = '900 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(toy.name, CX, 74);

    // 4. Contextual Stage Whisper Prompt below the toy
    const prompt = state.crackedRatio < 0.15
      ? toy.promptIntact
      : state.kneadAmount < 1.2
        ? toy.promptCrack
        : toy.promptMix;
    ctx.fillStyle = 'rgba(72, 48, 28, 0.84)';
    ctx.font = '600 14.5px "PingFang SC", sans-serif';
    ctx.fillText(prompt, CX, 616);

    // 5. Bottom 6-Button Toolbar
    const toolIcons = {
      bag: '🛍️',
      wax: '◈',
      tex: '✦',
      fill: '🥣',
      vibe: '📳',
      fav: state.favorites.has(toy.id) ? '❤️' : '♡',
    };
    const toolLabels = {
      bag: '装袋',
      wax: WAX_LEVELS[state.waxIdx].label,
      tex: TEXTURE_MODES[state.texIdx].label,
      fill: '调馅',
      vibe: '震动',
      fav: '喜欢',
    };
    const toolActive = {
      bag: state.bagMode,
      wax: state.waxIdx !== 0,
      tex: true,
      fill: false,
      vibe: state.hapticsOn,
      fav: state.favorites.has(toy.id),
    };

    for (const tb of UI.tools) {
      const act = toolActive[tb.id];
      ctx.shadowColor = 'rgba(84, 54, 28, 0.14)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      drawRoundRect(ctx, tb.x, tb.y, tb.w, tb.h, 15);
      ctx.fillStyle = act && tb.id === 'tex' ? '#fff7f0' : act ? '#ffffff' : 'rgba(251, 245, 234, 0.88)';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = act ? 1.8 : 1;
      ctx.strokeStyle = tb.id === 'tex' ? '#d95340' : act ? '#1f5c4d' : 'rgba(255, 255, 255, 0.7)';
      ctx.stroke();

      ctx.fillStyle = tb.id === 'tex' ? '#d95340' : act ? '#1f5c4d' : '#4a3524';
      ctx.font = '700 18px sans-serif';
      ctx.fillText(toolIcons[tb.id], tb.x + tb.w / 2, tb.y + 23);
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.fillText(toolLabels[tb.id], tb.x + tb.w / 2, tb.y + 45);
    }

    // 6. Bottom Nav Bar (< 上一个 | 重捏 | 下一个 -> | Sound)
    const drawNavBtn = (r, text, primary) => {
      ctx.shadowColor = primary ? 'rgba(20, 68, 56, 0.28)' : 'rgba(84, 54, 28, 0.14)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      drawRoundRect(ctx, r.x, r.y, r.w, r.h, 26);
      ctx.fillStyle = primary ? '#1f5c4d' : '#fbf5ea';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = primary ? '#ffffff' : '#3a281a';
      ctx.font = '700 15.5px "PingFang SC", sans-serif';
      ctx.fillText(text, r.x + r.w / 2, r.y + r.h / 2 + 1);
    };
    drawNavBtn(UI.prevBtn, '< 上一个', false);
    drawNavBtn(UI.resetBtn, '↻ 重捏', false);
    drawNavBtn(UI.nextBtn, '下一个 →', true);

    // Sound toggle circle
    ctx.fillStyle = 'rgba(72, 48, 28, 0.36)';
    ctx.beginPath();
    ctx.arc(UI.soundBtn.x + 21, UI.soundBtn.y + 21, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px sans-serif';
    ctx.fillText(sfx.muted ? '🔇' : '🔊', UI.soundBtn.x + 21, UI.soundBtn.y + 22);

    // Toast feedback pill
    if (state.toastTimer > 0) {
      ctx.globalAlpha = clamp(state.toastTimer * 2, 0, 1);
      drawRoundRect(ctx, CX - 115, 108, 230, 32, 16);
      ctx.fillStyle = 'rgba(42, 30, 20, 0.80)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.fillText(state.toastText, CX, 125);
    }

    ctx.restore();
  }

  function drawModals() {
    if (!state.modal) return;
    ctx.save();
    ctx.fillStyle = 'rgba(32, 22, 14, 0.52)';
    ctx.fillRect(0, 0, W, H);

    if (state.modal === 'gallery') {
      drawRoundRect(ctx, 32, 152, W - 64, 476, 26);
      ctx.fillStyle = '#fbf5ea';
      ctx.fill();
      ctx.fillStyle = '#332418';
      ctx.font = '800 20px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('超薄蜡 · 手作图鉴', CX, 192);

      for (let i = 0; i < TOYS.length; i++) {
        const t = TOYS[i];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const rx = 50 + col * 182;
        const ry = 224 + row * 124;
        const active = i === state.toyIdx;
        drawRoundRect(ctx, rx, ry, 168, 108, 18);
        ctx.fillStyle = active ? '#ffffff' : '#f2e8d8';
        ctx.fill();
        ctx.lineWidth = active ? 2.2 : 1;
        ctx.strokeStyle = active ? '#1f5c4d' : 'rgba(120, 92, 62, 0.2)';
        ctx.stroke();

        // Color swatch dot
        ctx.fillStyle = t.previewColor;
        ctx.beginPath();
        ctx.arc(rx + 84, ry + 42, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#332418';
        ctx.font = '700 14px "PingFang SC", sans-serif';
        ctx.fillText(`${t.num} ${t.name}`, rx + 84, ry + 84);
        if (state.favorites.has(t.id)) {
          ctx.fillText('❤️', rx + 148, ry + 22);
        }
      }
    } else if (state.modal === 'workshop') {
      drawRoundRect(ctx, 34, 200, W - 68, 314, 26);
      ctx.fillStyle = '#fbf5ea';
      ctx.fill();
      ctx.fillStyle = '#332418';
      ctx.font = '800 20px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✨ DIY 调馅工坊', CX, 240);

      ctx.fillStyle = '#6c513a';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.fillText('点击融入流心内馅颜色', CX, 274);

      for (let i = 0; i < FILL_PRESETS.length; i++) {
        const sx = 64 + i * 68;
        const sy = 314;
        const [r, g, b] = FILL_PRESETS[i].rgb;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.fillStyle = '#6c513a';
      ctx.fillText('撒入脆皮加料（随泥团滚动）', CX, 378);
      for (let i = 0; i < TOPPING_TYPES.length; i++) {
        const tx = 56 + i * 116;
        const ty = 408;
        drawRoundRect(ctx, tx, ty, 104, 44, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#1f5c4d';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#1f5c4d';
        ctx.font = '700 13.5px "PingFang SC", sans-serif';
        ctx.fillText(`+ ${TOPPING_TYPES[i].label}`, tx + 52, ty + 23);
      }

      drawRoundRect(ctx, CX - 64, 468, 128, 34, 17);
      ctx.fillStyle = '#1f5c4d';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px "PingFang SC", sans-serif';
      ctx.fillText('完成', CX, 486);
    }
    ctx.restore();
  }

  // ---------- Main Loop ----------
  let lastTs = performance.now();

  function loop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    state.time += dt;

    stepPhysics(dt);
    renderMetaballs();

    // 1. Warm light-oak wood desk
    ctx.drawImage(woodCanvas, 0, 0);

    // 2. Tabletop gel splatters & fallen wax shards
    drawTabletopSplatters();
    drawWaxFlakes(false);

    // 3. Elastic glossy slime strands behind/between blobs
    drawElasticStrands();

    // 4. Smooth bilinearly-upscaled 2.5D Metaball volumetric slime & crisp wax!
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(metaCanvas, PLAY_X, PLAY_Y, PLAY_W, PLAY_H);
    ctx.restore();

    // 5. Intact embossed details, mix-in toppings, and slime-stuck wax shards
    drawIntactToyOverlays();
    drawToppings();
    drawWaxFlakes(true);

    // 6. Optional transparent PVC zip-bag & dual-touch dots
    drawBagOverlay();
    drawTouchIndicators();

    // 7. Clean Douyin-grade HUD & Modals
    drawHUD();
    drawModals();

    requestAnimationFrame(loop);
  }

  // Audit / Debug Hook
  window.__CRISP_SQUISHY__ = {
    getState: () => ({
      toy: currentToy().id,
      toyName: currentToy().name,
      crackedRatio: Number(state.crackedRatio.toFixed(2)),
      flakeCount: flakes.length,
      splatterCount: splatters.length,
      strandCount: strands.length,
      bagMode: state.bagMode,
      wax: WAX_LEVELS[state.waxIdx].label,
      tex: TEXTURE_MODES[state.texIdx].label,
    }),
    loadToy,
  };

  requestAnimationFrame(loop);
})();
