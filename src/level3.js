// =====================================================================
// 记忆王国 · 第三关「三片领地」
//
// 科学范式：线索化任务切换（源头是 WCST 威斯康星卡片分类测验）——
// 核心不是"分类"，是【规则换了以后你转不转得过来】。
//
// 玩法：令牌点将
//   去魔王大厅必须穿过三片领地，每片有一位守关人。队列里的战士，
//   你手里有国王的令牌 —— 点谁，谁就出列。看守者会明说这一片要什么样的。
//
// ★ 三片领地 = 三个子关卡，一个场景一场 ★
//   每片领地【只打一场】：换一片领地 = 换一个场景 = 换一条标准，
//   三片合起来正好把「耳朵 → 脑袋 → 眼睛」三层各考一次（顺序每局重排）。
//
// ★ 色盲安全（第八批批注）★ 这一关的"标准"全部是**形状**（兔子耳朵 / 犄角 /
//   眼睛的种类），没有一条标准的判别依据是颜色；三片领地各自的墙色只是气氛，
//   不承担任何区分任务。以后要加新标准，也只能加形状，不能加"挑出红色的那种"。
//   所以场与场之间的按钮是【前往灰烬峡谷】这种"去下一个地方"，
//   不是"下一批" —— 玩家是在赶路，不是在刷批次。
//   （第一版每片领地打三场、同一批人重来三次，看起来像"这一关重复了"。）
//
// ★ 规则明示 ★
//   标准写在顶部胶囊里，还由看守者说出来：玩家永远不会"不知道该找什么"。
//   要考的是【上一片领地留下的习惯】—— 上一场按"犄角"挑，下一场改成
//   "方脑袋"，第一下就容易错。这个现象就是切换代价（switch cost）。
//
// ★ 每场都是新场景、新一批战士 ★
//   每片领地重新抽 3 种耳朵/脑袋/眼睛取值 × 各 3 个 ——
//   于是【每片领地的标准都恰好命中 3 位】，题目永远可解，也永远不歧义。
// =====================================================================
import * as THREE from '../vendor/three.module.min.js';
import { buildGloss, newGRecipe, ensureGParams } from './gloss/grig.js';
import { studioEnv, makeMaterialFactory, dressScene } from './gloss/gmedia.js';
import { createGlossFace } from './gloss/gface.js';
import { makeRng, hashStr } from './rng.js';
import { pinStyle } from './characters.js';
import { installHelp } from './help.js';
import { record } from './progress.js';

// ---------------------------------------------------------------
// 布局
// ---------------------------------------------------------------
const COLS = 3, ROWS = 3;
const CELL_W = 1.05, ROW_STEP = 1.20;
const GARDEN_TOP = 1.05;
const TARGET_H = 1.30;
const EXT = { w: 3.6, h: 4.15, cy: 0.48 };
const HIT_R = 92;
const NEED = 3;                     // 每片领地要点出几位

const facingY = r => GARDEN_TOP - r * ROW_STEP;

// ---------------------------------------------------------------
// 三片领地
// ---------------------------------------------------------------
// 【crest 池里不能有 stubs（小圆角）】2026-09-17 用户批注：
// "小圆角跟耳朵分不清"。它是上游的一套小小的圆钝角，在这个尺寸上
// 既像一小对圆耳朵、又像"没有耳朵"，还会和 bear（圆耳朵）撞车 ——
// 留着它就是给这一层制造歧义。所以整个取值（连名字和调参）一起删掉，
// 池子里只用四种一眼分得开的：三角耳朵 / 圆耳朵 / 兔子耳朵 / 犄角 / 没有耳朵。
const TERRITORIES = [
  {
    id: 'forest', name: '迷雾森林', keeper: '守林人', face: '🌲',
    wall: '#B7CFA0', exposure: 1.16,
    palettes: ['orchard', 'moss', 'lagoon'],
    species: ['bear', 'cat', 'bunny'],
    crests: ['cat', 'bear', 'bunny', 'horns'],
    noses: ['none', 'dot', 'button'],
    intro: '跟上。别掉队。',
    done: '森林放你过去。',
  },
  {
    id: 'canyon', name: '灰烬峡谷', keeper: '风语者', face: '🔥',
    wall: '#E0C3A2', exposure: 1.2,
    palettes: ['ember', 'apricot', 'melon'],
    species: ['monster', 'wildcard'],
    crests: ['horns', 'cat', 'bunny', 'bear'],
    noses: ['beak'],                       // 峡谷的守卫都有喙
    intro: '风大。看清楚了再伸手。',
    done: '过去吧。风替你记着。',
  },
  {
    id: 'sea', name: '遗忘之海', keeper: '摆渡人', face: '🌊',
    wall: '#AFCBD8', exposure: 1.14,
    palettes: ['lagoon', 'harbour', 'mist'],
    species: ['slime', 'rock'],
    crests: ['none', 'cat', 'bear', 'bunny'],
    noses: ['none', 'dot'],
    intro: '海会忘掉一切。你最好记牢一点。',
    done: '上船。别看回头浪。',
  },
];

