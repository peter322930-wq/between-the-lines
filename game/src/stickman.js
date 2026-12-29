// StickmanController：自己往前走的火柴人。物理是一個圓角長方形（不會轉、保持直立），畫面上的四肢只是動畫
const M = window.Matter

export class Stickman {
  constructor (phys, cfg, spawn) {
    const s = cfg.stickman
    this.cfg = cfg
    this.body = M.Bodies.rectangle(spawn.x, spawn.y - s.h / 2, s.w, s.h, {
      chamfer: { radius: s.w / 2 - 1 }, friction: 0, frictionStatic: 0, frictionAir: 0.005, restitution: 0, label: 'stickman',
    })
    M.Body.setInertia(this.body, Infinity) // 不會翻倒
    this.dir = spawn.dir === -1 ? -1 : 1
    this.state = 'idle' // idle 還沒開始｜walk｜blocked 被牆擋住｜wait 站在終點等其他目標｜fall｜dead｜win
    this.grounded = false; this.groundN = null; this.wallAhead = false
    this.hold = false // 目標判定叫他停在終點
    this.anim = 0
    this._c = null
    this.phys = phys
    phys.add(this.body)
    const col = e => this._collect(e)
    this._ev = [['beforeUpdate', () => this._beforeStep()], ['collisionStart', col], ['collisionActive', col], ['afterUpdate', () => this._afterStep()]]
    for (const [n, f] of this._ev) phys.on(n, f)
  }
  /** 沙盒裡擦掉／掉出地圖時用：拿掉物體和事件，不殘留 */
  destroy () { for (const [n, f] of this._ev) this.phys.off(n, f); this.phys.remove(this.body); this._ev = [] }

  get pos () { return this.body.position }
  get alive () { return this.state !== 'dead' }

  start () { if (this.state === 'idle') this.state = 'walk' }

  _beforeStep () {
    const b = this.body, sp = this.cfg.stickman.speed
    if (this.state === 'walk' || this.state === 'blocked' || this.state === 'wait' || this.state === 'fall') {
      if (this.grounded && !this.wallAhead && !this.hold) {
        // 沿著腳下的面走（上下坡都順）：n＝從身體指向地面的法向量，切線 t＝(n.y, -n.x)
        const n = this.groundN, t = { x: n.y, y: -n.x }
        // 台階：直接把人抬到台階頂（只靠往上的速度，抬到一半就離地、會在原地上下彈）
        if (this.stepAhead && this.stepTop < b.bounds.max.y) M.Body.translate(b, { x: this.dir * 1, y: this.stepTop - b.bounds.max.y - 0.5 })
        M.Body.setVelocity(b, { x: t.x * sp * this.dir, y: this.stepAhead ? -0.5 : t.y * sp * this.dir + 0.2 })
        this.state = 'walk'
      } else if (this.grounded) {
        M.Body.setVelocity(b, { x: 0, y: b.velocity.y })
        this.state = this.hold ? 'wait' : 'blocked'
      } else this.state = (this.wallAhead && Math.abs(b.velocity.y) < 0.5) ? 'blocked' : 'fall' // 貼著牆、沒在掉＝被擋住（不要擺掉落的動作）
    } else if (this.state === 'win') {
      M.Body.setVelocity(b, { x: b.velocity.x * 0.8, y: b.velocity.y })
    }
    this._c = { gn: { x: 0, y: 0 }, gk: 0, wall: false, step: false, stepTop: Infinity, spike: false, crush: false, harm: false, squeeze: false }
  }

  _collect (ev) {
    const me = this.body, C = this.cfg
    for (const p of ev.pairs) {
      const a = p.bodyA.parent, o = p.bodyB.parent
      let other = null
      if (a === me) other = o; else if (o === me) other = a; else continue
      const part = a === me ? p.bodyB : p.bodyA // 撞到的那一小塊（線是一整筆一個物體，台階高度要看那一小塊）
      if (p.isSensor || other.isSensor) continue
      if (!this._c) continue
      if (other.label === 'spike') { this._c.spike = true; continue }
      let n = p.collision.normal
      const sup = p.collision.supports && p.collision.supports[0]
      if (sup) { if (n.x * (sup.x - me.position.x) + n.y * (sup.y - me.position.y) < 0) n = { x: -n.x, y: -n.y } }
      else if (n.x * (other.position.x - me.position.x) + n.y * (other.position.y - me.position.y) < 0) n = { x: -n.x, y: -n.y }
      // n＝從火柴人指向對方
      if (!other.isStatic) {
        if (other.plugin.harm) this._c.harm = true
        // 壓傷只看標了 crush 的物件（落石、巨石）：撞得夠快，或從上面壓住而火柴人腳下有地（夾扁）。一般箱子不會壓死人
        if (other.plugin.crush) {
          const rv = Math.hypot(other.velocity.x - me.velocity.x, other.velocity.y - me.velocity.y)
          if (rv > C.crush.speed) this._c.crush = true
          if (n.y < -0.6) this._c.squeeze = true
        }
      }
      if (n.y > C.stickman.groundNy) { this._c.gn.x += n.x; this._c.gn.y += n.y; this._c.gk++ }
      else if (n.x * this.dir > C.stickman.wallNx) {
        // 腳邊的小台階（手畫的線接地面常有幾像素落差）跨上去，高的才當牆
        // 用對方整個物體的頂端判斷（以前用接觸點，直立的線底部也會被當成台階，貼著牆一直跳）
        const top = (other.label === 'line' ? part : other).bounds.min.y
        // 手畫的線起點常比地面高一點：線的台階放寬到 stepLine（12-29 主人：第 8 關手畫過不了）
        const lim = other.label === 'line' ? C.stickman.stepLine : C.stickman.stepH
        if ((other.isStatic || other.label === 'line') && me.bounds.max.y - top < lim) { this._c.step = true; this._c.stepTop = Math.min(this._c.stepTop, top) }
        else this._c.wall = true
      }
    }
  }

  _afterStep () {
    const c = this._c; if (!c) return
    this.grounded = c.gk > 0
    if (this.grounded) { const l = Math.hypot(c.gn.x, c.gn.y) || 1; this.groundN = { x: c.gn.x / l, y: c.gn.y / l } }
    this.wallAhead = c.wall
    this.stepAhead = c.step && !c.wall; this.stepTop = c.stepTop
    if (this.alive && this.state !== 'win') {
      if (c.spike) this.die('spike')
      else if (c.harm) this.die('harm')
      else if (c.crush || (c.squeeze && this.grounded)) this.die('crush')
    }
    if (this.state === 'walk') this.anim += 0.18
  }

  die (why) { if (this.state === 'dead' || this.state === 'win') return; this.state = 'dead'; this.deadWhy = why }
  win () { if (this.state === 'dead' || this.state === 'win') return; this.state = 'win' }
}
