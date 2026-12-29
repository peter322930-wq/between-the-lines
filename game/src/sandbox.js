// SandboxManager：自由沙盒。沒有通關條件、墨水無限、不評分；可以放木箱／石球／火柴人（有上限）
// placed＝玩家放東西的位置清單；「重置地圖」照這份清單重建（東西回到放的位置），「清除」把清單和線全部清掉
import { makeDynamic } from './level.js'
import { Stickman } from './stickman.js'
const M = window.Matter

export class SandboxManager {
  constructor (g) { this.g = g; this.placed = [] }
  initDefault (data) { this.placed = [{ kind: 'stick', x: data.spawn.x, y: data.spawn.y }] }
  get objCount () { return this.placed.filter(e => e.kind !== 'stick').length }
  get stickCount () { return this.placed.filter(e => e.kind === 'stick').length }

  /** 重置（新的物理世界）後呼叫：照清單把東西放回去 */
  build () { for (const e of this.placed) this._spawn(e) }

  _spawn (e) {
    const g = this.g, S = g.cfg.sandbox
    if (e.kind === 'stick') {
      const s = new Stickman(g.phys, g.cfg, { x: e.x, y: e.y, dir: 1 }); s.placed = e
      g.sticks.push(s)
      if (g.state === 'running' || g.state === 'paused') s.start()
      return
    }
    const h = S.box / 2
    const b = makeDynamic(e.kind === 'box' ? { box: [e.x - h, e.y - h, S.box, S.box] } : { ball: [e.x, e.y, S.ball] }, g.cfg)
    b.plugin.placed = e
    g.level.dynamic.push(b); g.phys.add(b)
  }

  /** 放東西；p＝世界座標（點的位置＝物件中心；火柴人＝身體中心） */
  place (kind, p) {
    const g = this.g, S = g.cfg.sandbox, W = g.cfg.world
    if (kind === 'stick' && this.stickCount >= S.maxSticks) return g.ui.toast('sb.stickFull', { m: S.maxSticks })
    if (kind !== 'stick' && this.objCount >= S.maxObjects) return g.ui.toast('sb.full')
    const r = kind === 'box' ? S.box / 2 : kind === 'ball' ? S.ball : g.cfg.stickman.h / 2
    if (p.x < 20 + r || p.x > W.w - 20 - r || p.y < r || p.y > W.h - r) return g.ui.toast('sb.cant')
    // 不能放進地形、線條、其他東西裡面（中心和外圍 8 個點都要是空的）
    const solids = M.Composite.allBodies(g.phys.world)
    const k = r * 0.8
    const pts = [p, ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ x: p.x + Math.cos(i * Math.PI / 4) * k * (kind === 'stick' ? 0.45 : 1), y: p.y + Math.sin(i * Math.PI / 4) * k }))]
    if (pts.some(q => M.Query.point(solids, q).length)) return g.ui.toast('sb.cant')
    const e = { kind, x: Math.round(p.x), y: Math.round(kind === 'stick' ? p.y + g.cfg.stickman.h / 2 : p.y) }
    this.placed.push(e); this._spawn(e)
    return true
  }

  /** 橡皮擦碰到放的東西就拿掉（關卡原本的物件擦不掉） */
  eraseAt (p) {
    const g = this.g, R = g.cfg.line.eraseR
    const near = bd => p.x > bd.min.x - R && p.x < bd.max.x + R && p.y > bd.min.y - R && p.y < bd.max.y + R
    let n = 0
    g.level.dynamic = g.level.dynamic.filter(b => {
      if (!b.plugin.placed || !near(b.bounds)) return true
      g.phys.remove(b); this._forget(b.plugin.placed); n++; return false
    })
    for (const s of g.sticks.slice()) if (s.placed && near(s.body.bounds)) { this._forget(s.placed); this._drop(s); n++ }
    return n
  }

  _forget (e) { this.placed = this.placed.filter(x => x !== e) }
  _drop (s) { s.destroy(); this.g.sticks = this.g.sticks.filter(x => x !== s) }

  /** 每個物理步：掉出地圖的火柴人拿掉（重置地圖會再放回來） */
  step () {
    const W = this.g.cfg.world
    for (const s of this.g.sticks.slice()) {
      const p = s.pos
      if (p.y > W.h + W.fallMargin || p.x < -W.fallMargin || p.x > W.w + W.fallMargin) this._drop(s)
    }
  }

  clear () { this.placed = [] }
}
