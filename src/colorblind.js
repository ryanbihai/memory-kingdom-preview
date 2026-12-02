// =====================================================================
// 色盲 / 色弱安全 —— 颜色永远不许**单独**承担"区分"的任务。
//
// ★ 第八批批注 ★
//   「所有用关卡颜色区分的，请注意色盲色弱用户，尽量避免用他们无法识别的
//     颜色来区分。」
//
// 落到具体代码上只有一条规矩：
//   **两个东西如果只靠颜色不同，那这个"不同"必须同时是"深浅不同"。**
//   因为色相是色盲的人丢掉的那一维，而明度（深/浅、亮/暗）所有人都看得见。
//
// 于是本文件只提供三件事：取发色、算亮度差、在候选里挑一个"亮度拉得开"的。
// 用它的地方：
//   · `level2.js` 的「只差颜色」档干扰项（原来只差发色 + 肤色两个**色相**）
//   · `level4.js` 的假 A（和小忆公主**只差发色**，也是唯一线索）
//   · 其余地方（第 1 关、第 3 关、第 5 关）本来就不靠颜色区分：
//     第 1 关任意两人至少差 3 个特征、第 3 关的标准是形状（耳朵/犄角/眼睛）、
//     第 5 关的信物有图标和名字。第 5 关祭坛的五个坑位更是**按顺序填**的，
//     不需要拿颜色去对号。
// =====================================================================
import { HAIR_BY_ID, luma } from './gloss/gpalette.js';

/** 头发：两档之间至少差这么多亮度（0–1 的明度差，.16 在屏幕上是看得出来的） */
export const MIN_HAIR_LUMA = .16;
/**
 * 肤色：门槛写 .10，但**实测几乎用不上** —— `_tools/colorcheck.mjs` 把 14 条
 * palette 全算了一遍，每条里任意两色的明度差只有 0.002–0.072：整套肤色本来就
 * 是"等明度、换色相"的。也就是说：
 *   ★ 肤色**永远不能单独**承担区分任务 —— 对色盲玩家来说它基本等于没变。
 * 所以第 2 关那一档的"可分"是靠**发色的明度差**保证的，肤色只是正常色觉的额外线索。
 */
export const MIN_SKIN_LUMA = .10;

export const hairHex = id => HAIR_BY_ID[id]?.hex ?? '#2B2422';

/** 两个颜色"亮不亮"差多少 —— 色盲的人看不出色相，但看得出深浅 */
export const lumGap = (hexA, hexB) => Math.abs(luma(hexA) - luma(hexB));

/**
 * 从 pool 里挑一个和 curHex **亮度拉得开**的。
 * 一个都不够（整个池子都很接近）就退而取"亮度差最大"的那个 —— 绝不返回原样。
 * @param {string} curHex 当前颜色的 hex
 * @param {Array} pool 候选值（可以是 id 数组）
 * @param {(v:any)=>string} hexOf 候选值 → hex
 * @param {number} minGap 最小亮度差
 * @param {()=>number} rand 0–1 随机（默认 Math.random，可传种子随机）
 */
export function pickShadeApart(curHex, pool, hexOf, minGap = MIN_HAIR_LUMA, rand = Math.random) {
  const far = pool.filter(v => lumGap(hexOf(v), curHex) >= minGap);
  if (far.length) return far[Math.min(far.length - 1, (rand() * far.length) | 0)];
  let best = pool[0], bestG = -1;
  for (const v of pool) {
    const g = lumGap(hexOf(v), curHex);
    if (g > bestG) { bestG = g; best = v; }
  }
  return best;
}

/**
 * 同上，但候选是下标（肤色就是这样：`palette.colors[i]`）。
 * @param {number} curIx 当前下标
 * @param {number} n 候选下标个数（0..n-1，含 curIx）
 * @param {(i:number)=>string} hexAt 下标 → hex
 */
export function pickShadeIndexApart(curIx, n, hexAt, minGap = MIN_SKIN_LUMA, rand = Math.random) {
  const cur = hexAt(curIx);
  const far = [];
  for (let i = 0; i < n; i++) if (i !== curIx && lumGap(hexAt(i), cur) >= minGap) far.push(i);
  if (far.length) return far[Math.min(far.length - 1, (rand() * far.length) | 0)];
  let best = curIx, bestG = -1;
  for (let i = 0; i < n; i++) {
    if (i === curIx) continue;
    const g = lumGap(hexAt(i), cur);
    if (g > bestG) { bestG = g; best = i; }
  }
  return best;
}

/**
 * "就近，但深浅必须分得开"的**候选名单**：满足两条门槛的，按色距从近到远排好。
 * 为什么要给名单而不是直接给一个：第 4 关的假 A 除了"发色要看得出来"，
 * 还有一条约束 —— **衣服必须和小忆公主一样**（布料颜色是拿发色推出来的，
 * 换了发色就可能跟着变）。名单让调用方可以"优先挑最近的，但要衣服复原得住"。
 */
export function shadeCandidates(curHex, pool, hexOf, { minRGB = .13, minLuma = MIN_HAIR_LUMA } = {}) {
  return pool
    .map(v => ({ v, hex: hexOf(v) }))
    .filter(o => o.hex && o.hex !== curHex)
    .filter(o => lumGap(o.hex, curHex) >= minLuma && rgbDist(curHex, o.hex) >= minRGB)
    .sort((p, q) => rgbDist(curHex, p.hex) - rgbDist(curHex, q.hex))
    .map(o => o.v);
}

/**
 * 候选名单里的第一个（最近的）。一个都没有，就退而取 `明度差 ×2 + 色距` 最大的那个 ——
 * 绝不返回原样。
 */
export function pickNearestShadeApart(curHex, pool, hexOf, opt = {}) {
  const list = shadeCandidates(curHex, pool, hexOf, opt);
  if (list.length) return list[0];
  let far = null, farScore = -1;
  for (const v of pool) {
    const hex = hexOf(v);
    if (!hex || hex === curHex) continue;
    const score = lumGap(hex, curHex) * 2 + rgbDist(curHex, hex);
    if (score > farScore) { farScore = score; far = v; }
  }
  return far;
}

/** 两个 hex 的 RGB 距离（0–1 归一化的三通道欧氏距离） */
export function rgbDist(hexA, hexB) {
  const a = rgbOf(hexA), b = rgbOf(hexB);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
export function rgbOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}
