// InkManager：每關墨水上限；用量＝目前還在的線的實際長度（世界座標，跟解析度、縮放無關）。擦掉就返還
export class InkManager {
  constructor (g) { this.g = g; this.max = Infinity }
  setMax (m) { this.max = (m == null || m <= 0) ? Infinity : m }
  get limited () { return Number.isFinite(this.max) }
  get used () { return this.g.draw.totalLen }
  get remaining () { return Math.max(0, this.max - this.used) }
  /** 用量占上限的比例（0～1）；沙盒不限墨水回傳 0 */
  get ratio () { return this.limited ? this.used / this.max : 0 }
}
