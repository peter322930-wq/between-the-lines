// ObjectiveManager：通用條件判定。關卡 JSON 的 objectives 可以組合，全部成立（火柴人還活著）才過關
//   reach   火柴人在終點區（他走進終點會停下來等其他目標）
//   collect 火柴人碰過所有收集物（items）
//   deliver 指定 tag 的物件全部進到 zone、而且停穩 hold 秒（達成後就算數）
//   survive 模擬開始後活過 time 秒
const inRect = (p, r) => r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h

export class ObjectiveManager {
  constructor (g) {
    this.g = g
    this.list = (g.data.objectives || [{ type: 'reach' }]).map(o => ({ ...o, done: false, _h: 0 }))
    this.t = 0 // 模擬時間（毫秒）
  }

  /** 每個物理步呼叫一次 */
  step (ms) {
    const g = this.g, s = g.stick, lv = g.level, W = g.cfg.world
    if (!s || !s.alive || s.state === 'win') return
    this.t += ms
    const p = s.pos
    if (p.y > W.h + W.fallMargin || p.x < -W.fallMargin || p.x > W.w + W.fallMargin) { s.die('fall'); return }
    // 收集物：火柴人身體（外框）碰到就拿到
    const bd = s.body.bounds
    for (const it of lv.items) {
      if (it.got) continue
      const cx = Math.max(bd.min.x, Math.min(it.x, bd.max.x)), cy = Math.max(bd.min.y, Math.min(it.y, bd.max.y))
      if (Math.hypot(it.x - cx, it.y - cy) <= it.r) it.got = true
    }
    let inGoal = false
    for (const o of this.list) {
      if (o.type === 'reach') { inGoal = inRect(p, lv.goal); o.done = inGoal } else if (o.type === 'collect') o.done = lv.items.every(i => i.got)
      else if (o.type === 'survive') o.done = this.t >= o.time * 1000
      else if (o.type === 'deliver' && !o.done) {
        const zone = { x: o.zone[0], y: o.zone[1], w: o.zone[2], h: o.zone[3] }
        const bs = lv.dynamic.filter(b => b.plugin.tag === (o.tag || 'cargo'))
        const rest = g.cfg.deliver.restSpeed
        const ok = bs.length > 0 && bs.every(b => inRect(b.position, zone) && Math.hypot(b.velocity.x, b.velocity.y) < rest)
        o._h = ok ? o._h + ms : 0
        if (o._h >= (o.hold || 1) * 1000) o.done = true
      }
    }
    s.hold = inGoal
    if (this.list.every(o => o.done)) s.win()
  }

  /** 給 HUD 的進度文字（每一項一個字串） */
  progress (t) {
    const lv = this.g.level
    return this.list.map(o => {
      const ok = o.done ? ' ✓' : ''
      if (o.type === 'reach') return t('obj.reach') + ok
      if (o.type === 'collect') return t('obj.collect') + ` ${lv.items.filter(i => i.got).length}/${lv.items.length}` + ok
      if (o.type === 'deliver') return t('obj.deliver') + ok
      if (o.type === 'survive') return t('obj.survive').replace('{s}', o.time) + ` ${Math.min(this.t / 1000, o.time).toFixed(1)}s` + ok
      return o.type
    })
  }
}