// 头饰只挑能和头发共存的：beanie / band 是"戴在光头上"的，
// 上游 layout 的 hatBare 会直接把 hasHair 置 false —— 头发整个不画。
//
// 【为什么第二层不用头饰】原本第二层设计成"看头顶戴的"（戴花/戴王冠/
// 系蝴蝶结）。实测不行：上游的 hat 是【刻意做小的装饰】——原注释写着
// flower "quieter"，画出来只有几个像素；crown 也小到会和耳朵混在一起。
// 把它当规则标记用，玩家看到"这一批要戴花的"根本找不到花。
// 唯一够大的是 beanie，但只有一种，凑不出三个取值。
// 所以第二层改成【脑袋的形状】：一眼可辨，而且"看耳朵"→"看脑袋"
// 同样是一次观察方式的切换（头上的零件 → 头本身）。
const HAT_VALS = ['none'];            // 头饰整个停用，避免和规则打架
const BODY_VALS = ['sphere', 'cube', 'rock'];
// 取值名都必须是"一眼看得懂、不会被念成别的意思"的名词：
// 原来 bunny 叫「长耳朵」、horns 叫「长角」—— 中文里「长」既能读 cháng 也能读 zhǎng，
// 玩家会把「长耳朵」读成"长了耳朵的角色"、"长角"读成"长了角的"。
// 所以换成不会读错的叫法：兔子耳朵 / 犄角 / 没有耳朵。
const CREST_NAME = { cat: '三角耳朵', bear: '圆耳朵', bunny: '兔子耳朵', horns: '犄角', none: '没有耳朵' };
const BODY_NAME = { sphere: '圆脑袋', cube: '方脑袋', rock: '棱角脑袋', slime: '软软脑袋' };
// 第三层：眼睛。三款必须【形状完全不是一回事】，名字也不能带"大小"——
// 原来用 bead（小豆眼）+ orb（大圆眼）配一对，实测两者在这个尺寸上都读成
// "小黑点"（用户批注："黑豆眼也是又大又圆，需要与大圆眼区分"）。
// 而且眼睛的绝对大小会跟着头的大小走，"大/小"这种名字本身就不可靠。
// 现在三款是三种【种类】，不是三档大小：
//   星星眼  = 瞳孔是星星
//   圆眼睛  = 睁着的圆眼（有高光）
//   闭着眼睛 = 闭着的眼睛（^^）
// 实测对照图见 _截图/75-眼睛候选对照.png：睁眼 / 闭眼 / 星星，一眼分得开。
const EYE_VALS = ['star', 'orb', 'happy'];
const EYE_NAME = { star: '星星眼', orb: '圆眼睛', happy: '闭着眼睛' };

// 【胶囊里是名词，嘴里念的是话】
// 顶部胶囊要短（"犄角"），但看守者说出来就得是句人话 ——
// 原来是「这片领地的内应，是 犄角 的」——读着别扭，而且像是在通缉自己人。
// 第八批改成守关人开口**挑人**：「我这片领地，选择长犄角的护卫，才能带你过去。」
// 我们的护卫照规矩扮好了，所以选得出来 —— 逻辑闭环。
// （名词同批从「内应」统一成「护卫」，见 文案总表 §0.5。）
// 所以每个取值备两种写法：short 进胶囊和笔记，said 进对白。
const CREST_SAID = {
  cat: '长着三角耳朵的', bear: '长着圆耳朵的', bunny: '长着兔子耳朵的',
  horns: '长犄角的', none: '没有耳朵的',
};
const BODY_SAID = { sphere: '圆脑袋的', cube: '方脑袋的', rock: '棱角脑袋的', slime: '软软脑袋的' };
const EYE_SAID = { star: '眼睛里有星星的', orb: '圆眼睛的', happy: '闭着眼睛的' };
const LAYER_ICO = { crest: '👂', body: '🙂', eyes: '👀' };
// 三层标准的轮换顺序：每片领地错开一格，三片领地各看一次三种组合
const LAYER_ORDER = ['crest', 'body', 'eyes'];

