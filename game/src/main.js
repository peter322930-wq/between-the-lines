// GameManager：模式（level 關卡｜sandbox 自由沙盒）、關卡狀態（ready 還沒開始｜running｜paused｜over）、主迴圈、通關結算
import { CFG } from './config.js'
import { t } from './i18n.js'
import { PhysicsManager } from './physics.js'
import { fetchJSON, buildLevel } from './level.js'
import { Stickman } from './stickman.js'
import { DrawingManager } from './drawing.js'
import { InkManager } from './ink.js'
import { InputManager } from './input.js'
import { Renderer } from './render.js'
import { ObjectiveManager } from './objective.js'
import { SpawnerManager } from './spawner.js'
import { SandboxManager } from './sandbox.js'
import { UIManager } from './ui.js'
import { Save } from './save.js'
import { Effects } from './fx.js'

const qs = new URLSearchParams(location.search)
// 關卡檔的網址版本（上線時 build.mjs 會換成真的版本號，避免瀏覽器拿到舊關卡）
const LV_VER = '__LV_VER__'
const lvUrl = f => (window.BL_BASE || '') + 'levels/' + f + (LV_VER.startsWith('__') ? '' : '?v=' + LV_VER)

class Game {
  constructor (root) {
    this.cfg = CFG
    this.tool = 'pen'
    this.mode = 'level'
    this.state = 'ready'
    this.phys = null; this.level = null; this.data = null; this.sticks = []
    this.levelIds = []; this.levelNames = []; this.idx = 0; this.hint = ''
    this.speed = Math.max(1, Math.min(8, +qs.get('fast') || 1)) // 只給測試用的快轉（固定步長，結果跟 1 倍一樣）
    this.ui = new UIManager(this, root)
    this.draw = new DrawingManager(this)
    this.ink = new InkManager(this)
    this.sandbox = new SandboxManager(this)
    this.fx = new Effects(this)
    this.render = new Renderer(this.ui.canvas, this)
    this.input = new InputManager(this.ui.canvas, this)
    this.last = performance.now()
    requestAnimationFrame(ts => this.loop(ts))
  }

  get stick () { return this.sticks[0] || null }
  get canEdit () { return this.state !== 'over' }
  get simTime () { return this.obj ? this.obj.t / 1000 : 0 }

  async init () {
    this.levelIds = (await fetchJSON(lvUrl('index.json'))).levels
    // 關卡名稱（選關畫面要用）：讀一次全部關卡檔
    const all = await Promise.all(this.levelIds.map(id => fetchJSON(lvUrl(id + '.json'))))
    this._cache = Object.fromEntries(all.map(d => [d.id, d]))
    this.levelNames = all.map(d => d.nameKey)
    const n = +qs.get('lv')
    if (n >= 1 && n <= this.levelIds.length) return this.openLevel(n - 1) // 測試／分享用：直接開第 N 關
    if (qs.get('sandbox')) return this.openSandbox()
    this.ui.show('home')
  }

  /** 第一個還沒通關的關卡（全部過了就最後一關） */
  nextIndex () { const i = this.levelIds.findIndex(id => !Save.level(id)?.cleared); return i < 0 ? this.levelIds.length - 1 : i }
  isUnlocked (i) { return i === 0 || !!Save.level(this.levelIds[i - 1])?.cleared }

  async openLevel (i) {
    this.mode = 'level'; this.ui.setMode('level')
    await this.goto(i)
    this.ui.show(null)
  }

  async openSandbox () {
    this.mode = 'sandbox'; this.ui.setMode('sandbox')
    this.data = await fetchJSON(lvUrl('sandbox.json'))
    this.draw.strokes = []; this.draw.current = null
    this.ink.setMax(0)
    this.sandbox.initDefault(this.data)
    this.hint = t('hint.sandbox')
    this.reset()
    this.ui.setTitle(t('sb.name'))
    this.ui.show(null)
  }

  /** 打開選單（模擬先暫停） */
  menu (name) { if (this.state === 'running') this.pause(); this.ui.hideResult(); this.ui.show(name) }

