// story.js — 关卡之间的剧情过渡页
//
// 单页，用 ?at=N 切章节（N = 0..5）。直接开 ?at=4 也要完整显示第 4 章，
// 所以每一章的文字、信物、进度、按钮去向全部写在这张表里，不依赖"从 0 走过来"。
//
// 文案约束：每章 3–5 句、一屏读完；不说健康相关的话；
// 「错 / 失败 / 错误 / 不正确」一个都不出现（设计方案 v3 §9 第 14 条）。

// ---- 五件信物与图标：从 artifacts.js 取，第 5 关和结果页共用同一份 ----------
import { ARTIFACTS, ICONS } from './artifacts.js';

// ---- 六章 -----------------------------------------------------------------
// n       : 章节序号（也是 ?at= 的值）
// eyebrow : 卡片上的小字
// title   : 卡片标题
// body[]  : 正文，一句一段
// have    : 走到这一章末尾为止已经拿到的信物件数
// btn/to  : 主按钮文案与去向
// note    : 主按钮下面的小字（第 4 章用）
const CHAPTERS = [
  {
    n:0, eyebrow:'序章 · 一个褪色的早晨',
    title:'王国失去了颜色',
    body:[
      '记忆王国靠"有人记得"，才有颜色。',
      '有人要在灰雾里，劫走<b class="nm">小忆公主</b>。',
      '赶在他们之前，先记住三位公主的脸。',
    ],
    have:0, btn:'进入第 1 关', to:'level1.html', art:'./art/ch0.png',
  },
  {
    n:1, eyebrow:'热闹集市 · 第二件信物',
    title:'三个间谍，正混在集市里',
    body:[
      '带走她的是三个间谍。',
      '他们混在集市里 —— 队长的画像上有他们的脸。',
      '先记住画像上的三张脸，再去人群里点出那三个间谍。',
    ],
    have:1, btn:'进入第 2 关', to:'level2.html', art:'./art/ch1.png',
  },
  {
    n:2, eyebrow:'三片领地 · 第三件信物',
    title:'要过三片领地，才能到魔王大厅',
    body:[
      '守关人只认一种护卫。',
      '我们的人已经扮成护卫，在里面等你们。',
      '点出守关人要的那三位护卫，才能过这一片。',
    ],
    have:2, btn:'进入第 3 关', to:'level3.html', art:'./art/ch2.png',
  },
  {
    n:3, eyebrow:'魔王大厅 · 第四件信物',
    title:'大厅最深处，站着三个<b class="nm">小忆公主</b>',
    body:[
      '三个<b class="nm">小忆公主</b>，长得都像。',
      '只有一个是真的 —— 认错了，就带不回她。',
      '三个人里，点出<b class="nm">小忆公主</b>。',
    ],
    have:3, btn:'进入第 4 关', to:'level4.html', art:'./art/ch3.png',
  },
  {
    n:4, eyebrow:'封印祭坛 · 第五件信物',
    title:'最后一件事：封印魔王',
    body:[
      '<b class="nm">小忆公主</b>得救了，魔王还在。',
      '五件信物会挨个亮一遍，顺序只亮一次。',
      '按亮过的顺序，一件一件放上去。',
    ],
    have:4, btn:'进入第 5 关', to:'level5.html', art:'./art/ch4.png',
  },
  {
    n:5, eyebrow:'封印祭坛 · 五色归位',
    title:'王国重新有了颜色',
    body:[
      '光从祭坛淌下来，淌过花园、集市、三片领地和镜厅。',
      '魔王缩成一片灰色。',
      '<b class="nm">小忆</b>：「下次我躲哪儿，你都要一眼认出我。」',
    ],
    have:5, btn:'看我的认知成绩单', to:'result.html', art:'./art/ch5.png',
  },
];

// ---- 工具 -----------------------------------------------------------------
const $ = id => document.getElementById(id);
const clampAt = v => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(CHAPTERS.length - 1, Math.max(0, n)) : 0;
};
const currentAt = () => clampAt(new URLSearchParams(location.search).get('at'));

// 章节 → 路由。用 replaceState，翻页不会在浏览器里堆一串历史。
function routeTo(n){
  const url = new URL(location.href);
  url.searchParams.set('at', String(n));
  history.replaceState(null, '', url);
}

