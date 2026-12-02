// =====================================================================
// ui-boot.js —— 5 个关卡页共用的两件"等待 / 遮挡"处理
//
// 为什么是**普通 script** 而不是 ES 模块：
//   关卡页的模块图是 `levelN.js → three.module.min.js(0.65MB) + gloss + items`。
//   模块里的代码要等整张依赖图下载完才执行 —— 而那正是玩家在等的黑屏。
//   普通 script 在解析到它的那一刻就执行，所以加载层能**立刻**出现。
//   放在 </body> 前、模块脚本之前，DOM 已经就绪，气泡也能一起接上。
//
// ① 加载层：关卡一进来要先建十几个 3D 角色（流式构建，8ms/帧），
//    过去这段时间只有一块空背景，看着像坏了。现在盖一层转圈，
//    画面齐了（角色队列建完）由关卡脚本调 window.__uiReady() 撤掉。
//    大字读 <body data-boot="…">：五个关卡页各给一句自己的场景台词，
//    这里不再写死一句通用的「正在准备画面」。
// ② 气泡让位：会话气泡压在上半屏，会盖住花园 / 集市最上面那一排人，
//    手机视口一矮更明显。现在三种情况会自动收起，收起后留头像可点回来：
//      · 换台词后 7 秒自动收起（新台词会自动展开）
//      · 点画面（#stage）任何地方 —— 玩家开始玩了，让路
//      · 点气泡左边的头像 —— 手动收起 / 展开
//    收起时头像上留一个小 💬，点它还能看回来（朗读按钮也在气泡里）。
// =====================================================================
(function boot() {
  'use strict';
  // 脚本万一被放进 <head>：那时 body 还没有，等 DOM 好了再来一遍
  if (!document.body) { document.addEventListener('DOMContentLoaded', boot); return; }
  // 加载层还盖着 → 关卡可以把"每帧只建 8ms"的预算放大（见每个关卡的 frame()）
  window.__uiBooting = true;
  // "画面就绪"的对外信号：关卡拿它对齐计时起点（渲染/建人的时间不算成绩）
  window.__sceneReady = false;

  var TUCK_MS = 7000;     // 同一句挂这么久没人动，就让路
  var STUCK_MS = 12000;   // 这么久还没好 → 文案改成"刷新一下"

  // ---------- 样式 ----------
  var css = [
    // 加载层
    '#bootOv{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;',
    'align-items:center;justify-content:center;gap:15px;text-align:center;padding:0 28px;',
    'background:radial-gradient(ellipse at 50% 42%,#1B1730 0%,#0B0912 74%);color:#EFE9FF;',
    'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif;',
    'transition:opacity .4s ease-out}',
    '#bootOv.off{opacity:0;pointer-events:none}',
    '#bootOv .bootSpin{width:46px;height:46px;border-radius:50%;',
    'border:4px solid rgba(239,233,255,.20);border-top-color:#B79BE8;animation:bootSpin .9s linear infinite}',
    '@keyframes bootSpin{to{transform:rotate(360deg)}}',
    '#bootOv .bootTx{font-size:19px;font-weight:700;letter-spacing:.04em}',
    '#bootOv .bootSub{font-size:14px;line-height:1.6;opacity:.6}',
    // 气泡收起
    '#bubble .face{position:relative;pointer-events:auto;cursor:pointer}',
    '#bubble.tuck .say{opacity:0;transform:translateY(-6px) scale(.97);pointer-events:none;',
    'transition:opacity .22s ease-out,transform .22s ease-out}',
    '#bubble.tuck .face{opacity:.9}',
    '#bubble.tuck .face::after{content:"💬";position:absolute;right:-5px;bottom:-5px;',
    'font-size:12px;line-height:1;background:#fff;border-radius:50%;padding:2px 2px;',
    'box-shadow:0 1px 5px rgba(0,0,0,.4)}',
  ].join('');

  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  // ---------- ① 加载层（越早出现越好） ----------
  // 这一层是五个关卡页共用的，所以大字不能写死 —— 由页面自己给。
  var bootTx = (document.body.getAttribute('data-boot') || '').trim() || '正在准备画面……';
  var ov = document.createElement('div');
  ov.id = 'bootOv';
  ov.innerHTML =
    '<div class="bootSpin"></div>' +
    '<div class="bootTx" id="bootTx"></div>' +
    '<div class="bootSub" id="bootSub">第一次来这里，要多等一两秒</div>';
  ov.querySelector('#bootTx').textContent = bootTx;
  document.body.appendChild(ov);

  var done = false;
  window.__uiReady = function () {
    if (done) return;
    done = true;
    window.__uiBooting = false;
    window.__sceneReady = true;
    window.__sceneReadyAt = performance.now();
    // 记一笔：从导航开始到画面就绪的毫秒数（自检 / 出问题时好定位）
    try { document.body.dataset.bootMs = String(Math.round(performance.now())); } catch (e) {}
    ov.classList.add('off');
    setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 500);
  };
  // 兜底：万一某个关卡忘了调，也不能把人关在加载层里
  setTimeout(function () {
    if (done) return;
    var sub = document.getElementById('bootSub');
    if (sub) sub.textContent = '还在准备…如果一直停在这里，刷新一下就好';
  }, STUCK_MS);
  setTimeout(function () { window.__uiReady(); }, 25000);

  // ---------- ② 气泡让位 ----------
  var bubble = document.getElementById('bubble');
  var txt = document.getElementById('bubbleTxt');
  if (!bubble) return;

  var lastTxt = null, changedAt = 0, visibleSince = 0;
  function tuck(on) { bubble.classList.toggle('tuck', !!on); }

  // 规则只有两条（前面试过带"上限"的三条规则，反而两次把刚展开的气泡又收回去）：
  //   · 同一句台词挂满 7s 没人动 → 收起
  //   · 在画面里点一下（开始玩）→ 立刻收起
  //   · 换新台词 → 自动展开
  // 收起后头像上留一个 💬，点它还能看回来（朗读按钮在气泡里）。
  setInterval(function () {
    var now = performance.now();
    var on = bubble.classList.contains('on');
    var html = txt ? txt.innerHTML : '';
    if (html !== lastTxt) {
      lastTxt = html; changedAt = now; visibleSince = now;
      tuck(false);
    } else if (!on) {
      if (visibleSince && now - changedAt > 2000) { visibleSince = 0; changedAt = 0; }
      return;
    }
    if (changedAt && now - changedAt > TUCK_MS) tuck(true);
    // 自检用：气泡现在的状态
    window.__tuck = {
      on: on, idle: Math.round(now - (changedAt || now)),
      tucked: bubble.classList.contains('tuck'),
    };
  }, 300);

  // 点头像 = 手动收起 / 展开（气泡本体在有些关卡是 pointer-events:none，所以只让头像可点）
  bubble.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('.spk')) return;   // 朗读按钮照旧
    tuck(!bubble.classList.contains('tuck'));
  });

  // 在画面里点一下 → 让路（玩家已经开始玩了）
  var stage = document.getElementById('stage');
  if (stage) stage.addEventListener('pointerdown', function () { tuck(true); }, true);

  // 第 5 关：准备卡一出现，气泡就立刻消失（不然 0.3s 的淡出会和卡片叠在一起）
  var readyEl = document.getElementById('ready');
  if (readyEl && window.MutationObserver) {
    new MutationObserver(function () {
      if (!readyEl.classList.contains('on')) return;
      bubble.style.transition = 'none';
      bubble.classList.remove('on');
      setTimeout(function () { bubble.style.transition = ''; }, 400);
    }).observe(readyEl, { attributes: true, attributeFilter: ['class'] });
  }
})();
