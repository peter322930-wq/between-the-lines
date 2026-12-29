// PhysicsManager：包一層 Matter.js。每次載入／重置關卡都建新的，destroy() 會清掉所有物體和事件，不殘留到下一關
const M = window.Matter

export class PhysicsManager {
  constructor (cfg) {
    this.cfg = cfg
    this.engine = M.Engine.create({ gravity: { x: 0, y: cfg.physics.gravityY }, positionIterations: 10, velocityIterations: 8 })
    this.world = this.engine.world
    this.acc = 0
    this.handlers = []
    // 速度上限：避免高速穿透細線
    this.on('beforeUpdate', () => {
      const max = cfg.physics.maxSpeed
      for (const b of M.Composite.allBodies(this.world)) {
        if (b.isStatic) continue
        const v = b.velocity, s = Math.hypot(v.x, v.y)
        if (s > max) M.Body.setVelocity(b, { x: v.x / s * max, y: v.y / s * max })
      }
    })
  }
  add (b) { M.Composite.add(this.world, b) }
  remove (b) { M.Composite.remove(this.world, b) }
  on (name, fn) { M.Events.on(this.engine, name, fn); this.handlers.push([name, fn]) }
  off (name, fn) { M.Events.off(this.engine, name, fn); this.handlers = this.handlers.filter(h => h[1] !== fn) }
  /** 固定步長推進；每一步之後呼叫 onStep（目標判定、計時都放每一步，快轉或掉幀結果都一樣） */
  step (dtMs, onStep) {
    const { stepMs, maxSteps } = this.cfg.physics
    this.acc = Math.min(this.acc + dtMs, stepMs * maxSteps)
    while (this.acc >= stepMs) {
      M.Engine.update(this.engine, stepMs); this.acc -= stepMs
      if (onStep && onStep(stepMs) === false) { this.acc = 0; break }
    }
  }
  bodiesAt (pt, filter) { return M.Query.point(M.Composite.allBodies(this.world).filter(filter), pt) }
  destroy () {
    for (const [n, f] of this.handlers) M.Events.off(this.engine, n, f)
    this.handlers = []
    M.Composite.clear(this.world, false, true)
    M.Engine.clear(this.engine)
  }
}