// 犄角和三角耳朵在上游是同一套 outline（都是 'tri'），只靠宽高比区分：
// cat 又宽又正，horns 又窄又外倾。在本关这个尺寸上两者太像
// （用户原话："三角耳朵和犄角的，区分度不够"）。
// 这里把 horns 拉长、靠拢 —— 变成两根又长又细的尖角，和一对宽三角一眼分得开。
// 只调 recipe 的 params，不动上游 crest.js 的 STYLE 表。
const CREST_TUNE = {
  cat: { size: .84, spread: .66 },
  bear: { size: .92, spread: .62 },
  bunny: { size: .98, spread: .40 },
  horns: { size: 1.55, spread: .24 },     // 又长又细又靠拢
  none: {},
};

// ---------------------------------------------------------------
// 舞台
// ---------------------------------------------------------------
const stageEl = document.getElementById('stage');
const fogEl = document.getElementById('fog');
const marksEl = document.getElementById('marks');
const hintEl = document.getElementById('hint');
const noteEl = document.getElementById('note');
const noteTxt = document.getElementById('noteTxt');
const verdictEl = document.getElementById('verdict');
const verdictTxt = document.getElementById('verdictTxt');
const bubbleEl = document.getElementById('bubble');
const bubbleWho = document.getElementById('bubbleWho');
const bubbleTxt = document.getElementById('bubbleTxt');
const bubbleFace = document.getElementById('bubbleFace');
const tokenEl = document.getElementById('tokenFly');
const tauntsEl = document.getElementById('taunts');
const btnMain = document.getElementById('btnMain');
const barNote = document.getElementById('barNote');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const dressed = dressScene(scene, renderer, { shadows: 'wall', span: 9, wallZ: .55 });
const materialFor = makeMaterialFactory(studioEnv(renderer));
const camera = new THREE.PerspectiveCamera(26, 1, .1, 100);

// ---------------------------------------------------------------
// 造人
// ---------------------------------------------------------------
function makeRecipe(seed, T, crestVal, bodyVal, eyeVal, rng) {
  const r = newGRecipe(seed);
  r.species = T.species[(rng.next() * T.species.length) | 0];
  r.stance = null;
  r.palette = T.palettes[(rng.next() * T.palettes.length) | 0];
  ensureGParams(r);

  r.parts.crest.params.style = crestVal;
  // 犄角要靠 params 拉开和三角耳朵的距离，见 CREST_TUNE
  const tune = CREST_TUNE[crestVal];
  if (tune) {
    if (tune.size != null) r.parts.crest.params.size = tune.size;
    if (tune.spread != null) r.parts.crest.params.spread = tune.spread;
  }
  r.parts.hat.params.style = 'none';        // 头饰会给规则添乱，整个关掉
  r.body = bodyVal;                          // ensureGParams 之后覆盖才生效
  r.parts.nose.params.style = T.noses[(rng.next() * T.noses.length) | 0];
  // 五官收窄到友好的一档（同 characters.js 的思路，但这里保留物种性格）
  // 眼睛由第三层标准指定；嘴/眉/腮红仍是自由噪声
  r.parts.eyes.params.style = eyeVal;
  pinStyle(rng, r, 'mouth', 'style', ['smile', 'cat', 'flat']);
  pinStyle(rng, r, 'brows', 'style', ['none', 'round', 'flat']);
  pinStyle(rng, r, 'blush', 'style', rng.chance(.6) ? 'round' : 'none');
  pinStyle(rng, r, 'specs', 'style', 'none');   // 战士不戴眼镜：那是第二关间谍的记号
  return r;
}

function shuffle(a) {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

// ---------------------------------------------------------------
// 座位
// ---------------------------------------------------------------
const slots = [];
function layOut() {
  slots.length = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    slots.push({
      i: slots.length,
      x: (c - (COLS - 1) / 2) * CELL_W,
      floorY: facingY(r),
      built: null, holder: null, recipe: null, life: null,
      height: 1, width: 1, scaleBase: 1, feetLocal: 0,
      phase: Math.random() * 20, rate: .85 + Math.random() * .35,
      reveal: 0, lift: 0, picked: false, wrong: false, out: false,
    });
  }
}

function clearSlot(s) {
  if (!s.built) return;
  scene.remove(s.holder);
  s.built.group.traverse(o => o.geometry?.dispose());
  s.built = null; s.life = null; s.holder = null;
}

function buildSlot(s) {
  clearSlot(s);
  const built = buildGloss(s.recipe, { materialFor });
  const B = built.bounds;
  const holder = new THREE.Group();
  holder.add(built.group);
  scene.add(holder);
  s.built = built; s.holder = holder;
  s.height = B.h; s.width = B.w; s.feetLocal = B.minY;
  // 只按高度归一化是不够的：monster 那类宽体生物会横向涨出格子，
  // 一排三个人挤成一团。宽度也要各管各的。
  s.scaleBase = Math.min(TARGET_H / B.h, (CELL_W * 1.06) / B.w);
  s.life = createGlossFace(built, { gaze: true });
}

