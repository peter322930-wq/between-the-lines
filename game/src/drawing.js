// DrawingManager：收手繪的點 → 簡化路徑 → 一筆變成一整塊會受重力的物體（每段一個長方形＋每個轉折一個圓，接縫才平順）
// 不合法的段（在原始地形裡、在不可繪製區、壓到火柴人或會動的物件）直接跳過，不生成也不算長度
const M = window.Matter

function rdp (pts, eps) {
  if (pts.length < 3) return pts.slice()
  const a = pts[0], b = pts[pts.length - 1]
  let idx = -1, max = 0
  for (let i = 1; i < pts.length - 1; i++) { const d = segDist(pts[i], a, b); if (d > max) { max = d; idx = i } }
  if (max <= eps) return [a, b]
  return rdp(pts.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(pts.slice(idx), eps))
}
export function segDist (p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy
  let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
const inRect = (p, r, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad

export class DrawingManager {
  constructor (game) {
    this.g = game
    this.strokes = [] // { id, pts:[簡化後的點], segs:[{a,b,len}], bodies:[], len }
    this.current = null
    this.nextId = 1
  }

  /** 墨水不夠就不開始畫 */
  begin (p) { if (this.g.ink.remaining < this.g.cfg.line.minSeg) { this.current = null; return } this.current = { pts: [p], raw: 0, capped: false } }
  move (p) {
    const c = this.current; if (!c || c.capped) return
    const last = c.pts[c.pts.length - 1]
    const d = Math.hypot(p.x - last.x, p.y - last.y)
    if (d < this.g.cfg.line.sampleDist) return
    const left = this.g.ink.remaining - c.raw
    if (d >= left) { // 墨水在這一點用完：停在剛好用完的位置，之後的移動不再畫
      const k = Math.max(0, left) / d
      c.pts.push({ x: last.x + (p.x - last.x) * k, y: last.y + (p.y - last.y) * k }); c.raw += d * k; c.capped = true
      return
    }
    c.pts.push(p); c.raw += d
  }
  cancel () { this.current = null }
  end () {
    const c = this.current; this.current = null
    if (!c || c.pts.length < 2) return null
    const st = { id: this.nextId++, pts: rdp(c.pts, this.g.cfg.line.simplifyEps), segs: [], bodies: [], len: 0 }
    this._build(st, this.g.ink.remaining)
    if (!st.segs.length) return null
    // 碰撞體上限（沙盒墨水無限，要防止一直畫把效能拖垮）：超過就整筆不要
    if (this.bodyCount + (st.body ? st.body.parts.length - 1 : 0) > this.g.cfg.sandbox.maxLineBodies) {
      for (const b of st.bodies) this.g.phys.remove(b)
      this.g.ui.toast('sb.lineFull'); return null
    }
    this.strokes.push(st)
    return st
  }
  /** 正在畫的這一筆用了多少墨水（還沒放開，給墨水條預覽） */
  get pendingLen () { return this.current ? this.current.raw : 0 }

  /** 依目前的世界狀態生成這一筆的碰撞體（重置關卡時也用它重建）；budget＝這一筆最多能用的墨水
   *  12-29 起：一筆＝一整塊有重量的物體（主人：畫在空中的線應該會掉下來）。開始模擬後跟著重力掉、會被推、會倒 */
  _build (st, budget = Infinity) {
    const { thick, minSeg, overlapPad, sink, lift } = this.g.cfg.line
    const phys = this.g.phys, lv = this.g.level, mat = this.g.cfg.material
    st.segs = []; st.bodies = []; st.len = 0; st.body = null
    const terrain = lv.terrain.concat(lv.hazards)
    const movers = () => [...this.g.sticks.map(s => s.body), ...lv.dynamic]
    // 別的線（現在的位置）：新的一筆不能跟它重疊，不然兩塊物體會互相彈開
    const others = this.strokes.filter(s => s !== st && s.body).flatMap(s => this.worldSegs(s))
    const inT = p => M.Query.point(terrain, p).length > 0
    const deep = (a, b) => {
      const len = Math.hypot(b.x - a.x, b.y - a.y), probe = M.Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(len, 1), thick, { angle: Math.atan2(b.y - a.y, b.x - a.x) })
      return terrain.some(T => { const c = M.Collision.collides(probe, T); return c && c.depth > sink / 2 })
    }
    const bad = (a, b) => {
      const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(2, Math.ceil(len / 4))
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      // 稍微畫進地面（手畫常見）可以，生成後整筆往上抬；畫得太深才不要
      if (inT(mid) && inT({ x: mid.x, y: mid.y - sink })) return 'terrain'
      for (let i = 0; i <= n; i++) {
        const p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }
        if (lv.noDraw.some(r => inRect(p, r, thick / 2))) return 'nodraw'
        for (const m of movers()) {
          const bd = m.bounds, pad = thick / 2 + overlapPad
          if (p.x > bd.min.x - pad && p.x < bd.max.x + pad && p.y > bd.min.y - pad && p.y < bd.max.y + pad) return 'overlap'
        }
        if (others.some(s => segDist(p, s.a, s.b) < thick)) return 'line'
      }
      return null
    }
    const parts = [], circleAt = new Set()
    const addCircle = (p) => {
      const k = p.x.toFixed(1) + ',' + p.y.toFixed(1); if (circleAt.has(k)) return; circleAt.add(k)
      const c = M.Bodies.circle(p.x, p.y, thick / 2, { label: 'line', density: mat.lineDensity }); c.plugin.stroke = st.id
      if (terrain.some(T => { const k = M.Collision.collides(c, T); return k && k.depth > sink / 2 })) return
      parts.push(c)
    }
    // 長的段切成 ≤ maxPiece 的小段：壓到火柴人／禁畫區時只跳過那一小段
    const P = []
    for (let i = 0; i < st.pts.length - 1; i++) {
      const a = st.pts[i], b = st.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / this.g.cfg.line.maxPiece))
      for (let k = 0; k < n; k++) P.push([{ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }, { x: a.x + (b.x - a.x) * (k + 1) / n, y: a.y + (b.y - a.y) * (k + 1) / n }])
    }
    for (const [a0, b0] of P) {
      let a = a0, b = b0, len = Math.hypot(b.x - a.x, b.y - a.y)
      // 跟地形重疊太深（例如斜線穿過高台的角）：這一小段往上抬到不卡為止（不留缺口，火柴人才走得過去）；抬不出來才不要
      if (deep(a, b)) {
        let dy = 2; while (dy <= lift && deep({ x: a.x, y: a.y - dy }, { x: b.x, y: b.y - dy })) dy += 2
        if (dy > lift) continue
        a = { x: a.x, y: a.y - dy }; b = { x: b.x, y: b.y - dy }
      }
      if (len < minSeg || bad(a, b)) continue
      if (st.len + len > budget) { // 墨水只夠畫到一半：截短這一小段，後面都不畫
        const k = (budget - st.len) / len
        if (k * len < minSeg) break
        b = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; len *= k
      }
      const r = M.Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, len, thick, { angle: Math.atan2(b.y - a.y, b.x - a.x), label: 'line', density: mat.lineDensity })
      r.plugin.stroke = st.id; parts.push(r); addCircle(a); addCircle(b)
      st.segs.push({ a, b, len }); st.len += len
    }
    if (!parts.length) return
    const body = M.Body.create({ parts, friction: mat.lineFriction, frictionStatic: 1, frictionAir: 0.01, restitution: 0, label: 'line' }) // 質量由各小塊的密度加總（compound 的 density 設了也沒用）
    body.plugin.stroke = st.id
    // Matter.js 的組合物體轉動慣量只把各小塊自己的加總、沒有加「離中心的距離」那項（平行軸定理），
    // 長線會比真的輕上百倍、一碰就猛轉翻面；這裡自己算正確的值
    let I = 0; const k = M.Body._inertiaScale || 4 // Matter 自己的小塊也乘了這個倍數（比較穩）
    for (const p of parts) I += p.inertia + k * p.mass * ((p.position.x - body.position.x) ** 2 + (p.position.y - body.position.y) ** 2)
    M.Body.setInertia(body, I)
    for (const b of [body, ...parts]) b.collisionFilter = { group: 0, category: 0x0002, mask: 0xFFFFFFFF } // 落石不跟線碰撞（spawner 自己判斷碰到就碎）
    // 記住每段相對物體中心的位置（抬高之前），畫面、橡皮擦用物體現在的位置角度換算
    const o = { x: body.position.x, y: body.position.y }
    st.local = st.segs.map(s => ({ a: { x: s.a.x - o.x, y: s.a.y - o.y }, b: { x: s.b.x - o.x, y: s.b.y - o.y } }))
    // 畫進地面一點點的：整筆往上抬到不卡進地形（最多 lift）
    const stuck = () => parts.some(p => M.Query.collides(p, terrain).length)
    for (let dy = 0; dy < lift && stuck(); dy += 2) M.Body.translate(body, { x: 0, y: -2 })
    st.body = body; st.bodies = [body]; st.a0 = body.angle
    phys.add(body)
  }

  /** 這一筆現在在世界上的每一段（物體會掉、會轉） */
  worldSegs (st) {
    if (!st.body) return st.segs
    const b = st.body, da = b.angle - st.a0, c = Math.cos(da), s = Math.sin(da)
    const T = p => ({ x: b.position.x + p.x * c - p.y * s, y: b.position.y + p.x * s + p.y * c })
    return st.local.map(l => ({ a: T(l.a), b: T(l.b) }))
  }
  removeStroke (st) {
    for (const b of st.bodies) this.g.phys.remove(b)
    this.strokes = this.strokes.filter(s => s !== st)
    this.wakeAll()
  }
  undo () { const st = this.strokes[this.strokes.length - 1]; if (st) this.removeStroke(st); return st }
  /** 橡皮擦：碰到哪一筆就整筆刪掉 */
  eraseAt (p) {
    const r = this.g.cfg.line.eraseR + this.g.cfg.line.thick / 2
    const hit = this.strokes.filter(st => this.worldSegs(st).some(s => segDist(p, s.a, s.b) <= r))
    for (const st of hit) this.removeStroke(st)
    return hit.length
  }
  /** 重置關卡後（新的物理世界）把線重新生成 */
  rebuildAll () { const old = this.strokes; this.strokes = []; for (const st of old) { st.gone = false; st.lock = false; st.calm = 0; st.sup = []; this._build(st, this.g.ink.remaining); if (st.segs.length) this.strokes.push(st) } }
  clear () { for (const st of this.strokes) for (const b of st.bodies) this.g.phys.remove(b); this.strokes = []; this.current = null }
  /** 每一步物理之後：停穩的線定住（Matter.js 靜止的東西會慢慢滑、被輕輕一碰就飄走）；撐著它的東西動了才放開 */
  step () {
    const L = this.g.cfg.line, pairs = this.g.phys.engine.pairs.list
    for (const st of this.strokes) {
      const b = st.body; if (!b || st.gone) continue
      if (st.lock) {
        if (st.sup.some(s => s.st ? !s.st.lock : Math.hypot(s.b.position.x - s.x, s.b.position.y - s.y) > L.supMove)) this.unlock(st)
        continue
      }
      st.calm = (b.speed < L.calmV && Math.abs(b.angularVelocity) < L.calmW) ? (st.calm || 0) + 1 : 0
      if (st.calm < L.calmSteps) continue
      // 碰到誰（要有碰到東西才算停穩）；動態物件、別的線記下來當支撐
      const sup = []; let touch = false
      for (const p of pairs) {
        if (!p.isActive) continue
        const A = p.bodyA.parent, B = p.bodyB.parent, o = A === b ? B : B === b ? A : null
        if (!o) continue
        touch = true
        if (o.label === 'line') { const os = this.strokes.find(s => s.body === o); if (os) sup.push({ st: os }) } else if (!o.isStatic && !o.plugin.rock) {
          // 動態物件（含火柴人）在線的下面撐著它才算支撐；站在線上面的不算
          const c = p.collision.supports && p.collision.supports[0]
          if (c && c.y < o.position.y) sup.push({ b: o, x: o.position.x, y: o.position.y })
        }
      }
      if (!touch) continue
      st.sup = sup; st.lock = true; M.Body.setStatic(b, true)
    }
    this.cull()
  }
  unlock (st) { if (!st.lock) return; st.lock = false; st.calm = 0; st.sup = []; M.Body.setStatic(st.body, false) }
  /** 擦掉／復原一筆之後：其他線都放開重新受力（可能有線是靠它撐著的） */
  wakeAll () { for (const st of this.strokes) if (st.body && !st.gone) this.unlock(st) }

  /** 掉出地圖的線拿掉物體（墨水照算，重置會回來） */
  cull () { const W = this.g.cfg.world; for (const st of this.strokes) if (st.body && !st.gone && st.body.position.y > W.h + W.fallMargin) { this.g.phys.remove(st.body); st.gone = true } }
  get totalLen () { return this.strokes.reduce((s, st) => s + st.len, 0) }
  get bodyCount () { return this.strokes.reduce((s, st) => s + (st.body ? st.body.parts.length - 1 : 0), 0) }
}
