// 物理與畫面參數集中在這裡（企劃第七節：參數集中管理）
export const CFG = {
  world: { w: 1600, h: 900, fallMargin: 150 },
  physics: { gravityY: 1, stepMs: 1000 / 120, maxSteps: 6, maxSpeed: 20 },
  line: { thick: 10, sampleDist: 8, simplifyEps: 2.5, minSeg: 3, maxPiece: 40, eraseR: 14, overlapPad: 4, sink: 12, lift: 16, calmV: 0.08, calmW: 0.002, calmSteps: 30, supMove: 6 },
  // groundNy：腳下的面法向量 y 分量大於這個就能走（0.17 ≈ 80° 以內的斜坡、彎線都爬得上去；12-29 主人：陡的、彎的斜線都要能上）
  // wallNx：接近垂直（>約 80°）的面才算牆，停下來
  stickman: { w: 22, h: 50, speed: 2.2, groundNy: 0.17, wallNx: 0.9, stepH: 14, stepLine: 24 },
  // 壓傷：標了 crush 的物件（落石、巨石）用這個相對速度以上撞到火柴人就死；或從上面壓住、而且火柴人腳下有地＝被夾扁
  crush: { speed: 2.5 },
  material: { terrainFriction: 3, lineFriction: 3, lineDensity: 0.01, boxDensity: 0.002, ballDensity: 0.004, rockDensity: 0.003 },
  // 落石：同時最多幾顆、碰到原始地形就碎掉（不會堆在路上擋住火柴人）
  spawn: { maxAlive: 40 },
  // 運輸目標：物件速度低於這個才算「停穩」
  deliver: { restSpeed: 0.35 },
  item: { r: 16 },
  // 自由沙盒的上限（物件＝木箱＋石球；線條碰撞體一段約 2 個）
  sandbox: { maxObjects: 40, maxSticks: 5, maxLineBodies: 1600, box: 46, ball: 24 },
  colors: {
    paper: '#f4f1e8', grid: 'rgba(0,0,0,0.035)', terrain: '#55585c', line: '#2a6fdb', linePreview: 'rgba(42,111,219,0.45)',
    danger: '#d33', goal: '#2a9d4b', noDraw: 'rgba(211,51,51,0.10)', stick: '#111', box: '#a9743b', stone: '#8a8d91',
    rock: '#6f6a64', cargo: '#2a9d4b', item: '#e8b923',
  },
}
