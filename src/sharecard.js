// =====================================================================
// 结果页 = 认知成绩单 —— 整站唯一"给成绩"的地方，也是唯一为【转发】做的一页。
//
// ★ 从零重想（按 2026-09-18 批注）★
//   1. **淡化王国故事**：页面上不再讲剧情，只剩"分数 + 四个维度 + 出处"。
//      王国只留在一个搞笑称号和一句评语里，当调味。
//   2. **回到认知能力**：四个维度用日常词 —— 记忆力 / 洞察力 / 分辨力 / 规划力。
//      不用临床词（不叫"认知域""执行功能"），也不给任何人下结论：
//      这些分数说的是"这一局走得顺不顺"。
//   3. **数字全部真算**：progress.js 记下的这一局，五个关卡合成四个维度。
//      不编造、不补零；没走过的维度写"没走过"，不猜。
//
// ★ 自己给自己上的三条镣铐 ★
//   1. 分数永远落在 55–99 之间 —— 这是游戏，不给人打低分（零挫败）。
//   2. 星级最低 2 星，永不出现空星。
//   3. 默认【不跟任何人比】：副标题说的是"记忆的颜色你抢回来了多少"，
//      不是"你战胜了多少人"。我们手里没有任何常模数据，写一个百分位
//      就等于编一个数据。要看"超过多少人"的版本，网址后面加 ?claim=peer。
//
// ★ 文献 ★ 四维各自的出处直接复用每关「?」弹窗里那份（help.js 的 CONTENT），
//   全站一份，不抄第二遍 —— 抄一遍就会有一边过期。
// =====================================================================
import { ARTIFACTS } from './artifacts.js';
import { fmtTime } from './progress.js';
import { CONTENT } from './help.js';
import { levelRaw, PAR, wrongOf } from './score.js';
import { percentileOf, activeNorm } from './norm.js';


/**
 * 这一局的「用时账」——成绩单上"分数是怎么来的"那一块。
 *   总秒数 = 每关净耗时之和 + 错几次 × 该关罚时（罚时表在 score.js 的 PAR）
 *   只统计**真走过的关**：没走过的关不补零、不猜（和算分同一把尺子）。
 *   perDim[key] = { secs（这一维几关加起来的总用时，含罚时）, pen（其中被罚掉多少） }。
 *   —— 第十二批：原来这里还给"占全程百分之几"，按批注换成显示"选错罚时几秒"。
 */
export function timeStats(s) {
  const keys = ['l1', 'l2', 'l3', 'l4', 'l5'];
  const perLevel = {};
  let base = 0, penalty = 0;
  for (const k of keys) {
    const rec = s.rec?.[k];
    if (!rec) continue;                      // 没走过就是没走过
    const p = PAR[k] ?? {};
    const secs = Number(rec.secs);
    const b = isFinite(secs) && secs > 0 ? secs : (p.par ?? 0);
    const w = wrongOf(k, rec);
    const pen = w * (p.penalty ?? 0);
    perLevel[k] = { secs: Math.round(b), wrong: w, pen: Math.round(pen), used: Math.round(b + pen) };
    base += b; penalty += pen;
  }
  const total = Math.round(base + penalty);

  const perDim = {};
  for (const a of AXES) {
    const lv = a.levels.filter(k => perLevel[k]);
    if (!lv.length) continue;
    perDim[a.key] = {
      secs: lv.reduce((x, k) => x + perLevel[k].used, 0),
      pen: lv.reduce((x, k) => x + perLevel[k].pen, 0),
    };
  }
  return { base: Math.round(base), penalty: Math.round(penalty), total, perLevel, perDim };
}

const FONT = '-apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';

/** 页眉那句话。品牌方要换字，只改这一行。 */
export const BRAND = '记忆不褪色 · 德华安顾来守护';

/**
 * 说法模式：
 *   'colour'（默认）—— "92%"：这一局留下的颜色。不跟人比，不需要任何常模。
 *   'peer'          —— "超过了 X% 的人"：网址后加 ?claim=peer 才切过去。
 *                      **但它只在常模真的存在时才会显示**（见 norm.js）：
 *                      没有常模就算不出百分位，这时候它自动退回 'colour' 的说法，
 *                      绝不拿分数冒充百分位。
 */
