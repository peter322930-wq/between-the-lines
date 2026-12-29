// 畫面：Canvas 跟著外框大小（世界 1600×900 等比縮放置中，旁邊留白），紙張背景＋極簡線條
// 效能：不會動的東西（紙、格線、地形、尖刺、終點、禁畫區）先畫進一張快取圖，每格只貼圖＋畫會動的東西
// 火柴人跑步圖：一排 8 格、每格 76×96、上下約留 1 格透明（tools\make_runner.py 產生）；載不到或網址加 #oldrunner 就用下面畫線的
const RUN = { img: new Image(), ok: false, n: 8, cw: 76, ch: 96, pad: 1, air: 3 }
if (!/oldrunner/.test(location.hash)) { RUN.img.onload = () => { RUN.ok = true }; RUN.img.src = (window.BL_BASE || '') + 'img/runner.png?v=1' }
export class Renderer {
  constructor (canvas, game) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.g = game
    this.scale = 1; this.ox = 0; this.oy = 0; this.cssW = 0; this.cssH = 0
    this.bg = document.createElement('canvas'); this.bgFor = null
    this._resize = () => this.resize()
    window.addEventListener('resize', this._resize)
    if (window.ResizeObserver) { this._ro = new ResizeObserver(this._resize); this._ro.observe(canvas.parentElement) }
    this.resize()
  }
  resize () {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const r = this.cv.parentElement.getBoundingClientRect()
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height))
    if (w === this.cssW && h === this.cssH && dpr === this.dpr) return // 大小沒變不重設（重設會清空畫布）
    this.cssW = w; this.cssH = h; this.dpr = dpr
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr)
    const W = this.g.cfg.world.w, H = this.g.cfg.world.h
    this.scale = Math.min(w / W, h / H)
    this.ox = (w - W * this.scale) / 2
    this.oy = (h - H * this.scale) / 2
    this.bgFor = null
  }
  /** 換關／重置後叫一次：靜態層要重畫 */
  invalidate () { this.bgFor = null }
  /** 螢幕座標（clientX/Y）→ 世界座標 */
  toWorld (cx, cy) { const r = this.cv.getBoundingClientRect(); return { x: (cx - r.left - this.ox) / this.scale, y: (cy - r.top - this.oy) / this.scale } }
  _world (ctx) { ctx.setTransform(this.scale * this.dpr, 0, 0, this.scale * this.dpr, this.ox * this.dpr, this.oy * this.dpr) }

  _drawStatic () {
    const g = this.g, lv = g.level
    this.bg.width = this.cv.width; this.bg.height = this.cv.height
    const ctx = this.bg.getContext('2d'), C = g.cfg.colors, W = g.cfg.world.w, H = g.cfg.world.h
    ctx.fillStyle = '#e9e5da'; ctx.fillRect(0, 0, this.bg.width, this.bg.height)
    this._world(ctx)
    ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1
    ctx.beginPath(); for (let x = 50; x < W; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, H) } for (let y = 50; y < H; y += 50) { ctx.moveTo(0, y); ctx.lineTo(W, y) } ctx.stroke()
    if (!lv) return
    const keep = this.ctx; this.ctx = ctx
    try { this._static(lv, ctx, C) } finally { this.ctx = keep }
    this.bgFor = lv
  }

  draw () {
    const { ctx, g } = this, C = g.cfg.colors
    if (this.bgFor !== g.level || this.bg.width !== this.cv.width || this.bg.height !== this.cv.height) this._drawStatic()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(this.bg, 0, 0)
    this._world(ctx)
    const lv = g.level; if (!lv) return
    this._dynamic(lv, ctx, C)
  }

  _static (lv, ctx, C) {
    const g = this.g
    // 不可繪製區
    for (const r of lv.noDraw) {
      ctx.fillStyle = C.noDraw; ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.strokeStyle = 'rgba(211,51,51,0.25)'; ctx.lineWidth = 2
      ctx.beginPath(); for (let k = -r.h; k < r.w; k += 18) { ctx.moveTo(r.x + k, r.y + r.h); ctx.lineTo(r.x + k + r.h, r.y) } ctx.stroke(); ctx.restore()
    }
    // 終點
    if (lv.goal) {
      const r = lv.goal
      ctx.fillStyle = 'rgba(42,157,75,0.10)'; ctx.fillRect(r.x, r.y, r.w, r.h)
      const fx = r.x + r.w / 2, fy = r.y + r.h
      ctx.strokeStyle = '#333'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 70); ctx.stroke()
      ctx.fillStyle = C.goal; ctx.beginPath(); ctx.moveTo(fx, fy - 70); ctx.lineTo(fx + 36, fy - 58); ctx.lineTo(fx, fy - 46); ctx.closePath(); ctx.fill()
    }
    // 運輸目標區（綠色虛線框）
    for (const r of lv.zones) {
      ctx.save(); ctx.setLineDash([10, 7]); ctx.strokeStyle = C.goal; ctx.lineWidth = 3; ctx.fillStyle = 'rgba(42,157,75,0.08)'
      ctx.fillRect(r.x, r.y, r.w, r.h); ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.restore()
    }
    // 落石警告（天上的紅色箭頭）
    for (const s of (g.data && g.data.spawners) || []) {
      ctx.strokeStyle = 'rgba(211,51,51,0.55)'; ctx.lineWidth = 3; ctx.beginPath()
      const n = Math.max(2, Math.round((s.area[1] - s.area[0]) / 90))
      for (let i = 0; i <= n; i++) { const x = s.area[0] + (s.area[1] - s.area[0]) * i / n; ctx.moveTo(x, 6); ctx.lineTo(x, 30); ctx.moveTo(x - 7, 22); ctx.lineTo(x, 30); ctx.lineTo(x + 7, 22) }
      ctx.stroke()
    }
    // 地形
    ctx.fillStyle = C.terrain
    for (const b of lv.terrain) this.poly(b, true)
    // 尖刺（dir＝尖端朝哪邊）
    for (const b of lv.hazards) {
      const [x, y, w, h] = b.plugin.rect, dir = b.plugin.dir
      ctx.fillStyle = C.danger; ctx.beginPath()
      if (dir === 'left' || dir === 'right') {
        const n = Math.max(1, Math.round(h / 20)), sh = h / n, base = dir === 'right' ? x : x + w, tip = dir === 'right' ? x + w : x
        for (let i = 0; i < n; i++) { ctx.moveTo(base, y + i * sh); ctx.lineTo(tip, y + i * sh + sh / 2); ctx.lineTo(base, y + (i + 1) * sh) }
      } else {
        const n = Math.max(1, Math.round(w / 20)), sw = w / n, base = dir === 'down' ? y : y + h, tip = dir === 'down' ? y + h : y
        for (let i = 0; i < n; i++) { ctx.moveTo(x + i * sw, base); ctx.lineTo(x + i * sw + sw / 2, tip); ctx.lineTo(x + (i + 1) * sw, base) }
      }
      ctx.fill()
    }
  }

  _dynamic (lv, ctx, C) {
    const g = this.g
    // 收集物（金幣）
    for (const it of lv.items) {
      if (it.got) continue
      ctx.fillStyle = C.item; ctx.strokeStyle = '#8a6a00'; ctx.lineWidth = 2.5
      ctx.beginPath(); ctx.arc(it.x, it.y, it.r * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(it.x, it.y - it.r * 0.4); ctx.lineTo(it.x, it.y + it.r * 0.4); ctx.stroke()
    }
    // 會動的物件（運輸物件綠框；危險物紅色；落石深灰）
    for (const b of lv.dynamic) {
      ctx.fillStyle = b.plugin.harm ? C.danger : b.plugin.rock ? C.rock : b.label === 'box' ? C.box : C.stone
      ctx.strokeStyle = b.plugin.tag ? C.cargo : '#333'; ctx.lineWidth = b.plugin.tag ? 4 : 2
      if (b.circleRadius) {
        ctx.beginPath(); ctx.arc(b.position.x, b.position.y, b.circleRadius, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(b.position.x, b.position.y); ctx.lineTo(b.position.x + Math.cos(b.angle) * b.circleRadius * 0.7, b.position.y + Math.sin(b.angle) * b.circleRadius * 0.7); ctx.stroke() // 看得出在滾
      } else { this.poly(b, true); ctx.stroke() }
    }
    // 落石碎裂（0.35 秒的碎片）
    const sp = g.spawner
    if (sp && sp.fx.length) {
      const now = performance.now()
      sp.fx = sp.fx.filter(f => now - f.t < 350)
      ctx.fillStyle = C.rock
      for (const f of sp.fx) {
        const k = (now - f.t) / 350; ctx.globalAlpha = 1 - k
        for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; ctx.fillRect(f.x + Math.cos(a) * f.r * (0.4 + k * 1.4) - 3, f.y + Math.sin(a) * f.r * (0.4 + k * 1.4) - 3 - k * 6, 6, 6) }
      }
      ctx.globalAlpha = 1
    }
    // 玩家的線
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.strokeStyle = C.line; ctx.lineWidth = g.cfg.line.thick
    for (const st of g.draw.strokes) { if (st.gone) continue; ctx.beginPath(); for (const s of g.draw.worldSegs(st)) { ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y) } ctx.stroke() }
    const cur = g.draw.current
    if (cur && cur.pts.length > 1) { ctx.strokeStyle = C.linePreview; ctx.beginPath(); ctx.moveTo(cur.pts[0].x, cur.pts[0].y); for (const p of cur.pts) ctx.lineTo(p.x, p.y); ctx.stroke() }
    for (const s of g.sticks) this.stickman(s)
    // 還沒開始、也還沒畫任何線：中間上方一行提示
    if (g.state === 'ready' && !g.draw.strokes.length && !cur && g.hint) {
      ctx.font = '600 34px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(244,241,232,0.9)'; ctx.strokeText(g.hint, 800, 110)
      ctx.fillStyle = '#2a6fdb'; ctx.fillText(g.hint, 800, 110)
    }
  }

  poly (b, fill) {
    const { ctx } = this
    const parts = b.parts.length > 1 ? b.parts.slice(1) : [b]
    for (const p of parts) { ctx.beginPath(); p.vertices.forEach((v, i) => i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)); ctx.closePath(); if (fill) ctx.fill() }
  }

  stickman (s) {
    const { ctx } = this, C = this.g.cfg.colors, H = this.g.cfg.stickman.h
    const { x, y } = s.pos
    ctx.save(); ctx.translate(x, y)
    if (s.state === 'dead') { if (s.deadWhy !== 'crush') ctx.rotate(Math.PI / 2 * s.dir); ctx.globalAlpha = 0.6 }
    if (s.dir < 0) ctx.scale(-1, 1)
    if (RUN.ok) { // 12-29 主人：換成那 8 張跑步圖（走路照步伐換格、掉落固定一格、站著／過關用第 1 格）
      if (s.state === 'dead' && s.deadWhy === 'crush') { ctx.scale(1, 0.45); ctx.translate(0, H * 0.6) }
      const k = s.state === 'walk' ? Math.floor((((s.anim / (Math.PI * 2)) % 1) + 1) % 1 * RUN.n) : s.state === 'fall' ? RUN.air : 0
      const D = H * RUN.ch / (RUN.ch - RUN.pad * 2), Wd = D * RUN.cw / RUN.ch
      ctx.drawImage(RUN.img, k * RUN.cw, 0, RUN.cw, RUN.ch, -Wd / 2, H / 2 - D + RUN.pad * D / RUN.ch, Wd, D)
      ctx.restore(); return
    }
    ctx.strokeStyle = C.stick; ctx.lineWidth = 3; ctx.lineCap = 'round'
    const top = -H / 2, hip = 6, neck = top + 15
    const sw = s.state === 'walk' ? Math.sin(s.anim) : 0
    if (s.state === 'dead' && s.deadWhy === 'crush') { ctx.scale(1, 0.45); ctx.translate(0, H * 0.6) } // 被壓扁
    const fall = s.state === 'fall', win = s.state === 'win'
    ctx.beginPath(); ctx.arc(0, top + 7, 7, 0, Math.PI * 2); ctx.stroke() // 頭
    ctx.beginPath(); ctx.moveTo(0, neck); ctx.lineTo(0, hip) // 身體
    // 腿
    const leg = s.state === 'walk' ? sw * 9 : 5 // 站著時兩腳微開
    ctx.moveTo(0, hip); ctx.lineTo(leg, H / 2)
    ctx.moveTo(0, hip); ctx.lineTo(-leg, H / 2)
    // 手
    const ay = neck + 4
    if (win) { ctx.moveTo(0, ay); ctx.lineTo(-9, ay - 14); ctx.moveTo(0, ay); ctx.lineTo(9, ay - 14) }
    else if (fall) { ctx.moveTo(0, ay); ctx.lineTo(-12, ay - 8); ctx.moveTo(0, ay); ctx.lineTo(12, ay - 8) }
    else { ctx.moveTo(0, ay); ctx.lineTo(-sw * 8, ay + 16); ctx.moveTo(0, ay); ctx.lineTo(sw * 8, ay + 16) }
    ctx.stroke(); ctx.restore()
  }
  destroy () { window.removeEventListener('resize', this._resize); window.removeEventListener('orientationchange', this._resize) }
}