let queue = [];

// ---------------------------------------------------------------
// 状态
// ---------------------------------------------------------------
const G = {
  phase: 'idle',       // idle | pick | done | finished
  t: 0,
  terr: 0,             // 第几片领地
  layerFor: ['crest', 'body', 'eyes'],   // 每片领地考哪一层（开局重排）
  rule: null,          // { key, val, layer, short, ico }
  picked: 0,
  taps: [],            // 本场所有点击的对错（用于算持续错误）
  errors: 0,
  log: [],             // 每片领地一条记录
  t0: 0,
};

const setHint = t => { hintEl.textContent = t || ''; };
function say(who, txt, face) {
  bubbleWho.textContent = who; bubbleTxt.innerHTML = txt;
  if (face) bubbleFace.textContent = face;
  bubbleEl.classList.add('on');
}
const hideBubble = () => bubbleEl.classList.remove('on');
function verdict(txt, good) {
  verdictTxt.textContent = txt; verdictTxt.className = good ? 'good' : '';
  verdictEl.classList.add('on');
  clearTimeout(verdict._t);
  verdict._t = setTimeout(() => verdictEl.classList.remove('on'), good ? 1500 : 950);
}
function note(html) {
  noteTxt.innerHTML = html;
  noteEl.classList.add('on');
}
const hideNote = () => noteEl.classList.remove('on');

/** 标准条：这一批要挑什么样的。明示，而且换批时翻一下让人看见。 */
const stdEl = document.getElementById('standard');
const stdVal = document.getElementById('stdVal');
const stdIco = document.getElementById('stdIco');
function showStandard(rule, flip = true) {
  stdVal.textContent = rule ? rule.short : '—';
  stdIco.textContent = rule ? rule.ico : '👂';
  if (!flip) return;
  stdEl.classList.remove('flip');
  void stdEl.offsetWidth;
  stdEl.classList.add('flip');
  setTimeout(() => stdEl.classList.remove('flip'), 700);
}

const _v = new THREE.Vector3();
function toScreen(x, y) {
  _v.set(x, y, 0).project(camera);
  return { x: (_v.x + 1) / 2 * stageEl.clientWidth, y: (1 - _v.y) / 2 * stageEl.clientHeight };
}

function popMark(s, ok) {
  const p = toScreen(s.x, s.floorY + TARGET_H * 1.02);
  const el = document.createElement('div');
  el.className = 'mark ' + (ok ? 'ok' : 'no');
  el.textContent = ok ? '✓' : '✗';
  el.style.left = p.x + 'px';
  el.style.top = p.y + 'px';
  marksEl.appendChild(el);
  // 停久一点：40–60 岁看清"✓ 还是 ✗"需要时间，900ms 太短
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ok ? 1400 : 1500);
}

function flyToken(s) {
  const p = toScreen(s.x, s.floorY + TARGET_H * .55);
  tokenEl.style.transition = 'none';
  tokenEl.style.left = '50%';
  tokenEl.style.top = '100%';
  tokenEl.classList.remove('go');
  tokenEl.classList.remove('show');
  void tokenEl.offsetWidth;                 // 强制回流，否则起点不生效
  tokenEl.style.transition = '';
  tokenEl.classList.add('show');
  tokenEl.style.left = p.x + 'px';
  tokenEl.style.top = p.y + 'px';
  setTimeout(() => { tokenEl.classList.remove('show'); }, 420);
}

// ---------------------------------------------------------------
// 一片领地 = 一个场景 = 一场
// ---------------------------------------------------------------
/** 进这一片领地：换场景配色、换一批战士、换一条标准，然后【立刻开始】
 *  —— 不再等用户点「开始」。开场白来得及说，标准也已经写在顶部胶囊里了。 */
