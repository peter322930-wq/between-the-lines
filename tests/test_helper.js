// 測試用（不進遊戲）：在 Chrome 用真的 PointerEvent 畫線、跑模擬、讀結果。
// 用法：chrome-devtools evaluate_script(format=script, sourcePath=這個檔) 之後呼叫 window.__T.*
(() => {
  const g = () => window.__game
  const cv = () => document.getElementById('blCv')
  const toClient = (x, y) => { const r = g().render, b = cv().getBoundingClientRect(); return { clientX: b.left + r.ox + x * r.scale, clientY: b.top + r.oy + y * r.scale } }
  const fire = (type, x, y, extra = {}) => {
    const c = toClient(x, y)
    cv().dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...c, ...extra }))
  }
  /** 畫一筆：pts＝世界座標折線 [[x,y],...]，中間每 4 單位補一個點，像真的拖曳 */
  function draw (pts) {
    const G = g(); if (G.tool !== 'pen') document.getElementById('blPen').click()
    fire('pointerdown', pts[0][0], pts[0][1])
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4))
      for (let k = 1; k <= n; k++) fire('pointermove', ax + (bx - ax) * k / n, ay + (by - ay) * k / n)
    }
    const l = pts[pts.length - 1]; fire('pointerup', l[0], l[1])
    return { strokes: G.draw.strokes.length, used: Math.round(G.ink.used), max: G.ink.max }
  }
  function eraseAt (x, y) { document.getElementById('blEraser').click(); fire('pointerdown', x, y); fire('pointerup', x, y); document.getElementById('blPen').click() }
  /** 按開始、等到結束（或逾時），回傳結果 */
  function run (maxMs = 60000) {
    const G = g()
    document.getElementById('blPlay').click()
    const t0 = performance.now()
    return new Promise(res => {
      const tick = () => {
        if (G.state === 'over' && G.result) {
          const r = G.result
          return res({ win: r.win, why: r.why, stars: r.stars, used: r.used && Math.round(r.used), ratio: r.ratio && +r.ratio.toFixed(3), time: r.time && +r.time.toFixed(1), sim: +G.simTime.toFixed(1), pos: { x: Math.round(G.stick.pos.x), y: Math.round(G.stick.pos.y) } })
        }
        if (performance.now() - t0 > maxMs) return res({ timeout: true, state: G.stick.state, sim: +G.simTime.toFixed(1), pos: { x: Math.round(G.stick.pos.x), y: Math.round(G.stick.pos.y) }, goal: document.getElementById('blGoal').textContent })
        setTimeout(tick, 100)
      }
      tick()
    })
  }
  async function level (n) { await g().openLevel(n - 1); return { id: g().data.id, ink: g().ink.max } }
  window.__T = { draw, run, level, eraseAt, fire }
})()
