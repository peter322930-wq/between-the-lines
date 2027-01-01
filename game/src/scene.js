// 背景：攤在桌上的紙、淡水彩遠山和雲。分層交給共用庫 WJ.scene.parallax（每層只畫一次存成圖）
// 每三四關換一次天色；只影響背景，地形、危險物的顏色固定，玩家才不會認錯
const S = window.WJ.scene
export const SKIES = [
  { top: '#fdf5e3', low: '#eee3cb', sun: '#ffe3a1', far: '120,152,163', near: '92,126,132' }, // 早晨
  { top: '#f4f4ea', low: '#e3e6d8', sun: '#fff3c4', far: '112,146,172', near: '86,124,140' }, // 白天
  { top: '#fdeed8', low: '#eed6bd', sun: '#ffc98a', far: '150,132,152', near: '118,108,134' }, // 傍晚
]
/** 固定種子的亂數：背景每次長一樣 */
export function seeded (a) { return () => { a = (a * 16807) % 2147483647; return a / 2147483647 } }

/** 左右接得起來的山稜線：幾個整數週期的波疊在一起 */
const ridge = (x, w, y, h, f) => { const k = x / w * Math.PI * 2; return y - h * (0.5 * Math.sin(k * f[0] + f[3]) + 0.3 * Math.sin(k * f[1] + 1.3) + 0.2 * Math.sin(k * f[2] + 2.1)) }
function hill (ctx, w, h, y, amp, f, rgb, a) {
  const g = ctx.createLinearGradient(0, y - amp, 0, h)
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.45})`); g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, h)
  for (let x = 0; x <= w; x += 8) ctx.lineTo(x, ridge(x, w, y, amp, f))
  ctx.lineTo(w, ridge(w, w, y, amp, f)); ctx.lineTo(w, h); ctx.fill()
}

function paintSky (ctx, w, h, c) {
  const g = ctx.createLinearGradient(0, 0, w * 0.25, h); g.addColorStop(0, c.top); g.addColorStop(1, c.low)
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  // 左上角的光源：整個畫面的影子都往右下
  const r = ctx.createRadialGradient(330, 190, 20, 330, 190, 620); r.addColorStop(0, c.sun); r.addColorStop(0.12, c.sun + '99'); r.addColorStop(1, c.sun + '00')
  ctx.fillStyle = r; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#fffaf0'; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(330, 190, 54, 0, 6.2832); ctx.fill(); ctx.globalAlpha = 1
  // 筆記本格線
  ctx.strokeStyle = 'rgba(70,84,100,0.055)'; ctx.lineWidth = 1; ctx.beginPath()
  for (let x = 50; x < w; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, h) } for (let y = 50; y < h; y += 50) { ctx.moveTo(0, y); ctx.lineTo(w, y) } ctx.stroke()
  // 紙纖維
  const rnd = seeded(77); ctx.strokeStyle = 'rgba(110,86,50,0.07)'; ctx.beginPath()
  for (let i = 0; i < 420; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6.28, l = 3 + rnd() * 9; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l) } ctx.stroke()
}
function paintClouds (ctx, w, h) {
  const rnd = seeded(41)
  for (let i = 0; i < 6; i++) {
    const cx = 200 + i * (w - 300) / 5.4 + rnd() * 60, cy = 50 + rnd() * (h - 110), s = 0.6 + rnd() * 0.7
    ctx.globalAlpha = 0.45 + rnd() * 0.25; const g = ctx.createLinearGradient(0, cy - 50 * s, 0, cy + 30 * s); g.addColorStop(0, '#fffdf6'); g.addColorStop(0.45, 'rgba(255,253,246,0.8)'); g.addColorStop(1, 'rgba(255,253,246,0)'); ctx.fillStyle = g
    ctx.beginPath(); for (const [dx, dy, r] of [[-62, 8, 24], [-26, -8, 34], [18, -14, 40], [60, 6, 26]]) { ctx.moveTo(cx + dx * s + r * s, cy + dy * s); ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, 6.2832) }
    ctx.rect(cx - 80 * s, cy + 6 * s, 160 * s, 24 * s); ctx.fill()
  }
  ctx.globalAlpha = 1
}
function paintFar (ctx, w, h, c) { hill(ctx, w, h, 200, 130, [2, 3, 7, 0.4], c.far, 0.34); hill(ctx, w, h, 270, 90, [1, 4, 6, 2.2], c.far, 0.26) }
function paintNear (ctx, w, h, c) {
  const f = [1, 3, 5, 3.6]; hill(ctx, w, h, 170, 90, f, c.near, 0.42)
  const rnd = seeded(9); ctx.fillStyle = `rgba(${c.near},0.32)` // 山上的小松樹
  for (let i = 0; i < 46; i++) { const x = 16 + rnd() * (w - 32), y = ridge(x, w, 170, 90, f) + 4 + rnd() * 20, s = 9 + rnd() * 12; ctx.beginPath(); ctx.moveTo(x, y - s * 2); ctx.lineTo(x + s * 0.55, y); ctx.lineTo(x - s * 0.55, y); ctx.fill() }
}

export class Backdrop {
  constructor () { this.cache = {} }
  layers (k) {
    if (this.cache[k]) return this.cache[k]
    const c = SKIES[k]
    return (this.cache[k] = {
      sky: S.parallax([{ depth: 0, w: 1600, h: 900, draw: (x, w, h) => paintSky(x, w, h, c) }]),
      clouds: S.parallax([{ depth: 1, w: 2000, h: 260, y: 30, draw: paintClouds }]),
      hills: S.parallax([
        { depth: 0.25, w: 1700, h: 560, y: 250, draw: (x, w, h) => paintFar(x, w, h, c) },
        { depth: 0.6, w: 1900, h: 460, y: 420, draw: (x, w, h) => paintNear(x, w, h, c) },
      ]),
    })
  }
  /** cam：跟著火柴人慢慢移的量；t：秒（雲自己飄） */
  draw (ctx, k, cam, t) { const L = this.layers(k); L.sky.draw(ctx, 1600); L.clouds.draw(ctx, 1600, t * 7 + cam * 0.12); L.hills.draw(ctx, 1640, cam + 400) }
}

/** 選單後面那張：同一片風景，鋪滿整個框 */
export function paintMenu (cv) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), r = cv.getBoundingClientRect(), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr)
  if (!w || !h || (cv.width === w && cv.height === h && cv.dataset.ok)) return
  cv.width = w; cv.height = h; cv.dataset.ok = 1
  const ctx = cv.getContext('2d'), z = Math.max(w / 1600, h / 900)
  ctx.setTransform(z, 0, 0, z, (w - 1600 * z) / 2, h - 900 * z)
  new Backdrop().draw(ctx, 0, 0, 30)
}
