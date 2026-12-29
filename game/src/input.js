// InputManager：滑鼠和觸控都走 Pointer Events。只認第一根手指；觸控取消（系統手勢搶走）就丟掉這一筆
export class InputManager {
  constructor (canvas, game) {
    this.cv = canvas; this.g = game; this.pid = null
    this._down = e => this.down(e); this._move = e => this.move(e); this._up = e => this.up(e, false); this._cancel = e => this.up(e, true)
    canvas.addEventListener('pointerdown', this._down)
    canvas.addEventListener('pointermove', this._move)
    canvas.addEventListener('pointerup', this._up)
    canvas.addEventListener('pointercancel', this._cancel)
    canvas.addEventListener('contextmenu', e => e.preventDefault())
  }
  world (e) { return this.g.render.toWorld(e.clientX, e.clientY) }
  down (e) {
    if (this.pid !== null || (e.pointerType === 'mouse' && e.button !== 0) || !this.g.canEdit) return
    e.preventDefault(); this.pid = e.pointerId
    try { this.cv.setPointerCapture(e.pointerId) } catch (_) {}
    const p = this.world(e), tool = this.g.tool
    if (tool === 'pen') this.g.draw.begin(p)
    else if (tool === 'eraser') this.g.erase(p)
    else { this.g.placeAt(tool, p); this.pid = null } // 沙盒：放木箱／石球／火柴人，點一下放一個
  }
  move (e) {
    if (e.pointerId !== this.pid) return
    e.preventDefault()
    if (this.g.tool !== 'pen' && this.g.tool !== 'eraser') return
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]
    for (const ce of (evs.length ? evs : [e])) {
      const p = this.world(ce)
      if (this.g.tool === 'pen') this.g.draw.move(p); else this.g.erase(p)
    }
  }
  up (e, cancelled) {
    if (e.pointerId !== this.pid) return
    this.pid = null
    if (this.g.tool !== 'pen') return
    if (cancelled) this.g.draw.cancel(); else { this.g.draw.move(this.world(e)); this.g.commitStroke() }
  }
}
