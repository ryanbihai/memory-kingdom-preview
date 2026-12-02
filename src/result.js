// =====================================================================
// 认知成绩单 —— 独立页面（不再是一层浮层）。
//
// ★ 为什么单独做一页（批注）★
//   浮层是在游戏画面上的一个盒子，看起来像"弹窗"，撑不起"成绩单"这三个字；
//   而这一页是**要发出去的东西**。所以它按分享海报的版式做：
//   同一个底、同一套字号层级、同一个顺序 —— **所见即所得**：
//   页面上看到的版式和「保存海报」存下来那张 1080×2000 海报是同一套颜色和字号层级。
//
// ★ 底部只有两个出口（批注）★ 保存海报 / 再来一次。
//   文献不再是全局一个按钮：每张评分卡片各自带「查看文献」，点开是这一维度的
//   居中弹窗（数据仍来自 sharecard.js 的 litGroups，一处维护）。
//   保存海报改成先预览再保存，二维码占位画在海报图内（见 sharecard.js）。
//
// ★ 文案口径（批注）★
//   · 每一项只讲**这项认知能力厉害在哪、为什么值钱**，不写游戏里发生了什么；
//   · 以赞扬为主，但不吹牛；底部再做一段总体说明。
// =====================================================================
import { summary, clear, fmtTime } from './progress.js';
import { ARTIFACTS } from './artifacts.js';
import {
  BRAND, axes, totalScore, scoreLabel, sayOf, starStr,
  ctypeOf, verdictLines, litGroups, drawRadar, saveCard, cardDataURL,
  timeStats, levelOf, shapeOf,
} from './sharecard.js';
import { percentileOf } from './norm.js';
import { reportRun } from './report.js';
import { buildCopy } from './grid.js';

// 调试/截图用：网址上加 ?run=<base64 的一局记录>，先把它写进 sessionStorage。
// （正式环境用不到；没有这个参数时一行都不执行。）
try {
  const q = new URLSearchParams(location.search).get('run');
  if (q) sessionStorage.setItem('mk.run', atob(q));
} catch (e) { /* 参数不对就当没传 */ }

// 调试/演示用：网址上加 ?grid=HMHM，直接造一局"这一格"的成绩，不用真玩五关。
// 只看 16 格里某一格长什么样的时候用；H = 高（93 分），M = 中（78 分）。
// 顺序固定：记忆 / 洞察 / 分辨 / 规划。没有这个参数时一行都不执行。
try {
  const g = (new URLSearchParams(location.search).get('grid') || '').toUpperCase();
  if (/^[HM]{4}$/.test(g)) {
    const PAR = { l1: 12, l2: 28, l3: 45, l4: 20, l5: 32 };
    const secsFor = (lv, tier) => {
      const score = tier === 'H' ? 93 : 78;
      const raw = (score - 55) / 0.44;               // 显示分 → 原始分
      return +(PAR[lv] * Math.pow(100 / raw, 1 / 0.9)).toFixed(1);   // 原始分 → 用时
    };
    // 第 1、4 关合成"记忆力"，第 5 关是"规划力"
    const tierOfLevel = { l1: g[0], l2: g[1], l3: g[2], l4: g[0], l5: g[3] };
    const run = { id: 'demo-' + g };
    for (const lv in tierOfLevel) {
      run[lv] = { secs: secsFor(lv, tierOfLevel[lv]), wrong: 0, taps: 3, bad: 0 };
    }
    sessionStorage.setItem('mk.run', JSON.stringify(run));
  }
} catch (e) { /* 参数不对就当没传 */ }

const s = summary();
const total = totalScore(s);
const dims = axes(s);
// 用时账：总秒数（含错误罚时）、每一维的秒数与占比
const ts = timeStats(s);
// 「超过了多少人」只在常模真的存在时才算得出来（见 norm.js；现在是 null）
const peerTotal = percentileOf(total);
// 16 格文案：四维各两档 ⇒ 16 种组合，查表。缺一维就返回 null（走旧的简化文案）。
// seed 用总耗时：同一局刷新还是同一版，重开一局换一套说法。
const copy = buildCopy(dims, s.secs);

