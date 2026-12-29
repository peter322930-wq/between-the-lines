// DrawingManager：收手繪的點 → 簡化路徑 → 變成固定的碰撞體（每段一個長方形＋每個轉折一個圓，接縫才平順）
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
    if (this.bodyCount + st.bodies.length > this.g.cfg.sandbox.maxLineBodies) {
      for (const b of st.bodies) this.g.phys.remove(b)
      this.g.ui.toast('sb.lineFull'); return null
    }
    this.strokes.push(st)
    return st
  }
  /** 正在畫的這一筆用了多少墨水（還沒放開，給墨水條預覽） */
  get pendingLen () { return this.current ? this.current.raw : 0 }

  /** 依目前的世界狀態生成這一筆的碰撞體（重置關卡時也用它重建）；budget＝這一筆最多能用的墨水 */
  _build (st, budget = Infinity) {
    const { thick, minSeg, overlapPad } = this.g.cfg.line
    const phys = this.g.phys, lv = this.g.level
    st.segs = []; st.bodies = []; st.len = 0
    const terrain = lv.terrain.concat(lv.hazards)
    const movers = () => [...this.g.sticks.map(s => s.body), ...lv.dynamic]
    const bad = (a, b) => {
      const len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(2, Math.ceil(len / 4))
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      if (M.Query.point(terrain, mid).length) return 'terrain'
      for (let i = 0; i <= n; i++) {
        const p = { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }
        if (lv.noDraw.some(r => inRect(p, r, thick / 2))) return 'nodraw'
        for (const m of movers()) {
          const bd = m.bounds, pad = thick / 2 + overlapPad
          if (p.x > bd.min.x - pad && p.x < bd.max.x + pad && p.y > bd.min.y - pad && p.y < bd.max.y + pad) return 'overlap'
        }
      }
      return null
    }
    const circleAt = new Set()
    const addCircle = (p) => {
      const k = p.x.toFixed(1) + ',' + p.y.toFixed(1); if (circleAt.has(k)) return; circleAt.add(k)
      const c = M.Bodies.circle(p.x, p.y, thick / 2, { isStatic: true, friction: this.g.cfg.material.lineFriction, label: 'line' })
      c.plugin.stroke = st.id; st.bodies.push(c)
    }
    // 長的段切成 ≤ maxPiece 的小段：壓到火柴人／禁畫區時只跳過那一小段，不會整條橋消失
    const P = []
    for (let i = 0; i < st.pts.length - 1; i++) {
      const a = st.pts[i], b = st.pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / this.g.cfg.line.maxPiece))
      for (let k = 0; k < n; k++) P.push([{ x: a.x + (b.x - a.x) * k / n, y: a.y + (b.y - a.y) * k / n }, { x: a.x + (b.x - a.x) * (k + 1) / n, y: a.y + (b.y - a.y) * (k + 1) / n }])
    }
    for (const [a, b0] of P) {
      let b = b0, len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len < minSeg || bad(a, b)) continue
      if (st.len + len > budget) { // 墨水只夠畫到一半：截短這一小段，後面都不畫
        const k = (budget - st.len) / len
        if (k * len < minSeg) break
        b = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; len *= k
      }
      const r = M.Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, len, thick, { isStatic: true, angle: Math.atan2(b.y - a.y, b.x - a.x), friction: this.g.cfg.material.lineFriction, label: 'line' })
      r.plugin.stroke = st.id
      st.bodies.push(r); addCircle(a); addCircle(b)
      st.segs.push({ a, b, len }); st.len += len
    }
    for (const b of st.bodies) phys.add(b)
  }

  removeStroke (st) {
    for (const b of st.bodies) this.g.phys.remove(b)
    this.strokes = this.strokes.filter(s => s !== st)
  }
  undo () { const st = this.strokes[this.strokes.length - 1]; if (st) this.removeStroke(st); return st }
  /** 橡皮擦：碰到哪一筆就整筆刪掉 */
  eraseAt (p) {
    const r = this.g.cfg.line.eraseR + this.g.cfg.line.thick / 2
    const hit = this.strokes.filter(st => st.segs.some(s => segDist(p, s.a, s.b) <= r))
    for (const st of hit) this.removeStroke(st)
    return hit.length
  }
  /** 重置關卡後（新的物理世界）把線重新生成 */
  rebuildAll () { const old = this.strokes; this.strokes = []; for (const st of old) { this._build(st, this.g.ink.remaining); if (st.segs.length) this.strokes.push(st) } }
  clear () { for (const st of this.strokes) for (const b of st.bodies) this.g.phys.remove(b); this.strokes = []; this.current = null }
  get totalLen () { return this.strokes.reduce((s, st) => s + st.len, 0) }
  get bodyCount () { return this.strokes.reduce((s, st) => s + st.bodies.length, 0) }
}