function startTerritory(idx) {
  const T = TERRITORIES[idx];
  G.terr = idx; G.picked = 0; G.errors = 0; G.taps = [];
  hideNote(); verdictEl.classList.remove('on');
  tauntsEl.querySelectorAll('.taunt').forEach(e => e.remove());

  // 场景配色换成这片领地的
  renderer.toneMappingExposure = T.exposure;
  if (dressed?.wall) dressed.wall.material.color.set(T.wall);
  scene.background?.set?.(T.wall);

  // ---- 抽标准：这一片领地考哪一层，三层轮流，顺序每局重排 ----
  const crestVals = shuffle(T.crests).slice(0, Math.min(3, T.crests.length));
  const bodyVals = shuffle(BODY_VALS).slice(0, 3);
  const eyeVals = shuffle(EYE_VALS).slice(0, 3);
  while (crestVals.length < 3) crestVals.push(crestVals[0]);
  const crestPool = shuffle(crestVals.flatMap(v => [v, v, v]));
  const bodyPool = shuffle(bodyVals.flatMap(v => [v, v, v]));
  const eyePool = shuffle(eyeVals.flatMap(v => [v, v, v]));
  const ruleSet = {
    crest: crestVals.map(v => ({ key: 'crest', val: v, layer: 'crest', short: CREST_NAME[v], said: CREST_SAID[v], ico: LAYER_ICO.crest })),
    body: bodyVals.map(v => ({ key: 'body', val: v, layer: 'body', short: BODY_NAME[v], said: BODY_SAID[v], ico: LAYER_ICO.body })),
    eyes: eyeVals.map(v => ({ key: 'eyes', val: v, layer: 'eyes', short: EYE_NAME[v], said: EYE_SAID[v], ico: LAYER_ICO.eyes })),
  };
  const pool = ruleSet[G.layerFor[idx] ?? 'crest'];
  G.rule = pool[(Math.random() * pool.length) | 0];

  // ---- 造九位战士 ----
  const rng = makeRng((Math.random() * 1e9) | 0);
  slots.forEach((s, i) => {
    s.recipe = makeRecipe((Math.random() * 1e9) | 0, T,
      crestPool[i], bodyPool[i], eyePool[i], rng);
    s.reveal = 0; s.lift = 0; s.picked = false; s.wrong = false; s.out = false;
    clearSlot(s);
  });
  queue = slots.slice();

  showStandard(G.rule, idx > 0);          // 上一片领地的标准 → 翻一下，让人看见换了
  btnMain.hidden = true;
  barNote.textContent = '';
  setHint(`点出这 ${NEED} 位护卫`);
  G.phase = 'pick'; G.t0 = performance.now();

  // 开场白先说，1.6 秒后同一个气泡换成"这一片要什么样的" ——
  // 但那 1.6 秒里玩家已经可以点了（可以不看，顶部胶囊里写着）。
  // 句子报【地名】而不是"这片领地"，念出来才是人话：
  //   「我这片领地，选择长犄角的护卫，才能带你过去。」
  const mine = idx;
  say(T.keeper, T.intro, T.face);
  setTimeout(() => {
    if (G.terr !== mine || G.phase !== 'pick' || G.picked > 0) return;
    say(T.keeper, `我这片领地，选择<b>${G.rule.said}护卫</b>，才能带你过去。`, T.face);
  }, 1600);
}

// ---------------------------------------------------------------
// 点将
// ---------------------------------------------------------------
/** 读一个角色在某条规则维度上的取值。body 不在 parts 里，单独取。 */
const readFeature = (r, key) => key === 'body' ? r.body : r.parts[key].params.style;
function matches(s, rule) {
  return readFeature(s.recipe, rule.key) === rule.val;
}

function pick(s) {
  if (G.phase !== 'pick' || s.picked) return;
  const ok = matches(s, G.rule);
  flyToken(s);
  popMark(s, ok);

  G.taps.push(ok);

  if (ok) {
    s.picked = true; s.out = true; G.picked++;
    s.lift = .26;
    s.life?.setFace('happy');
    if (G.picked >= NEED) finishTerritory();
  } else {
    G.errors++;
    s.wrong = true;
    s.life?.setFace('surprised');
    setTimeout(() => { s.wrong = false; s.life?.setFace('idle'); }, 900);
    verdict('……再看看', false);
    taunt(s);
  }
}

// 点错时被点的那位自己开口。
//
// ★ 第八批第三批批注：「当要挑选三角耳朵的时候，如果点击长犄角的角色，
//   它会说『我这是耳朵，不是三角的』这个句子不通，要改为『我这是犄角，不是耳朵』」★
//
// 根因：上一版台词是按【你正在找的那个取值】配的（TAUNT_BY_VAL[G.rule.val]）——
// 于是"找三角耳朵"这一片领地里，**每一位**被点错的战士都念同一句话，
// 而那句话是照着"某个长着别的耳朵的人"写的：点到长犄角的，他头上根本没有耳朵。
//
// 现在台词由【他实际长的是什么】+【你在找什么】两个值拼出来，句子永远成立：
//   找三角耳朵、点到犄角     → 「我这是犄角，不是三角耳朵。」
//   找圆脑袋、点到棱角脑袋   → 「我这是棱角脑袋，不是圆脑袋。」
// 笑点还在（他知道你在找什么），只是不再说假话。
const NAME_BY_LAYER = { crest: CREST_NAME, body: BODY_NAME, eyes: EYE_NAME };
const TAUNT_FRAMES = [
  (mine, want) => `我这是${mine}，不是${want}。`,
  (mine, want) => `看清楚 —— 我这是${mine}，不是${want}。`,
  (mine, want) => `${want}？我这是${mine}。`,
  (mine, want) => `你再看看，我这是${mine}。`,
];
// 万一以后加了新取值、这里没配到 —— 退回三句不挑特征的
const TAUNT_GENERIC = [
  '再看一眼嘛，我又不咬人。',
  '你是不是把我和他弄混了？',
  '我可什么都没干啊。',
];