export const CLAIM = (() => {
  try {
    return new URLSearchParams(location.search).get('claim') === 'peer' ? 'peer' : 'colour';
  } catch (e) { return 'colour'; }
})();

// ---------------------------------------------------------------
// 分：原始分 0–100（内部算）→ 显示分 55–99（给人看）
// ---------------------------------------------------------------
const FLOOR = 55, CEIL = 99;
const clamp100 = v => Math.max(0, Math.min(100, v));

/** 原始分 → 显示分。永远 55–99：这是游戏，不给人打低分。 */
export const toScore = raw => Math.round(FLOOR + (clamp100(raw) / 100) * (CEIL - FLOOR));

/**
 * 星级 = 5 − 档位（高 = 4–5 星，中 = 2–3 星）。
 * ★ 第十四批改：原来按 `raw / 20` 取整，会和 16 格文案打架 ——
 *   显示分 86–87 是 4 星，但 88 以下都算"中"，于是出现"4 星却说中"。
 *   现在星星直接从档位派生，两处同一把刀，构造上不可能矛盾。
 *   最低仍是 2 星，永远不会出现空星。
 */
export const starsOf = score => (score == null ? null : 5 - tierOf({ score }));
export const starStr = n => '★'.repeat(n) + '☆'.repeat(5 - n);

/**
 * 认知类型（**MECE 版**，第八批按批注重做）
 * ---------------------------------------------------------------
 * 旧版是一条三岔 if（都低 → 四项差 ≤ 8 → 谁最高），有三个洞：
 *   ① **不互斥**：同一份数据能同时满足"都低"和"都平"，只能靠 if 的先后硬分；
 *   ② **不穷尽**：2 高 2 低、3 高 1 低 这些形状没有自己的格子，
 *      全被"最高那一项"吞掉 —— 结构完全不同的两个人拿到同一个类型名；
 *   ③ **混轴**：把"水平"（都低/都高）和"形状"（平不平、谁冒尖）塞进一条链，
 *      于是 54 分是"快乐随缘型"、56 分是"一眼定人型"，差 2 分换一个人设。
 *
 * 现在拆成**两个正交属性**，先水平、后形状；顺序判定 ⇒ 互斥，四类覆盖全部输入 ⇒ 穷尽：
 *
 *   水平（走过项的原始分**均值**）       形状（排序后相邻落差，阈值 8）
 *   ───────────────────────────────      ──────────────────────────────────
 *   强   mean ≥ 75                       flat  最强 − 最弱 ≤ 8          → 均衡
 *   中   55 ≤ mean < 75                  peak  最强 − 第二 ≥ 8          → 单峰（最强那一项）
 *   低   mean < 55                       twin  第二 − 第三 ≥ 8          → 双峰
 *                                        gap   其余（三项在线、一项偏弱）→ 短板
 *
 * 于是"四样都高 / 2 高 2 低 / 3 高 1 低"各归各格：
 *   四样都高        → 强 · 均衡 → 四平八稳型
 *   四高但一项冒尖  → 强 · 单峰 → 那一项的型
 *   2 高 2 低       → 双峰      → 两头冒尖型
 *   3 高 1 低       → 短板      → 三项在线型
 *   四项都低        → 低 · 均衡 → 快乐随缘型
 *   只走了一项      → 单项型（形状还比不出来）
 * 每个组合恰好落一格：`_tools/typecheck.mjs` 把 2401 种组合枚举跑过一遍。
 * （名字仍是好话，说的仍是这一局，不是这个人。）
 */
