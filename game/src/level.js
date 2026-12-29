// LevelManager：把關卡 JSON 變成物理世界裡的東西（加新關卡只要加 JSON，不改程式；欄位說明見 levels\README.md）
// 座標：世界座標，左上角 (0,0)，y 往下。rect＝[左, 上, 寬, 高]；poly＝凸多邊形頂點 [[x,y],...]
const M = window.Matter

export async function fetchJSON (url) {
  const r = await fetch(url, { cache: 'no-cache' })
  if (!r.ok) throw new Error('載入失敗 ' + url)
  return r.json()
}

const rectBody = (r, opts) => M.Bodies.rectangle(r[0] + r[2] / 2, r[1] + r[3] / 2, r[2], r[3], opts)
function polyBody (pts, opts) {
  const v = pts.map(([x, y]) => ({ x, y }))
  const c = M.Vertices.centre(v)
  return M.Bodies.fromVertices(c.x, c.y, [v], opts)
}
const R = r => ({ x: r[0], y: r[1], w: r[2], h: r[3] })

/** 建一個會動的物件（關卡裡的、落石都走這裡） */
export function makeDynamic (d, cfg) {
  const m = cfg.material
  let b = null
  if (d.box) b = rectBody(d.box, { density: m.boxDensity, friction: 0.6, label: 'box' })
  else if (d.stone) b = rectBody(d.stone, { density: m.ballDensity, friction: 0.7, label: 'stone' })
  else if (d.ball) b = M.Bodies.circle(d.ball[0], d.ball[1], d.ball[2], { density: d.density || m.ballDensity, friction: 0.3, frictionAir: 0.002, label: 'ball' })
  if (!b) return null
  b.plugin.tag = d.tag || null // 運輸目標用 tag 找物件
  b.plugin.crush = !!d.crush // 撞到火柴人會壓傷
  b.plugin.harm = !!d.harm // 碰到就死（紅色）
  return b
}

/** 建出整關；回傳 { terrain:[], hazards:[], dynamic:[], goal, noDraw:[], items:[], zones:[], spawn } */
export function buildLevel (data, phys, cfg) {
  const out = { terrain: [], hazards: [], dynamic: [], noDraw: [], goal: null, items: [], zones: [], spawn: data.spawn }
  const fr = cfg.material.terrainFriction
  for (const t of data.terrain || []) {
    const b = t.rect ? rectBody(t.rect, { isStatic: true, friction: fr, label: 'terrain' }) : polyBody(t.poly, { isStatic: true, friction: fr, label: 'terrain' })
    out.terrain.push(b); phys.add(b)
  }
  for (const h of data.hazards || []) {
    if (h.spikes) { const b = rectBody(h.spikes, { isStatic: true, label: 'spike' }); b.plugin.rect = h.spikes; b.plugin.dir = h.dir || 'up'; out.hazards.push(b); phys.add(b) }
  }
  for (const d of data.dynamic || []) { const b = makeDynamic(d, cfg); if (b) { out.dynamic.push(b); phys.add(b) } }
  out.noDraw = (data.noDraw || []).map(R)
  out.items = (data.items || []).map(([x, y]) => ({ x, y, r: cfg.item.r, got: false }))
  for (const o of data.objectives || []) if (o.type === 'deliver' && o.zone) out.zones.push(R(o.zone))
  if (data.goal && data.goal.rect) out.goal = R(data.goal.rect)
  return out
}