// ---- 文字 ----
document.getElementById('brand').textContent = BRAND;
document.getElementById('score').textContent = total == null ? '--' : String(total);

// ---- 用时账：分数是怎么来的 ----
// 三个数都是真算的：净耗时、错的次数换来的罚时、以及（有常模时）超过了多少人。
// 没有常模就不画那半句 —— 绝不拿分数冒充百分位（这条写在 sharecard.js 顶上）。
{
  const box = document.getElementById('usebox');
  if (ts.total > 0) {
    box.innerHTML =
      `<div class="ut">用时 ${fmtTime(ts.total)}</div>` +
      (ts.penalty > 0 ? `<div class="up">含选错罚时 ${Math.round(ts.penalty)} 秒</div>` : '') +
      (peerTotal != null ? `<div class="peers">超过了 ${peerTotal}% 的人</div>` : '');
  }
}

// 背景里那四团五色光
document.getElementById('bg').innerHTML = [
  [ARTIFACTS[0].c, '10%', '4%', 320],
  [ARTIFACTS[4].c, '78%', '16%', 300],
  [ARTIFACTS[3].c, '8%', '72%', 320],
  [ARTIFACTS[1].c, '76%', '86%', 300],
].map(([c, x, y, r]) => `<i style="background:${c};left:${x};top:${y};width:${r}px;height:${r}px"></i>`).join('');

// ---- 菱形雷达图（和海报共用 drawRadar，保证两处一模一样）----
{
  const cv = document.getElementById('radar');
  const ctx = cv.getContext('2d');
  const W = 720, H = 600;
  cv.width = W; cv.height = H;
  drawRadar(ctx, W / 2, H / 2 + 6, 195, dims, {
    label: 34, labelGap: .32,
    ring: 'rgba(255,255,255,.20)',
    fill: 'rgba(255,154,61,.32)',
    line: '#FFB05A', dot: 7,
  });
}

// ---- 四个维度：只夸能力，不写游戏行为 ----
document.getElementById('dims').innerHTML = dims.map(d => {
  const u = ts.perDim[d.key];
  return `
  <div class="dim">
    <div class="hd">
      <span class="nm">${d.ico} ${d.name}</span>
      <span class="val${d.score == null ? ' gray' : ''}">${scoreLabel(d)}</span>
    </div>
    ${u ? `<div class="use">用时 ${fmtTime(u.secs)}${u.pen > 0 ? ` · 含选错罚时 ${u.pen} 秒` : ''}</div>` : ''}
    <div class="l2">
      ${d.score == null ? '' : `<span class="st">${starStr(d.stars)}</span>`}
      ${copy ? '' : `<span class="say">${d.score == null ? '这一项没有记录。' : sayOf(d)}</span>`}
    </div>
    <div class="litrow">
      <span class="ref">📄 ${d.short}</span>
      <button class="litOpen" type="button" data-key="${d.key}">查看文献 ›</button>
    </div>
  </div>`;
}).join('');

// ---- 底部：在单位 / 生活中 两段 + 一条行动指导 ----
// 内容全部来自 16 格查表（src/grid.js），一句都不是运行时生成的。
// 四维缺任何一维 → buildCopy 返回 null → 退回旧的三段简化文案。
{
  const sum = document.getElementById('sum');
  if (copy) {
    const block = (title, lines) => `
      <div class="blk">
        <div class="bh">${title}</div>
        ${lines.map((t, i) => `<p class="ln"><i>${'①②③④'[i]}</i>${t}</p>`).join('')}
      </div>`;
    const a = copy.action;
    sum.innerHTML = block('在单位', copy.work) + block('生活中', copy.life) + `
      <div class="act">
        <div class="at">${a.title}</div>
        <div class="ab">${a.primary}</div>
        <div class="alts" hidden>${a.alts.map(t => `<div class="alt">${t}</div>`).join('')}</div>
        <button class="altBtn" type="button">更多方法</button>
        ${copy.replay ? `<div class="rp">${copy.replay.lv} —— ${copy.replay.tip}。</div>` : ''}
      </div>`;
    // 默认只给一条；另外两条收着，点一下展开
    const altBtn = sum.querySelector('.altBtn');
    const alts = sum.querySelector('.alts');
    altBtn.onclick = () => {
      alts.hidden = !alts.hidden;
      altBtn.textContent = alts.hidden ? '更多方法' : '收起';
    };
  } else {
    sum.innerHTML = verdictLines(s).map(t => `<p class="fb">${t}</p>`).join('');
  }
}