// ---- 自适配 ---------------------------------------------------------------
// 一屏必须放得下，而且**优先缩间距、不缩字号**（18px 是红线）。
// 所以：量出正文区真正有多少地方，先按常规间距排一次，
// 放不下就把根上的 data-mode 往下压一级 —— 每一级只动 padding / margin，
// 字号一动不动。
function fit(){
  const root = document.documentElement;
  const main = document.querySelector('main');
  const card = $('card');
  // 卡片是 flex-end 贴底排的，底边永远等于 main 底边，所以量卡片自身高度，
  // 不能再用 bottom - main.top（那样恒等于 box，降级链永远不会触发）。
  const need = () => Math.ceil(card.getBoundingClientRect().height);
  const over = () => need() > main.clientHeight + 1;
  let guard = 0;
  while (over() && guard < 8){
    const m = Number(root.dataset.mode || 0);
    if (m >= 5) break;
    root.dataset.mode = String(m + 1);
    guard++;
  }
  // 最后一档：正文不能钻到按钮底下
  const btnTop = $('btnMain').getBoundingClientRect().top;
  document.body.dataset.textClear =
    $('body').getBoundingClientRect().bottom <= btnTop ? 'yes' : 'no';
  // 记在 body 上，方便自检（EVAL 里直接读）
  document.body.dataset.fit = JSON.stringify({
    mode: Number(root.dataset.mode || 0),
    need: need(), box: main.clientHeight, ok: !over(),
    barTop: Math.round($('bar').getBoundingClientRect().top),
  });
}

// ---- 渲染 -----------------------------------------------------------------
const iconSVG = name => ICONS[name] || '';
let artSeq = 0;

function renderChips(ch){
  const box = $('chips');
  box.innerHTML = '';
  ARTIFACTS.forEach((a, i) => {
    const got = i < ch.have;
    const c = document.createElement('div');
    c.className = 'chip' + (got ? '' : ' locked');
    const col = got ? a.c : 'rgba(42,33,24,.3)';
    c.innerHTML =
      `<div class="sl" style="color:${col}">${got ? iconSVG(a.icon) : '❔'}</div>` +
      `<div class="nm">${got ? a.name : '未收集'}</div>`;
    c.title = got ? a.name : '还没拿到的信物';
    box.appendChild(c);
  });

  const got = Math.min(ch.have, ARTIFACTS.length);
  $('cap').textContent = got === 0
    ? '已收集的信物 · 还一件都没有'
    : `已收集的信物 · ${got} / ${ARTIFACTS.length}`;
}

function renderChapter(n, animate){
  const ch = CHAPTERS[n];

  // 每章一张大图。换图前先预载，避免翻页时闪一下白；
  // 用序号挡掉"连翻两章、上一张图晚到"时把新图盖掉的问题。
  const artEl = $('art');
  artSeq += 1;
  const seq = artSeq;
  const pre = new Image();
  pre.onload = () => {
    if (seq === artSeq) artEl.style.backgroundImage = `url("${ch.art}")`;
  };
  pre.src = ch.art;
  const artNow = getComputedStyle(artEl).backgroundImage;
  if (!artNow || artNow === 'none') artEl.style.backgroundImage = `url("${ch.art}")`;

  $('eyebrow').textContent = ch.eyebrow;
  $('title').innerHTML = ch.title;   // 标题里的名字要带高亮标签
  $('body').innerHTML = ch.body.map(s => `<p>${s}</p>`).join('');
  $('count').textContent = `${ch.have} / 5`;

  renderChips(ch);

  const btn = $('btnMain');
  btn.innerHTML = ch.note
    ? `${ch.btn}<span class="soon-tag">${ch.note}</span>`
    : ch.btn;
  btn.classList.toggle('soon', !!ch.note);
  btn.hidden = !ch.to;

  document.title = `记忆王国 · ${ch.title.replace(/<[^>]+>/g, '')}`;
  document.body.dataset.ch = String(n);
  // 便于自检：当前章节要去哪儿
  document.body.dataset.to = ch.to || '';
  document.body.dataset.btnLabel = ch.btn;

  const card = $('card'), bar = $('bar');
  for (const el of [card, bar]) el.classList.remove('in');
  document.documentElement.dataset.mode = '0';
  fit();
  if (animate){
    requestAnimationFrame(() => {
      for (const el of [card, bar]) el.classList.add('in');
    });
  }
}

// ---- 翻章 -----------------------------------------------------------------
function go(n){
  const t = Math.min(CHAPTERS.length - 1, Math.max(0, n));
  if (t === currentAt()) return;
  routeTo(t);
  renderChapter(t, true);
}
const next = () => go(currentAt() + 1);
const prev = () => go(currentAt() - 1);

// 点左右两半翻章（可点区域铺在内容之下，不抢按钮和链接的点击）
$('zoneL').addEventListener('click', prev);
$('zoneR').addEventListener('click', next);
document.addEventListener('click', e => {
  if (e.target.closest('button, a, .chip')) return;
  if (e.target.closest('.zone')) return;
  // 点卡片空白处：右半边往下走，左半边往回翻
  if (e.clientX > window.innerWidth * 0.34) next(); else prev();
});

document.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); next(); }
  else if (e.key === 'ArrowLeft'){ e.preventDefault(); prev(); }
  else if (e.key === 'Home'){ go(0); }
  else if (e.key === 'End'){ go(CHAPTERS.length - 1); }
});

$('btnMain').addEventListener('click', () => {
  const ch = CHAPTERS[currentAt()];
  if (ch.to) location.href = ch.to;
});

// ---- 启动 -----------------------------------------------------------------
renderChapter(currentAt());
window.addEventListener('resize', () => {
  document.documentElement.dataset.mode = '0';
  fit();
});