export const TYPES = {
  // 单峰：最强的那一项说了算
  memory: { key: 'memory', name: '一眼定人型', line: '见过一面就存得住' },
  insight: { key: 'insight', name: '火眼金睛型', line: '差一点点也瞒不过你' },
  judge: { key: 'judge', name: '随机应变型', line: '环境一变，你马上跟上' },
  plan: { key: 'plan', name: '稳扎稳打型', line: '先后次序，你心里有数' },
  // 均衡：四项平的时候，"水平"决定是稳还是随缘
  even: { key: 'even', name: '四平八稳型', line: '四项都在线，不靠单项顶' },
  easy: { key: 'easy', name: '快乐随缘型', line: '不较劲，按自己的节奏来' },
  // 旧版没有的两种形状
  twin: { key: 'twin', name: '两头冒尖型', line: '两项突出，两项留有余地' },
  gap: { key: 'gap', name: '三项在线型', line: '三项在线，一项偏弱 —— 有取有舍' },
  // 兜底：只走了一项
  single: { key: 'single', name: '单项型', line: '只走了一项，形状还比不出来' },
};

/**
 * 四个维度 = 五关合成四轴。
 *   记忆力 = 第 1 关（记脸）+ 第 4 关（隔了三分钟还认得出）
 *   洞察力 = 第 2 关（一堆人里把间谍挑出来）
 *   分辨力 = 第 3 关（长得像的人 + 换了标准还转不转得过来）
 *   规划力 = 第 5 关（五件信物按顺序放回去）
 * 每一维的分数在 score.js 里算（耗时 + 错几次×罚时 vs 达标时长）。
 * say 是每个维度的**四档**评语（分档见 tierOf()）。
 * ★ 写法（批注定的）★ 只讲**这项认知能力厉害在哪、为什么值钱**，
 *   一句都不写游戏里发生了什么（「认错两回」「救出来了」这种）。
 * ★ 第八批：文案由用户自己改过一版 —— 第 1 档是短标签（"过目不忘的记忆力"），
 *   第 2–4 档是句子，最后一档自嘲、好笑。
 *   用户提的"见微知著"（从这一项**推**到他在工作生活里是个什么样的人）
 *   现在由底部那三段承担：ABILITY_WHY / SHAPE / TAIL —— 四档评语只管"这一项好不好"。
 */
export const AXES = [
  {
    key: 'memory', ico: '👧', name: '记忆力', levels: ['l1', 'l4'],
    short: '记忆力',
    // 四档一句话：档位最高的一句最自信，最低的一句自嘲但好笑
    say: [
      '过目不忘的记忆力',
      '优秀的记忆力',
      '良好的记忆力',
      '记不记得住，看心情',
    ],
  },
  {
    key: 'insight', ico: '👁', name: '洞察力', levels: ['l2'],
    short: '辨认和识别',
    say: [
      '火眼金睛的洞察力',
      '细节瞒不过你',
      '抓大放小',
      '难得糊涂',
    ],
  },
  {
    key: 'judge', ico: '🗡️', name: '分辨力', levels: ['l3'],
    short: '特征辨别 · 任务切换',
    say: [
      '明察秋毫的分辨力',
      '黑白分明的分辨力',
      '良好的分辨力',
      '是是非非，何必较真',
    ],
  },
  {
    key: 'plan', ico: '⏳', name: '规划力', levels: ['l5'],
    short: '事件序列 · 时序记忆',
    say: [
      '钟表程序般的规划能力',
      '做事先后顺序，做到心里有数',
      '大方向没错，细节随机应变',
      '计划赶不上变化，随机应变就好',
    ],
  },
];

/** 一关的原始分：没记录返回 null（不猜、不补零）。
 *  算法在 score.js：耗时 + 错几次×罚时，和达标时长比。 */
function rawOf(s, k) {
  if (s.done && !s.done[k]) return null;      // 没走过就是没走过
  const rec = s.rec?.[k];
  if (!rec) return null;
  return clamp100(levelRaw(k, rec));
}

/** 四个维度：没走过的维度 score / raw / stars 全是 null。 */
export function axes(s) {
  return AXES.map(a => {
    const raws = a.levels.map(k => rawOf(s, k)).filter(v => v != null);
    if (!raws.length) return { ...a, raw: null, score: null, stars: null };
    const raw = raws.reduce((x, y) => x + y, 0) / raws.length;
    const score = toScore(raw);
    return { ...a, raw, score, stars: starsOf(score) };
  });
}

