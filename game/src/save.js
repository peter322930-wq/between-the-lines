// SaveManager：LocalStorage 存每關紀錄（是否通關、最高星數、最低通關墨水、最快通關時間）＋設定
const KEY = 'between_lines_save_v1'

function read () {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && typeof d === 'object' && d.levels) return d } catch (_) {}
  return { levels: {}, settings: {} }
}
function write (d) { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch (_) {} }

export const Save = {
  all () { return read() },
  level (id) { return read().levels[id] || null },
  /** 記一次通關；回傳 { rec, newBest:{stars,ink,time} } */
  recordWin (id, stars, ink, time) {
    const d = read(), old = d.levels[id] || { cleared: false, stars: 0, bestInk: null, bestTime: null }
    const nb = { stars: stars > old.stars, ink: old.bestInk == null || ink < old.bestInk, time: old.bestTime == null || time < old.bestTime }
    const rec = {
      cleared: true,
      stars: Math.max(old.stars, stars),
      bestInk: nb.ink ? Math.round(ink) : old.bestInk,
      bestTime: nb.time ? Math.round(time * 10) / 10 : old.bestTime,
    }
    d.levels[id] = rec; write(d)
    return { rec, newBest: nb }
  },
  /** 清除所有關卡紀錄（設定保留） */
  clearAll () { const d = read(); d.levels = {}; write(d) },
  getSetting (k, def) { const v = read().settings?.[k]; return v === undefined ? def : v },
  setSetting (k, v) { const d = read(); d.settings = d.settings || {}; d.settings[k] = v; write(d) },
}