function taunt(s) {
  // 他实际长的什么 + 你在找什么，两个值拼一句话
  const mineVal = readFeature(s.recipe, G.rule.key);
  const mine = (NAME_BY_LAYER[G.rule.layer] ?? {})[mineVal];
  const want = G.rule.short;
  const text = (mineVal === 'none' && G.rule.layer === 'crest')
    ? `我头上什么都没长，哪来的${want}？`
    : (mine ? TAUNT_FRAMES[s.i % TAUNT_FRAMES.length](mine, want)
            : TAUNT_GENERIC[s.i % TAUNT_GENERIC.length]);
  const p = toScreen(s.x, s.floorY + TARGET_H * .92 + s.lift);
  const el = document.createElement('div');
  el.className = 'taunt';
  el.textContent = text;
  tauntsEl.appendChild(el);
  const bw = el.offsetWidth, bh = el.offsetHeight;
  const x = Math.max(bw / 2 + 8, Math.min(stageEl.clientWidth - bw / 2 - 8, p.x));
  const y = Math.max(bh + 8, p.y);
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 1900);
}

function finishTerritory() {
  G.phase = 'done';
  const T = TERRITORIES[G.terr];
  const firstThree = G.taps.slice(0, 3).filter(Boolean).length;
  G.log.push({
    terr: T.name, layer: G.rule.layer, rule: G.rule.short,
    errors: G.errors, firstThree, firstTapOk: G.taps[0] ?? null,
  });

  setTimeout(() => {
    hideBubble();
    verdict('三位护卫都找到了！', true);
    // 军师的笔记：每片领地一句，第 2 句点出"规则换了"这件事。
    // 写法要像人说话：主语是地名，标准用名词（胶囊里那个）。
    const tell = G.terr === 0
      ? `${T.name}认的是<b>${G.rule.short}</b>的 —— 你跟得很快。`
      : G.terr === 1
        ? `换到${T.name}，认的成了<b>${G.rule.short}</b>的 —— 和刚才是两回事了。学会了的事，有时候也得重新学一遍。`
        : `最后一片是${T.name}，认的是<b>${G.rule.short}</b>的。现在你明白了。`;
    note(tell);

    setTimeout(() => {
      hideNote();
      stageEl.classList.remove('faded'); stageEl.classList.add('solved');
      say(T.keeper, T.done, T.face);
      btnMain.hidden = true;
      if (G.terr < TERRITORIES.length - 1) {
        // ★ 批注（第九批）：「第三关每一关之间，用户不知道该做什么（点完了，但是不知道点下一领地按钮），
        //   不需要放"下一领地"按钮，用户通过一个子关卡就直接去下一关」。
        //   所以这里不再出按钮：念完守关人这句送行话就自己赶路，中间用底栏一行字交代"正要去哪儿"——
        //   等待也不再是"空白"，玩家知道有事在发生。
        const nx = TERRITORIES[G.terr + 1];
        barNote.textContent = `前面就是${nx.name}`;
        setTimeout(() => {
          if (G.phase !== 'done') return;          // 已经点过什么就别再跳
          barNote.textContent = '';
          stageEl.classList.add('faded'); stageEl.classList.remove('solved');
          startTerritory(G.terr + 1);
        }, 2400);
      } else {
        // 最后一片领地：照旧留一个出口按钮（全站"每关结束只有一个出口"那条规矩）。
        // 自动赶路只发生在**子关卡之间**，不发生在关卡结束。
        btnMain.hidden = false;
        btnMain.textContent = '前往魔王大厅';
        // 第三件信物在这里到手 —— 原来只有第 2、4 关在关内点名信物，
        // 第 1、3、5 关没有，故事页"已收集 N / 5"就来得没头没尾（第八批：理顺故事线）。
        setTimeout(() => say(T.keeper, '<b>应变之剑</b>，归你了。前面就是魔王大厅。', T.face), 1400);
        G.phase = 'finished';
        // 记进这一局的档案：最后那张通关证书要用
        const errAll = G.log.reduce((a, e) => a + (e.errors || 0), 0);
        record('l3', {
          taps: G.log.length * NEED + errAll,
          wrong: errAll,
          secs: +((performance.now() - G.runT0) / 1000).toFixed(1),
        });
      }
    }, 2100);
  }, 500);
}