  async goto (i) {
    this.idx = i
    const id = this.levelIds[i]
    this.data = (this._cache && this._cache[id]) || await fetchJSON(lvUrl(id + '.json'))
    this.draw.strokes = []; this.draw.current = null
    this.ink.setMax(this.data.ink)
    this.hint = i === 0 ? t('hint.draw') : ''
    this.reset()
    this.ui.setTitle(t('level.label', { n: i + 1 }) + '｜' + t(this.data.nameKey))
  }

  /** 重置模擬：新的物理世界、火柴人回起點；玩家畫的線保留並重建（沙盒：放的東西回到放的位置） */
  reset () {
    if (this.phys) this.phys.destroy()
    this.phys = new PhysicsManager(this.cfg)
    this.state = 'ready'; this.overAt = 0; this.result = null
    this.level = buildLevel(this.data, this.phys, this.cfg)
    this.sticks = []
    if (this.mode === 'sandbox') this.sandbox.build()
    else this.sticks.push(new Stickman(this.phys, this.cfg, this.data.spawn))
    this.draw.rebuildAll()
    this.obj = this.mode === 'level' ? new ObjectiveManager(this) : null
    this.spawner = new SpawnerManager(this, this.data.spawners)
    this.render.invalidate()
    this.ui.hideResult()
    this.ui.playBtn()
  }
  /** 重新挑戰：清掉所有線、墨水回滿、重置（沙盒：連放的東西一起清掉） */
  clearAll () { this.draw.clear(); if (this.mode === 'sandbox') this.sandbox.clear(); this.reset() }

  start () {
    if (window.wjUsed) window.wjUsed() // 創意廣場：真的玩了才記一次（一頁只送一次）
    if (this.state === 'ready') { for (const s of this.sticks) s.start(); this.state = 'running' } else if (this.state === 'paused') this.state = 'running'
    this.ui.playBtn()
  }
  pause () { if (this.state === 'running') this.state = 'paused'; this.ui.playBtn() }

  commitStroke () { this.draw.end() }
  erase (p) { this.draw.eraseAt(p); if (this.mode === 'sandbox') this.sandbox.eraseAt(p) }
  placeAt (kind, p) { if (this.mode === 'sandbox') this.sandbox.place(kind, p) }

  _onStep (ms) {
    this.spawner.step(ms); this.draw.step()
    if (this.mode === 'sandbox') { this.sandbox.step(ms); return }
    this.obj.step(ms)
    const s = this.stick.state
    if (s === 'dead' || s === 'win') { this._finish(s === 'win'); return false }
  }

  loop (ts) {
    const dt = Math.min(100, ts - this.last); this.last = ts
    const soft = this.fx.step(dt / 1000) * 1000 // 倒下那一下會頓一下：只給結束後的動畫用，遊戲進行中照真實時間
    if (this.state === 'running') {
      for (let k = 0; k < this.speed && this.state === 'running'; k++) this.phys.step(dt, ms => this._onStep(ms))
    } else if (this.state === 'over' && ts - this.overAt < 1500) this.phys.step(soft, () => this.spawner.step(0)) // 倒下／勝利的動畫再跑一下（落石照樣碎掉，不再掉新的）
    if (this.state === 'over' && this.result && !this.ui.resultShown && ts - this.overAt >= 700) this.ui.showResult(this.result)
    if (!this.ui.covering && this.level) { this.fx.observe(); this.ui.hud(dt / 1000); this.render.draw(dt / 1000) } // 選單蓋住時不畫（省電）
    requestAnimationFrame(t2 => this.loop(t2))
  }

  _finish (win) {
    this.state = 'over'; this.overAt = performance.now(); this.ui.playBtn()
    if (!win) { this.result = { win: false, why: this.stick.deadWhy }; return }
    const ratio = this.ink.ratio, st = this.data.stars || {}
    const stars = ratio <= (st.three ?? 0.4) ? 3 : ratio <= (st.two ?? 0.7) ? 2 : 1
    const used = this.ink.used, time = this.simTime
    const { rec, newBest } = Save.recordWin(this.data.id, stars, used, time)
    this.result = { win: true, stars, used, ratio, time, rec, newBest }
  }
}

const game = new Game(document.getElementById('blRoot'))
window.__game = game // 測試用
game.init()