/** 综合分：走过的那几轴取平均，再映射到 55–99。一关没走返回 null。 */
export function totalScore(s) {
  const raws = axes(s).map(d => d.raw).filter(v => v != null);
  if (!raws.length) return null;
  return toScore(raws.reduce((x, y) => x + y, 0) / raws.length);
}

/**
 * 这一项落在哪一档（0 最好，3 最普通）。
 *   有常模 → 按"超过了多少比例的玩家"分档（前 20% / 前 40% / 前 70% / 其余）；
 *   没常模 → 按显示分分档（≥90 / ≥80 / ≥70 / 其余）。
 * 一句话评语就是按档位取的，所以两种算法下"话"都对得上"分"。
 */
export function tierOf(d) {
  if (d?.score == null) return 3;
  // 有常模：按"超过了多少比例的玩家"分档（前 20% / 前 40% / 前 65% / 其余）
  const peer = peerOf(d.raw);
  if (peer != null) return peer >= 80 ? 0 : peer >= 60 ? 1 : peer >= 35 ? 2 : 3;
  // 没常模：按显示分分档。★ 档位要按"实际能出现的范围"分 ★
  // 显示分最低只到 ~73（原始分有 40 的地板），拿 70/80/90 分档会让最低那档永远出不来。
  return d.score >= 94 ? 0 : d.score >= 88 ? 1 : d.score >= 81 ? 2 : 3;
}
export const sayOf = d => d.say[tierOf(d)];

/** 形状的落差阈值（原始分）。和旧版"四项差 ≤8 算平"是同一个 8。 */
export const GAP = 8;

/** 水平的两个分界（原始分均值）：强 ≥75、中 ≥55、低 <55。
 *  75 正好是 tierOf 第 1/2 档的分界，55 是旧版"都低"的分界 —— 不新造阈值。 */
export const LEVEL_AT = { strong: 75, low: 55 };

/** 水平：走过项的原始分均值 → 'strong' | 'mid' | 'low' */
export function levelOf(list) {
  const mean = list.reduce((x, d) => x + d.raw, 0) / list.length;
  return mean >= LEVEL_AT.strong ? 'strong' : mean >= LEVEL_AT.low ? 'mid' : 'low';
}

/**
 * 形状：'flat' 均衡 / 'peak' 单峰 / 'twin' 双峰 / 'gap' 短板 / 'single' 单项。
 * ★ 顺序判定 ⇒ 互斥 ★（原始谓词会有重叠：95/60/45 既算"单峰"也算"双峰"，
 *   所以这里第一处落差先断的说了算 —— 单峰优先于双峰，双峰优先于短板。）
 */
export function shapeOf(list) {
  if (list.length < 2) return 'single';
  const v = list.map(d => d.raw).sort((a, b) => b - a);
  if (v[0] - v[v.length - 1] <= GAP) return 'flat';
  if (v[0] - v[1] >= GAP) return 'peak';
  if (v.length >= 3 && v[1] - v[2] >= GAP) return 'twin';
  return 'gap';
}

/** 类型 = 水平 × 形状。走过的那几轴 → 一个类型（一项都没走返回 null）。 */
export function typeFromAxes(list) {
  if (!list.length) return null;
  const by = list.slice().sort((a, b) => b.raw - a.raw);
  switch (shapeOf(list)) {
    case 'single': return TYPES.single;
    case 'peak': return TYPES[by[0].key] ?? TYPES.even;
    case 'twin': return TYPES.twin;
    case 'gap': return TYPES.gap;
    default: return levelOf(list) === 'low' ? TYPES.easy : TYPES.even;   // flat
  }
}

/** 认知类型 = 只看走过的那几轴的**形状**（不是总分）。
 *  一项没走 → null；只走一项 → 单项型（形状还比不出来）。 */
export function ctypeOf(s) {
  return typeFromAxes(axes(s).filter(d => d.raw != null));
}

/** 这一维"超过了多少比例的玩家" —— 只有在常模存在时才算得出来 */
export const peerOf = raw => percentileOf(raw == null ? null : toScore(raw));