// ---------------------------------------------------------------
// 逐帧
// ---------------------------------------------------------------
function placeSlot(s) {
  if (!s.holder) return;
  const sc = s.scaleBase * s.reveal;
  const out = s.picked ? .30 : 0;
  s.holder.scale.setScalar(sc);
  s.holder.position.set(s.x, s.floorY + s.lift + out - (1 - s.reveal) * .18 - s.feetLocal * sc, 0);
}

function animateSlot(s, t, dt) {
  if (!s.built || !s.holder) return;
  s.reveal += (1 - s.reveal) * Math.min(1, dt * 7);
  if (s.reveal < .015) { s.holder.visible = false; return; }
  s.holder.visible = true;

  const own = t * s.rate + s.phase;
  const head = s.life.update(own, dt);

  const targetLift = s.picked ? .10 : 0;
  s.lift += (targetLift - s.lift) * Math.min(1, dt * 7);
  placeSlot(s);

  const sy = 1 + Math.sin(own * 1.8) * .008;
  const sc = s.scaleBase * s.reveal;
  s.holder.position.x = s.x + Math.sin(own * .55) * .008;
  // 错判的人往旁边让半步
  if (s.wrong) s.holder.position.x += Math.sin(t * 22) * .012;
  s.holder.scale.set(sc / Math.sqrt(sy), sc * sy, sc / Math.sqrt(sy));

  const hd = s.built.head;
  hd.position.set(head.x, hd.userData.restY + head.y, 0);
  hd.rotation.set(head.pitch, head.yaw, head.rot);
}

let last = performance.now();
let dist = 12;
function frame(now = performance.now()) {
  const t = now / 1000, dt = Math.max(0, Math.min(.1, (now - last) / 1000));
  last = now;

  if (queue.length) {
    // 加载层还盖着的时候（__uiBooting）把预算放大到 60ms —— 这一屏玩家本来就看不到，
    // 但建人本身实测只花 376ms / 5 帧 —— 放大预算只是顺手，它不是启动慢的主因
    // （主因是模块解析执行 + 关卡初始化，见 README ㉝）。
    // 加载层撤掉之后回到 8ms/帧。
    const until = performance.now() + (window.__uiBooting ? 60 : 8);
    do { buildSlot(queue.shift()); } while (queue.length && performance.now() < until);
  }
  // 角色都建完了 → 撤掉加载层（__uiReady 幂等，每帧叫一次没关系）
  if (!queue.length && window.__uiReady) window.__uiReady();
  // ★ 这一关的成绩从第一片领地"画面建好"起算（批注：渲染画面的时间不能算）
  if (!G.readyAt && window.__sceneReady === true) {
    G.readyAt = performance.now(); G.runT0 = G.readyAt; G.t0 = G.readyAt;
    G.t = 0;                     // 相位钟从这一帧的 0 起走
  }

  for (const s of slots) animateSlot(s, t, dt);

  camera.position.set(0, EXT.cy, dist);
  camera.lookAt(0, EXT.cy, 0);
  renderer.render(scene, camera);
}

const MIN_FRAME_MS = 1000 / 30;
let lastDraw = -1e9;
function loop() {
  const now = performance.now();
  if (now - lastDraw < MIN_FRAME_MS - .5) return;
  lastDraw = now;
  frame(now);
}

function fit() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  const aspect = w / Math.max(1, h);
  const tanV = Math.tan(26 * Math.PI / 360);
  dist = Math.max((EXT.h / 2) / tanV, (EXT.w / 2) / (tanV * aspect)) + 1;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

// ---------------------------------------------------------------
// 输入
// ---------------------------------------------------------------
function pickAt(clientX, clientY) {
  const r = stageEl.getBoundingClientRect();
  const px = clientX - r.left, py = clientY - r.top;
  let best = null, bestD = Infinity;
  for (const s of slots) {
    // 进场是"边建边冒出来"的：还没建好、或者才淡入一半的人不算命中，
    // 否则点到一片空气也会算中（没有「开始」这道门之后，前 1 秒是能点的）
    if (!s.built || s.reveal < .5) continue;
    const p = toScreen(s.x, s.floorY + TARGET_H * .5);
    const d = Math.hypot(p.x - px, p.y - py);
    if (d < bestD) { bestD = d; best = s; }
  }
  return bestD <= HIT_R ? best : null;
}

