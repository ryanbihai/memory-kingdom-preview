// =====================================================================
// 常模（norm）——「你超过了多少比例的玩家」这句话的唯一依据。
//
// ★ 现在 NORM 是 null：我们手里一条数据都没有，所以这句话【不出现】★
//   结果页默认说的是"记忆的颜色，你自己抢回来的"。
//   网址上加 ?claim=peer 也只会显示百分比，不会显示"超过了多少人" ——
//   因为没有常模就算不出来，硬写就是编一个数。
//
// 常模怎么建（批注里说的"初期一两百个用户"）：
//   1. 先把每局的成绩收起来 —— 游戏里现在没有收集通道，这批数据得从别处来；
//   2. 攒到 minN（默认 200）条之后，把分布算出来填进 NORM：
//        NORM = { n: 214, mean: 79.2, sd: 8.6 }
//      （分位点不规则时也可以给 cuts：[[分数, 百分位], …]，优先用 cuts）
//   3. 填完这一行，结果页上"超过了 X% 的人"就自动亮起来 —— 不需要改别的代码。
// =====================================================================

/** 真实常模。null = 还没有。填上 { n, mean, sd } 或 { n, cuts } 即可生效。 */
export const NORM = null;

/** 只看版式用的**假**常模：只在网址加 ?norm=demo 时加载，绝不当真实数据用 */
export const DEMO_NORM = { n: 214, mean: 79, sd: 8.5, demo: true };

/** 样本数不够就不说"超过了多少人" */
export const MIN_N = 200;

/** 当前生效的常模（没有就返回 null） */
export function activeNorm() {
  try {
    if (new URLSearchParams(location.search).get('norm') === 'demo') return DEMO_NORM;
  } catch (e) { /* 没有 location 就按没有算 */ }
  const n = NORM;
  if (!n) return null;
  if (n.cuts?.length) return n;
  if (!(n.n >= MIN_N) || !isFinite(n.mean) || !isFinite(n.sd) || n.sd <= 0) return null;
  return n;
}

/** 正态分布 CDF 的近似（Abramowitz & Stegun 7.1.26 的 erf 逼近） */
function cdf(z) {
  const t = 1 / (1 + .2316419 * Math.abs(z));
  const d = .3989423 * Math.exp(-z * z / 2);
  let p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

/**
 * 一个分数在常模里的百分位（0–100 的整数），没有常模就返回 null。
 * 上限 99：永远不写"超过了 100% 的人"。
 */
export function percentileOf(score, norm = activeNorm()) {
  if (score == null || !norm) return null;
  let pct;
  if (norm.cuts?.length) {
    const cuts = norm.cuts;
    if (score <= cuts[0][0]) pct = cuts[0][1];
    else if (score >= cuts[cuts.length - 1][0]) pct = cuts[cuts.length - 1][1];
    else {
      for (let i = 1; i < cuts.length; i++) {
        if (score <= cuts[i][0]) {
          const [x0, y0] = cuts[i - 1], [x1, y1] = cuts[i];
          pct = y0 + (y1 - y0) * (score - x0) / (x1 - x0);
          break;
        }
      }
    }
  } else {
    pct = cdf((score - norm.mean) / norm.sd) * 100;
  }
  return Math.max(1, Math.min(99, Math.round(pct)));
}
