# 關卡 JSON 說明（新增關卡不用改程式）

1. 複製一個 `lNN.json` 改內容，`id` 跟檔名一樣。
2. 把 id 加進 `index.json` 的 `levels`（順序＝關卡順序）。
3. 在每個語言檔（`src/i18n/*.js`）加 `level.<id>.name`。
4. 12-29 起玩家畫的線有重力（按開始後會掉、停穩才定住），解法的線兩端都要架在東西上。
5. 在 `tests/solutions.js` 加一種驗證過的解法，Chrome 開 `index.html?fast=4` 跑 `__regress(N, N)`，確認能過、三星做得到。

世界座標 1600×900，左上 (0,0)，y 往下。`rect`＝[左, 上, 寬, 高]。

| 欄位 | 說明 |
|---|---|
| `id`、`nameKey` | 關卡 ID、名稱翻譯鍵 |
| `size` | 地圖尺寸（目前固定 1600×900） |
| `spawn` | 火柴人腳底位置 `{x, y, dir}`，dir 1＝往右、-1＝往左 |
| `ink` | 墨水上限（線長，世界單位）；不寫＝不限 |
| `terrain` | 固定地形：`{rect}` 或 `{poly:[[x,y],...]}`（凸多邊形） |
| `hazards` | 尖刺：`{spikes: rect, dir: "up"/"down"/"left"/"right"}`，碰到就死 |
| `noDraw` | 不可繪製區：`[rect, ...]` |
| `dynamic` | 會動的物件：`{box: rect}`／`{stone: rect}`／`{ball:[x,y,r]}`，可加 `tag`（運輸用）、`crush:true`（撞到或從上壓住會壓死）、`harm:true`（碰到就死，紅色）、`density` |
| `items` | 收集物（金幣）位置：`[[x,y], ...]` |
| `spawners` | 落石：`{area:[x1,x2], y, start, every, until, r:[最小,最大], seed}`（秒）；固定種子，每次一樣；碰到任何固定物就碎 |
| `goal` | 終點區 `{rect}` |
| `objectives` | 通關目標（全部成立才過）：`{type:"reach"}`、`{type:"collect"}`、`{type:"deliver", tag, zone: rect, hold: 秒}`、`{type:"survive", time: 秒}` |
| `stars` | 星數門檻（墨水用量比例）：`{two: 0.7, three: 0.4}` |