let down = null;
stageEl.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, moved: 0 }; });
stageEl.addEventListener('pointermove', e => {
  if (down) down.moved += Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y);
});
stageEl.addEventListener('pointerup', e => {
  const d = down; down = null;
  if (!d || d.moved > 8 || G.phase !== 'pick') return;
  const s = pickAt(e.clientX, e.clientY);
  if (s) pick(s);
});

btnMain.onclick = () => {
  // 走完三片领地 → 去剧情页（第 3 章之后）
  if (G.phase === 'finished') { location.href = 'story.html?at=3'; return; }
  if (G.phase === 'restart') { newGame(); return; }
  stageEl.classList.add('faded'); stageEl.classList.remove('solved');
  startTerritory(G.terr + 1);
};

document.getElementById('bubbleSpk').onclick = () => {
  try {
    const u = new SpeechSynthesisUtterance(bubbleTxt.textContent);
    u.lang = 'zh-CN'; speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* 不可用就静默 */ }
};

// ---------------------------------------------------------------
// 启动
// ---------------------------------------------------------------
/** 重开一整关：三层标准的出场顺序每局重排（玩过的人背不出顺序） */
function newGame() {
  G.layerFor = shuffle(LAYER_ORDER);
  G.log = [];
  G.terr = 0;
  G.runT0 = performance.now();
  G.buildT0 = G.runT0;            // 建人开始；只用来量"被排除掉的等待"
  stageEl.classList.add('faded'); stageEl.classList.remove('solved');
  startTerritory(0);
}

layOut();
fit();
newGame();
frame(performance.now());
renderer.setAnimationLoop(loop);
addEventListener('resize', fit);

// 调试入口
window.__l3 = {
  G, slots, scene, camera, renderer, frame, pick, matches,
  reset: () => newGame(),
  /** 强制同步建完，截图 / 自动化用 */
  flush() {
    for (const s of slots) if (s.recipe && !s.built) buildSlot(s);
    queue = [];
    for (const s of slots) s.reveal = 1;
  },
  toTerritory(i) { startTerritory(i); this.flush(); return 'ok'; },
  toPick() { this.flush(); return 'ok'; },
  showRule: () => G.rule && `${G.rule.key}=${G.rule.val} (${G.rule.layer})`,
  /** 临时把所有人的头饰换成同一种，用来判断这个记号到底看不看得见 */
  forceHat(style, size) {
    for (const s of slots) {
      s.recipe.parts.hat.params.style = style;
      if (size != null) s.recipe.parts.hat.params.size = size;
      buildSlot(s);
      s.reveal = 1;
    }
    queue = [];
    return 'ok';
  },
  /** 临时把眼睛换成指定的几种（一行一种），用来判断这几种到底分不分得开 */
  forceEyes(list) {
    slots.forEach((s, i) => {
      s.recipe.parts.eyes.params.style = list[i % list.length];
      buildSlot(s);
      s.reveal = 1;
    });
    queue = [];
    return slots.map(s => s.recipe.parts.eyes.params.style).join(',');
  },
  /** 直接答完这一片领地 */
  autoSolve() {
    if (G.phase !== 'pick') return 'not picking';
    for (const s of slots) {
      if (G.picked >= NEED) break;
      if (matches(s, G.rule) && !s.picked) pick(s);
    }
    return 'ok';
  },
  /** 把守关人那句标准再念一遍（原来是底部那个调试按钮）
   *  玩家看到的"标准"一直是画面上的 pill（#standard），所以删按钮没丢玩家功能。 */
  sayStandard() {
    if (G.phase === 'pick' && G.picked === 0) {
      const T = TERRITORIES[G.terr];
      say(T.keeper, `我这片领地，选择<b>${G.rule.said}护卫</b>，才能带你过去。`, T.face);
    }
    return 'ok';
  },
  stats: () => ({
    phase: G.phase, terr: G.terr,
    rule: G.rule && { key: G.rule.key, val: G.rule.val, layer: G.rule.layer, short: G.rule.short },
    layers: G.layerFor?.slice(),
    picked: G.picked, errors: G.errors, taps: G.taps,
    btn: btnMain.hidden ? null : btnMain.textContent,
    where: TERRITORIES[G.terr].name,
    built: slots.filter(s => s.built).length,
    hitCount: G.rule ? slots.filter(s => matches(s, G.rule)).length : 0,
    verts: slots.reduce((a, s) => a + (s.built?.stats?.verts ?? 0), 0),
    crests: slots.map(s => s.recipe?.parts.crest.params.style),
    bodies: slots.map(s => s.recipe?.body),
  }),
};
// 右上角的「?」：这一关测什么、对应哪个认知范式、文献出处
installHelp('l3');
