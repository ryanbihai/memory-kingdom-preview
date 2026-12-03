// =====================================================================
// 记忆王国 · 第一关「失踪的公主」
//
// 角色引擎来自 kindergrimm (Unlicense, public domain) 的 gloss rig。
//
// 关卡流程（设计方案 v3 §5.1 / v4 §4.1 / PRD v5 §5.1）：
//   ① 记忆  三位公主在金色花园里，依次点名（引导式编码）
//   ② 褪色  灰雾从两侧涌来，盖住花园
//   ③ 回忆  灰雾散去，花园里只剩两位，中间空着一格；
//           底部浮出 3 位候选，其中 1 位是刚才消失的那位
//   ④ 揭晓  点对 → 她走到台前、放大，头顶写「记住她的样子」
//           点错 → 那位公主说一句俏皮话再化成灰雾（只记录第一次点击）
//   ⑤ 复色  金色花园回来
//
// 只记录【第一次点击】用于计分（交互无限重试）。
//
// 两处是本轮改的，理由都写在 PRD v5：
//   · 记忆负荷从 9 位降到 3 位。9 位对 40–60 岁是劝退，3 位才是"看一眼就记得住"。
//   · **答对之后把她放大并明说"记住她的样子"**。第 4 关要用这张脸做跨关延迟再认；
//     不明说的话，玩过一遍的人知道要记、新玩家不知道，同一条题目对两种人难度不同。
//     现在所有人都被明确告知要记 —— 这才是公平的题。
// =====================================================================
import * as THREE from '../vendor/three.module.min.js';
import { buildGloss, newGRecipe, ensureGParams } from './gloss/grig.js';
import { studioEnv, makeMaterialFactory, dressScene } from './gloss/gmedia.js';
import { createGlossFace } from './gloss/gface.js';
import { makeRng, hashStr } from './rng.js';
import { PRINCESS_HAIR, makePretty, savePrincess } from './characters.js';
import { installHelp } from './help.js';
import { record } from './progress.js';

// ---------------------------------------------------------------
// 可调参数，全在这里
// ---------------------------------------------------------------
const COLS = 3, ROWS = 1;
const CELL_W = 1.48;
const GARDEN_TOP = .80;             // 花园那一排的地平线
const GAP = 2.10;                   // 花园与候选区之间隔多远（同一个量纲：地平线之差）
const N_CAND = 3;
const N_GARDEN = COLS * ROWS;       // 3

const TARGET_H = 1.55;              // 角色统一高度
const CAND_FLOOR = GARDEN_TOP - GAP;

// 记忆阶段不再自动倒计时：玩家看完三位公主，自己点「记住了」再起雾。
// 这样不会出现"还没看清就开始了"，中老年玩家能按自己的节奏来。
const ROLLCALL_MS = 760;            // 3 个人，每个人可以点得慢一点、抬得高一点
const ROLL_LIFT = .30;
const FOG_MS = 900;
const HIT_R = 96;                   // 点击判定半径（px）—— 比点中角色本身宽松得多

const HERO_MS = 1500;               // 她走到台前 + 放大
const HERO_ZOOM = .52;              // 放大到 1.52 倍
const HERO_Y = -.30;                // 走到这个地平线

const EXT = { w: 4.4, h: 6.0, cy: .45 };

// ---------------------------------------------------------------
// 舞台
// ---------------------------------------------------------------
const stageEl = document.getElementById('stage');
const fogEl = document.getElementById('fog');
const hintEl = document.getElementById('hint');
const verdictEl = document.getElementById('verdict');
const verdictTxt = document.getElementById('verdictTxt');
const bubbleEl = document.getElementById('bubble');
const bubbleWho = document.getElementById('bubbleWho');
const bubbleTxt = document.getElementById('bubbleTxt');
const bubbleFace = document.getElementById('bubbleFace');
const tauntsEl = document.getElementById('taunts');
const heroTagEl = document.getElementById('heroTag');
const heroGlowEl = document.getElementById('heroGlow');
const btnMain = document.getElementById('btnMain');
const barNote = document.getElementById('barNote');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const dressed = dressScene(scene, renderer, { shadows: 'wall', span: 9, wallZ: .55 });
// 上游的场景是"奶油纸上一片中性格墙"（wall 是 span*3 那么大的一面墙，
// 会盖住整个视野，所以 scene.background 其实看不见）。第一关要金色花园。
renderer.toneMappingExposure = 1.2;
if (dressed?.wall) dressed.wall.material.color.set('#F7E3BC');
scene.background = new THREE.Color('#F7E3BC');
const materialFor = makeMaterialFactory(studioEnv(renderer));
const camera = new THREE.PerspectiveCamera(26, 1, .1, 100);
const TAN_V = Math.tan(26 * Math.PI / 360);

