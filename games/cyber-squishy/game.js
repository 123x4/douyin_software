/**
 * 《超薄蜡 · 脆皮捏捏工坊》 v4.1 — Pure Canvas 2D Fluid Metaball & Crisp Wax Engine
 * Inspired by viral Douyin "超薄蜡脆皮捏捏" mini-games, elevated with:
 * - Warm photorealistic light-oak wooden studio board (pre-rendered offscreen)
 * - Dual-layer physics: Brittle ultra-thin wax crust + cohesive viscous fluid slime blobs
 *   * Swipe horizontally to chain-crack multiple sculpted pieces
 *   * Irregular 3D wax flakes scatter onto the wood AND cling to the slime as you knead
 *   * Real-time 2.5D Metaball heightfield with 3D normal-mapped glossy gel lighting,
 *     grounded drop shadows, dynamic two-tone marble color mixing, and crisp fracture rims
 *   * Elastic glossy slime strands (泥丝) on drag or two-finger stretch + curled tips (泥尖)
 *   * 3D glossy gel splatters onto the wooden board
 * - 7 handcrafted toys + 图鉴 (Collection) + 工坊 (DIY Mix-in & Tint Studio)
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
  const MW = 288;
  const MH = 328;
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
  let dpr = 1, marginY = 0, dirty = true;
  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr);
    const rect = canvas.getBoundingClientRect();
    marginY = Math.max(0,(W * rect.height/rect.width - H)/2);
    canvas.height = Math.round((H+2*marginY) * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, marginY*dpr);
    dirty = true;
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
    foam_squish: './assets/audio/foam_squish.wav',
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
        audio.playbackRate = rate;
        audio.volume = clamp(volume, 0, 1);
        audio.currentTime = 0;
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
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

  // ---------- 7 Handcrafted Crispy-Wax Toys ----------
  const TOYS = [
    {
      id: 'honey_orange', name: '爆浆小蜜橘', series: '鲜果季',
      promptIntact: '按住压碎橘皮，划开看流心',
      promptCrack: '沿着裂口划一圈，把果肉挤出来',
      promptMix: '双指慢慢拉开，试试蜜橘拉丝',
      previewColor: '#ff9124',
      buildBlobs() {
        const fruit = [];
        for (let ring = 0; ring <= 3; ring++) {
          const count = Math.max(1, ring * 6);
          for (let i = 0; i < count; i++) {
            const a = i * Math.PI * 2 / count + ring * 0.23;
            const r = ring * 41 + Math.sin(i * 13.2) * 5;
            const x = CX + r * Math.cos(a), y = PLAY_CY + r * Math.sin(a) * 0.94;
            const cream = (i + ring) % 4 === 1;
            fruit.push({x, y, restX:x, restY:y, r:30, group:0,
              sr:255, sg:147, sb:24, cr:255, cg:cream ? 223 : 102, cb:cream ? 139 : 9});
          }
        }
        return fruit;
      }
    },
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
        const xs = [PLAY_CX - 104, PLAY_CX, PLAY_CX + 104];
        xs.forEach((bx, gIdx) => {
          for (let k = 0; k < 5; k++) {
            const by = PLAY_CY - 106 + k * 53;
            const isDip = k >= 3;
            list.push({
              x: bx, y: by, restX: bx, restY: by,
              r: 42, group: gIdx,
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

  TOYS.forEach((toy,i) => toy.num = String(i + 1).padStart(2,'0'));

  const WAX_LEVELS = [
    { id: 'thin', label: '超薄', hp: 0.64, flakes: 4, size: 0.85, pitch: 1.22, abrasion: 1.76 },
    { id: 'normal', label: '双层', hp: 1.84, flakes: 6, size: 1.4, pitch: 1, abrasion: 0.32 },
    { id: 'thick', label: '厚脆', hp: 3.3, flakes: 8, size: 2.1, pitch: 0.73, abrasion: 0.16 },
  ];

  const TEXTURE_MODES = [
    { id: 'crisp', label: '纯脆', damp: 0.89, cohesion: 0.5, strandMax: 94, pull: 17, spread: 1.55, squeeze: 0.045 },
    { id: 'soft', label: '软泥', damp: 0.79, cohesion: 2.4, strandMax: 102, pull: 34, spread: 2.04, squeeze: 0.18 },
    { id: 'stretchy', label: '拉丝', damp: 0.91, cohesion: 1.4, strandMax: 205, pull: 36, spread: 1.7, squeeze: 0.09 },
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
    bagSoundAt: 0,
    chipSoundAt: 0,
    fillIdx: -1,
    waxIdx: 0,      // 0: 超薄, 1: 原厚, 2: 厚脆
    texIdx: 0,      // 0: 纯脆, 1: 软泥, 2: 拉丝
    hapticsOn: typeof navigator.vibrate === 'function',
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
  try {
    const ids = JSON.parse(localStorage.getItem('squishy.favorites') || '[]');
    if (Array.isArray(ids)) state.favorites = new Set(ids);
  } catch (_) { /* Storage may be disabled inside an embedded browser. */ }

  function currentToy() { return TOYS[state.toyIdx]; }
  function showToast(msg) { state.toastText = msg; state.toastTimer = 1.6; }
  function haptic(ms = 10) {
    if (!state.hapticsOn) return;
    try { if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms); } catch (_) {}
  }

  function applyFill() {
    const preset = FILL_PRESETS[state.fillIdx];
    if (!preset) {
      const defaults=currentToy().buildBlobs();
      for(const b of blobs) {
        const {cr,cg,cb}=defaults[b.id];
        Object.assign(b,{cr,cg,cb});
      }
      return;
    }
    for (const b of blobs) {
      const cream = b.id%4===0 ? 0.52 : 0;
      [b.cr,b.cg,b.cb] = preset.rgb.map(c=>lerp(c,255,cream));
    }
  }

  // ---------- Initialize / Reset Current Toy ----------
  function loadToy(idx) {
    dirty = true;
    state.toastTimer = 0;
    state.squeeze = 0;
    state.crackCooldown = 0;
    state.slimeSfxCooldown = 0;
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
    if (state.fillIdx>=0) applyFill();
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
        const rr = baseR * WAX_LEVELS[state.waxIdx].size * rand(0.55, 1.15);
        verts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      const ang = rand(0, Math.PI * 2);
      const spd = sticksToSlime ? rand(8, 30) : rand(140, 530);
      flakes.push({
        x: blob.x + rand(-14, 14),
        y: blob.y + rand(-14, 14),
        vx: Math.cos(ang) * spd + burstVx * 0.22,
        vy: Math.sin(ang) * spd + burstVy * 0.22,
        rot: rand(0, Math.PI * 2),
        vrot: rand(-7, 7),
        verts,
        r: clamp(blob.sr + rand(-12, 8), 210, 255),
        g: clamp(blob.sg + rand(-12, 8), 60, 255),
        b: clamp(blob.sb + rand(-12, 8), 10, 255),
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
      x, y, fromX:x, fromY:y, toX:sx, toY:sy, flight:0,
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
      y: ((clientY - rect.top) / rect.height) * (H+2*marginY) - marginY,
    };
  }

  function handleModalTap(px, py) {
    if (state.modal === 'gallery') {
      // 2x4 grid of toys inside modal card (x: 34..416, y: 150..620)
      for (let i = 0; i < TOYS.length; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const rx = 50 + col * 182;
        const ry = 210 + row * 99;
        if (hitRect(px, py, { x: rx, y: ry, w: 168, h: 90 })) {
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
      if (hitRect(px,py,{x:56,y:468,w:128,h:34})) {
        state.fillIdx=-1;
        applyFill();
        showToast('已恢复原味内馅');
        haptic(9);
        return true;
      }
      // Fill color swatches
      for (let i = 0; i < FILL_PRESETS.length; i++) {
        const sx = 77 + i * 74;
        const sy = 314;
        if (dist(px, py, sx, sy) <= 26) {
          state.fillIdx = i;
          applyFill();
          haptic(9);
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
      if (!hitRect(px, py, { x: 34, y: 200, w: W - 68, h: 310 }) || hitRect(px, py, { x: 264, y: 468, w: 128, h: 34 })) {
        state.modal = null;
      }
      return true;
    }
    return false;
  }

  function crackBlobsNear(x, y, vx, vy, radius = 44, pressure = 1) {
    const waxCfg = WAX_LEVELS[state.waxIdx];
    let crackedCount = 0;
    for (const b of blobs) {
      const d = dist(x, y, b.x, b.y);
      if (d < radius + b.r * 0.65 && b.shell > 0) {
        // Sliding abrades the top layer. A sustained press works through all layers.
        const moving = vx !== 0 || vy !== 0;
        const force = moving ? waxCfg.abrasion : 1.12;
        const dmg = (1 - d / (radius + b.r)) * force * pressure * (state.bagMode ? 0.84 : 1);
        const before = b.shell;
        b.shell = Math.max(0, b.shell - dmg);
        const layers = state.waxIdx+1;
        const remaining = Math.ceil(b.shell*layers/b.maxShell);
        if (b.shell > 0.05 && remaining < Math.ceil(before*layers/b.maxShell)) {
          spawnWaxFlakes(b,3,vx,vy);
          if (state.time >= state.chipSoundAt) {
            state.chipSoundAt = state.time+0.09;
            sfx.play('wax_crack_2',0.65,0.9+remaining*0.15);
            haptic(8);
          }
        }
        if (b.shell <= 0.05 && !b.cracked) {
          b.shell = 0;
          b.cracked = true;
          b.brokenAt = state.time;
          crackedCount++;
          // Gentle outward pop impulse
          const ang = Math.atan2(b.y - y, b.x - x);
          b.vx += Math.cos(ang) * 95 + vx * 0.35;
          b.vy += Math.sin(ang) * 95 + vy * 0.35;
          spawnWaxFlakes(b, waxCfg.flakes, vx, vy);
          if (currentToy().id === 'honey_orange' || Math.random() < 0.38) {
            spawnSplatter(b.x, b.y, b.cr, b.cg, b.cb);
          }
        }
      }
    }
    if (crackedCount > 0 && state.crackCooldown <= 0) {
      state.crackCooldown = 0.075;
      sfx.play(state.waxIdx===2 || crackedCount>2 ? 'wax_shatter_big' : 'wax_crack_'+(1+Math.floor(Math.random()*3)),
        state.bagMode ? 0.58 : 0.88, waxCfg.pitch*rand(0.94,1.06));
      if (currentToy().id === 'honey_orange') sfx.play('foam_squish',0.39,rand(1.04,1.34));
      haptic([8,17,32][state.waxIdx]);
    }
    return crackedCount;
  }

  function handlePointerDown(e) {
    dirty = true;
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
          state.bagEnergy = 1;
          sfx.playBag(0.85);
          showToast(state.bagMode ? '隔袋揉捏 · 碎片留在袋内' : '裸捏 · 轻划就能飞溅');
        } else if (tb.id === 'wax') {
          state.waxIdx = (state.waxIdx + 1) % WAX_LEVELS.length;
          const extras = toppings;
          loadToy(state.toyIdx);
          toppings = extras.map(t => ({...t,host:blobs[t.host.id]}));
          sfx.play('wax_crack_1',0.72,WAX_LEVELS[state.waxIdx].pitch);
          showToast(['超薄蜡 · 轻划就碎','双层蜡 · 划开再按','厚脆蜡 · 长按逐层碎'][state.waxIdx]);
        } else if (tb.id === 'tex') {
          state.texIdx = (state.texIdx + 1) % TEXTURE_MODES.length;
          sfx.play(['wax_crack_3','foam_squish','slime_stretch'][state.texIdx],0.7);
          showToast(['纯脆 · 干脆断开','软泥 · 按扁慢回弹','拉丝 · 拖出长丝'][state.texIdx]);
        } else if (tb.id === 'fill') {
          state.modal = 'workshop';
        } else if (tb.id === 'vibe') {
          if (typeof navigator.vibrate !== 'function') {
            showToast('当前浏览器不支持震动');
            return;
          }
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
          try { localStorage.setItem('squishy.favorites', JSON.stringify([...state.favorites])); }
          catch (_) { /* Keep favorites in memory for this session. */ }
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

    if (pt.y < PLAY_Y || pt.y > PLAY_Y+PLAY_H) return;
    if (state.bagMode && (pt.y<174 || pt.y>576 || pt.x<38 || pt.x>412)) return;
    // Playfield interaction: crack wax & grab slime!
    canvas.setPointerCapture?.(e.pointerId);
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

    if (state.bagMode && step>1 && state.time>state.bagSoundAt) {
      sfx.playBag(clamp(step/15,0.28,1));
      state.bagSoundAt = state.time+0.13;
    }
    // Swipe-to-chain-crack!
    let cracked = 0;
    const steps = Math.min(64,Math.ceil(step / 16));
    for (let j = 1; j <= steps; j++) {
      cracked += crackBlobsNear(p.prevX + dx*j/steps, p.prevY + dy*j/steps,
        dx*6/steps, dy*6/steps, 40, Math.min(1, step/steps/9));
    }

    // Pick up newly cracked or brushed-over slime blobs
    for (const b of blobs) {
      if (!b.cracked) continue;
      const d = dist(pt.x, pt.y, b.x, b.y);
      if (d < 46 && !p.grabbed.has(b) && p.grabbed.size < 5) {
        p.grabbed.set(b, { ox: (b.x - pt.x) * 0.65, oy: (b.y - pt.y) * 0.65, weight: 0.75 });
      }
    }

    if (p.grabbed.size > 0 && step > 2) {
      state.kneadAmount += step * 0.008;
      if (state.slimeSfxCooldown <= 0 && step > 5 && cracked === 0) {
        state.slimeSfxCooldown = 0.17;
        if (state.texIdx === 2) sfx.playSlime(clamp(step/20,0.3,1));
        else sfx.play(state.texIdx ? 'foam_squish' : 'silicone_press',0.54,state.texIdx ? 0.8 : 1.22);
      }
    }
  }

  function handlePointerUp(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    // Release snap creates curled slime tips (泥尖)!
    if (state.texIdx === 2 && p.grabbed.size > 0 && p.moved > 28) {
      let sample = null;
      for (const b of p.grabbed.keys()) { sample = b; break; }
      if (sample) {
        spawnTip(sample.x, sample.y, sample.vx * 0.5, sample.vy * 0.5, sample.cr, sample.cg, sample.cb);
        sfx.play('silicone_release', 0.6, rand(0.95, 1.18));
        if (Math.random() < 0.45) spawnSplatter(sample.x, sample.y, sample.cr, sample.cg, sample.cb);
      }
    }
    if (p.grabbed.size && state.texIdx===1) sfx.play('pudding_boing',0.42,0.85);
    pointers.delete(e.pointerId);
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);
  window.addEventListener('blur', () => pointers.clear());

  // ---------- Fluid Slime & Strand Physics Step ----------
  function stepPhysics(dt) {
    const tex = TEXTURE_MODES[state.texIdx];
    if (state.crackCooldown > 0) state.crackCooldown -= dt;
    if (state.slimeSfxCooldown > 0) state.slimeSfxCooldown -= dt;
    if (state.toastTimer > 0) state.toastTimer -= dt;
    state.bagEnergy = Math.max(0, state.bagEnergy - dt * 2.2);

    // 1. Pointer pulling forces (single-finger knead & two-finger stretch!)
    for (const p of pointers.values()) {
      if (crackBlobsNear(p.x, p.y, 0, 0, 40, dt * 3.1)) {
        for (const b of blobs) {
          const d = dist(p.x,p.y,b.x,b.y);
          if (b.cracked && d < 55 && !p.grabbed.has(b))
            p.grabbed.set(b,{ox:b.x-p.x,oy:b.y-p.y,weight:1-d/65});
        }
      }
      for (const [b, g] of p.grabbed.entries()) {
        const tx = clamp(p.x + g.ox, PLAY_X + 26, PLAY_X + PLAY_W - 26);
        const ty = clamp(p.y + g.oy, PLAY_Y + 26, PLAY_Y + PLAY_H - 26);
        const fresh = state.time-b.brokenAt < 0.22;
        const pull = (fresh ? 4 : tex.pull) * g.weight * (state.bagMode ? 0.55 : 1);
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
        const anchor = Math.max(0, 1 - state.crackedRatio * 1.4) * [32,11,19][state.texIdx];
        a.vx += (a.restX-a.x)*anchor*dt;
        a.vy += (a.restY-a.y)*anchor*dt;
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
        const minD = (a.r + b.r) * 0.78;

        if (a.cracked && b.cracked) {
          if (d < minD) {
            // Soft volumetric repulsion keeps kneaded slime plump & lush!
            const push = (minD - d) * 52 * dt;
            a.vx -= nx * push;
            a.vy -= ny * push;
            b.vx += nx * push;
            b.vy += ny * push;

            // Live two-tone marble color mixing when kneading/shearing!
            const relV = Math.hypot(b.vx - a.vx, b.vy - a.vy);
            if (relV > 18) {
              const mix = clamp(relV * dt * 0.00028, 0, 0.06);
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
          if (state.texIdx === 2 && d > 64 && d < maxRange && strands.length < 22 && !strands.some(s => s.a === a || s.b === a)) {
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
    const damp = Math.pow(tex.damp*(state.bagMode ? 0.94 : 1), dt * 60);
    for (const b of blobs) {
      b.vx *= damp;
      b.vy *= damp;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const pad = Math.max(32,b.r*1.15) + (state.bagMode && b.cracked ? 27 : 0);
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
        if (state.bagMode) {
          if (f.x<50 || f.x>400) f.vx *= -0.5;
          if (f.y<185 || f.y>565) f.vy *= -0.5;
          f.x = clamp(f.x,50,400);
          f.y = clamp(f.y,185,565);
        } else {
          f.x = clamp(f.x, PLAY_X+10, PLAY_X+PLAY_W-10);
          f.y = clamp(f.y, PLAY_Y+10, PLAY_Y+PLAY_H-10);
        }
      }
    }

    // 5. Update tabletop gel splatters & curled slime tips
    for (const s of splatters) {
      s.flight = Math.min(1,s.flight + dt * 4.8);
      const t = s.flight;
      s.x = lerp(s.fromX,s.toX,t);
      s.y = lerp(s.fromY,s.toY,t)-104*t*(1-t);
      if (state.bagMode) {
        s.x = clamp(s.x,54,396);
        s.y = clamp(s.y,188,562);
      }
      s.scale = t + 0.64*Math.sin(t*Math.PI);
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

    const sxScale = (MW - 1) / PLAY_W;
    const syScale = (MH - 1) / PLAY_H;

    // 1. Splat all slime blobs into the Metaball density & color fields
    for (let bi = 0; bi < blobs.length; bi++) {
      const b = blobs[bi];
      if (!b.cracked) continue;
      const gx = (b.x - PLAY_X) * sxScale;
      const gy = (b.y - PLAY_Y) * syScale;
      const age = state.time - b.brokenAt;
      const swell = b.cracked && age < 0.38 ? Math.sin(age*8.2)*0.22 : 0;
      const gr = b.r * (TEXTURE_MODES[state.texIdx].spread + swell) * sxScale;
      const gr2 = gr * gr;
      const minX = Math.max(1, Math.floor(gx - gr));
      const maxX = Math.min(MW - 2, Math.ceil(gx + gr));
      const minY = Math.max(1, Math.floor(gy - gr));
      const maxY = Math.min(MH - 2, Math.ceil(gy + gr));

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

        }
      }
    }

    // 2. Shade every pixel: grounded tabletop drop-shadow + 3D glossy gel + crisp wax crust!
    const TH = 0.43;
    for (let y = 0; y < MH; y++) {
      const row = y * MW;
      for (let x = 0; x < MW; x++) {
        const i = row + x;
        const p = i * 4;
        const f = field[i];

        if (f < TH - 0.14) {
          // Soft grounded drop shadow offset top-left -> bottom-right
          const sx = x - 5;
          const sy = y - 8;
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

        // 3D surface normal from field gradient (compressed dome height)
        const fL = x > 0 ? field[i - 1] : 0;
        const fR = x < MW - 1 ? field[i + 1] : 0;
        const fU = y > 0 ? field[i - MW] : 0;
        const fD = y < MH - 1 ? field[i + MW] : 0;
        let nx = (fL - fR) * 7.2;
        let ny = (fU - fD) * 7.2;
        let nz = 1.0;
        const invL = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.0);
        nx *= invL;
        ny *= invL;
        nz *= invL;

        // Studio lighting: wrapped diffuse + strong wet gel specular + glassy Fresnel rim
        const ndl = Math.max(0, (nx * L1X + ny * L1Y + nz * L1Z + 0.36) / 1.36);
        const ndh = Math.max(0, nx * H1X + ny * H1Y + nz * H1Z);
        const gloss = 0.82 - 0.46 * (ab/255);
        const spec = (Math.pow(ndh, 14) * 0.16 + Math.pow(ndh, 88) * 0.98) * gloss * 255;
        const fresnel = (1.0 - nz) * (1.0 - nz);
        const rim = fresnel * 62;

        const light = 0.54 + ndl * 0.44;
        const outR = ar * light + spec + rim;
        const outG = ag * light + spec + rim;
        const outB = ab * light + spec + rim;

        metaPx[p] = outR > 255 ? 255 : outR < 0 ? 0 : outR;
        metaPx[p + 1] = outG > 255 ? 255 : outG < 0 ? 0 : outG;
        metaPx[p + 2] = outB > 255 ? 255 : outB < 0 ? 0 : outB;
        // Slightly translucent wet slime vs opaque wax
        const alpha = cov * 0.97;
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
      const width = 2.4 + t * 14;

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

  // Clip each cell against the perpendicular bisectors of its neighbours.
  // Shared edges keep the peel watertight until a specific piece breaks.
  function peelCell(b, neighbours = blobs) {
    let poly = [[20,145],[430,145],[430,600],[20,600]];
    for (const other of neighbours) {
      if (other === b) continue;
      const dx = other.restX-b.restX, dy = other.restY-b.restY;
      const side = ([x,y]) => (x-b.restX-dx/2)*dx + (y-b.restY-dy/2)*dy;
      const next = [];
      poly.forEach((p,i) => {
        const q = poly[(i+1)%poly.length], u = side(p), v = side(q);
        if (u <= 0) next.push(p);
        if ((u <= 0) !== (v <= 0)) {
          const t = u/(u-v);
          next.push([lerp(p[0],q[0],t),lerp(p[1],q[1],t)]);
        }
      });
      poly = next;
    }
    const path = new Path2D();
    poly.forEach(([x,y],i) => {
      const [u,v] = poly[(i+1)%poly.length];
      path.lineTo(x,y);
      // Direction-independent offsets keep neighbouring fracture edges matched.
      const parts = Math.ceil(Math.hypot(u-x,v-y)/12);
      for (let j=1; j<parts; j++) {
        const px=lerp(x,u,j/parts), py=lerp(y,v,j/parts);
        path.lineTo(px+2.8*Math.sin(py*1.3+px),py+2.8*Math.cos(px*1.2+py));
      }
    });
    path.closePath();
    return path;
  }

  function makePeel() {
    const surface = document.createElement('canvas');
    surface.width = 900;
    surface.height = 1100;
    const c = surface.getContext('2d');
    c.scale(2,2);
    c.translate(CX,PLAY_CY);
    const oval = (x,y,w,h,color,angle=0) => {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x,y,w,h,angle,0,Math.PI*2);
      c.fill();
    };
    function radial(x,y,r,stops) {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      stops.forEach(([t,color]) => g.addColorStop(t,color));
      return g;
    }
    c.save();
    c.scale(1,0.94);
    oval(0,0,152,152,radial(-48,-64,232,[
      [0,'#ffce55'],[0.38,'#ff9d0c'],[0.72,'#ff6404'],[0.93,'#d84402'],[1,'#ad3300']]));
    c.clip();
    oval(0,0,153,153,radial(0,0,153,[[0,'#ff9a0000'],[0.8,'#ff9a0000'],[0.96,'#ffaf273d'],[1,'#ffdf8788']]));
    // Dimpled rind, fixed seed. Pores narrow towards the silhouette.
    let seed = 731;
    const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i=0; i<15800; i++) {
      const a = rng()*Math.PI*2, r = Math.sqrt(rng())*152;
      const x = Math.cos(a)*r, y = Math.sin(a)*r;
      const w = (0.25+rng()**3*1.22), h = w*Math.sqrt(1-r*r/23104);
      oval(x,y,w,h,'rgba(161,53,0,'+(0.04+rng()*0.19)+')',a+1.57);
      oval(x+0.35,y+0.67,w*0.68,h*0.54,'#fffdad55',a+1.57);
    }
    c.translate(-66,-81);
    c.rotate(-0.63);
    c.scale(1,0.54);
    oval(0,0,74,74,radial(0,0,74,[[0,'#ffffedbb'],[0.48,'#ffe79055'],[1,'#fff6c000']]));
    oval(-4,-5,29,9,'#fffbe8a8');
    oval(31,-2,4,6,'#ffffffad');
    c.restore();
    oval(7,-92,46,32,radial(7,-92,36,[[0,'#772600b3'],[1,'#b5390000']]));
    c.translate(6,-97);
    c.shadowColor = '#75360088';
    c.shadowBlur = 15;
    c.shadowOffsetY = 15;
    const leaf = new Path2D('M0 0 Q14 -74 110 -65 C75 -32 71 10 0 0Z');
    const green = c.createLinearGradient(28,-58,57,-9);
    ['#cddf59','#70a333','#34752b','#174722'].forEach((color,i)=>green.addColorStop(i/3,color));
    c.fillStyle = green;
    c.fill(leaf);
    c.shadowColor = 'transparent';
    c.save();
    c.clip(leaf);
    c.lineWidth = 0.9;
    c.strokeStyle = '#dcf98866';
    for (let i=1; i<10; i++) {
      const x=i*10, y=-x*0.59;
      c.beginPath(); c.moveTo(x+12,y-32); c.quadraticCurveTo(x+4,y-6,x,y);
      c.quadraticCurveTo(x+7,y+4,x+32,y+4); c.stroke();
    }
    c.restore();
    c.strokeStyle = '#c3de65';
    c.lineWidth = 2;
    c.stroke(new Path2D('M0 0 Q50 -38 105 -63'));
    c.strokeStyle = '#54652b';
    c.lineCap = 'round';
    c.lineWidth = 10;
    c.stroke(new Path2D('M0 0 Q-2 -15 -14 -23'));
    oval(-14,-23,5,3,'#bca56a',-0.6);
    return surface;
  }

  let peel;
  // Small pockets of juice travel with the local mass of the filling.
  function drawPulp() {
    for (const b of blobs) {
      if (!b.cracked) continue;
      for (let i=0; i<4; i++) {
        const a = b.id*3.73 + i*2.4;
        const r = (3 + (b.id+i*5)%7) * (currentToy().id === 'milk_bars' ? 0.6 : 1);
        const x = b.x + Math.cos(a)*16, y = b.y + Math.sin(a)*16;
        const shine = ctx.createRadialGradient(x-r*0.32,y-r*0.4,0,x,y,r);
        shine.addColorStop(0, '#ffffffdf');
        shine.addColorStop(0.24, '#fff7b646');
        shine.addColorStop(0.68,'#fffaa50a');
        shine.addColorStop(0.88,'#a22a0036');
        shine.addColorStop(1,'#fff5a280');
        ctx.fillStyle = shine;
        ctx.beginPath();
        ctx.arc(x,y,r,0,Math.PI*2);
        ctx.fill();
      }
    }
  }

  function drawPeel() {
    if (currentToy().id !== 'honey_orange' || state.crackedRatio === 1) return;
    peel ||= makePeel();
    ctx.save();
    const remaining = new Path2D();
    for (const b of blobs) {
      b.cell ||= peelCell(b);
      if (!b.cracked) remaining.addPath(b.cell);
    }
    ctx.clip(remaining);
    ctx.beginPath();
    ctx.ellipse(CX,PLAY_CY,152,143,0,0,Math.PI*2);
    waxRim();
    ctx.drawImage(peel,0,0,450,550);
    ctx.clip();
    for (const b of blobs) {
      if (!b.cracked && b.shell === b.maxShell) continue;
      ctx.lineWidth = b.cracked ? 4 + state.waxIdx*6 : 1.6;
      ctx.strokeStyle = b.cracked ? '#fff0b3' : '#ac47038c';
      ctx.stroke(b.cell);
      ctx.strokeStyle = '#8e38018a';
      ctx.lineWidth = 1.4;
      ctx.stroke(b.cell);
    }
    ctx.restore();
  }

  function drawDish() {
    const c = woodCtx;
    c.save();
    c.fillStyle = '#fff0d865';
    c.fillRect(0,0,W,H);
    c.translate(CX,PLAY_CY);
    c.shadowColor = '#71390155';
    c.shadowBlur = 18;
    c.shadowOffsetY = 13;
    const glaze = c.createRadialGradient(0,0,0,0,0,201);
    [[0,'#fff9ed'],[0.77,'#fffaf2'],[0.87,'#eee3d4'],[0.92,'#faf4e9'],
     [0.97,'#fffcf5'],[0.98,'#69978b'],[0.987,'#397968'],[0.99,'#fffef5'],[1,'#e0d5c9']]
      .forEach(([t,col])=>glaze.addColorStop(t,col));
    c.fillStyle = glaze;
    c.beginPath(); c.arc(0,0,201,0,Math.PI*2); c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = '#56867899';
    c.lineWidth = 1.4;
    c.setLineDash([2,6]);
    c.beginPath(); c.arc(0,0,189,0,Math.PI*2); c.stroke();
    c.restore();
  }
  drawDish();

  function drawMold(id, group, x, y, intact) {
    if (intact <= 0.74) return;
    ctx.save();
    ctx.globalAlpha = clamp((intact-0.74)/0.24,0,1);
    ctx.translate(x,y);
    const milk = id === 'milk_bars', cube = id === 'matcha_cubes';
    const orb = id === 'starry_orb', paw = id === 'peach_paw';
    const pudding = id === 'caramel_trio';
    const w = milk ? 44 : cube ? 50 : orb ? 106 : paw ? (group ? 38 : 71) : pudding ? 49 : 42;
    const h = milk ? 149 : paw ? (group ? 37 : 65) : pudding ? 44 : w;
    const cream = cube && (group===1 || group===2);
    const colors = milk ? ['#ffe8de','#fffdf5','#fff7e7','#d4a787'] :
      cube ? cream ? ['#fffefa','#fff8da','#f4dca5','#c79557'] : ['#ecfab4','#c7e586','#92be55','#618039'] :
      orb ? ['#ffe4fc','#d3b4ff','#8b72ef','#413483'] :
      paw ? ['#fffdfb','#ffedf0','#ffc9d5','#db8797'] :
      pudding ? ['#fffad2','#ffe099','#ffbc52','#bd6821'] :
      ['#ffffff','#edfaff','#c6e8ff','#7ca5c4'];
    const glaze = milk || cube ? ctx.createLinearGradient(-w,0,w,0) :
      ctx.createRadialGradient(-w*0.33,-h*0.43,1,0,0,w);
    colors.forEach((color,i)=>glaze.addColorStop([0,0.18,0.76,1][i],color));
    ctx.shadowColor = '#75360544';
    ctx.shadowOffsetY = state.modal ? 1 : 7;
    ctx.shadowBlur = state.modal ? 2 : 10;
    ctx.fillStyle = glaze;
    if (milk || cube) drawRoundRect(ctx,-w,-h,2*w,2*h,milk ? 39 : 19);
    else {
      ctx.beginPath();
      ctx.ellipse(0,0,w,h,0,0,Math.PI*2);
    }
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    waxRim();
    if (milk || pudding) {
      const topping = ctx.createLinearGradient(-w,0,w,0);
      const shades = milk ? ['#f887a6','#ffb9ca','#fa709d','#c13465'] :
        ['#9c4011','#f38a30','#bf4b0d','#752804'];
      shades.forEach((color,i)=>topping.addColorStop([0,0.22,0.73,1][i],color));
      ctx.fillStyle = topping;
      ctx.fill(new Path2D(milk ?
        'M-48 23 Q-31 13 -21 29 T4 28 T25 34 T48 22 V155 H-48Z' :
        'M-50 -12 Q-39 0 -27 -7 T-10 5 T6 2 Q6 -9 21 -8 T50 -18 V-50 H-50Z'));
    }
    for (let i=0;i<(orb?140:75);i++) {
      const xx = Math.sin(i*453.2)*w, yy = Math.sin(i*16.38+3)*h;
      ctx.fillStyle = orb ? '#fffaffb5' : milk && yy>36 ? '#b729535c' : '#ffffff68';
      ctx.beginPath();
      ctx.arc(xx,yy,orb || milk && yy>36 ? i%3*0.8+0.6 : 0.92,0,Math.PI*2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffffad';
    ctx.beginPath();
    ctx.ellipse(-w*0.46,-h*0.57,w*0.23,h*0.084,-0.61,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }

  function thumbnail(toy,x,y) {
    ctx.save();
    ctx.translate(x,y);
    const k = toy.id === 'honey_orange' || toy.id === 'milk_bars' ? 0.18 :
      ['peach_paw','starry_orb','matcha_cubes'].includes(toy.id) ? 0.25 : 0.19;
    ctx.scale(k*0.9,k*0.9);
    ctx.translate(-CX,-PLAY_CY);
    if (toy.id === 'honey_orange') {
      peel ||= makePeel();
      ctx.drawImage(peel,0,0,450,550);
    } else {
      drawIntactToyOverlays(toy,toy.buildBlobs());
    }
    ctx.restore();
  }

  function drawIntactToyOverlays(toy = currentToy(), pieces = blobs) {
    if (!toy.drawIntactOverlay) return;
    // Compute centroid & intact ratio per group
    const groups = new Map();
    for (const b of pieces) {
      let g = groups.get(b.group);
      if (!g) { g = { x: 0, y: 0, n: 0, sh: 0 }; groups.set(b.group, g); }
      g.x += b.x;
      g.y += b.y;
      g.n++;
      g.sh += b.maxShell ? b.shell/b.maxShell : 1;
    }
    for (const [gIdx, g] of groups.entries()) {
      const broken = pieces.filter(b=>b.group === gIdx && b.cracked);
      if (broken.length && broken.length < g.n) {
        // Keep the untouched parts registered to the mold as the filling moves.
        const group = pieces.filter(b=>b.group === gIdx);
        const mask = new Path2D();
        for (const b of group) {
          if (b.cracked) continue;
          b.cell ||= peelCell(b,group);
          mask.addPath(b.cell);
        }
        ctx.save();
        ctx.clip(mask);
        drawMold(toy.id,gIdx,group.reduce((sum,b)=>sum+b.restX,0)/g.n,
          group.reduce((sum,b)=>sum+b.restY,0)/g.n,1);
        ctx.restore();
      } else if (!broken.length) drawMold(toy.id,gIdx,g.x/g.n,g.y/g.n,1);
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
    const tension = pointers.size ? 1 : state.bagEnergy;
    const dx = clamp((state.bagX-CX)*0.05,-8,8)*tension;
    const dy = clamp((state.bagY-PLAY_CY)*0.06,-9,9)*tension;
    // The seams stay fixed, while the centre of each side follows the pull.
    ctx.beginPath();
    ctx.moveTo(38,137);
    ctx.quadraticCurveTo(225,143,412,137);
    ctx.lineTo(425,146);
    ctx.quadraticCurveTo(410+dx,366,423,577);
    ctx.lineTo(409,590);
    ctx.quadraticCurveTo(220,580+dy,39,590);
    ctx.lineTo(27,578);
    ctx.quadraticCurveTo(40+dx,370,25,146);
    ctx.closePath();
    const film = ctx.createLinearGradient(28,200,420,460);
    for (const [t,col] of [[0,'#d3f4ff99'],[0.12,'#ffffff29'],[0.23,'#ffffff66'],
        [0.26,'#ffffff0d'],[0.57,'#8bafcc13'],[0.78,'#ffffff40'],[0.85,'#ffffff0d'],[1,'#a5daf085']])
      film.addColorStop(t,col);
    ctx.fillStyle = film;
    ctx.fill();
    ctx.shadowColor='#2f546699';
    ctx.shadowBlur=6;
    ctx.shadowOffsetY=4;
    ctx.strokeStyle='#f7ffff';
    ctx.lineWidth=2;
    ctx.stroke();
    ctx.shadowColor='transparent';
    ctx.clip();
    const fold = (x,y,u,v,w,alpha) => {
      const len=Math.hypot(u-x,v-y);
      if (len<1) return;
      const nx=(v-y)*w/len, ny=(x-u)*w/len;
      ctx.save();
      ctx.globalAlpha=alpha*0.66;
      const shade=ctx.createLinearGradient(x-nx,y-ny,x+nx,y+ny);
      shade.addColorStop(0,'#32597f00');
      shade.addColorStop(0.42,'#30557560');
      shade.addColorStop(0.5,'#fffffff2');
      shade.addColorStop(1,'#ffffff00');
      ctx.fillStyle=shade;
      ctx.beginPath();
      ctx.moveTo(x-nx,y-ny);
      ctx.lineTo(x+nx,y+ny);
      ctx.quadraticCurveTo((x+u)*0.5+nx*0.35,(y+v)*0.5+ny*0.35,u,v);
      ctx.quadraticCurveTo((x+u)*0.5-nx*0.28,(y+v)*0.5-ny*0.28,x-nx,y-ny);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    for (const edge of [31,419]) {
      const dir=edge===31 ? 1 : -1;
      for (let i=0;i<9;i++) {
        const y=180+48*i;
        fold(edge,y,edge+dir*(38+30*Math.cos(i*4))+dx,y+60*Math.sin(i*7)+dy,12,0.8);
      }
      fold(edge,180,edge+dir*123+dx,296+dy,16,0.7);
      fold(edge,589,edge+dir*158+dx,453+dy,18,0.78);
    }
    for (const p of pointers.values()) {
      for(let i=0;i<7;i++){
        const a=i*2.4;
        fold(p.x+Math.cos(a)*19,p.y+Math.sin(a)*19,p.x+Math.cos(a)*(81+i*11),
          p.y+Math.sin(a)*(81+i*11),5+i,0.72);
      }
      const ring=ctx.createRadialGradient(p.x,p.y,6,p.x,p.y,40);
      ring.addColorStop(0,'#3a45613d');
      ring.addColorStop(0.5,'#ffffffa8');
      ring.addColorStop(1,'#ffffff00');
      ctx.fillStyle=ring;
      ctx.fillRect(p.x-40,p.y-40,80,80);
    }
    ctx.fillStyle='#e1f7ffae';
    ctx.fillRect(25,137,400,37);
    ctx.fillRect(25,575,400,16);
    for(const [y,h,col] of [[150,2,'white'],[154,5,'#158578'],[159,2,'#c0ffeb'],[164,4,'#207066'],[169,2,'white']]){
      ctx.fillStyle=col;
      ctx.fillRect(25,y,400,h);
    }
    ctx.fillStyle='#ffffffcc';
    for(let x=36;x<420;x+=5) ctx.fillRect(x,577,2,10);
    drawRoundRect(ctx,342+dx,144,42,31,7);
    ctx.fillStyle='#15584e';ctx.fill();
    ctx.strokeStyle='#ffffff';ctx.stroke();
    ctx.fillStyle='#a5e9d4';
    for(let i=0;i<4;i++) ctx.fillRect(354+dx+i*5,152,2,15);
    ctx.restore();
  }

  function waxRim() {
    if (!state.waxIdx || state.modal==='gallery') return;
    ctx.save();
    ctx.lineJoin='round';
    const coats=state.waxIdx===2 ? ['#85432188','#fff2ba','#e6a24c','#fffdf0'] : ['#92400c88','#fff4ce'];
    for(let i=0;i<coats.length;i++){
      ctx.lineWidth=(coats.length-i)*5;
      ctx.strokeStyle=coats[i];
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFractures() {
    if (!state.waxIdx) return;
    ctx.save();
    ctx.lineJoin='round';
    for(const b of blobs){
      const damage=1-b.shell/b.maxShell;
      if (b.cracked || damage<0.09) continue;
      const layers=Math.floor(damage*(state.waxIdx+1));
      ctx.save();
      ctx.translate(b.restX,b.restY);
      ctx.rotate(b.id*1.73);
      const size=Math.min(1,damage*1.65);
      ctx.scale(size,size);
      if (layers) {
        const chip=new Path2D('M-19 -8L-7 -18L12 -13L20 3L10 17L-10 14Z');
        ctx.fillStyle=layers===1?'#fff0bf':'#fdc567';
        ctx.fill(chip);
        ctx.lineWidth=3;
        ctx.strokeStyle='#fffcde';ctx.stroke(chip);
      }
      const fissure=new Path2D('M-24 -15L-13 -6L-6 -8L1 1L13 3L18 11L27 13M1 1L-4 9L-1 14L-10 23M1 1L8 -9L5 -15L14 -23');
      ctx.lineWidth=4;
      ctx.strokeStyle='#fff4c9';ctx.stroke(fissure);
      ctx.lineWidth=1.8;
      ctx.strokeStyle='#673413';ctx.stroke(fissure);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawTouchIndicators() {
    if (pointers.size === 1) {
      const p = pointers.values().next().value;
      const target = blobs.filter(b=>!b.cracked && dist(p.x,p.y,b.x,b.y)<b.r+12)
        .sort((a,b)=>dist(p.x,p.y,a.x,a.y)-dist(p.x,p.y,b.x,b.y))[0];
      if (target) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x,p.y,31,-Math.PI/2,Math.PI*(1.5-2*target.shell/target.maxShell));
        ctx.lineWidth = 3;
        ctx.shadowColor='#733608';ctx.shadowBlur=4;ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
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
  const icons = Object.fromEntries(Object.entries({
    gallery:'M-9 -9h7v7h-7z M2 -9h7v7h-7z M-9 2h7v7h-7z M2 2h7v7h-7z',
    shop:'M-9 5L3 -7L7 -3L-5 9H-9Z M-2 -2L2 2 M-7 -9v6 M-10 -6h6 M7 3v6 M4 6h6',
    bag:'M-8 -8h16v16h-16z M-8 -4h16 M-3 0Q0 7 3 0',
    wax:'M0 -9L10 -4 0 1 -10 -4Z M-9 1L0 6 9 1 M-9 5L0 10 9 5',
    tex:'M-2 -9Q-2 0 7 0Q-2 0 -2 9Q-2 0 -10 0Q-2 0 -2 -9Z M7 -9V-4 M4.5 -6.5H9.5',
    fill:'M-10 -1H10Q8 8 0 8Q-8 8 -10 -1Z M1 -1L8 -9 M-4 9h8',
    vibe:'M-5 -9H5V9H-5Z M-1 6h2 M-9 -5Q-12 0 -9 5 M9 -5Q12 0 9 5',
    fav:'M0 9C-18 -3 -7 -14 0 -6C7 -14 18 -3 0 9Z',
    on:'M-10 -3H-6L0 -9V9L-6 3H-10Z M4 -4Q8 0 4 4 M7 -7Q14 0 7 7',
    off:'M-10 -3H-6L0 -9V9L-6 3H-10Z M4 -3L10 3 M4 3L10 -3'
  }).map(([k,d])=>[k,new Path2D(d)]));
  function icon(key,x,y,filled=false) {
    ctx.save();
    ctx.translate(x,y);
    ctx.lineWidth = 1.8;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = ctx.fillStyle;
    if (filled) ctx.fill(icons[key]);
    ctx.stroke(icons[key]);
    ctx.restore();
  }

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
    icon('gallery',51,46);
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
    icon('shop',399,46);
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
    ctx.fillText(toy.name, CX, 78);
    for (let i=0; i<TOYS.length; i++) {
      const selected = i===state.toyIdx;
      ctx.fillStyle = selected ? '#246554' : '#66432045';
      drawRoundRect(ctx,CX+(i-3)*16-(selected?7:2.5),110,selected?14:5,5,2.5);
      ctx.fill();
    }

    // 4. Contextual Stage Whisper Prompt below the toy
    const prompt = state.crackedRatio===0 && state.waxIdx
      ? (state.waxIdx===2 ? '按住一秒，压穿三层脆蜡' : '先划出裂纹，再按穿第二层')
      : state.texIdx===1 ? '按扁软泥，松手看它慢慢回弹'
      : state.texIdx===2 ? '捏开后双指拉开，试试拉长丝'
      : state.crackedRatio === 0
      ? toy.promptIntact
      : state.crackedRatio < 0.6 && state.kneadAmount < 1.2
        ? '沿裂口再划一下，捏碎剩下的脆皮'
        : '继续揉碎，切到拉丝试试双指拉伸';
    ctx.fillStyle = 'rgba(72, 48, 28, 0.84)';
    ctx.font = '600 14.5px "PingFang SC", sans-serif';
    ctx.fillText(prompt, CX, 616);

    // 5. Bottom 6-Button Toolbar
    const toolLabels = {
      bag: state.bagMode ? '取出' : '装袋',
      wax: WAX_LEVELS[state.waxIdx].label,
      tex: TEXTURE_MODES[state.texIdx].label,
      fill: state.fillIdx<0 ? '原味' : FILL_PRESETS[state.fillIdx].name.slice(0,2),
      vibe: !navigator.vibrate ? '不可用' : state.hapticsOn ? '开启' : '关闭',
      fav: state.favorites.has(toy.id) ? '已收藏' : '喜欢',
    };
    const captions = {
      bag:state.bagMode?'袋装':'裸捏', wax:'蜡厚', tex:'手感', fill:'调馅', vibe:'震动', fav:'收藏'
    };
    const toolActive = {
      bag: state.bagMode,
      wax: state.waxIdx !== 0,
      tex: state.texIdx!==0,
      fill: state.fillIdx>=0,
      vibe: state.hapticsOn,
      fav: state.favorites.has(toy.id),
    };

    for (const tb of UI.tools) {
      const act = toolActive[tb.id];
      ctx.shadowColor = 'rgba(84, 54, 28, 0.14)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      drawRoundRect(ctx, tb.x, tb.y, tb.w, tb.h, 15);
      ctx.fillStyle = act ? '#effbf5' : 'rgba(251, 245, 234, 0.88)';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = act ? 1.8 : 1;
      ctx.strokeStyle = act ? '#1f5c4d' : 'rgba(255, 255, 255, 0.7)';
      ctx.stroke();

      ctx.fillStyle = act ? '#1f5c4d' : '#4a3524';
      ctx.font = '700 18px sans-serif';
      const mid = tb.x+tb.w/2;
      ctx.save();
      ctx.translate(mid,tb.y+14);
      ctx.scale(0.76,0.76);
      if(tb.id==='fill' && state.fillIdx>=0){
        ctx.fillStyle='rgb('+FILL_PRESETS[state.fillIdx].rgb.join(',')+')';
        ctx.beginPath();ctx.arc(0,0,10,0,Math.PI*2);ctx.fill();
      } else icon(tb.id,0,0,tb.id==='fav' && act);
      ctx.restore();
      ctx.font='500 10.5px sans-serif';
      ctx.fillText(captions[tb.id],mid,tb.y+30);
      ctx.font = '700 12px "PingFang SC", sans-serif';
      ctx.fillText(toolLabels[tb.id], tb.x + tb.w / 2, tb.y + 47);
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
    drawNavBtn(UI.prevBtn, '‹ 上一个', false);
    drawNavBtn(UI.resetBtn, '重新捏', false);
    drawNavBtn(UI.nextBtn, '下一个 →', true);

    // Sound toggle circle
    ctx.fillStyle = 'rgba(72, 48, 28, 0.36)';
    ctx.beginPath();
    ctx.arc(UI.soundBtn.x + 21, UI.soundBtn.y + 21, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px sans-serif';
    icon(sfx.muted?'off':'on',409,748);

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
    ctx.fillRect(0, -marginY, W, H+2*marginY);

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
        const ry = 210 + row * 99;
        const active = i === state.toyIdx;
        drawRoundRect(ctx, rx, ry, 168, 90, 18);
        ctx.fillStyle = active ? '#ffffff' : '#f2e8d8';
        ctx.fill();
        ctx.lineWidth = active ? 2.2 : 1;
        ctx.strokeStyle = active ? '#1f5c4d' : 'rgba(120, 92, 62, 0.2)';
        ctx.stroke();

        thumbnail(t,rx+84,ry+32);
        ctx.fillStyle = '#332418';
        ctx.font = '700 14px "PingFang SC", sans-serif';
        ctx.fillText(`${t.num} ${t.name}`, rx + 84, ry + 71);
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
      ctx.fillText('选择内馅，捏开蜡壳就能看到', CX, 274);

      for (let i = 0; i < FILL_PRESETS.length; i++) {
        const sx = 77 + i * 74;
        const sy = 314;
        const [r, g, b] = FILL_PRESETS[i].rgb;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.arc(sx,sy,22,0,Math.PI*2);
        ctx.fill();
        ctx.strokeStyle = i===state.fillIdx ? '#15584e' : '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#4a3524';
        ctx.font = '600 12px sans-serif';
        ctx.fillText(FILL_PRESETS[i].name,sx,354);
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

      drawRoundRect(ctx,56,468,128,34,17);
      ctx.fillStyle='#f2e8d8';
      ctx.fill();
      ctx.fillStyle='#493420';
      ctx.fillText('恢复原味',120,490);
      drawRoundRect(ctx,264,468,128,34,17);
      ctx.fillStyle = '#1f5c4d';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px "PingFang SC", sans-serif';
      ctx.fillText('完成', 328, 486);
    }
    ctx.restore();
  }

  // ---------- Main Loop ----------
  let lastTs = performance.now();

  function loop(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (!dirty && !pointers.size && state.bagEnergy===0 && !state.crackedRatio &&
        state.toastTimer <= 0 && state.squeeze < 0.001 && !blobs.some(b=>Math.abs(b.vx)+Math.abs(b.vy)>0.05)) {
      requestAnimationFrame(loop);
      return;
    }
    dirty = false;
    state.time += dt;

    stepPhysics(dt);
    const showFluid = state.crackedRatio > 0;
    if (showFluid) renderMetaballs();

    // 1. Warm light-oak wood desk
    if (marginY > 0) {
      ctx.drawImage(woodCanvas,0,0,W,60,0,-marginY,W,marginY+1);
      ctx.drawImage(woodCanvas,0,H-60,W,60,0,H-1,W,marginY+1);
    }
    ctx.drawImage(woodCanvas, 0, 0);

    ctx.save();
    if (state.bagMode) {
      drawRoundRect(ctx,38,174,374,402,14);
      ctx.clip();
    }
    // 2. Tabletop gel splatters & fallen wax shards
    if (currentToy().id === 'honey_orange') {
      ctx.save();
      ctx.translate(CX+6,PLAY_CY+18);
      ctx.scale(1,0.92);
      const shade = ctx.createRadialGradient(0,0,85,0,0,171);
      shade.addColorStop(0,'#74320088');
      shade.addColorStop(1,'#81390000');
      ctx.globalAlpha = 1-state.crackedRatio;
      ctx.fillStyle = shade;
      ctx.fillRect(-172,-172,344,344);
      ctx.restore();
    }
    drawTabletopSplatters();
    drawWaxFlakes(false);

    ctx.save();
    const pressing = [...pointers.values()].some(p=>p.grabbed.size || blobs.some(b=>dist(p.x,p.y,b.x,b.y)<b.r+8));
    const response = state.texIdx===1 && !pressing ? 4.5 : 16;
    state.squeeze = lerp(state.squeeze || 0, pressing ? 1 : 0, 1-Math.exp(-dt*response));
    ctx.translate(CX,PLAY_CY);
    const squash = state.squeeze*TEXTURE_MODES[state.texIdx].squeeze;
    ctx.scale(1+squash*(state.bagMode ? 0.35 : 0.66),1-squash);
    ctx.translate(-CX,-PLAY_CY);
    ctx.save();
    if (currentToy().id === 'honey_orange' && state.crackedRatio < 0.8) {
      ctx.globalAlpha = clamp((0.8-state.crackedRatio)*3,0,1);
      const core = ctx.createRadialGradient(CX-36,PLAY_CY-54,10,CX,PLAY_CY,148);
      core.addColorStop(0,'#fff2a4');
      core.addColorStop(0.66,'#ffaf21');
      core.addColorStop(0.95,'#fa7205');
      core.addColorStop(1,'#ffdf81');
      ctx.fillStyle = state.fillIdx<0 ? core : 'rgb('+FILL_PRESETS[state.fillIdx].rgb.join(',')+')';
      ctx.beginPath();
      ctx.ellipse(CX,PLAY_CY,148,139,0,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
    // 3. Elastic glossy slime strands behind/between blobs
    drawElasticStrands();

    // 4. Smooth bilinearly-upscaled 2.5D Metaball volumetric slime & crisp wax!
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (showFluid) ctx.drawImage(metaCanvas, PLAY_X, PLAY_Y, PLAY_W, PLAY_H);
    ctx.restore();

    // 5. Intact embossed details, mix-in toppings, and slime-stuck wax shards
    if (currentToy().id === 'honey_orange' || currentToy().id === 'milk_bars') drawPulp();
    drawPeel();
    drawIntactToyOverlays();
    drawFractures();
    drawToppings();
    drawWaxFlakes(true);
    ctx.restore();

    ctx.restore();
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
      centreShell: Number(blobs[0].shell.toFixed(2)),
      compression: Number((state.squeeze*TEXTURE_MODES[state.texIdx].squeeze).toFixed(3)),
      toppingCount: toppings.length,
      bagMode: state.bagMode,
      fill: FILL_PRESETS[state.fillIdx]?.name || '原味',
      wax: WAX_LEVELS[state.waxIdx].label,
      tex: TEXTURE_MODES[state.texIdx].label,
    }),
    loadToy,
  };

  requestAnimationFrame(loop);
})();