// ---- 文献：每张评分卡片一个入口，点开是这一维度的居中弹窗 ----
// 四个维度的文献都从 litGroups() 取，和每关「?」弹窗共用同一份数据。
const groups = litGroups();
const litModal = document.getElementById('litModal');
const litTitle = document.getElementById('litTitle');
const litSub = document.getElementById('litSub');
const litBody = document.getElementById('litBody');
const litClose = document.getElementById('litClose');
const lockScroll = () => { document.body.style.overflow = 'hidden'; };
const unlockScroll = () => { document.body.style.overflow = ''; };

function closeLit() {
  litModal.hidden = true;
  unlockScroll();
}
// 文献原文里用 **...** 标重点，弹窗里渲染成加粗，别让星号露出来。
const mdStrong = t => String(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

function openLit(key) {
  const g = groups.find(x => x.key === key);
  if (!g) return;
  litTitle.textContent = `${g.ico} ${g.name} · 相关文献`;
  litSub.textContent = g.short === g.name ? '' : g.short;
  litSub.style.display = litSub.textContent ? '' : 'none';
  litBody.innerHTML = g.items.map(r => `
    <div class="lit">${r.level} · ${mdStrong(r.why)}<div class="cite">${r.cite}</div></div>`).join('');
  litModal.hidden = false;
  lockScroll();
}
document.querySelectorAll('.litOpen').forEach(b => {
  b.onclick = () => openLit(b.dataset.key);
});
litClose.onclick = closeLit;
litModal.onclick = e => { if (e.target === litModal) closeLit(); };

// ---- 出口一：保存海报（先预览，再保存；海报图内已带二维码占位）----
const btnSave = document.getElementById('btnSave');
const posterModal = document.getElementById('posterModal');
const posterImg = document.getElementById('posterImg');
const posterClose = document.getElementById('posterClose');
const btnSaveImg = document.getElementById('btnSaveImg');

function closePoster() {
  posterModal.hidden = true;
  unlockScroll();
}
btnSave.onclick = () => {
  posterImg.src = cardDataURL(s);
  posterModal.hidden = false;
  lockScroll();
};
posterClose.onclick = closePoster;
posterModal.onclick = e => { if (e.target === posterModal) closePoster(); };
btnSaveImg.onclick = () => saveCard(s, ok => {
  btnSaveImg.textContent = ok ? '已保存 ✓' : '保存失败，长按图片试试';
  setTimeout(() => { btnSaveImg.textContent = '保存图片'; }, 1800);
});

// Esc 关闭：同一时间只会开一个弹窗
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!litModal.hidden) closeLit();
  if (!posterModal.hidden) closePoster();
});

// ---- 出口二：再来一次（清掉这一局的记录，回到封面重走）----
document.getElementById('btnAgain').onclick = () => {
  clear();
  location.href = 'index.html';
};

// 计时上报：把五关各自的用时交给后端（取不到身份就不发，见 report.js）。
reportRun(s);

// 截图/自动化用（把类型、水平、形状、总结原文都挂出来，方便核对口径）
{
  const played = dims.filter(d => d.raw != null);
  window.__result = {
    ready: true, total, peer: peerTotal, time: ts,
    dims: dims.map(d => ({ n: d.name, v: d.score, stars: d.stars, say: d.score == null ? null : sayOf(d) })),
    type: ctypeOf(s)?.name ?? null,
    level: played.length ? levelOf(played) : null,
    shape: played.length ? shapeOf(played) : null,
    sum: verdictLines(s),
    // 16 格：key = 'HHMH' 这样的格号，copy = 实际渲染的三块
    grid: copy?.key ?? null,
    version: copy?.version ?? null,
    copy: copy ? { work: copy.work, life: copy.life, action: copy.action } : null,
  };
}
