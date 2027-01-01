// 畫面：Canvas 跟著外框大小（世界 1600×900 等比縮放置中，旁邊留白），攤在桌上的紙＋水彩遠山＋立體的地形和墨線
// 每格順序：背景（scene.js）→ 不動的圖 → 會動的 → 粒子（fx.js）→ 光點 → 四角壓暗 → 提示字；畫面規則見 PAGE_STANDARD 第六節
// 效能：不會動的東西（地形、尖刺、禁畫區）先畫進一張快取圖，每格只貼圖＋畫會動的東西
import { Backdrop, seeded } from './scene.js'
const S = window.WJ.scene
// 火柴人跑步圖：一排 8 格、每格 76×96、上下約留 1 格透明（tools\make_runner.py 產生）；載不到或網址加 #oldrunner 就用下面畫線的
const RUN = { img: new Image(), ok: false, n: 8, cw: 76, ch: 96, pad: 1, air: 3 }
if (!/oldrunner/.test(location.hash)) { RUN.img.onload = () => { RUN.ok = true }; RUN.img.src = (window.BL_BASE || '') + 'img/runner.png?v=1' }
export class Renderer {
  constructor (canvas, game) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.g = game
    this.scale = 1; this.ox = 0; this.oy = 0; this.cssW = 0; this.cssH = 0
    this.bg = document.createElement('canvas'); this.bgFor = null
    this.back = new Backdrop(); this.calm = S.calm(); this.t = 0; this.cam = 0; this.hintK = 0; this.balls = {}; this.paths = new WeakMap()
    this.air = S.ambient('dust', { w: 1600, h: 900, power: 0.55, color: '#ffd98a', wind: 12, alpha: 0.8 })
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

