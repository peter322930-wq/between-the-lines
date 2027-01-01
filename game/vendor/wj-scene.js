/* 無界共用庫・場景包（window.WJ.scene）：緩動曲線與補間、數字滾動、視差背景、氛圍（光點、霧、雨、雪、星空）、四角壓暗。
   可以單獨載入，不需要基礎包。跟打擊感包分工：撞到、得分那一下用 wj-juice.js；一直都在的背景和平常的動畫用這個。
   用法與規則：wujie-site\ideas\lib\LIBRARY.md；測試：node wujie-site\shared_lib\test_lib.mjs */
(() => {
  'use strict';
  const WJ = window.WJ = window.WJ || {};
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mod = (v, n) => ((v % n) + n) % n;
  /** 系統有沒有開「減少動態效果」 */
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ── 緩動 ── k 從 0 到 1，回傳走到哪裡（back、elastic 中途會超過 1 再回來）
  const ease = {
    linear: (k) => k,
    in: (k) => k * k * k,
    out: (k) => 1 - Math.pow(1 - k, 3),                                   // 先快後慢：移動、出現的預設
    inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2),
    back: (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2), // 衝過頭一點再回來：彈出視窗、按鈕
    elastic: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * 2.0944) + 1),
  };
  /** 同樣的手感給 CSS 的 transition／animation 用 */
  const css = { out: 'cubic-bezier(.22,1,.36,1)', inOut: 'cubic-bezier(.65,0,.35,1)', back: 'cubic-bezier(.34,1.56,.64,1)' };
  const easeOf = (e) => (typeof e === 'function' ? e : ease[e] || ease.out);

  /** 補間：把物件的數字欄位在幾秒內帶到目標。to(物件, { x: 10 }, 秒, { ease, delay, done })；每格呼叫 step(dt)。
      同一個物件的同一個欄位又叫一次，就從「現在的位置」改走新目標，不會兩個打架 */
  function tweens() {
    let list = [];
    function to(obj, props, sec = 0.3, o = {}) {
      for (const tw of list) if (tw.obj === obj) for (const k in props) delete tw.props[k];
      list.push({ obj, props: Object.assign({}, props), sec: Math.max(1e-4, sec), wait: o.delay || 0, t: 0, from: null, e: easeOf(o.ease), done: o.done });
    }
    function step(dt) {
      if (!(dt > 0) || !list.length) return;
      const ended = [];
      for (const tw of list) {
        let d = dt; if (tw.wait > 0) { const w = Math.min(tw.wait, d); tw.wait -= w; d -= w; if (tw.wait > 0 || !d) continue; }
        if (!tw.from) { tw.from = {}; for (const k in tw.props) tw.from[k] = Number(tw.obj[k]) || 0; }
        tw.t += d; const k = Math.min(1, tw.t / tw.sec), v = k >= 1 ? 1 : tw.e(k);
        for (const p in tw.props) tw.obj[p] = k >= 1 ? tw.props[p] : tw.from[p] + (tw.props[p] - tw.from[p]) * v;
        if (k >= 1) ended.push(tw);
      }
      if (ended.length) { list = list.filter((tw) => !ended.includes(tw)); for (const tw of ended) if (tw.done) tw.done(); }   // done 裡可以再叫 to
    }
    return { to, step, clear() { list = []; }, get size() { return list.length; } };
  }

  // ── 數字滾動 ──
  /** 畫布用：r.set(新分數)，每格 r.step(dt)，畫 r.text；字的大小乘 r.scale 就會跳一下。o：{ sec=0.45, bump=0.3, fmt, calm } */
  function roller(start = 0, o = {}) {
    const sec = o.sec || 0.45, bump = o.bump === undefined ? 0.3 : o.bump, still = o.calm === undefined ? calm() : !!o.calm, fmt = o.fmt || ((v) => Math.round(v).toLocaleString('en-US'));
    let from = start, to = start, now = start, t = sec, b = 0;
    return {
      set(v) { if (v === to) return; from = now; to = v; t = 0; b = still ? 0 : 1; if (still) { now = v; t = sec; } },
      jump(v) { from = to = now = v; t = sec; b = 0; },   // 重新開局：直接歸零，不要滾
      step(dt) { if (!(dt > 0)) return; if (t < sec) { t = Math.min(sec, t + dt); now = t >= sec ? to : from + (to - from) * ease.out(t / sec); } b = b < 0.01 ? 0 : b * Math.exp(-9 * dt); },
      get value() { return now; }, get target() { return to; }, get text() { return fmt(now); }, get scale() { return 1 + bump * b; },
    };
  }
  /** 網頁元素用：元素裡的數字滾到 to。o：{ from（不給＝接著上次的）, sec=0.6, fmt, bump=true（元素要是 inline-block 才看得到放大） } */
  function countTo(el, to, o = {}) {
    const fmt = o.fmt || ((v) => Math.round(v).toLocaleString('en-US')), sec = o.sec || 0.6, old = el.__wjCount;
    if (old) old.on = false;
    const from = o.from !== undefined ? o.from : old ? old.now : 0, me = el.__wjCount = { on: true, now: from };
    if (calm() || from === to) { me.now = to; el.textContent = fmt(to); return; }
    if (o.bump !== false && el.animate) el.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 320, easing: css.out });
    let t0; const tick = (ms) => {
      if (!me.on) return; if (t0 === undefined) t0 = ms;
      const k = Math.min(1, (ms - t0) / 1000 / sec); me.now = k >= 1 ? to : from + (to - from) * ease.out(k); el.textContent = fmt(me.now);
      if (k < 1) requestAnimationFrame(tick);
    };
    el.textContent = fmt(from); requestAnimationFrame(tick);
  }

  // ── 畫布小工具 ──
  const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const pxOf = (ctx) => { const m = ctx.getTransform ? ctx.getTransform() : null; return m ? Math.hypot(m.a, m.b) || 1 : 1; };   // 一個遊戲單位現在等於幾個像素

  /** 視差背景。layers 由遠到近：{ depth：跟鏡頭走多快（0＝不動的天空、1＝跟地面一樣）, w：一片多寬、左右要能接起來, h, y=0, depthY=0, draw(ctx, w, h) }
      每層只畫一次存成圖，之後只是貼圖，所以 draw 裡可以放心用漸層和模糊。 */
  function parallax(layers) {
    const L = layers.map((l) => ({ ...l, img: null, px: 0 }));
    function draw(ctx, viewW, camX = 0, camY = 0) {
      const px = pxOf(ctx);
      for (const l of L) {
        const want = Math.min(px, 4096 / l.w);
        if (!l.img || want / l.px > 1.25 || want / l.px < 0.8) {   // 視窗大小真的變了才重畫；鏡頭衝擊那種一瞬間的放大不算
          l.px = want; l.img = sheet(l.w * want, l.h * want);
          const g = l.img.getContext('2d'); g.scale(l.img.width / l.w, l.img.height / l.h); l.draw(g, l.w, l.h);
        }
        const y = (l.y || 0) - camY * (l.depthY || 0), snap = (v) => Math.round(v * px) / px;   // 對齊像素、右邊多蓋 1 像素：鏡頭推近時接縫才不會露出一條線
        for (let x = -mod(camX * l.depth, l.w); x < viewW; x += l.w) { const a = snap(x), b = snap(x + l.w); ctx.drawImage(l.img, a, y, b - a + 1 / px, l.h); }
      }
    }
    return { draw, redraw() { for (const l of L) l.img = null; } };   // 換色（日夜）之後叫 redraw()
  }

  /** 柔光圓點圖：代替很慢的 shadowBlur。同一個顏色只做一次 */
  const glows = {};
  function glow(color) {
    if (glows[color]) return glows[color];
    return (glows[color] = soft(64, 64, color, [[0, 1], [0.14, 0.95], [0.26, 0.42], [0.55, 0.12], [1, 0]]));
  }
  /** 中間濃、邊緣淡的圓（可以壓成橢圓）。先畫透明度再整塊染色：直接淡到透明黑的話，邊緣會髒一圈灰 */
  function soft(w, h, color, stops) {
    const c = sheet(w, h), g = c.getContext('2d'), r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    for (const [k, a] of stops) r.addColorStop(k, `rgba(0,0,0,${a})`);
    g.save(); g.scale(1, h / w); g.fillStyle = r; g.fillRect(0, 0, w, w); g.restore();
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h); return c;
  }

  const KINDS = {   // n＝360×640 的畫面放幾個；其他大小照面積加減，最多 max 個
    dust: { n: 26, max: 60, color: '#ffe9b0' }, fog: { n: 5, max: 7, color: '#cfd8e6' }, rain: { n: 70, max: 140, color: '#a9c4e8' },
    snow: { n: 60, max: 130, color: '#ffffff' }, stars: { n: 70, max: 160, color: '#ffffff' },
  };
  /** 氛圍。kind：'dust' 光點｜'fog' 霧｜'rain' 雨｜'snow' 雪｜'stars' 星空。o：{ w, h（必填）, power=1（多寡）, color, wind=0（往右吹，遊戲單位／秒）, alpha=1, calm, rnd }
      每格 step(dt)，再 draw(ctx, 鏡頭x)。位置是用時間直接算的，不會越跑越多 */
  function ambient(kind, o) {
    const K = KINDS[kind]; if (!K) throw new Error('WJ.scene.ambient 沒有這一種：' + kind);
    const rnd = o.rnd || Math.random, w = o.w, h = o.h, color = o.color || K.color, wind = o.wind || 0, alpha = o.alpha === undefined ? 1 : o.alpha, still = o.calm === undefined ? calm() : !!o.calm;
    const n = Math.round(Math.min(K.max, K.n * (w * h) / 230400 || 1) * (o.power === undefined ? 1 : o.power)), P = [];
    for (let i = 0; i < n; i++) P.push({ x: rnd(), y: rnd(), z: 0.35 + 0.65 * rnd(), a: rnd() * 6.2832, s: rnd() });   // z：遠近，近的大、快、亮
    P.sort((a, b) => a.z - b.z);
    let t = 0;
    const at = (p, vx, vy, pad, cam) => [mod(p.x * (w + pad * 2) + vx * t - cam * p.z * 0.5, w + pad * 2) - pad, mod(p.y * (h + pad * 2) + vy * t, h + pad * 2) - pad];
    function draw(ctx, cam = 0) {
      if (!n) return;
      ctx.save();
      if (kind === 'dust') {
        const img = glow(color);
        for (const p of P) { const [x, y] = at(p, wind * p.z + 5 * Math.sin(p.a), -9 * p.z, 20, cam), r = 3 + 9 * p.z * p.z, sway = 8 * Math.sin(t * 0.6 + p.a); ctx.globalAlpha = alpha * p.z * (0.55 + 0.45 * Math.sin(t * 1.3 + p.a)); ctx.drawImage(img, x + sway - r, y - r, r * 2, r * 2); }
      } else if (kind === 'fog') {
        const img = glowWide(color);
        for (const p of P) { const fw = w * (0.9 + 0.5 * p.s), fh = h * 0.34, [x] = at(p, (wind || 10) * p.z, 0, fw / 2, cam); ctx.globalAlpha = alpha * (0.16 + 0.14 * p.z); ctx.drawImage(img, x - fw / 2, h * (0.25 + 0.65 * p.y) - fh / 2 + 6 * Math.sin(t * 0.3 + p.a), fw, fh); }
      } else if (kind === 'rain') {   // 遠中近三層，每層一筆畫完
        ctx.strokeStyle = color; ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          for (const p of P) { if (Math.min(2, Math.floor((p.z - 0.35) / 0.2167)) !== k) continue; const vy = 760 * p.z, [x, y] = at(p, wind * p.z, vy, 30, cam), len = 0.03; ctx.moveTo(x, y); ctx.lineTo(x - wind * p.z * len, y - vy * len); }
          ctx.globalAlpha = alpha * (0.22 + 0.18 * k); ctx.lineWidth = 0.8 + 0.5 * k; ctx.stroke();
        }
      } else if (kind === 'snow') {
        ctx.fillStyle = color;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          for (const p of P) { if (Math.min(2, Math.floor((p.z - 0.35) / 0.2167)) !== k) continue; const [x0, y] = at(p, wind * p.z, 46 * p.z, 10, cam), x = x0 + 10 * p.z * Math.sin(t * 0.9 + p.a), r = 0.8 + 2.4 * p.z * p.z; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); }
          ctx.globalAlpha = alpha * (0.45 + 0.22 * k); ctx.fill();
        }
      } else {
        ctx.fillStyle = color;
        for (const p of P) { const x = mod(p.x * w - cam * 0.02 * p.z, w), r = 0.5 + 1.1 * p.s * p.z; ctx.globalAlpha = alpha * (0.35 + 0.65 * p.z) * (0.7 + 0.3 * Math.sin(t * (1 + p.s * 2) + p.a)); ctx.beginPath(); ctx.arc(x, p.y * h, r, 0, 6.2832); ctx.fill(); }
      }
      ctx.restore();
    }
    return { step(dt) { if (dt > 0 && !still) t += dt; }, draw, n, calm: still };   // 減少動態效果：東西還在，只是不動
  }
  const wides = {};
  function glowWide(color) {   // 霧用的寬橢圓，邊緣完全淡掉
    if (wides[color]) return wides[color];
    return (wides[color] = soft(128, 64, color, [[0, 1], [0.5, 0.45], [1, 0]]));
  }

  /** 四角壓暗：畫完場景、畫介面之前呼叫。v＝最暗的程度 0～1，color 用場景裡最深的那個顏色（'r,g,b'），不要純黑 */
  const vigs = {};
  function vignette(ctx, w, h, v = 0.45, color = '0,0,0') {
    let c = vigs[color];
    if (!c) { c = vigs[color] = sheet(128, 128); const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 38, 64, 64, 90); r.addColorStop(0, `rgba(${color},0)`); r.addColorStop(1, `rgba(${color},1)`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
    ctx.save(); ctx.globalAlpha = clamp(v, 0, 1); ctx.drawImage(c, 0, 0, w, h); ctx.restore();
  }

  WJ.scene = { ease, css, tweens, roller, countTo, parallax, ambient, vignette, glow, calm, kinds: Object.keys(KINDS) };
})();
