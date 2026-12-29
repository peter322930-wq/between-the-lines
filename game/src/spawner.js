// SpawnerManager：開始模擬後從天上掉落石（關卡 JSON 的 spawners）。
// 用固定種子的亂數＝同一關每次掉的位置、時間都一樣（公平、可重現）。落石碰到任何固定物（地形、尖刺、玩家的線）就碎掉，不會堆積或滾到路上
import { makeDynamic } from './level.js'
import { segDist } from './drawing.js'
const M = window.Matter

function mulberry32 (a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

export class SpawnerManager {
  /** 關卡 spawners: [{ area:[x1,x2], y, start, every, until, r:[最小,最大], seed }]（時間單位：秒） */
  constructor (g, list) {
    this.g = g
    this.list = (list || []).map(s => ({ ...s, rnd: mulberry32(s.seed || 1), next: (s.start || 0) * 1000 }))
    this.t = 0
    this.broken = new Set()
    this.fx = [] // 碎裂的小動畫（只是畫面）
    g.phys.on('collisionStart', e => {
      for (const p of e.pairs) {
        const a = p.bodyA.parent, b = p.bodyB.parent
        for (const [r, o] of [[a, b], [b, a]]) if (r.plugin.rock && o.isStatic) this.broken.add(r)
      }
    })
  }

  get rocks () { return this.g.level.dynamic.filter(b => b.plugin.rock) }

  step (ms) {
    const g = this.g, lv = g.level, W = g.cfg.world
    this.t += ms
    for (const s of this.list) {
      while (this.t >= s.next && (s.until == null || s.next <= s.until * 1000)) {
        s.next += s.every * 1000
        const x = s.area[0] + s.rnd() * (s.area[1] - s.area[0])
        const r = s.r[0] + s.rnd() * (s.r[1] - s.r[0])
        if (this.rocks.length >= g.cfg.spawn.maxAlive) continue
        const b = makeDynamic({ ball: [x, s.y ?? -40, r], crush: true, density: g.cfg.material.rockDensity }, g.cfg)
        b.label = 'rock'; b.plugin.rock = true
        // 落石跟玩家的線不做物理碰撞（線會掉、會動，被一直砸會被推走）：下面自己判斷碰到就碎，效果跟以前固定的線一樣
        b.collisionFilter = { group: 0, category: 0x0004, mask: 0xFFFFFFFF & ~0x0002 }; b.plugin.prev = { x: b.position.x, y: b.position.y }
        M.Body.setVelocity(b, { x: 0, y: 4 })
        lv.dynamic.push(b); g.phys.add(b)
      }
    }
    // 落石這一步走過的路線碰到線就碎（取樣 4 點，速度快也不會穿過去）
    const rocks = this.rocks
    if (rocks.length && g.draw.strokes.length) {
      const segs = g.draw.strokes.filter(s => s.body && !s.gone).flatMap(s => g.draw.worldSegs(s)), half = g.cfg.line.thick / 2
      for (const b of rocks) {
        const a = b.plugin.prev || b.position, p = b.position, R = (b.circleRadius || 15) + half
        for (let k = 0; k <= 3 && !this.broken.has(b); k++) {
          const q = { x: a.x + (p.x - a.x) * k / 3, y: a.y + (p.y - a.y) * k / 3 }
          if (segs.some(s => segDist(q, s.a, s.b) <= R)) this.broken.add(b)
        }
        b.plugin.prev = { x: p.x, y: p.y }
      }
    }
    // 碎掉的落石、掉出世界的動態物件移除（不殘留）
    const out = b => b.position.y > W.h + W.fallMargin || b.position.x < -W.fallMargin || b.position.x > W.w + W.fallMargin
    if (this.broken.size || lv.dynamic.some(out)) {
      lv.dynamic = lv.dynamic.filter(b => {
        const gone = this.broken.has(b) || out(b)
        if (gone) { g.phys.remove(b); if (this.broken.has(b)) this.fx.push({ x: b.position.x, y: b.position.y, r: b.circleRadius || 15, t: performance.now() }) }
        return !gone
      })
      this.broken.clear()
    }
  }
}