/**
 * 右上角那串数字/文字。没走过就写"没走过"。
 * peer 模式**必须**有常模才换说法，否则退回百分比 —— 不拿分数冒充百分位。
 */
export const scoreLabel = d => {
  if (d.score == null) return '没走过';
  const peer = peerOf(d.raw);
  return CLAIM === 'peer' && peer != null ? `超过了 ${peer}% 的人` : `${d.score}%`;
};

/** 常模有没有就绪（给页面上一句小字用） */
export const normReady = () => !!activeNorm();

// ---------------------------------------------------------------
// 「认知能力总结」—— 底部那段总体说明。
//
// ★ 写法（批注定的）★
//   · 只讲**认知能力**：厉害在哪、为什么厉害，一句不写游戏里发生了什么；
//   · 以赞扬为主，但不吹牛：说的是"这项能力在生活里管什么用"；
//   · 三项结构：最强的那一项 + 四项合起来的形状（认知类型）+ 一句总评。
// ---------------------------------------------------------------

/** 每一项"为什么值钱"—— 只讲这项能力在生活里管什么 */
const ABILITY_WHY = {
  memory: '记得住细节的人，在单位在家里都是那个"靠得住"的角色 —— 别人放心把事情交给你',
  insight: '看得出门道的人，往往是最早发现机会、也最早发现问题的那个',
  judge: '分得清、转得快的人，换环境、换角色都不容易被卡住',
  plan: '心里有次序的人，事情再多也不容易乱 —— 这是把日子过顺的那根线',
};

/** 一句总评：跟着类型走，都是好话，也都不空 */
/** 四项合起来是什么形状（不报类型名，只说形状）—— 九种类型各一条 */
const SHAPE = {
  memory: '你的长处比较集中：记人记事这一块最突出。',
  insight: '你的长处比较集中：看细节、看门道最突出。',
  judge: '你的长处比较集中：适应变化最突出。',
  plan: '你的长处比较集中：有条理、有次序最突出。',
  even: '四项都在线，不靠某一项顶着 —— 这是最省力的一种结构。',
  easy: '四项都不冒尖，但你按自己的节奏走 —— 这也是一种稳。',
  twin: '两项明显突出、两项留有余地 —— 你很知道劲儿该往哪儿使。',
  gap: '三项在线、一项偏弱 —— 有取有舍，不要求自己每样都平均用力。',
  single: '只走了一项，形状还比不出来。',
};

const TAIL = {
  memory: '记住人的能力是日常里最常用的一种 —— 这一项靠得住，很多事都会顺。',
  insight: '看得见细节的人，做事不容易漏。',
  judge: '跟得上变化的人，遇到新东西不慌。',
  plan: '心里有先后的人，事情不容易乱。',
  even: '均衡的好处是抗造 —— 哪一项临时掉线，其余几项也接得住。',
  easy: '不跟自己较劲、按自己的节奏来 —— 这是能长期用下去的方式。',
  twin: '长处集中的人，做事有抓手，日子也不累。',
  gap: '知道自己在哪儿强、在哪儿可以让一步 —— 这种人往往走得最远。',
  single: '先不急着下结论 —— 多走几项再看。',
};

