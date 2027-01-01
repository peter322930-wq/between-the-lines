# 一筆之間（between-the-lines）

線上版：[wujiegames.com/between](https://wujiegames.com/between/)

畫一條線，幫火柴人走到終點。

你畫出來的線會變成有重量的實體（v1.3 起按開始後會受重力掉下來、停穩才定住，兩端要架在東西上）：可以當橋、當斜坡、當牆、擋落石，也可以拿來推東西。火柴人自己會一直往前走，你只能用線幫他。
每關墨水有限，用越少墨水、越少筆畫過關星星越多。一共 10 關，另外有一個隨便畫的沙盒。

我不會寫程式，這個遊戲是用 vibe coding 做的（我講要什麼、AI 寫，我自己玩、自己改方向）。

## 怎麼玩（本機）

用到 ES 模組，要開一個本機網頁伺服器（直接雙擊 html 不行）：

```
cd game
python -m http.server 8000
```

打開 http://localhost:8000/ 。語言照瀏覽器，遊戲裡也可以切（繁中、簡中、英文、日文、韓文）。

不用裝任何套件。進度只存在你自己的瀏覽器（localStorage）。

## 資料夾

```
game/
  index.html
  src/              遊戲程式（純 JavaScript ES 模組，沒有框架）
    physics.js      Matter.js 包裝（固定時間步長）
    drawing.js      畫線 → 變成物理地形（太長會切段、跟火柴人重疊的那段不生成）
    stickman.js     火柴人：沿著地面切線走、判斷能不能爬、撞牆停下
    level.js、objective.js、spawner.js  關卡、過關條件、落石之類的機關
    render.js、ui.js、input.js          畫面、介面、滑鼠和觸控
    scene.js、fx.js 水彩背景；粒子、震動這些回饋（網址加 ?juice=0 可以關掉，過關結果一樣）
    i18n/           五種語言
  img/runner.png    火柴人跑步動畫（8 格，一格 76×96；網址加 #oldrunner 換回線條畫的火柴人）
  levels/           關卡 JSON（加關卡不用改程式，看 levels/README.md）
  vendor/           Matter.js 0.20.0（MIT）、wj-juice.js 和 wj-scene.js（自己寫的打擊感和場景小工具）
tests/
  test_helper.js    在瀏覽器裡用真的指標事件畫線、跑模擬
  solutions.js      每關一種驗證過的解法（有雷！）＋ __regress(1, 10) 一次跑完全部關卡
```

跑回歸測試：開 `index.html?fast=4`，在瀏覽器 console 依序載入 `tests/test_helper.js`、`tests/solutions.js`，再執行 `__regress(1, 10)`。

## 授權

PolyForm Noncommercial 1.0.0，不可商用。個人、學習、非營利的改作都可以，要保留 `LICENSE` 最上面那行 Required Notice。想商用的話開 issue 聊。

嚴格說這不算 OSI 定義的開源，是「公開原始碼」。

物理引擎 [Matter.js](https://github.com/liabru/matter-js) 0.20.0 是 MIT 授權（`game/vendor/matter-LICENSE.txt`），不受上面的不可商用條款限制。

---

## English

A 2D physics puzzle in the browser: draw a line, it becomes a real object with weight (since v1.3 it falls under gravity and settles), and the stick figure walks on it to the goal. 10 levels + sandbox, 5 languages, Matter.js physics. Run with `cd game && python -m http.server 8000`. License: PolyForm Noncommercial 1.0.0 (source-available, non-commercial); Matter.js is MIT.