// ---------------------------------------------------------------
// 金色花园：背景画成一张贴图。
//   只有三个人的时候，画面上下会空出很大两块 —— 光刷一层底色是撑不住的。
//   画法沿用第 4 关镜厅那一套：把"当前视口在墙那一层能看见的矩形"现烤一遍。
// ---------------------------------------------------------------
const WALL_Z = .55;
function bakeGarden() {
  const wall = dressed?.wall;
  if (!wall) return;
  const hh = (dist + WALL_Z) * TAN_V, hw = hh * camera.aspect;
  const M = 1.06, W = hw * 2 * M, H = hh * 2 * M, cy = EXT.cy;
  const PX = 200;
  const SW = Math.round(W * PX), SH = Math.round(H * PX);
  const cv = document.createElement('canvas');
  cv.width = SW; cv.height = SH;
  const g = cv.getContext('2d');
  const X = x => (x + W / 2) * PX;
  const Y = y => (cy + H / 2 - y) * PX;
  const R = makeRng(0x60A7E7);
  const top = cy + H / 2, bot = cy - H / 2;

  // 天光
  const sky = g.createLinearGradient(0, Y(top), 0, Y(.72));
  sky.addColorStop(0, '#FFF8E4');
  sky.addColorStop(.55, '#FBEBC6');
  sky.addColorStop(1, '#F3DCA9');
  g.fillStyle = sky; g.fillRect(0, Y(top), SW, Y(.72) - Y(top));

  // 远处的城堡剪影
  g.fillStyle = 'rgba(190,146,86,.26)';
  for (const [tx, tw, th] of [[-.44, .17, .82], [-.20, .22, 1.28], [.06, .15, .66],
  [.34, .20, 1.02], [.56, .13, .54]]) {
    const x0 = X(tx - tw / 2), x1 = X(tx + tw / 2), yb = Y(.74), yt = Y(.74 + th);
    g.fillRect(x0, yt, x1 - x0, yb - yt);
    g.beginPath();
    g.moveTo(x0 - PX * .04, yt);
    g.lineTo((x0 + x1) / 2, yt - PX * .20);
    g.lineTo(x1 + PX * .04, yt);
    g.closePath(); g.fill();
  }

  // 树篱
  for (let x = -W / 2 - .2; x < W / 2 + .2; x += .19) {
    const r = PX * (.15 + R.r(0, .05));
    g.fillStyle = 'rgba(140,164,98,.52)';
    g.beginPath(); g.arc(X(x), Y(.78 + R.r(-.04, .04)), r, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(140,164,98,.52)';
  g.fillRect(0, Y(.78), SW, PX * .30);

  // 草坪
  const lawn = g.createLinearGradient(0, Y(.78), 0, Y(bot));
  lawn.addColorStop(0, '#D7D6A6');
  lawn.addColorStop(.45, '#DCD3A4');
  lawn.addColorStop(1, '#E8DCB6');
  g.fillStyle = lawn; g.fillRect(0, Y(.78), SW, Y(bot) - Y(.78));

  // 草坪上的小碎花
  const PETAL = ['rgba(233,168,190,.75)', 'rgba(255,255,255,.80)', 'rgba(240,180,78,.70)',
    'rgba(196,150,220,.55)'];
  for (let i = 0; i < 150; i++) {
    const y = R.r(bot, .74), x = R.r(-W / 2, W / 2);
    const r = PX * (.006 + (y - bot) / (top - bot) * .016);
    g.fillStyle = PETAL[(R.next() * PETAL.length) | 0];
    g.beginPath(); g.arc(X(x), Y(y), r, 0, 7); g.fill();
  }

  // 候选区脚下的石板路
  const py0 = Y(CAND_FLOOR + .36), py1 = Y(CAND_FLOOR - .52);
  g.fillStyle = 'rgba(255,251,238,.72)';
  g.fillRect(0, py0, SW, py1 - py0);
  g.strokeStyle = 'rgba(184,150,96,.35)'; g.lineWidth = PX * .012;
  g.beginPath(); g.moveTo(0, py0); g.lineTo(SW, py0); g.stroke();
  g.beginPath(); g.moveTo(0, py1); g.lineTo(SW, py1); g.stroke();

  // 最前景的一排矮树丛，把画面下沿压住（不然底部就是一大块空地）
  for (let x = -W / 2 - .3; x < W / 2 + .3; x += .30) {
    const r = PX * (.24 + R.r(0, .09));
    g.fillStyle = 'rgba(124,148,86,.58)';
    g.beginPath(); g.arc(X(x), Y(bot) + PX * .12, r, 0, 7); g.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy?.() ?? 1;

  if (!wall.userData.unit) {
    wall.geometry.dispose();
    wall.geometry = new THREE.PlaneGeometry(1, 1);
    wall.userData.unit = true;
    wall.material.color.set('#ffffff');
    wall.material.roughness = 1;
    wall.material.metalness = 0;
  }
  wall.scale.set(W, H, 1);
  wall.position.set(0, cy, -WALL_Z);
  const old = wall.material.map;
  wall.material.map = tex;
  wall.material.needsUpdate = true;
  if (old) old.dispose();
}

// ---------------------------------------------------------------
// 座位：花园 1×3 + 候选区 1×3。
//   s.floorY 是这个人【脚踩的地平线】；s.tx / s.ty 是"该去哪儿"，
//   s.x / s.floorY 每帧朝它滑 —— 答对之后她要走到台前，靠的就是这一对。
// ---------------------------------------------------------------
function mkSlot(kind, i, x, floorY) {
  return {
    kind, i, x, floorY, tx: x, ty: floorY,
    built: null, holder: null, recipe: null, life: null,
    height: 1, feetLocal: 0, drawScale: 1.42,
    phase: Math.random() * 20, rate: .85 + Math.random() * .35,
    lift: 0, liftUntil: 0, reveal: 0, gone: false, solved: false,
    isAnswer: false, hero: 0, dim: false,
  };
}

let slots = [], garden = [], cands = [];

function layOut() {
  slots = []; garden = []; cands = [];
  for (let c = 0; c < COLS; c++) {
    const s = mkSlot('garden', garden.length,
      (c - (COLS - 1) / 2) * CELL_W, GARDEN_TOP);
    garden.push(s); slots.push(s);
  }
  for (let i = 0; i < N_CAND; i++) {
    const s = mkSlot('cand', i,
      (i - (N_CAND - 1) / 2) * CELL_W, CAND_FLOOR);
    cands.push(s); slots.push(s);
  }
}

function clearSlot(s) {
  if (!s.built) return;
  scene.remove(s.holder);
  s.built.group.traverse(o => o.geometry?.dispose());
  s.built = null; s.life = null; s.holder = null;
}

// ---------------------------------------------------------------
// 造人：把 kindergrimm 的 humanoid 当公主用
//   · 人类是唯一被钉死在 biped 的物种，且永远穿着衣服（frame.dressed=1）
//   · 38% 是方块头 —— 钉成球
//   · 五官由 characters.js 的 makePretty 收窄成【好看的女性】那一档
// ---------------------------------------------------------------
function makeRecipe(seed) {
  const r = newGRecipe(seed);
  r.species = 'humanoid';
  r.stance = 'biped';
  ensureGParams(r);
  r.body = 'sphere';
  return makePretty(makeRng(hashStr(`${seed}:pretty`)), r);
}

/** 看得见的四个特征 —— 用来保证"任意两位公主至少差 2 个特征" */
function features(r) {
  return [
    r.parts.hair?.params?.style,
    r.parts.hair?.params?.color,
    r.palette + ':' + r.colorIx,
    r.parts.eyes?.params?.style,
  ];
}
const shared = (a, b) => {
  const A = features(a), B = features(b);
  let n = 0; for (let i = 0; i < A.length; i++) if (A[i] === B[i]) n++;
  return n;
};

// 发型是"最像一个人的部分"（上游原话：the haircut is most of the
// character）。从公主专用池里给每一位分一个不重样的，再用拒绝采样
// 保证剩下的特征不会撞两个以上 —— 既快又稳，且两两可辨。
function castAll(n) {
  const styles = PRINCESS_HAIR.slice();
  for (let i = styles.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [styles[i], styles[j]] = [styles[j], styles[i]];
  }
  const out = [];
  for (let k = 0; k < n; k++) {
    let r = null;
    for (let a = 0; a < 60; a++) {
      const c = makeRecipe((Math.random() * 1e9) | 0);
      c.parts.hair.params.style = styles[k % styles.length];
      r = c;
      if (out.every(o => shared(c, o) <= 1)) break;
    }
    out.push(r);
  }
  return out;
}

// ---------------------------------------------------------------
// 建角色（8ms/帧的时间预算，和上游一致）
// ---------------------------------------------------------------
function buildSlot(s) {
  clearSlot(s);
  const built = buildGloss(s.recipe, { materialFor });
  const B = built.bounds;
  const holder = new THREE.Group();
  holder.add(built.group);
  scene.add(holder);
  s.built = built; s.holder = holder;
  s.height = B.h;                       // 自然高度 —— 由 place 统一缩放到同一个高度
  s.feetLocal = B.minY;
  s.life = createGlossFace(built, { gaze: true });
}

let queue = [];
function rebuildAll() {
  for (const s of slots) clearSlot(s);
  queue = slots.filter(s => s.recipe).slice();
}

const setFace = (s, id) => s?.life?.setFace(id);

/** 脚踩 floorY 站好，并且缩放到统一高度。
 *  两套角色（不同发型/耳饰）的自然高度差挺多，不归一化的话
 *  同一个格子里的人会忽大忽小 —— 记忆题里这是致命的。 */
function placeSlot(s) {
  if (!s.holder) return;
  const sc = (TARGET_H / s.height) * s.reveal * (1 + s.hero * HERO_ZOOM);
  s.holder.scale.setScalar(sc);
  s.holder.position.set(s.x, s.floorY + s.lift - (1 - s.reveal) * .18 - s.feetLocal * sc, 0);
}

// ---------------------------------------------------------------
// 空位标记：一圈金色虚线
// ---------------------------------------------------------------
function makeHole() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(.40, .445, 56),
    new THREE.MeshBasicMaterial({ color: 0xE8A33D, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(.54, 40),
    new THREE.MeshBasicMaterial({ color: 0xE8A33D, transparent: true, opacity: 0, depthWrite: false }));
  glow.position.z = -.012;
  g.add(glow, ring);
  g.userData = { ring, glow };
  return g;
}
let holeMesh = null;

/** 点名圈：谁被点到，脚下亮一圈。9 位的时候靠一个 0.17 的抬升根本看不出来 */
function makeRollRing() {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(.44, .50, 56),
    new THREE.MeshBasicMaterial({ color: 0xF0B44E, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);
  return ring;
}
let rollRing = null;

// ---------------------------------------------------------------
// 游戏状态
// ---------------------------------------------------------------
const G = { phase: 'idle', t: 0, rollIdx: -1, rollT: 0, missing: 0, taps: 0, firstTry: null, t0: 0 };

const setHint = t => { hintEl.textContent = t || ''; hintEl.classList.toggle('on', !!t); };
function say(who, txt, face = '👑') {
  bubbleWho.textContent = who; bubbleTxt.innerHTML = txt; bubbleFace.textContent = face;
  bubbleEl.classList.add('on');
}
const hideBubble = () => bubbleEl.classList.remove('on');
function verdict(txt, good) {
  verdictTxt.textContent = txt; verdictTxt.className = good ? 'good' : '';
  verdictEl.classList.add('on');
  clearTimeout(verdict._t);
  verdict._t = setTimeout(() => verdictEl.classList.remove('on'), good ? 1700 : 900);
}

/** 某个人头顶在屏幕上的位置（taunt 和「记住她」标签都要用） */
function screenTop(s) {
  const sc = (TARGET_H / s.height) * (1 + s.hero * HERO_ZOOM);
  return toScreen(s.x, s.floorY + s.height * sc + s.lift);
}

/** 被点错的那位开口说一句 —— 把"错"变成一个小笑点 */
function taunt(s, text, hold = 1500) {
  const p = screenTop(s);
  const el = document.createElement('div');
  el.className = 'taunt';
  el.innerHTML = text;   // 名字要带高亮标签
  tauntsEl.appendChild(el);
  // 先插进去量出真实尺寸再摆位置 —— 最边上那一列的气泡会顶出画面
  const bw = el.offsetWidth, bh = el.offsetHeight;
  const x = Math.max(bw / 2 + 8, Math.min(stageEl.clientWidth - bw / 2 - 8, p.x));
  const y = Math.max(bh + 8, p.y);
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, hold);
}

// 「啊，我早上起来还没刷牙」那一档：她得先是一句人话，然后才好笑
const P_LINES = [
  '诶？我今天头发还没梳好……',
  '我不是<b class="nm">小忆</b>，我是来送点心的。',
  '你看我脸上这颗痣，画上去的！',
  '糟糕，我裙子好像穿反了。',
  '别看我，我一紧张就说不出话。',
  '<b class="nm">小忆</b>是谁呀？我刚到这儿。',
  '等一下，我先补个妆。',
  '错啦，我脸可比她圆一圈。',
  '嘘——我在躲我母后呢。',
];

function newRound() {
  for (const s of slots) {
    s.gone = false; s.solved = false; s.lift = 0; s.liftUntil = 0; s.reveal = 0;
    s.hero = 0; s.dim = false;
    s.tx = s.x; s.ty = s.floorY;
  }
  hideBubble(); verdictEl.classList.remove('on');
  tauntsEl.querySelectorAll('.taunt').forEach(e => e.remove());
  heroTagEl.classList.remove('on'); heroGlowEl.classList.remove('on');
  stageEl.classList.add('faded'); stageEl.classList.remove('solved');
  setHint('');

  // 5 位公主一次生成：前 3 位进花园，后 2 位是"从没出现过的陌生面孔"。
  // 干扰项必须是全新面孔 —— 否则玩家扫一眼花园就能用排除法，题目测不到记忆。
  const cast = castAll(N_GARDEN + 2);
  const three = cast.slice(0, N_GARDEN);
  const strangers = cast.slice(N_GARDEN);
  garden.forEach((s, i) => { s.recipe = three[i]; });
  G.missing = (Math.random() * N_GARDEN) | 0;

  const picks = [three[G.missing], strangers[0], strangers[1]];
  const order = Math.random() < .5 ? [0, 1, 2] : [2, 1, 0];
  cands.forEach((s, i) => {
    s.recipe = picks[order[i]];
    s.isAnswer = order[i] === 0;
    s.line = P_LINES[(Math.random() * P_LINES.length) | 0];
  });

  if (holeMesh) scene.remove(holeMesh);
  holeMesh = makeHole();
  const hs = garden[G.missing];
  holeMesh.position.set(hs.x, hs.floorY + TARGET_H * .45, .02);
  scene.add(holeMesh);

  if (!rollRing) rollRing = makeRollRing();
  rollRing.material.opacity = 0;

  rebuildAll();

  G.phase = 'memorize'; G.t = 0; G.rollIdx = -1; G.rollT = 0;
  G.taps = 0; G.firstTry = null; G.t0 = performance.now();
  G.buildT0 = G.t0;              // 建人开始；只用来量"被排除掉的等待"

  // 记忆阶段给一个明确的「记住了」按钮：由玩家决定什么时候起雾
  btnMain.hidden = false;
  btnMain.textContent = '记住了';
  barNote.textContent = '';
  // 记忆阶段也要说清「现在要干什么」。这时候还不能点，
  // 所以这一行给的是「记住」，和开场那句逐字一致。
  setHint('先记住她们三个的脸');
  say('国王', '三位公主在花园里玩。<b>先记住她们三个的脸</b>。', '👑');
}

function startFog() {
  hideBubble(); setHint('');
  btnMain.hidden = true;
  if (rollRing) rollRing.material.opacity = 0;
  G.phase = 'fogIn'; G.t = 0;
  fogEl.classList.add('on');
}

/** 玩家看完三位公主、点「记住了」→ 从这里开始计时并起雾。
 *  记忆阶段看多久都不影响成绩，计时从这一下开始。 */
function finishMemorize() {
  if (G.phase !== 'memorize' || !G.readyAt) return;
  G.t0 = performance.now();
  startFog();
}

function startRecall() {
  garden[G.missing].gone = true;
  fogEl.classList.remove('on');
  G.phase = 'recall'; G.t = 0;
  setHint('点出少的那一位');
  say('国王', '雾散了，<b class="nm">小忆公主</b>不见了。你还记得她的脸吗？', '👑');
}

function judge(slot) {
  if (G.phase !== 'recall' || slot.gone) return;
  G.taps++;
  const ok = !!slot.isAnswer;
  if (G.firstTry === null) G.firstTry = ok;

  if (ok) {
    G.phase = 'solved';
    const ms = garden[G.missing];
    ms.gone = false; ms.solved = true; ms.liftUntil = 1e18;
    setHint('');
    verdict('就是她！', true);
    // 记住这位失踪公主：第 4 关要用同一张脸做跨关延迟再认，
    // 第 5 关结局里从光里走出来的也得是她（第八批：第 5 关原来是自己随机的）。
    savePrincess(ms.recipe);
    setTimeout(() => startHero(ms), 1300);
  } else {
    slot.gone = true;
    verdict('……不是她呢', false);
    taunt(slot, slot.line, 1500);
    setTimeout(() => { slot.gone = false; }, 1700);
  }
}

/** 答对之后：她走到台前、放大、打光，头顶写「记住她的样子」。
 *  这一步是给【所有人】的，不是彩蛋 —— 见文件头的说明。 */
function startHero(ms) {
  G.phase = 'hero'; G.t = 0;
  verdictEl.classList.remove('on');
  stageEl.classList.remove('faded');
  stageEl.classList.add('solved');

  ms.tx = 0; ms.ty = HERO_Y; ms.hero = 1;
  for (const o of slots) if (o !== ms) o.dim = true;
  setFace(ms, 'happy');

  heroGlowEl.classList.add('on');

  setTimeout(() => {
    const p = screenTop(ms);
    heroTagEl.style.left = p.x + 'px';
    heroTagEl.style.top = p.y + 'px';
    heroTagEl.innerHTML = '记住她的脸<small>到了魔王大厅，就靠你认出她</small>';
    heroTagEl.classList.add('on');
    say('国王', '这就是 <b class="nm">小忆公主</b>。<b>记忆之镜</b>，归你了。', '👑');
  }, HERO_MS * .85);

  setTimeout(() => {
    const secs = ((performance.now() - G.t0) / 1000).toFixed(1);
    // 记进这一局的档案：最后那张通关证书要用
    record('l1', { taps: G.taps, wrong: G.firstTry ? 0 : Math.max(0, G.taps - 1), firstTry: !!G.firstTry, secs: +secs });
    btnMain.hidden = false; btnMain.textContent = '记住了，继续';
  }, HERO_MS + 1400);
}

// ---------------------------------------------------------------
// 逐帧
// ---------------------------------------------------------------
function animateSlot(s, t, dt) {
  // 朝目标位置滑（答对之后她要走到台前）
  const k = Math.min(1, dt * 3.4);
  s.x += (s.tx - s.x) * k;
  s.floorY += (s.ty - s.floorY) * k;

  if (!s.built || !s.holder) return;

  if (s.dim) s.reveal += (0 - s.reveal) * Math.min(1, dt * 1.6);
  else {
    const wantReveal = (s.kind === 'garden' || G.phase === 'recall'
      || G.phase === 'solved' || G.phase === 'hero') ? 1 : 0;
    s.reveal += (wantReveal - s.reveal) * Math.min(1, dt * 7);
  }
  const vis = s.reveal > .015 && !s.gone;
  s.holder.visible = vis;
  if (!vis) return;

  const own = t * s.rate + s.phase;
  const head = s.life.update(own, dt);

  s.lift += ((t < s.liftUntil ? ROLL_LIFT : 0) - s.lift) * Math.min(1, dt * 7);
  placeSlot(s);

  const sy = 1 + Math.sin(own * 1.8) * .008;
  const swayX = Math.sin(own * .55) * CELL_W * .008;
  const sc = (TARGET_H / s.height) * s.reveal * (1 + s.hero * HERO_ZOOM);
  s.holder.position.x = s.x + swayX * (1 - s.hero);
  s.holder.position.y += Math.cos(own * .37) * .008;
  s.holder.scale.set(sc / Math.sqrt(sy), sc * sy, sc / Math.sqrt(sy));

  const hd = s.built.head;
  hd.position.set(head.x, hd.userData.restY + head.y, 0);
  hd.rotation.set(head.pitch, head.yaw, head.rot);
}

let last = performance.now();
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
  // ★ 计时起点 = 画面真的建好那一刻（批注：「计时起点要从画面准备好让用户选择起算，
  //   渲染画面的时间不能算」）。所以：建人期间下面的相位钟不走 —— 记忆阶段那几秒
  //   是留给玩家看脸的，不能被建人吃掉（慢设备上原来会少看一段，还白扣成绩）。
  // 就绪信号来自 ui-boot（建人队列排空那一刻；25 秒兜底也会置真，不会把游戏卡住）
  const justReady = !G.readyAt && window.__sceneReady === true;
  if (justReady) {
    G.readyAt = performance.now(); G.t0 = G.readyAt;
    G.t = 0; G.rollT = 0;        // 相位钟从 0 起走
  }

  // 就绪那一帧自己也不算（那一帧刚建完人，可能长达 100ms）
  if (G.readyAt && !justReady) G.t += dt;
  if (G.phase === 'memorize') {
    G.rollT += dt * 1000;
    if (G.rollT >= ROLLCALL_MS) {
      G.rollT = 0; G.rollIdx++;
      // 上一轮点到的收起来
      if (G.rollIdx > 0 && garden[G.rollIdx - 1]) setFace(garden[G.rollIdx - 1], 'idle');
      if (G.rollIdx < garden.length) {
        const s = garden[G.rollIdx];
        s.liftUntil = t + .62;
        setFace(s, 'happy');
        if (rollRing) rollRing.position.set(s.x, s.floorY + .02, .04);
      }
    }
    if (rollRing) {
      const calling = G.rollIdx >= 0 && G.rollIdx < garden.length;
      const want = calling ? .85 : 0;
      rollRing.material.opacity += (want - rollRing.material.opacity) * Math.min(1, dt * 6);
    }
  } else if (G.phase === 'fogIn') {
    if (G.t * 1000 >= FOG_MS) startRecall();
  } else if (G.phase === 'hero') {
    if (heroTagEl.classList.contains('on')) {
      const ms = garden[G.missing];
      if (ms?.holder) {
        const p = screenTop(ms);
        heroTagEl.style.left = p.x + 'px';
        heroTagEl.style.top = p.y + 'px';
      }
    }
  }

  for (const s of slots) animateSlot(s, t, dt);

  if (holeMesh) {
    if (G.phase === 'recall') {
      const b = Math.sin(t * 2.2);
      holeMesh.userData.ring.material.opacity = .72 + b * .20;
      holeMesh.userData.glow.material.opacity = .18 + b * .06;
    } else if (G.phase === 'solved' || G.phase === 'hero') {
      holeMesh.userData.ring.material.opacity = 0;
      holeMesh.userData.glow.material.opacity = 0;
    } else {
      holeMesh.userData.ring.material.opacity = 0;
      holeMesh.userData.glow.material.opacity = 0;
    }
  }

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

// ---------------------------------------------------------------
// 相机适配：CONTAIN，永远不出画
// ---------------------------------------------------------------
let dist = 12;
function fit() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  const aspect = w / Math.max(1, h);
  const halfW = EXT.w / 2, halfH = EXT.h / 2;
  const tanV = Math.tan(26 * Math.PI / 360);
  dist = Math.max(halfH / tanV, halfW / (tanV * aspect)) + 1;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  bakeGarden();
}

// ---------------------------------------------------------------
// 输入：只有"点击"。判定用【屏幕距离最近】而不是逐像素射线 ——
// 40–60 岁手抖，命中区必须比角色本身宽松得多。
// ---------------------------------------------------------------
const _v = new THREE.Vector3();
function toScreen(x, y) {
  _v.set(x, y, 0).project(camera);
  return { x: (_v.x + 1) / 2 * stageEl.clientWidth, y: (1 - _v.y) / 2 * stageEl.clientHeight };
}
function pickAt(clientX, clientY) {
  const r = stageEl.getBoundingClientRect();
  const px = clientX - r.left, py = clientY - r.top;
  let best = null, bestD = Infinity;
  for (const s of cands) {
    if (s.gone) continue;   // 点错后临时隐身的候选不参与命中，别把点击吞掉
    const p = toScreen(s.x, s.floorY + TARGET_H * .45);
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
  if (!d || d.moved > 8 || G.phase !== 'recall') return;
  const s = pickAt(e.clientX, e.clientY);
  if (s) judge(s);
});

btnMain.onclick = () => {
  if (G.phase === 'memorize') finishMemorize();
  else if (G.phase === 'hero') location.href = 'story.html?at=1';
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
layOut();
fit();
newRound();
frame(performance.now());
renderer.setAnimationLoop(loop);
addEventListener('resize', fit);

// 调试入口（截图 / 自动化用）
window.__l1 = {
  G, slots, garden, cands, scene, camera, renderer, frame, judge, pickAt,
  reset: newRound,
  toRecall() {
    for (const s of slots) if (s.recipe && !s.built) buildSlot(s);
    queue = [];
    garden[G.missing].gone = true;
    fogEl.classList.remove('on');
    G.phase = 'recall'; G.t = 0;
    setHint('点出少的那一位');
    say('国王', '雾散了，<b class="nm">小忆公主</b>不见了。你还记得她的脸吗？', '👑');
  },
  toSolved() {
    this.toRecall();
    const a = cands.find(s => s.isAnswer);
    if (a) judge(a);
  },
  toHero() { this.toSolved(); startHero(garden[G.missing]); },
  toWrong() {
    this.toRecall();
    const w = cands.find(s => !s.isAnswer);
    if (w) judge(w);
  },
  stats: () => ({
    phase: G.phase,
    built: slots.filter(s => s.built).length,
    verts: slots.reduce((a, s) => a + (s.built?.stats?.verts ?? 0), 0),
    missing: G.missing, taps: G.taps, firstTry: G.firstTry,
    faces: garden.map(s => s.recipe && ({
      hair: s.recipe.parts.hair.params.style,
      color: s.recipe.parts.hair.params.color,
      eyes: s.recipe.parts.eyes.params.style,
      mouth: s.recipe.parts.mouth.params.style,
      brows: s.recipe.parts.brows.params.style,
      blush: s.recipe.parts.blush.params.style,
      specs: s.recipe.parts.specs.params.style,
    })),
  }),
};
// 右上角的「?」：这一关测什么、对应哪个认知范式、文献出处
installHelp('l1');