export function verdictLines(s) {
  const list = axes(s).filter(d => d.raw != null);
  if (!list.length) return ['这一局没有留下记录 —— 四项能力都还没有数据。'];

  const t = ctypeOf(s);
  const by = list.slice().sort((a, b) => b.raw - a.raw);
  const top = by[0];
  const shape = shapeOf(list);
  const low = levelOf(list) === 'low';
  const out = [];

  // ① 最突出的那一项 + 它为什么值钱
  //    · 双峰（两项并肩）就把两项都点名 —— 只报一项会显得另一项白拿了高分；
  //    · 水平整体偏低时不写"最突出"（四项里没有一个真高），改说"相对最稳" —— 不吹牛。
  out.push(list.length === 1
    ? `你的「${top.name}」拿到 ${top.score}% —— ${ABILITY_WHY[top.key]}。`
    : shape === 'twin'
      ? `四项里最突出的是「${by[0].name}」和「${by[1].name}」（${by[0].score}% / ${by[1].score}%）。${ABILITY_WHY[by[0].key]}。`
      : `${low ? '四项里相对最稳的是' : '四项里最突出的是'}「${top.name}」（${top.score}%）。${ABILITY_WHY[top.key]}。`);

  // ② 四项合起来是什么形状
  // 不再报"认知类型 · X"这个标签（顶部那一块按批注删掉了），只留一句"形状"上的实话。
  if (t) out.push(SHAPE[t.key] ?? SHAPE.even);

  // ③ 一句总评
  // ★ 第八批：原来这里还有第 ④ 句「这只是一个认知锻炼游戏的一次记录，不构成任何评估。」
  //   按批注删掉了 —— 页面上不再有任何免责声明，统一由【测评前的用户协议】覆盖。
  out.push(TAIL[t?.key ?? 'even']);

  // ★ 第十四批修：只走了部分关时，句子里的"四项"要跟着变。
  //   原来只走两关也会说"四项都在线，不靠某一项顶着"——它压根没走过四项。
  const n = list.length;
  return n === 4 ? out : out.map(line => line.replace(/四项/g, `这 ${n} 项`));
}

// ---------------------------------------------------------------
// 一段话的分享文案（朋友圈里没图也能发）
// ---------------------------------------------------------------
export function shareText(s) {
  const total = totalScore(s);
  const t = ctypeOf(s);
  const list = axes(s).filter(d => d.score != null);
  return [
    total == null
      ? '我在《记忆王国》里走了一趟，还没走完。'
      : `我的《记忆王国》认知成绩单：${total} 分，类型「${t.name}」。`,
    list.length ? list.map(d => `${d.name} ${d.score}%`).join(' · ') : '',
    t ? `没跟任何人比，只跟褪色比。（${t.line}）` : '没跟任何人比，只跟褪色比。',
    '你也来试试，看能不能一眼认出小忆公主？',
  ].filter(Boolean).join('\n');
}

/**
 * 成绩单上每张评分卡片「查看文献」要用的分组：每个维度下面挂它那几关的真文献。
 * key 与 AXES 对齐，卡片按钮按它取对应的那一组。
 * why = 这条为什么算数（说人话），cite = 完整引用。
 */
export function litGroups() {
  return AXES.map(a => ({
    key: a.key, name: a.name, ico: a.ico, short: a.short,
    items: a.levels.flatMap(k => (CONTENT[k]?.refs ?? []).map(r => ({
      level: CONTENT[k]?.n ?? '', ...r,
    }))),
  }));
}

// ---------------------------------------------------------------
// 雷达图（网页里和出图共用这一份，保证两边长得一模一样）
// 四条轴 = 菱形（上/右/下/左），所以 n=4 时网格就是一圈套一圈的菱形。
// ---------------------------------------------------------------
/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx,cy 圆心
 * @param {number} R 半径
 * @param {Array<{name:string,raw:number|null,ico:string}>} dims
 * @param {object} o { label: 字号, ring: 网格颜色, fill: 填充色, labelColor, labelGap, dot, line }
 */