  /** 不會動的東西（透明底）：影子 → 地形 → 尖刺 → 禁畫區。整片地形先合成一張剪影再上色，接縫就不會有細線 */
  _drawStatic () {
    const g = this.g, lv = g.level
    this.bg.width = this.cv.width; this.bg.height = this.cv.height
    this.bgFor = lv; if (!lv) return
    const ctx = this.bg.getContext('2d'), k = this.scale * this.dpr, { width: w, height: h } = this.bg
    const layer = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); return [c, x] }
    const at = (x, c, dx = 0, dy = 0) => { x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c, dx * k, dy * k) }
    const [mask, m] = layer(); this._world(m); m.fillStyle = m.strokeStyle = '#000'; m.lineWidth = 1
    this._with(m, () => { for (const b of lv.terrain) { this.poly(b, true); m.stroke() } })
    // 影子：光從左上來，三張疊起來邊緣就軟
    const [sh, s] = layer(); for (const d of [5, 9, 14]) { s.globalAlpha = 0.4; at(s, mask, d * 0.8, d) }
    s.globalCompositeOperation = 'source-in'; s.globalAlpha = 1; s.fillStyle = 'rgba(92,70,44,0.34)'; s.fillRect(0, 0, w, h); at(ctx, sh)
    // 本體：上亮下暗＋鉛筆排線
    const [body, b] = layer(); at(b, mask); b.globalCompositeOperation = 'source-in'; this._world(b)
    const gr = b.createLinearGradient(0, 240, 0, 900); gr.addColorStop(0, '#56677b'); gr.addColorStop(0.5, '#43536a'); gr.addColorStop(1, '#2c3848')
    b.fillStyle = gr; b.fillRect(-50, -50, 1700, 1000); b.globalCompositeOperation = 'source-atop'
    const rnd = seeded(23)
    for (const [n, c] of [[520, 'rgba(255,255,255,0.055)'], [420, 'rgba(14,20,30,0.11)']]) {
      b.strokeStyle = c; b.lineWidth = 2; b.beginPath()
      for (let i = 0; i < n; i++) { const x = rnd() * 1640 - 20, y = rnd() * 900, l = 16 + rnd() * 34; b.moveTo(x, y); b.lineTo(x + l, y - l * 0.8) } b.stroke()
    }
    // 邊緣：朝光那側一道亮、背光那側一道暗（剪影錯開一點相減，只留外緣）
    for (const [dx, dy, c] of [[-3, -4, 'rgba(18,25,36,0.5)'], [3, 5, '#a9bccd']]) {
      const [e, x] = layer(); at(x, mask); x.globalCompositeOperation = 'destination-out'; at(x, mask, dx, dy)
      x.globalCompositeOperation = 'source-in'; x.fillStyle = c; x.fillRect(0, 0, w, h); at(b, e)
    }
    at(ctx, body)
    this._world(ctx)
    this._with(ctx, () => this._static(lv, ctx))
  }
  _with (ctx, fn) { const keep = this.ctx; this.ctx = ctx; try { fn() } finally { this.ctx = keep } }

  /** 每格一次：紙（鏡頭晃動包在裡面）→ 背景 → 場景 → 粒子 → 氛圍 → 四角壓暗 → 提示字 */
  draw (dt = 1 / 60) {
    const { ctx, g } = this, lv = g.level, J = g.fx.J, W = g.cfg.world.w, H = g.cfg.world.h
    if (this.bgFor !== lv || this.bg.width !== this.cv.width || this.bg.height !== this.cv.height) this._drawStatic()
    if (!this.calm) this.t += dt
    this.air.step(dt)
    // 桌面：紙旁邊留白的地方
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#d9cdb4'; ctx.fillRect(0, 0, this.cv.width, this.cv.height)
    if (!lv) return
    this._world(ctx)
    if (this.ox > 1 || this.oy > 1) { ctx.fillStyle = 'rgba(92,70,44,0.07)'; for (const d of [5, 10, 16]) ctx.fillRect(d - 4, d, W + 4, H) }
    const s = g.stick, want = s && !this.calm ? (Math.max(0, Math.min(W, s.pos.x)) - W / 2) * 0.16 : 0
    this.cam = this.camFor === g.data ? this.cam + (want - this.cam) * (1 - Math.exp(-2.5 * dt)) : want; this.camFor = g.data
    J.begin(ctx, s ? s.pos.x : W / 2, s ? s.pos.y : H / 2)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip()
    this.back.draw(ctx, g.mode === 'sandbox' ? 1 : Math.min(2, Math.floor(g.idx / 4)), this.cam, this.t)
    ctx.drawImage(this.bg, -this.ox / this.scale, -this.oy / this.scale, this.cssW / this.scale, this.cssH / this.scale)
    this._dynamic(lv, ctx, g.cfg.colors)
    J.draw(ctx); this.air.draw(ctx, this.cam)
    ctx.restore(); J.end(ctx)
    S.vignette(ctx, W, H, 0.3, '96,66,34')
    this._hint(ctx)
    J.drawFlash(ctx, W, H)
  }

  _static (lv, ctx) {
    // 不可繪製區
    for (const r of lv.noDraw) {
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip()
      ctx.fillStyle = 'rgba(216,64,47,0.11)'; ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.strokeStyle = 'rgba(216,64,47,0.3)'; ctx.lineWidth = 3
      ctx.beginPath(); for (let k = -r.h; k < r.w; k += 20) { ctx.moveTo(r.x + k, r.y + r.h); ctx.lineTo(r.x + k + r.h, r.y) } ctx.stroke()
      ctx.strokeStyle = 'rgba(216,64,47,0.65)'; ctx.lineWidth = 4; ctx.setLineDash([14, 9]); ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.restore()
    }
    // 終點：一道往上淡掉的綠光
    if (lv.goal) {
      const r = lv.goal, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = r.w; c.height = r.h + 30
      const v = x.createLinearGradient(0, 0, 0, c.height); v.addColorStop(0, 'rgba(47,157,92,0)'); v.addColorStop(1, 'rgba(47,157,92,0.36)'); x.fillStyle = v; x.fillRect(0, 0, c.width, c.height)
      const s = x.createLinearGradient(0, 0, c.width, 0); for (const [k, a] of [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]) s.addColorStop(k, `rgba(0,0,0,${a})`) // 左右也淡掉，不要硬邊
      x.globalCompositeOperation = 'destination-in'; x.fillStyle = s; x.fillRect(0, 0, c.width, c.height); ctx.drawImage(c, r.x, r.y - 30)
    }
    // 運輸目標區（綠色虛線框）
    for (const r of lv.zones) {
      ctx.save(); ctx.setLineDash([10, 7]); ctx.strokeStyle = '#2f9d5c'; ctx.lineWidth = 3.5; ctx.fillStyle = 'rgba(47,157,92,0.14)'
      ctx.fillRect(r.x, r.y, r.w, r.h); ctx.strokeRect(r.x, r.y, r.w, r.h); ctx.restore()
    }
    // 尖刺（dir＝尖端朝哪邊）：一半亮一半暗，看起來是立體的
    for (const b of lv.hazards) {
      const [x, y, w, h] = b.plugin.rect, dir = b.plugin.dir, side = dir === 'left' || dir === 'right', n = Math.max(1, Math.round((side ? h : w) / 20)), sz = (side ? h : w) / n
      const base = dir === 'right' ? x : dir === 'left' ? x + w : dir === 'down' ? y : y + h, tip = dir === 'right' ? x + w : dir === 'left' ? x : dir === 'down' ? y + h : y
      const P = (along, d) => side ? [d, y + along] : [x + along, d]
      for (const [c, from, to] of [['#ee6a50', 0, 0.5], ['#b92e22', 0.5, 1]]) {
        ctx.fillStyle = c; ctx.beginPath()
        for (let i = 0; i < n; i++) { ctx.moveTo(...P((i + from) * sz, base)); ctx.lineTo(...P((i + 0.5) * sz, tip)); ctx.lineTo(...P((i + to) * sz, base)) }
        ctx.fill()
      }
    }
  }

  /** 終點的旗子：會飄；底下一圈柔光慢慢呼吸 */
  _flag (ctx, r) {
    const x = r.x + r.w / 2, y = r.y + r.h, t = this.t
    ctx.globalAlpha = 0.3 + 0.1 * Math.sin(t * 2.2); ctx.drawImage(S.glow('#8fe0ae'), x - 90, y - 135, 180, 180); ctx.globalAlpha = 1
    ctx.lineCap = 'round'; ctx.strokeStyle = '#3a4656'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 84); ctx.stroke()
    const wv = k => 4 * k * Math.sin(t * 4.5 - k * 4)
    ctx.beginPath(); ctx.moveTo(x + 2, y - 84)
    for (let i = 1; i <= 8; i++) ctx.lineTo(x + 2 + i * 6, y - 84 + wv(i / 8) + i * 1.2)
    for (let i = 8; i >= 0; i--) ctx.lineTo(x + 2 + i * 6, y - 50 + wv(i / 8) - i * 1.2)
    ctx.closePath(); ctx.fillStyle = '#2f9d5c'; ctx.fill(); ctx.strokeStyle = '#1f7342'; ctx.lineWidth = 2; ctx.stroke()
  }

  /** 圓的東西（石球、落石、金幣）：左上亮、右下暗，每種顏色只做一次圖 */
  _ball (c) {
    const B = this.balls; if (B[c]) return B[c]
    const v = B[c] = document.createElement('canvas'); v.width = v.height = 96
    const x = v.getContext('2d'), g = x.createRadialGradient(34, 30, 4, 48, 48, 46), [hi, mid, lo] = c.split('|')
    g.addColorStop(0, hi); g.addColorStop(0.5, mid); g.addColorStop(1, lo); x.fillStyle = g; x.beginPath(); x.arc(48, 48, 47, 0, 6.2832); x.fill(); return v
  }

  /** 一筆線的路徑：架穩不動時直接用上一格的 */
  _path (st) {
    const b = st.body, c = this.paths.get(st)
    if (c && b && c.b === b && c.x === b.position.x && c.y === b.position.y && c.a === b.angle) return c.p
    const p = new Path2D(); let last = null
    for (const s of this.g.draw.worldSegs(st)) { if (!last || Math.hypot(last.x - s.a.x, last.y - s.a.y) > 0.5) p.moveTo(s.a.x, s.a.y); p.lineTo(s.b.x, s.b.y); last = s.b }
    if (b) this.paths.set(st, { p, b, x: b.position.x, y: b.position.y, a: b.angle }); return p
  }

  _dynamic (lv, ctx, C) {
    const g = this.g, thick = g.cfg.line.thick, shade = 'rgba(92,70,44,0.22)'
    if (lv.goal) this._flag(ctx, lv.goal)
    // 落石警告：上緣的紅箭頭一下一下往下指
    for (const s of (g.data && g.data.spawners) || []) {
      ctx.strokeStyle = '#d8402f'; ctx.lineWidth = 4; ctx.lineCap = ctx.lineJoin = 'round'
      const n = Math.max(2, Math.round((s.area[1] - s.area[0]) / 90))
      for (let i = 0; i <= n; i++) { const x = s.area[0] + (s.area[1] - s.area[0]) * i / n, k = 0.5 + 0.5 * Math.sin(this.t * 4 - i * 0.7), y = 8 + k * 9; ctx.globalAlpha = 0.45 + 0.4 * k; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 24); ctx.moveTo(x - 8, y + 15); ctx.lineTo(x, y + 24); ctx.lineTo(x + 8, y + 15); ctx.stroke() }
      ctx.globalAlpha = 1
    }
    // 影子先畫，才不會蓋到別的東西
    ctx.lineCap = ctx.lineJoin = 'round'; ctx.save(); ctx.translate(4, 7); ctx.fillStyle = ctx.strokeStyle = shade; ctx.lineWidth = thick
    for (const st of g.draw.strokes) if (!st.gone) ctx.stroke(this._path(st))
    for (const b of lv.dynamic) if (b.circleRadius) { ctx.beginPath(); ctx.arc(b.position.x, b.position.y, b.circleRadius, 0, 6.2832); ctx.fill() } else this.poly(b, true)
    ctx.restore()
    // 收集物（金幣）：上下浮、慢慢轉
    lv.items.forEach((it, i) => {
      if (it.got) return
      const y = it.y + 4 * Math.sin(this.t * 2.4 + i), k = this.calm ? 1 : Math.cos(this.t * 1.8 + i * 0.8), w = Math.max(0.16, Math.abs(k)) * it.r
      ctx.globalAlpha = 0.5; ctx.drawImage(S.glow('#ffd877'), it.x - 44, y - 44, 88, 88); ctx.globalAlpha = 1
      ctx.drawImage(this._ball('#fff0b8|#f2c14b|#c98a12'), it.x - w, y - it.r, w * 2, it.r * 2)
      ctx.strokeStyle = '#a06c0a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(it.x, y, w, it.r, 0, 0, 6.2832); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(it.x, y - it.r * 0.45); ctx.lineTo(it.x, y + it.r * 0.45); ctx.stroke()
    })
    // 會動的物件（運輸物件綠框；危險物紅色；落石深褐）
    for (const b of lv.dynamic) {
      const tag = b.plugin.tag, { x, y } = b.position, r = b.circleRadius
      if (r) {
        ctx.drawImage(this._ball(b.plugin.harm ? '#ff9a84|#d8402f|#8f2318' : b.plugin.rock ? '#a89c8f|#756a60|#443c35' : '#d5dbe1|#98a2ad|#5d6773'), x - r, y - r, r * 2, r * 2)
        ctx.strokeStyle = tag ? C.cargo : '#3a3a40'; ctx.lineWidth = tag ? 5 : 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.stroke()
        const c = Math.cos(b.angle), s = Math.sin(b.angle); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(40,40,46,0.6)' // 裂紋：看得出在滾
        ctx.beginPath(); ctx.moveTo(x + c * r * 0.75, y + s * r * 0.75); ctx.lineTo(x + c * r * 0.25 - s * r * 0.15, y + s * r * 0.25 + c * r * 0.15); ctx.lineTo(x - c * r * 0.15, y - s * r * 0.15); ctx.stroke()
      } else {
        const V = b.vertices, box = b.label === 'box' && !b.plugin.harm
        ctx.fillStyle = b.plugin.harm ? '#d8402f' : box ? '#c08a4c' : '#98a2ad'; this.poly(b, true)
        if (V.length === 4) { // 木板紋／石頭亮邊：四個角往內縮
          const In = k => V.map(v => [v.x + (x - v.x) * k, v.y + (y - v.y) * k]), q = In(0.26)
          ctx.strokeStyle = box ? 'rgba(104,64,28,0.65)' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5
          ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); if (box) { ctx.moveTo(...q[0]); ctx.lineTo(...q[2]) } ctx.stroke()
        }
        ctx.strokeStyle = tag ? C.cargo : box ? '#6d4522' : '#3a3a40'; ctx.lineWidth = tag ? 5 : 3; this.poly(b); ctx.stroke()
      }
    }
    // 玩家的線：深藍打底＋上緣一道亮，剛畫好時墨水還是亮的
    for (const st of g.draw.strokes) {
      if (st.gone) continue
      const p = this._path(st), k = g.fx.fresh(st)
      ctx.strokeStyle = C.line; ctx.lineWidth = thick; ctx.stroke(p)
      if (k < 1) { ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#9cc0ff'; ctx.stroke(p); ctx.globalAlpha = 1 }
      ctx.save(); ctx.translate(-0.8, -2); ctx.strokeStyle = 'rgba(176,206,255,0.75)'; ctx.lineWidth = 2.4; ctx.stroke(p); ctx.restore()
    }
    const cur = g.draw.current
    if (cur && cur.pts.length > 1) {
      ctx.strokeStyle = C.linePreview; ctx.lineWidth = thick; ctx.beginPath(); ctx.moveTo(cur.pts[0].x, cur.pts[0].y); for (const p of cur.pts) ctx.lineTo(p.x, p.y); ctx.stroke()
      const p = cur.pts[cur.pts.length - 1]; ctx.globalAlpha = 0.55; ctx.drawImage(S.glow('#7fb0ff'), p.x - 30, p.y - 30, 60, 60); ctx.globalAlpha = 1
    }
    g.sticks.forEach((s, i) => this.stickman(s, i))
  }

  /** 還沒開始、也還沒畫任何線：中間上方一行提示（小紙條） */
  _hint (ctx) {
    const g = this.g, show = g.state === 'ready' && !g.draw.strokes.length && !g.draw.current && g.hint
    this.hintK = Math.max(0, Math.min(1, this.hintK + (show ? 0.07 : -0.14))); if (this.hintK <= 0 || !g.hint) return
    ctx.save(); ctx.font = '700 33px system-ui, "Noto Sans TC", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    const w = ctx.measureText(g.hint).width + 72, k = S.ease.out(this.hintK), y = 112 - 16 * (1 - k)
    ctx.globalAlpha = k; ctx.fillStyle = 'rgba(92,70,44,0.2)'; ctx.beginPath(); ctx.roundRect(800 - w / 2 + 4, y - 33 + 7, w, 66, 16); ctx.fill()
    ctx.fillStyle = '#fffdf6'; ctx.beginPath(); ctx.roundRect(800 - w / 2, y - 33, w, 66, 16); ctx.fill()
    ctx.fillStyle = '#245bc4'; ctx.fillText(g.hint, 800, y + 2); ctx.restore()
  }

  poly (b, fill) {
    const { ctx } = this
    const parts = b.parts.length > 1 ? b.parts.slice(1) : [b]
    for (const p of parts) { ctx.beginPath(); p.vertices.forEach((v, i) => i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)); ctx.closePath(); if (fill) ctx.fill() }
  }

  stickman (s, i = 0) {
    const { ctx } = this, C = this.g.cfg.colors, H = this.g.cfg.stickman.h
    const { x, y } = s.pos
    if (s.grounded && s.state !== 'dead') { ctx.fillStyle = 'rgba(60,44,26,0.26)'; ctx.beginPath(); ctx.ellipse(x + 3, y + H / 2, 17, 4.5, 0, 0, 6.2832); ctx.fill() } // 腳下的影子
    const sq = this.g.fx.J.scaleOf('s' + i), hop = s.state === 'win' && !this.calm ? Math.abs(Math.sin(this.t * 7)) * 13 : 0
    ctx.save(); ctx.translate(x, y - hop)
    if (s.state !== 'dead') { ctx.translate(0, H / 2); ctx.scale(sq.x, sq.y); ctx.translate(0, -H / 2) } // 壓扁拉長：以腳底為準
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
