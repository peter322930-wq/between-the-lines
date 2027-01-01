// 回饋（粒子、輕微震動、壓扁、跳字）：每格看遊戲狀態「跟上一格差在哪」就放效果。
// 只讀不寫物理和規則，所以關掉它（網址加 ?juice=0）過關結果完全一樣
const INK = '#2f6fe0', INK2 = '#8db4ff', DUST = ['#b8a98c', '#8f836c', '#d8ccb2'], BODY = ['#27303d', '#3d4a5c'], RED = '#d8402f', GREEN = '#2f9d5c', GOLD = ['#f2c14b', '#ffe49a', '#d6961e']
const CONFETTI = [INK, GREEN, '#f2c14b', RED, '#8db4ff']

export class Effects {
  constructor (g) {
    this.g = g
    const q = new URLSearchParams(location.search).get('juice')
    this.J = window.WJ.juice.create({ shakePx: 10, max: 200, power: q === null ? 1 : Math.max(0, +q || 0) })
    this.data = null; this.level = null; this.born = new WeakMap(); this.known = []; this.sticks = new WeakMap(); this.got = new WeakSet(); this.speed = new WeakMap(); this.done = new Set(); this.t = 0
  }
  /** 真實時間往前走；回傳值只給「已經倒下／過關」之後的動畫用，遊戲進行中不停格 */
  step (sec) { this.t += sec; return this.J.step(sec) }

  /** 一筆線剛畫好多久（0～1）：墨水由亮轉深 */
  fresh (st) { const b = this.born.get(st); return b === undefined ? 1 : Math.min(1, (this.t - b) / 0.5) }

  observe () {
    const g = this.g, J = this.J, lv = g.level
    if (g.data !== this.data) { this.data = g.data; this.known = []; J.reset() } // 換關：舊的線直接消失，不噴
    if (lv !== this.level) { this.level = lv; this.done = new Set(); this.fxLock = new WeakMap() }
    this._strokes(); this._sticks(); this._things()
  }

