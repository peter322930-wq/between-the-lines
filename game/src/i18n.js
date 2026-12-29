// I18nManager：五種語言（繁中／簡中／英／日／韓）。預設照瀏覽器語言；手動切換存在 localStorage 'wj_lang'（跟創意廣場全站同一個設定）
import zhTW from './i18n/zh-TW.js'
import zhCN from './i18n/zh-CN.js'
import en from './i18n/en.js'
import ja from './i18n/ja.js'
import ko from './i18n/ko.js'

const packs = { 'zh-TW': zhTW, 'zh-CN': zhCN, en, ja, ko }
// 創意廣場 i18n.js 的語言代碼 ↔ 遊戲的
const SITE = { 'zh-Hant': 'zh-TW', 'zh-Hans': 'zh-CN', en: 'en', ja: 'ja', ko: 'ko' }
export const LANGS = [['zh-TW', '繁中'], ['zh-CN', '简中'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어']]

function detect () {
  if (window.WJ_LANG && SITE[window.WJ_LANG]) return SITE[window.WJ_LANG] // 網站頁：跟網站一樣
  let s = ''; try { s = localStorage.getItem('wj_lang') || '' } catch (_) {}
  if (SITE[s]) return SITE[s]
  for (const l of navigator.languages || [navigator.language || '']) {
    const x = String(l).toLowerCase()
    if (/^zh-(cn|sg|hans)/.test(x)) return 'zh-CN'
    if (x.startsWith('zh')) return 'zh-TW'
    for (const c of ['ja', 'ko', 'en']) if (x.startsWith(c)) return c
  }
  return 'zh-TW'
}
export const lang = detect()

/** t('home.next', { n: 3 })：{n} 換成 3 */
export function t (k, vars) {
  let s = packs[lang][k] ?? zhTW[k] ?? k
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, n) => (vars[n] ?? m))
  return s
}
/** 換語言：存起來再重新載入頁面（網站的標題、說明也要一起換） */
export function setLang (code) {
  const site = Object.keys(SITE).find(k => SITE[k] === code) || 'zh-Hant'
  try { localStorage.setItem('wj_lang', site) } catch (_) {}
  const u = new URL(location.href); u.searchParams.delete('lang'); u.searchParams.delete('lv'); u.searchParams.delete('sandbox')
  location.replace(u.toString())
}
export function applyTitles (root = document) {
  for (const el of root.querySelectorAll('[data-i18n-title]')) { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title) }
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n)
}
