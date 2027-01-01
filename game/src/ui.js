// UIManager：首頁、關卡選擇、設定、通關畫面、遊戲中的工具列（HUD）、提示訊息、橫向建議、全螢幕
// 整個遊戲畫面都在 root 裡面（網站頁面上它是一個區塊；root 有 translate="no"，網站的翻譯不會動到遊戲文字）
import { t, LANGS, lang, setLang, applyTitles } from './i18n.js'
import { icon } from './icons.js'
import { Save } from './save.js'
import { paintMenu } from './scene.js'

const S = window.WJ.scene

const $ = id => document.getElementById(id)
const starRow = (n, cls = '') => '<span class="bl-stars ' + cls + '">' + [0, 1, 2].map(i => icon('star', i < n ? 'on' : 'off')).join('') + '</span>'

export class UIManager {
  constructor (g, root) {
    this.g = g; this.root = root; this.screen = null; this._hud = {}; this._tipOff = false; this._ink = S.roller(100, { bump: 0 })
    root.classList.add('bl-root'); root.setAttribute('translate', 'no'); root.lang = { 'zh-TW': 'zh-Hant', 'zh-CN': 'zh-Hans' }[lang] || lang
    const B = (id, ic, title, cls = '') => `<button type="button" id="${id}" class="bl-b ${cls}" data-i18n-title="${title}">${icon(ic)}</button>`
    root.innerHTML = `
<div class="bl-hud">
  ${B('blBack', 'layout-grid', 'ui.back')}
  <div class="bl-info"><b id="blName"></b><span id="blGoal"></span></div>
  <div class="bl-ink"><div id="blInkFill"></div><span id="blInkTxt"></span></div>
  <div class="bl-tools">
    ${B('blPen', 'pencil', 'ui.pen', 'on')}${B('blEraser', 'eraser', 'ui.eraser')}${B('blBox', 'box', 'ui.box', 'bl-sb')}${B('blBall', 'circle', 'ui.ball', 'bl-sb')}${B('blStick', 'stick', 'ui.stick', 'bl-sb')}
    ${B('blUndo', 'undo-2', 'ui.undo')}${B('blPlay', 'play', 'ui.start', 'main')}${B('blReset', 'rotate-ccw', 'ui.reset')}${B('blClear', 'trash', 'ui.clear')}${B('blFull', 'maximize', 'ui.full')}
  </div>
</div>
<div class="bl-view" id="blView">
  <canvas id="blCv"></canvas>
  <div class="bl-tip" id="blTip" hidden><span data-i18n="tip.landscape"></span><button type="button" id="blTipX" aria-label="×">×</button></div>
  <div class="bl-toast" id="blToast" hidden></div>
  <div class="bl-msg" id="blMsg" hidden><div class="bl-card"><div id="blMsgTitle" class="bl-h"></div><div id="blMsgStars"></div><div id="blMsgStats"></div><div id="blMsgBtns" class="bl-btns"></div></div></div>
</div>
<canvas class="bl-scene" id="blScene" aria-hidden="true"></canvas>
<div class="bl-scr" id="blHome"><div class="bl-card">
  <div class="bl-logo" aria-hidden="true"><svg viewBox="0 0 240 64"><path class="g" d="M0 46H64V64H0ZM176 46H240V64H176Z"/><path class="t" d="M0 47.5H64M176 47.5H240"/><path class="s" d="M54 50Q120 46 186 50"/><path class="l" pathLength="1" d="M54 43.5Q120 41 186 43.5"/></svg><i style="background-image:url(${(window.BL_BASE || '') + 'img/runner.png?v=1'})"></i></div>
  <h2 class="bl-title" data-i18n="game.title"></h2>
  <p class="bl-sub" data-i18n="game.sub"></p>
  <button type="button" class="bl-big main" id="blHPlay">${icon('play')}<span data-i18n="home.play"></span><small id="blHNext"></small></button>
  <div class="bl-row">
    <button type="button" class="bl-big" id="blHLv">${icon('layout-grid')}<span data-i18n="home.levels"></span></button>
    <button type="button" class="bl-big" id="blHSb">${icon('pencil')}<span data-i18n="home.sandbox"></span></button>
  </div>
  <div class="bl-langs" role="group" aria-label="Language">${icon('languages')}${LANGS.map(([c, n]) => `<button type="button" data-lang="${c}" aria-pressed="${c === lang}">${n}</button>`).join('')}</div>
  <div class="bl-row bl-foot"><span id="blHStars"></span><button type="button" class="bl-link" id="blHSet">${icon('settings')}<span data-i18n="home.settings"></span></button></div>
</div></div>
<div class="bl-scr" id="blLevels"><div class="bl-card wide">
  <div class="bl-top"><button type="button" class="bl-b" id="blLvBack" data-i18n-title="ui.home">${icon('chevron-left')}</button><h2 class="bl-h" data-i18n="lv.title"></h2><span id="blLvStars"></span></div>
  <div class="bl-grid" id="blGrid"></div>
</div></div>
<div class="bl-scr" id="blSet"><div class="bl-card">
  <div class="bl-top"><button type="button" class="bl-b" id="blSetBack" data-i18n-title="ui.close">${icon('chevron-left')}</button><h2 class="bl-h" data-i18n="set.title"></h2><span></span></div>
  <p class="bl-label" data-i18n="set.lang"></p>
  <div class="bl-langs" role="group" aria-label="Language">${LANGS.map(([c, n]) => `<button type="button" data-lang="${c}" aria-pressed="${c === lang}">${n}</button>`).join('')}</div>
  <button type="button" class="bl-big danger" id="blSetReset">${icon('trash')}<span data-i18n="set.reset"></span></button>
  <p class="bl-small" data-i18n="set.about"></p>
</div></div>`
    applyTitles(root)
    this._bind()
    // 畫布最高＝螢幕高度扣掉工具列實際高度（工具列在窄螢幕會換行）
    const hud = root.querySelector('.bl-hud'), setH = () => root.style.setProperty('--hudh', hud.offsetHeight + 'px')
    if (window.ResizeObserver) new ResizeObserver(setH).observe(hud); setH()
    window.addEventListener('resize', () => { this._tip(); if (this.covering) paintMenu($('blScene')) })
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && this.full && this._fsApi) this.setFull(false) })
  }

  get canvas () { return $('blCv') }
  get covering () { return this.screen !== null } // 選單蓋住整個遊戲：不用畫遊戲畫面

  _bind () {
    const g = this.g
    for (const b of this.root.querySelectorAll('[data-lang]')) b.onclick = () => { if (b.dataset.lang !== lang) setLang(b.dataset.lang) }
    $('blHPlay').onclick = () => g.openLevel(g.nextIndex())
    $('blHLv').onclick = () => this.show('levels')
    $('blHSb').onclick = () => g.openSandbox()
    $('blHSet').onclick = () => this.show('settings')
    $('blLvBack').onclick = () => this.show('home')
    $('blSetBack').onclick = () => this.show('home')
    $('blSetReset').onclick = () => {
      const b = $('blSetReset'), s = b.querySelector('span')
      if (!b.dataset.ask) { b.dataset.ask = 1; s.textContent = t('set.resetAsk'); clearTimeout(this._askT); this._askT = setTimeout(() => { delete b.dataset.ask; s.textContent = t('set.reset') }, 4000); return }
      delete b.dataset.ask; s.textContent = t('set.reset'); Save.clearAll(); this.toast('set.resetDone')
    }
    $('blBack').onclick = () => g.menu(g.mode === 'sandbox' ? 'home' : 'levels')
    const tools = { blPen: 'pen', blEraser: 'eraser', blBox: 'box', blBall: 'ball', blStick: 'stick' }
    for (const [id, tool] of Object.entries(tools)) $(id).onclick = () => this.setTool(tool)
    $('blUndo').onclick = () => { if (g.canEdit) g.draw.undo() }
    $('blPlay').onclick = () => { if (g.state === 'over') return; g.state === 'running' ? g.pause() : g.start() }
    $('blReset').onclick = () => g.reset()
    $('blClear').onclick = () => g.clearAll()
    $('blFull').onclick = () => this.setFull(!this.full)
    $('blTipX').onclick = () => { this._tipOff = true; this._tip() }
  }

  setTool (tool) {
    this.g.tool = tool
    for (const [id, k] of [['blPen', 'pen'], ['blEraser', 'eraser'], ['blBox', 'box'], ['blBall', 'ball'], ['blStick', 'stick']]) $(id).classList.toggle('on', tool === k)
  }

  /** name：'home'｜'levels'｜'settings'｜null（回到遊戲） */
  show (name) {
    this.screen = name
    $('blHome').hidden = name !== 'home'; $('blLevels').hidden = name !== 'levels'; $('blSet').hidden = name !== 'settings'
    this.root.classList.toggle('bl-menu', !!name)
    document.body.classList.toggle('bl-ingame', !name)
    if (name) paintMenu($('blScene'))
    if (name === 'home') this._fillHome()
    if (name === 'levels') this._fillLevels()
    this._tip()
  }

  _starsTotal () {
    const ids = this.g.levelIds; let s = 0
    for (const id of ids) s += (Save.level(id)?.stars || 0)
    return { s, t: ids.length * 3 }
  }

  _fillHome () {
    const g = this.g, i = g.nextIndex(), st = this._starsTotal()
    $('blHNext').textContent = g.levelIds.length ? t('home.next', { n: i + 1 }) : ''
    $('blHStars').innerHTML = starRow(1, 'one') + ' ' + t('home.stars', st)
  }

  _fillLevels () {
    const g = this.g, grid = $('blGrid'), st = this._starsTotal()
    $('blLvStars').innerHTML = starRow(1, 'one') + ` ${st.s}/${st.t}`
    grid.innerHTML = ''
    g.levelIds.forEach((id, i) => {
      const rec = Save.level(id), open = g.isUnlocked(i)
      const b = document.createElement('button'); b.type = 'button'; b.className = 'bl-lv' + (open ? '' : ' locked') + (rec?.cleared ? ' done' : '')
      b.innerHTML = `<b>${i + 1}</b><span class="nm"></span>` + (open ? starRow(rec?.stars || 0) : icon('lock', 'lk'))
      b.querySelector('.nm').textContent = g.levelNames[i] ? t(g.levelNames[i]) : ''
      if (open) b.onclick = () => g.openLevel(i); else { b.title = t('lv.locked'); b.onclick = () => this.toast('lv.locked') }
      grid.appendChild(b)
    })
  }

  /** 遊戲中切換關卡／沙盒時整理工具列 */
  setMode (mode) {
    this.root.classList.toggle('bl-sandbox', mode === 'sandbox')
    $('blReset').dataset.i18nTitle = mode === 'sandbox' ? 'sb.reset' : 'ui.reset'
    $('blClear').dataset.i18nTitle = mode === 'sandbox' ? 'sb.clear' : 'ui.clear'
    applyTitles($('blReset').parentElement)
    if (mode !== 'sandbox' && !['pen', 'eraser'].includes(this.g.tool)) this.setTool('pen')
    this._hud = {}
  }

  setTitle (s) {
    $('blName').textContent = s
    if (!S.calm() && this.canvas.animate) this.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: S.css.out }) // 換關淡入（不動位置，畫線座標才不會偏）
  }

  playBtn () {
    const b = $('blPlay'), run = this.g.state === 'running'
    b.innerHTML = icon(run ? 'pause' : 'play'); b.classList.toggle('pause', run)
    b.dataset.i18nTitle = run ? 'ui.pause' : 'ui.start'; applyTitles(b.parentElement)
  }

  /** 每一格更新 HUD（有變才動 DOM） */
  hud (sec = 0) {
    const g = this.g, ink = g.ink, h = this._hud
    const used = ink.used + g.draw.pendingLen
    const real = ink.limited ? Math.max(0, Math.round((1 - used / ink.max) * 100)) : -1, R = this._ink
    // 畫線時墨水照實扣；復原、清掉那種一次跳很多的用滾的
    if (real < 0 || h.pct === undefined || (Math.abs(real - R.target) <= 3 && Math.abs(R.value - R.target) < 1)) R.jump(real); else R.set(real)
    R.step(sec); const pct = Math.round(R.value)
    if (h.pct !== pct) {
      h.pct = pct
      $('blInkFill').style.width = (pct < 0 ? 100 : pct) + '%'
      $('blInkFill').classList.toggle('low', pct >= 0 && pct <= 15)
      $('blInkTxt').textContent = pct < 0 ? t('ui.inkInf') : `${t('ui.ink')} ${pct}%`
    }
    const goal = g.mode === 'sandbox' ? t('sb.info', { n: g.sandbox.objCount, m: g.cfg.sandbox.maxObjects }) : g.obj ? g.obj.progress(t).join('｜') : ''
    if (h.goal !== goal) { h.goal = goal; $('blGoal').textContent = goal }
  }

  hideResult () { $('blMsg').hidden = true; if (this._end) { this._end.remove(); this._end = null } }
  get resultShown () { return !$('blMsg').hidden }

  /** 通關／失敗畫面 */
  showResult (r) {
    const g = this.g, st = g.data.stars || {}
    $('blMsgTitle').textContent = r.win ? t('msg.win') : t('msg.dead')
    $('blMsgStars').innerHTML = r.win ? starRow(r.stars, 'big') : ''
    const box = $('blMsgStats'); box.innerHTML = ''
    const line = (s, cls) => { const d = document.createElement('div'); d.textContent = s; if (cls) d.className = cls; box.appendChild(d); return d }
    if (r.win) {
      S.countTo(line(''), r.used, { sec: 0.7, bump: false, fmt: v => `${t('msg.inkUsed')}：${Math.round(v)}（${Math.round(r.ratio * (r.used ? v / r.used : 1) * 100)}%）` })
      S.countTo(line(''), r.time, { sec: 0.7, bump: false, fmt: v => `${t('msg.time')}：${v.toFixed(1)}s` })
      line(`${t('msg.best')}：${'★'.repeat(r.rec.stars)}｜${r.rec.bestInk}｜${r.rec.bestTime}s` + (r.newBest.stars || r.newBest.ink || r.newBest.time ? `  ${t('msg.newBest')}` : ''), 'sub')
      if (r.stars < 3) line(t(r.stars < 2 ? 'msg.star2' : 'msg.star3', { p: Math.round((r.stars < 2 ? (st.two ?? 0.7) : (st.three ?? 0.4)) * 100) }), 'sub')
      if (g.idx + 1 >= g.levelIds.length) line(t('msg.allDone'), 'good')
    } else { line(t('dead.' + (r.why || 'fall'))); line(t('msg.keepLines'), 'sub') }
    const btns = $('blMsgBtns'); btns.innerHTML = ''
    const btn = (k, ic, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = 'bl-big ' + cls; b.innerHTML = icon(ic) + '<span></span>'; b.querySelector('span').textContent = t(k); b.onclick = fn; btns.appendChild(b) }
    if (r.win && g.idx + 1 < g.levelIds.length) btn('msg.next', 'arrow-right', () => g.openLevel(g.idx + 1), 'main')
    btn('msg.retry', 'rotate-ccw', () => g.reset(), r.win ? '' : 'main')
    btn('msg.clear', 'trash', () => g.clearAll())
    btn('msg.levels', 'layout-grid', () => g.menu('levels'))
    $('blMsg').classList.toggle('lose', !r.win); $('blMsg').hidden = false
    // 12-31 過關後推薦一個別的作品（卡片由創意廣場 bar.js 產生，單獨跑原型時沒有）：畫面夠高放進視窗，手機直放時視窗只有兩百多 px 高，放到遊戲下面
    if (r.win && window.wjEnd) {
      if (this._end) this._end.remove()
      this._end = document.createElement('div')
      const vh = $('blView').clientHeight, below = !this.full && innerHeight > innerWidth && vh < 420
      if (below) { this._end.setAttribute('translate', 'no'); this._end.style.margin = '14px 0 0'; this.root.after(this._end) } else $('blMsg').firstElementChild.append(this._end)
      window.wjEnd(this._end, { slim: !below && vh < 300 })
    }
  }

  toast (k, vars) {
    const el = $('blToast'); el.textContent = t(k, vars); el.hidden = false
    clearTimeout(this._toastT); this._toastT = setTimeout(() => { el.hidden = true }, 1800)
    return false
  }

  /** 手機直向時建議轉橫向（不擋操作，可以關掉） */
  _tip () {
    const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches
    $('blTip').hidden = !(coarse && !this.covering && !this._tipOff && innerHeight > innerWidth)
  }

  /** 全螢幕：支援 Fullscreen API 的用它（Android 順便鎖橫向）；不支援的（iPhone）用 CSS 蓋滿畫面 */
  setFull (on) {
    this.full = on
    this.root.classList.toggle('bl-full', on)
    document.documentElement.classList.toggle('bl-noscroll', on)
    const b = $('blFull'); b.innerHTML = icon(on ? 'minimize' : 'maximize'); b.dataset.i18nTitle = on ? 'ui.unfull' : 'ui.full'; applyTitles(b.parentElement)
    this._fsApi = !!this.root.requestFullscreen
    try {
      if (on && this.root.requestFullscreen && !document.fullscreenElement) {
        this.root.requestFullscreen().then(() => { try { screen.orientation.lock('landscape').catch(() => {}) } catch (_) {} }).catch(() => {})
      } else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {})
    } catch (_) {}
  }
}