  _strokes () {
    const g = this.g, J = this.J, now = g.draw.strokes
    for (const st of this.known) {
      if (now.includes(st)) continue // 擦掉／復原：整條線碎成墨點
      const segs = st.gone ? [] : g.draw.worldSegs(st), every = Math.max(1, Math.ceil(segs.length / 14))
      segs.forEach((s, i) => { if (i % every === 0) J.burst((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2, { n: 4, color: [INK, INK2], speed: 90, size: 7, life: 0.45, g: 260, w: 24, h: 8 }) })
    }
    for (const st of now) {
      if (!this.known.includes(st)) {
        this.born.set(st, this.t)
        const a = st.segs[0].a, b = st.segs[st.segs.length - 1].b
        for (const p of [a, b]) J.burst(p.x, p.y, { n: 5, color: [INK, INK2], speed: 110, size: 6, life: 0.35 })
      }
      // 線掉下來架穩：兩端揚一點灰
      const was = this.fxLock.get(st)
      if (st.lock && !was && g.state === 'running' && st.body) { const s = g.draw.worldSegs(st); for (const p of [s[0].a, s[s.length - 1].b]) J.burst(p.x, p.y + 5, { n: 4, color: DUST, speed: 70, size: 6, life: 0.4, dir: -Math.PI / 2, spread: 2.4 }); this.fxLock.set(st, true) }
    }
    this.known = now.slice()
    const c = g.draw.current // 筆尖濺一點墨
    if (c && c.pts.length > 1) { const p = c.pts[c.pts.length - 1]; if (p !== this._tip) { if (c.pts.length % 3 === 0) J.burst(p.x, p.y, { n: 1, color: INK2, speed: 50, size: 5, life: 0.35 }); this._tip = p } }
  }

  _sticks () {
    const g = this.g, J = this.J
    g.sticks.forEach((s, i) => {
      const p = s.pos, feet = p.y + g.cfg.stickman.h / 2, name = 's' + i
      const o = this.sticks.get(s) || { state: s.state, air: 0, vy: 0, step: 0 }
      if (s.state === 'fall' || s.state === 'idle') { o.air++; o.vy = Math.max(o.vy, s.body.velocity.y) } else {
        if (o.air > 3 && o.vy > 2.4 && s.alive) { // 落地
          const k = Math.min(1, o.vy / 12)
          J.squash(name, 0.14 + 0.2 * k); J.burst(p.x, feet, { n: 5 + Math.round(8 * k), color: DUST, speed: 90 + 90 * k, size: 7, life: 0.45, dir: -Math.PI / 2, spread: 2.8, w: 18 })
          if (k > 0.55) J.shake(0.14)
        }
        o.air = 0; o.vy = 0
      }
      const step = Math.floor(s.anim / Math.PI)
      if (s.state === 'walk' && step !== o.step) J.burst(p.x - s.dir * 8, feet, { n: 2, color: DUST, speed: 45, size: 5, life: 0.35, dir: s.dir > 0 ? -2.5 : -0.6, spread: 0.9 })
      o.step = step
      if (s.state !== o.state) {
        if (s.state === 'dead') this._dead(s, p)
        if (s.state === 'win') {
          const r = g.level.goal || { x: p.x, y: p.y - 60, w: 0, h: 60 }, x = r.x + r.w / 2, y = r.y + r.h - 70
          J.burst(x, y, { n: 46, color: CONFETTI, speed: 430, size: 11, life: 1.3, g: 560, drag: 1.6, dir: -Math.PI / 2, spread: 2 })
          J.ring(x, y, { color: GREEN, r: 130, w: 8, life: 0.55 }); J.kick(0.5); J.squash(name, -0.25); J.buzz(25)
        }
        o.state = s.state
      }
      this.sticks.set(s, o)
    })
  }
  _dead (s, p) {
    const J = this.J
    if (s.deadWhy === 'fall') { const x = Math.max(30, Math.min(1570, p.x)); J.burst(x, 895, { n: 16, color: BODY, speed: 260, size: 9, life: 0.6, g: 500, dir: -Math.PI / 2, spread: 1.3 }); J.shake(0.25); J.buzz(30); return }
    J.burst(p.x, p.y, { n: 24, color: [...BODY, ...BODY, RED], speed: 300, size: 10, life: 0.7, g: 520 })
    J.ring(p.x, p.y, { color: RED, r: 80, w: 7 }); J.shake(0.5); J.kick(0.35); J.flash(RED, 0.16); J.stop(0.08); J.buzz(45)
  }

  _things () {
    const g = this.g, J = this.J, lv = g.level
    for (const it of lv.items) if (it.got && !this.got.has(it)) { // 金幣
      this.got.add(it); J.burst(it.x, it.y, { n: 16, color: GOLD, speed: 230, size: 8, life: 0.55, g: 240 }); J.ring(it.x, it.y, { color: GOLD[0], r: 60, w: 6 }); J.pop('+1', it.x, it.y - 24, { color: '#b87a0c', size: 34, rise: 46 }); J.buzz(12)
    }
    const sp = g.spawner // 落石碎裂：拿走 spawner 記的清單，換成粒子
    if (sp && sp.fx.length) { for (const f of sp.fx) J.burst(f.x, f.y, { n: 6, color: ['#7a7066', '#9b9085', '#544c44'], speed: 170, size: f.r * 0.5, life: 0.45, g: 420 }); sp.fx.length = 0 }
    for (const b of lv.dynamic) { // 箱子、石球撞到東西
      const v = Math.hypot(b.velocity.x, b.velocity.y), was = this.speed.get(b) || 0
      if (was - v > 2.5 && !b.plugin.rock) { J.burst(b.position.x, b.bounds.max.y, { n: 7, color: DUST, speed: 110, size: 7, life: 0.45, dir: -Math.PI / 2, spread: 2.8, w: b.bounds.max.x - b.bounds.min.x }); if (was > 7) J.shake(0.16) }
      this.speed.set(b, v)
    }
    if (g.obj) for (const o of g.obj.list) if (o.done && o.type === 'deliver' && !this.done.has(o)) { // 東西送到了
      this.done.add(o); const [x, y, w, h] = o.zone; J.ring(x + w / 2, y + h / 2, { color: GREEN, r: 110, w: 7, life: 0.5 }); J.burst(x + w / 2, y + h / 2, { n: 18, color: [GREEN, '#8fd6a8'], speed: 240, size: 8, life: 0.6 }); J.pop('✓', x + w / 2, y - 6, { color: GREEN, size: 44, rise: 30 })
    }
  }
}