export function drawRadar(ctx, cx, cy, R, dims, o = {}) {
  const n = dims.length;
  const ang = i => -Math.PI / 2 + (Math.PI * 2 * i) / n;
  const pt = (i, k) => [cx + Math.cos(ang(i)) * R * k, cy + Math.sin(ang(i)) * R * k];
  const ring = o.ring ?? 'rgba(255,255,255,.16)';

  // 网格：5 圈 + 4 条轴（n=4 时是菱形）
  ctx.strokeStyle = ring;
  ctx.lineWidth = 1.5;
  for (let k = 1; k <= 5; k++) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const [x, y] = pt(i % n, k / 5);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, 1);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
  }

  // 数据多边形
  ctx.beginPath();
  dims.forEach((d, i) => {
    const [x, y] = pt(i, Math.max(.14, (d.raw ?? 0) / 100));
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = o.fill ?? 'rgba(255,138,61,.34)';
  ctx.fill();
  ctx.strokeStyle = o.line ?? '#FF9A3D';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 顶点小圆点
  dims.forEach((d, i) => {
    const [x, y] = pt(i, Math.max(.14, (d.raw ?? 0) / 100));
    ctx.beginPath();
    ctx.arc(x, y, o.dot ?? 6, 0, Math.PI * 2);
    ctx.fillStyle = d.raw == null ? 'rgba(255,255,255,.35)' : (o.line ?? '#FF9A3D');
    ctx.fill();
  });

  // 轴名（画在轴外侧）
  const fs = o.label ?? 26;
  ctx.font = `800 ${fs}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  dims.forEach((d, i) => {
    const [x, y] = pt(i, 1 + (o.labelGap ?? .30));
    ctx.fillStyle = d.raw == null ? 'rgba(255,255,255,.45)' : (o.labelColor ?? '#FFFFFF');
    ctx.fillText(d.name, x, y);
  });
  ctx.textBaseline = 'alphabetic';
}

// ---------------------------------------------------------------
// 出图：1080×2000
// ★ 目标受众偏中老年：海报拉长，字号整体放大、行距留足，
//   缩到手机屏上也看得清，也不会把上一行和下一行读串。
// ---------------------------------------------------------------
/** 把报告画成一条 1080×2000 的海报（内容很长，字号和行距优先） */
export function drawCard(cv, s) {
  const W = 1080, H = 2000, PAD = 88;
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const total = totalScore(s);
  const dims = axes(s);

  // 背景：夜青渐变 + 四团五色光（"褪色"的世界里，颜色是自己抢回来的）
  const bg = ctx.createLinearGradient(0, 0, W * .4, H);
  bg.addColorStop(0, '#0C2B31');
  bg.addColorStop(.55, '#10323A');
  bg.addColorStop(1, '#0A1F2B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (const [c, x, y, r, a] of [
    [ARTIFACTS[0].c, 120, 150, 420, .28],
    [ARTIFACTS[4].c, W - 110, 260, 440, .24],
    [ARTIFACTS[3].c, 150, H - 220, 500, .22],
    [ARTIFACTS[1].c, W - 150, H - 170, 420, .20],
  ]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0'));
    g.addColorStop(1, c + '00');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.textAlign = 'center';

  // 页眉：主题句
  ctx.fillStyle = '#8FE3D6';
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(BRAND, W / 2, 120);

  // 大标题 + 大数字
  ctx.fillStyle = 'rgba(255,255,255,.80)';
  ctx.font = `900 68px ${FONT}`;
  ctx.fillText('认 知 成 绩 单', W / 2, 235);

  const bigNum = total == null ? '--' : String(total);
  ctx.font = `900 180px ${FONT}`;
  const numW = ctx.measureText(bigNum).width;
  ctx.fillStyle = '#FFB05A';
  ctx.fillText(bigNum, W / 2 - 20, 430);
  ctx.font = `900 68px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,.72)';
  ctx.fillText('分', W / 2 - 20 + numW / 2 + 46, 430);

  // 副标题、五色条、认知类型那一块（批注：全部删掉）——
  // 现在标题底下直接就是四维图，版面靠"分数"和"四行评价"撑。

  // 用时那行：分数是怎么挣来的（净耗时 + 错几次的罚时）
  const ts = timeStats(s);
  if (ts.total > 0) {
    const peer = percentileOf(total);
    const parts = [`用时 ${fmtTime(ts.total)}`];
    if (ts.penalty > 0) parts.push(`含选错罚时 ${Math.round(ts.penalty)} 秒`);
    if (peer != null) parts.push(`超过了 ${peer}% 的人`);
    ctx.fillStyle = 'rgba(255,255,255,.86)';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(parts.join(' · '), W / 2, 490);
  }

  // 菱形雷达图（放大：字号和图形都跟着变，不浪费拉长出来的空间）
  drawRadar(ctx, W / 2, 760, 175, dims, { label: 40, labelGap: .32 });

  // 四个维度（每行三行字；行距要够，别让上一行的出处贴上下一行的标题）
  const top = 1048, rowH = 188;
  dims.forEach((d, i) => {
    const y = top + i * rowH;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 54px ${FONT}`;
    ctx.fillText(`${d.ico} ${d.name}`, PAD, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = d.score == null ? 'rgba(255,255,255,.35)' : '#FFB05A';
    ctx.font = `800 50px ${FONT}`;
    ctx.fillText(scoreLabel(d), W - PAD, y);

    ctx.textAlign = 'left';
    if (d.score == null) {
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.font = `600 40px ${FONT}`;
      ctx.fillText('这一项你没走过。', PAD, y + 58);
    } else {
      ctx.fillStyle = '#FFC46B';
      ctx.font = `800 42px ${FONT}`;
      ctx.fillText(starStr(d.stars), PAD, y + 58);
      ctx.fillStyle = 'rgba(255,255,255,.80)';
      // 评语默认 42px；万一长了就等比缩到不超右边界（但不低于 28px）
      const sayX = PAD + 250, sayMax = W - PAD - sayX;
      const say = sayOf(d);
      let saySize = 42;
      ctx.font = `600 ${saySize}px ${FONT}`;
      const sayW = ctx.measureText(say).width;
      if (sayW > sayMax) {
        saySize = Math.max(28, Math.floor(saySize * sayMax / sayW));
        ctx.font = `600 ${saySize}px ${FONT}`;
      }
      ctx.fillText(say, sayX, y + 58);
    }
    ctx.fillStyle = 'rgba(255,255,255,.58)';
    const u = ts.perDim[d.key];
    const useLine = u
      ? `📄 ${d.short} · 用时 ${fmtTime(u.secs)}` + (u.pen > 0 ? ` · 含选错罚时 ${u.pen} 秒` : '')
      : `📄 ${d.short}`;
    // 出处行默认 26px，超宽时同样缩到放得下
    const useMax = W - PAD * 2;
    let useSize = 26;
    ctx.font = `600 ${useSize}px ${FONT}`;
    const useW = ctx.measureText(useLine).width;
    if (useW > useMax) {
      useSize = Math.max(20, Math.floor(useSize * useMax / useW));
      ctx.font = `600 ${useSize}px ${FONT}`;
    }
    ctx.fillText(useLine, PAD, y + 112);
  });

  // 底部：品牌小字（左下）+ 二维码占位（右下）
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,.40)';
  ctx.font = `600 30px ${FONT}`;
  ctx.fillText('认知锻炼游戏《记忆王国》', PAD, H - 100);

  // 二维码占位：正式环境把这块换成正式链接对应的二维码，
  // 尺寸（170×170）和位置（右下角）固定，替换时不动版面。
  {
    const qr = 170;
    const qx = W - PAD - qr;
    const qy = H - 70 - qr;
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.fillRect(qx, qy, qr, qr);
    ctx.strokeStyle = 'rgba(16,50,58,.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.strokeRect(qx + 9, qy + 9, qr - 18, qr - 18);
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(16,50,58,.60)';
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText('二维码', qx + qr / 2, qy + qr / 2 - 4);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('正式环境替换', qx + qr / 2, qy + qr / 2 + 22);
    ctx.textAlign = 'left';
  }
}

/** 画出这张海报并返回 dataURL —— 页面上那张预览图就是它（img 才能长按保存） */
export function cardDataURL(s) {
  const cv = document.createElement('canvas');
  drawCard(cv, s);
  return cv.toDataURL('image/png');
}

/** 存成 PNG。文件名不带任何个人信息。 */
export function saveCard(s, onDone) {
  const cv = document.createElement('canvas');
  drawCard(cv, s);
  cv.toBlob(blob => {
    if (!blob) { onDone?.(false); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '记忆不褪色-认知成绩单.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    onDone?.(true);
  }, 'image/png');
}

/** 复制那段话。clipboard 不可用（http / 旧浏览器）时退回到 textarea。 */
export async function copyShareText(s) {
  const text = shareText(s);
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e2) { return false; }
  }
}
