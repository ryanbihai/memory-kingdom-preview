// =====================================================================
// 记忆王国 · 第四关「真假公主」
//
// 角色引擎来自 kindergrimm (Unlicense, public domain) 的 gloss rig。
//
// 关卡流程（设计方案 v3 §5.4 / v4 §4.4）：
//   ① 低语  全屏灰雾，魔王：「你确定……你还记得她长什么样吗？」1.9 秒
//   ② 现身  雾散，三位公主在镜厅的台座上浮现
//   ③ 陈述  三位依次开口 —— 台词刻意【不提供任何身份线索】
//   ④ 选择  点你认为的那位。点对 → 紫光汇聚 + 思念之链 + 她向你走来
//           点错 → 她碎成一地镜片，镜片里映出前几关的记忆
//   ⑤ 复色  镜厅亮起来
//
// 这是全案唯一的【跨关延迟再认】：真公主用的是第 1 关那位失踪公主的
// recipe（存在 sessionStorage['mk.princess']），两个假公主由她派生。
// 只有真公主是"你三分钟前见过的脸"，两个假的是现场捏的 ——
// 这是任何人工测验都造不出来的自然干扰。
//
// 干扰项（本关唯一的难度旋钮，其余地方一律从宽）：
//   假 A：同发型、同服装、同肤色，【只改发色】—— 且取"最近但看得出不同"
//         的那一档发色。三个并排看，谁都看得出不一样；难的是记住哪个是哪个。
//   假 B：同发色、同服装，【改发型】（换到另一个发型家族）
//
// 从宽的地方（40–60 岁、零挫败）：
//   · 无限重试，只记第一次点击
//   · 点错不说"错"，说「……再看清楚一点。」
//   · 错一次之后出现「再看一眼她的样子」，白送答案也不扣分
//   · 错两次自动闪现一次她的样子
//   · 万一 sessionStorage 没了，开场补一段"记忆碎片"，保证题目永远可解
//
// 取景：人物多大、站多高、地平线在画面几分之几 —— 全部由 fit() 在
// 运行时从"当前视口真正能看见的世界矩形"反推，而不是写死一套常数。
// 竖屏手机、平板、桌面窗口看到的构图因此是一致的。
// =====================================================================
import * as THREE from '../vendor/three.module.min.js';
import { buildGloss, newGRecipe, ensureGParams } from './gloss/grig.js';
import { studioEnv, makeMaterialFactory, dressScene } from './gloss/gmedia.js';
import { createGlossFace } from './gloss/gface.js';
import { HAIR_BY_ID, PALETTE_BY_ID, pickOutfit, luma, mix, INK } from './gloss/gpalette.js';
import { makeRng, hashStr } from './rng.js';
import { PRINCESS_HAIR, PRINCESS_HAIR_COLOR, makePretty, loadPrincess, savePrincess } from './characters.js';
import { pickNearestShadeApart, shadeCandidates } from './colorblind.js';
import { installHelp } from './help.js';
import { record } from './progress.js';

// ---------------------------------------------------------------
// 设计意图（数字会被 fit() 换算成当前视口下的实际值）
// ---------------------------------------------------------------
const N = 3;
const EXT = { w: 3.5, h: 5.0, cy: .60 };  // 保证可见的设计框
const HALL = { z: -.66 };                 // 镜厅背景挂在这一层

const CHAR_FRAC = .40;   // 角色身高占画面高度（上限，实际由宽度定）
const FLOOR_FRAC = .76;  // 地平线落在画面从上往下 76% 处
const CELL_FRAC = .68;   // 三个台座的中心离画面正中多远（占半宽）

const HIT_R = 96;        // 点击判定半径（px）—— 40–60 岁手抖，比角色本身宽松得多

// 运行时算出来的（fit → applyLayout）
let TARGET_H = 2.2, CELL_W = 1.3, FLOOR = -.83, dist = 12;
let VIS = { hh: 2.75, hw: 1.9 };
// 三个人共用的缩放。由"身高"和"别出格子"一起定，取小的那个。
// 为什么要共用：另外两位是这一位的仿制品，尺寸必须一模一样，
// 否则大小本身就成了线索。
let DRAW_K = 0, DRAWN_H = 1.2;

const WHISPER_MS = 1900;
const FRAG_MS = 2600;
const LINE_MS = 1850;
const HINT_MS = 1900;

// ---------------------------------------------------------------
// 舞台
// ---------------------------------------------------------------
const stageEl = document.getElementById('stage');
const fogEl = document.getElementById('fog');
const glowEl = document.getElementById('glow');
const beamEl = document.getElementById('beam');
const beamCone = document.getElementById('beamCone');
const raysEl = document.getElementById('rays');
const shardsEl = document.getElementById('shards');
const marksEl = document.getElementById('marks');
const fragTagEl = document.getElementById('fragTag');
const whisperEl = document.getElementById('whisper');
const whisperSub = document.getElementById('whisperSub');
const hintEl = document.getElementById('hint');
const verdictEl = document.getElementById('verdict');
const verdictTxt = document.getElementById('verdictTxt');
const bubbleEl = document.getElementById('bubble');
const bubbleWho = document.getElementById('bubbleWho');
const bubbleTxt = document.getElementById('bubbleTxt');
const bubbleFace = document.getElementById('bubbleFace');
const askEl = document.getElementById('ask');
const btnMain = document.getElementById('btnMain');
const btnHint = document.getElementById('btnHint');
const barNote = document.getElementById('barNote');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const dressed = dressScene(scene, renderer, { shadows: 'wall', span: 9, wallZ: -HALL.z });
renderer.toneMappingExposure = 1.12;
const materialFor = makeMaterialFactory(studioEnv(renderer));
const camera = new THREE.PerspectiveCamera(26, 1, .1, 100);
const TAN_V = Math.tan(26 * Math.PI / 360);

// ---------------------------------------------------------------
// 镜厅：整面背景画在一张 canvas 上。
//   为什么不摆一排真镜子网格：真镜子在角色背后会挡住 VSM 投在墙上的软影，
//   十块平面还会互相 z-fighting。画成一张贴图：一层几何体、照样接阴影、
//   而且想画多细画多细（金框、斜高光、地板倒影都在里面）。
// ---------------------------------------------------------------
function makeHallTexture({ W, H, cy, PX }) {
  const SW = Math.max(64, Math.round(W * PX));
  const SH = Math.max(64, Math.round(H * PX));
  const cv = document.createElement('canvas');
  cv.width = SW; cv.height = SH;
  const g = cv.getContext('2d');
  const X = x => (x + W / 2) * PX;
  const Y = y => (cy + H / 2 - y) * PX;
  const R = makeRng(0x5EED17);
  const top = cy + H / 2, bot = cy - H / 2;

  // 1. 底色：上紫下黑
  const bg = g.createLinearGradient(0, Y(top), 0, Y(bot));
  bg.addColorStop(0, '#3B2B60');
  bg.addColorStop(.30, '#4A3676');
  bg.addColorStop(.55, '#31234F');
  bg.addColorStop(1, '#110A20');
  g.fillStyle = bg; g.fillRect(0, 0, SW, SH);

  // 2. 墙上几团不均匀的紫光 —— 纯线性渐变太"塑料"
  for (let i = 0; i < 9; i++) {
    const cx = X(R.r(-W / 2, W / 2)), cyy = Y(R.r(FLOOR, top)), r = PX * R.r(1.0, 2.4);
    const rg = g.createRadialGradient(cx, cyy, 0, cx, cyy, r);
    rg.addColorStop(0, 'rgba(162,112,242,.17)');
    rg.addColorStop(1, 'rgba(162,112,242,0)');
    g.fillStyle = rg;
    g.beginPath(); g.arc(cx, cyy, r, 0, 7); g.fill();
  }

  // 3. 一排落地镜：五面窄镜从地板一直顶出画面上沿。
  //    这一关的背景就该全是镜子 —— 三个小忆公主本身就是照出来的。
  const step = W / 4.4;
  const xs = [-2, -1, 0, 1, 2].map(k => k * step);
  const pw = step * .86;
  const py0 = FLOOR + (top - FLOOR) * .02, py1 = top;
  for (const px of xs) {
    const x0 = X(px - pw / 2), x1 = X(px + pw / 2), y0 = Y(py1), y1 = Y(py0);
    const mg = g.createLinearGradient(0, y0, 0, y1);
    mg.addColorStop(0, '#A08CDD');
    mg.addColorStop(.20, '#7A63B8');
    mg.addColorStop(.64, '#4B3A78');
    mg.addColorStop(1, '#332759');
    g.fillStyle = mg; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    // 镜面上一道斜高光
    g.save();
    g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    g.globalAlpha = .10; g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(x0, y1);
    g.lineTo(x0 + (x1 - x0) * .58, y0);
    g.lineTo(x0 + (x1 - x0) * .74, y0);
    g.lineTo(x0 + (x1 - x0) * .34, y1);
    g.closePath(); g.fill();
    g.globalAlpha = 1; g.restore();
    // 金框 + 里面一道细亮线
    const lw = PX * .045;
    g.strokeStyle = '#C9A96A'; g.lineWidth = lw;
    g.strokeRect(x0 + lw / 2, y0 + lw / 2, (x1 - x0) - lw, (y1 - y0) - lw);
    g.strokeStyle = 'rgba(255,236,190,.30)'; g.lineWidth = lw * .34;
    g.strokeRect(x0 + lw * 1.3, y0 + lw * 1.3, (x1 - x0) - lw * 2.6, (y1 - y0) - lw * 2.6);
  }

  // 3b. 一条横贯的鎏金腰线 —— 只有竖条会看成一排栅栏，
  //     加一根横线，这面墙才读成"镜厅"而不是"条纹"
  const railY = FLOOR + CELL_W * .34;
  g.fillStyle = 'rgba(201,169,106,.42)';
  g.fillRect(0, Y(railY + .012), SW, PX * .024);
  g.fillStyle = 'rgba(20,12,36,.36)';
  g.fillRect(0, Y(railY - .016), SW, PX * .028);

  // 3c. 人物那一带打一片紫光，把三个人从背景里托起来
  {
    const gx = X(0), gy = Y(FLOOR + CELL_W * .62), gr = PX * CELL_W * 1.55;
    const rg = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
    rg.addColorStop(0, 'rgba(170,120,250,.15)');
    rg.addColorStop(.5, 'rgba(150,100,235,.07)');
    rg.addColorStop(1, 'rgba(150,100,235,0)');
    g.fillStyle = rg;
    g.beginPath(); g.ellipse(gx, gy, gr, gr * .78, 0, 0, 7); g.fill();
  }

  // 4. 打磨过的深色地板
  const fy = Y(FLOOR);
  const fg = g.createLinearGradient(0, fy, 0, SH);
  fg.addColorStop(0, '#2E2154');
  fg.addColorStop(.34, '#1B1233');
  fg.addColorStop(1, '#0C0716');
  g.fillStyle = fg; g.fillRect(0, fy, SW, SH - fy);
  g.strokeStyle = 'rgba(190,160,255,.10)'; g.lineWidth = PX * .04;
  g.beginPath(); g.moveTo(0, fy); g.lineTo(SW, fy); g.stroke();
  g.strokeStyle = 'rgba(190,160,255,.20)'; g.lineWidth = PX * .011;
  g.beginPath(); g.moveTo(0, fy + PX * .17); g.lineTo(SW, fy + PX * .17); g.stroke();

  // 地板的横向拼缝：越靠外越稀（透视是压缩的），地板才有"进深"而不是一块色
  for (let k = 1; k <= 5; k++) {
    const dy = Math.pow(k, 1.7) * CELL_W * .20;
    g.strokeStyle = `rgba(180,150,250,${(.13 / k).toFixed(3)})`;
    g.lineWidth = Math.max(1, PX * .006 * (1 + k * .25));
    g.beginPath();
    g.moveTo(0, fy + PX * dy); g.lineTo(SW, fy + PX * dy);
    g.stroke();
  }

  // 镜子在地板上的倒影
  for (const px of xs) {
    const w = PX * pw * .78, rx = X(px) - w / 2;
    const rg = g.createLinearGradient(0, fy, 0, fy + PX * .95);
    rg.addColorStop(0, 'rgba(152,122,224,.26)');
    rg.addColorStop(1, 'rgba(152,122,224,0)');
    g.fillStyle = rg; g.fillRect(rx, fy, w, PX * .95);
  }

  // 5. 每个台座脚下一小片亮 + 一道向下的竖向拖影（打磨过的地板会照出人影）
  for (const px of [-CELL_W, 0, CELL_W]) {
    const cx = X(px), cyy = fy + PX * .10, r = PX * TARGET_H * .40;
    const pg = g.createRadialGradient(cx, cyy, 0, cx, cyy, r);
    pg.addColorStop(0, 'rgba(192,152,255,.26)');
    pg.addColorStop(1, 'rgba(192,152,255,0)');
    g.fillStyle = pg;
    g.beginPath(); g.arc(cx, cyy, r, 0, 7); g.fill();

    const sw = PX * TARGET_H * .62, sh = PX * CELL_W * .58;
    const sg = g.createLinearGradient(0, fy, 0, fy + sh);
    sg.addColorStop(0, 'rgba(208,182,255,.15)');
    sg.addColorStop(.5, 'rgba(176,142,255,.055)');
    sg.addColorStop(1, 'rgba(176,142,255,0)');
    g.fillStyle = sg;
    g.beginPath();
    g.ellipse(cx, fy + sh * .42, sw / 2, sh / 2, 0, 0, 7);
    g.fill();
  }

  // 6. 吊灯：顶上挂一盏，整个厅才有"上头有光源"的感觉，
  //    也顺手把画面上半部的空补掉
  {
    const cx = X(0), cyy = Y(top - (top - FLOOR) * .13), r = PX * CELL_W * .52;
    const glow = g.createRadialGradient(cx, cyy, 0, cx, cyy, r * 4.2);
    glow.addColorStop(0, 'rgba(255,214,150,.30)');
    glow.addColorStop(.35, 'rgba(240,180,120,.13)');
    glow.addColorStop(1, 'rgba(230,170,110,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(cx, cyy, r * 4.2, 0, 7); g.fill();

    g.strokeStyle = 'rgba(201,169,106,.55)'; g.lineWidth = PX * .014;
    g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, cyy); g.stroke();

    g.strokeStyle = '#D9BC7E'; g.lineWidth = PX * .022;
    g.beginPath(); g.ellipse(cx, cyy, r, r * .30, 0, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(217,188,126,.62)'; g.lineWidth = PX * .016;
    g.beginPath(); g.ellipse(cx, cyy + r * .42, r * .62, r * .19, 0, 0, 7); g.stroke();

    for (let i = -2; i <= 2; i++) {
      const fx = cx + i * r * .42, fyy = cyy - r * (.10 + Math.abs(i) * .04);
      g.fillStyle = '#FFF0C8';
      g.beginPath(); g.arc(fx, fyy, PX * .022, 0, 7); g.fill();
      const fg = g.createRadialGradient(fx, fyy, 0, fx, fyy, PX * .10);
      fg.addColorStop(0, 'rgba(255,232,170,.75)');
      fg.addColorStop(1, 'rgba(255,210,130,0)');
      g.fillStyle = fg;
      g.beginPath(); g.arc(fx, fyy, PX * .10, 0, 7); g.fill();
    }
  }

  // 7. 顶部压暗（贴住"看得见的顶"，不是贴住画布顶 —— 画布比取景框高）
  const vTop = Y(top), vBot = Y(top - H * .20);
  const vg = g.createLinearGradient(0, vTop, 0, vBot);
  vg.addColorStop(0, 'rgba(8,5,16,.70)');
  vg.addColorStop(1, 'rgba(8,5,16,0)');
  g.fillStyle = vg; g.fillRect(0, vTop, SW, vBot - vTop);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy?.() ?? 1;
  return tex;
}

/** 把镜厅贴图重新烤一遍，尺寸正好等于"当前视口在墙那一层能看见的矩形"的 1.06 倍 */
function bakeHall() {
  const wall = dressed?.wall;
  if (!wall) return;
  const hh = (dist - HALL.z) * TAN_V, hw = hh * camera.aspect;
  const M = 1.06, W = hw * 2 * M, H = hh * 2 * M, cy = EXT.cy;
  if (!wall.userData.unit) {
    wall.geometry.dispose();
    wall.geometry = new THREE.PlaneGeometry(1, 1);
    wall.userData.unit = true;
    wall.material.color.set('#ffffff');
    wall.material.roughness = 1;
    wall.material.metalness = 0;
  }
  wall.scale.set(W, H, 1);
  wall.position.set(0, cy, HALL.z);
  const old = wall.material.map;
  wall.material.map = makeHallTexture({ W, H, cy, PX: 220 });
  wall.material.needsUpdate = true;
  if (old) old.dispose();
}
scene.background = new THREE.Color('#110A20');

// 上游的暖白主光 + 奶油色半球光是为米纸准备的；镜厅要偏冷紫
if (dressed?.key) { dressed.key.color.set('#F0E6FF'); dressed.key.intensity = 1.4; }
{
  const hemi = scene.children.find(o => o.isHemisphereLight);
  if (hemi) { hemi.color.set('#C6ACFF'); hemi.groundColor.set('#241640'); hemi.intensity = .95; }
  const rim = new THREE.DirectionalLight('#A97BF0', .6);
  rim.position.set(2.8, 2.4, 3.6);
  scene.add(rim);
}

// ---------------------------------------------------------------
// 空气里的紫色浮尘（16 个 sprite，很便宜，但整个厅马上"活"了）
// 这张光点贴图也拿来当思念之链的光晕 —— 没有 map 的 SpriteMaterial
// 是个实心方块，会把画面横着切一道亮带（踩过一次）。
// ---------------------------------------------------------------
const DOT_TEX = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(.35, 'rgba(214,186,255,.55)');
  rg.addColorStop(1, 'rgba(180,140,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const dust = (() => {
  const grp = new THREE.Group();
  const R = makeRng(0xD057);
  const items = [];
  for (let i = 0; i < 16; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: DOT_TEX, color: '#C9A6FF', transparent: true, opacity: .4,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.scale.setScalar(R.r(.05, .13));
    items.push({ sp, vy: R.r(.045, .12), ph: R.r(0, 20) });
    grp.add(sp);
  }
  scene.add(grp);
  return { grp, items };
})();

// ---------------------------------------------------------------
// 台座：按"一个身高为 1 的角色"来建模，再整体乘 TARGET_H
// ---------------------------------------------------------------
function makePedestal() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(.29, .34, .105, 44),
    new THREE.MeshStandardMaterial({ color: '#4A3672', roughness: .38, metalness: .20 }));
  base.position.y = -.0525;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(.289, .014, 10, 52),
    new THREE.MeshStandardMaterial({ color: '#E4CB92', roughness: .24, metalness: .72,
      emissive: '#8A6418', emissiveIntensity: .85 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = .004;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(.40, .46, 56),
    new THREE.MeshBasicMaterial({ color: '#C6A8FF', transparent: true, opacity: 0,
      depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .008;
  g.add(base, rim, ring);
  g.userData = { ring, rim };
  return g;
}

// ---------------------------------------------------------------
// 座位
// ---------------------------------------------------------------
function mkSlot(i) {
  return {
    i, x: 0, tx: 0, floorY: FLOOR,
    built: null, holder: null, recipe: null, life: null, ped: null,
    height: 1, feetLocal: 0, width: .5, neckY: .8, headW: .3,
    phase: Math.random() * 20, rate: .85 + Math.random() * .35,
    lift: 0, liftUntil: 0, reveal: 0, gone: false, wrong: false,
    flash: 0, dissolve: false, ring: 0, ringWant: 0, near: 0,
  };
}
const slots = [];
function layOut() {
  slots.length = 0;
  for (let i = 0; i < N; i++) {
    const s = mkSlot(i);
    s.ped = makePedestal();
    scene.add(s.ped);
    slots.push(s);
  }
  applyLayout();
}

/** 视口一变（或第一次进来）就把"人物多大、站多高、地平线在哪"重算一遍 */
function applyLayout() {
  const mid = (N - 1) / 2;
  for (const s of slots) {
    s.floorY = FLOOR;
    s.homeX = (s.i - mid) * CELL_W;          // 他最终该站的地方
    // 只有"记忆碎片"那一段她会临时站到正中（碎片要单独给她一个画面）
    s.tx = (G.phase === 'fragment' && s.i === G.realSlot) ? 0 : s.homeX;
    if (!s.holder) s.x = s.tx;
    s.ped.scale.setScalar(DRAWN_H);
    s.ped.position.set(s.x, FLOOR, 0);
  }
  for (const d of dust.items) d.sp.position.y = EXT.cy + (Math.random() * 2 - 1) * VIS.hh * .92;
  recomputeScale();
  bakeHall();
}

/** 三个人的统一缩放：身高不许超标，宽度也不许顶到隔壁 */
function recomputeScale() {
  const have = slots.filter(s => s.built);
  if (!have.length) { DRAW_K = 0; return; }
  const hAvg = have.reduce((a, s) => a + s.height, 0) / have.length;
  const maxW = Math.max(...have.map(s => s.width));
  DRAW_K = Math.min(TARGET_H / hAvg, (CELL_W * .94) / maxW);
  DRAWN_H = DRAW_K * hAvg;
  for (const s of slots) s.ped.scale.setScalar(DRAWN_H);
}

function clearSlot(s) {
  if (!s.built) return;
  removeChain();
  scene.remove(s.holder);
  s.built.group.traverse(o => { o.geometry?.dispose(); });
  s.built = null; s.life = null; s.holder = null;
}

// ---------------------------------------------------------------
// 选角：公主的规则和第 1 关共用 characters.js
// ---------------------------------------------------------------
// 与 level1.js 的 makeRecipe 同一份（没搬进 characters.js，
// 是为了不让那个模块反向依赖 gloss 引擎）
function makeRecipe(seed) {
  const r = newGRecipe(seed);
  r.species = 'humanoid';
  r.stance = 'biped';
  ensureGParams(r);
  r.body = 'sphere';
  return makePretty(makeRng(hashStr(`${seed}:pretty`)), r);
}

const clone = o => JSON.parse(JSON.stringify(o));

// 发色/肤色/布色的推导 —— 和 glayout.js 里那套保持一致。
//（那边是私有函数，这里只复刻三行对比度修正；改上游时要一起改）
const rgb = hex => { const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const rgbDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function bodyHexOf(r) {
  const pal = PALETTE_BY_ID[r.palette];
  const cs = pal?.colors ?? ['#E8C9A8'];
  return cs[r.colorIx % cs.length];
}
function hairHexOf(colorId, bodyHex) {
  let h = HAIR_BY_ID[colorId]?.hex ?? INK;
  const NEED = .17;
  const d = luma(h) - luma(bodyHex);
  if (Math.abs(d) < NEED) h = mix(h, d > .02 ? '#FFF6EC' : INK,
    .18 + .42 * (NEED - Math.abs(d)) / NEED);
  return h;
}
function clothOf(r) {
  const b = bodyHexOf(r);
  return pickOutfit(r.parts.frame?.params?.clothIx ?? 0, b,
    hairHexOf(r.parts.hair.params.color, b)).cloth;
}

/** 就近但看得出不同的那一档发色 —— 假 A 的"高相似"就是这个。
 *  ★ 色盲安全（第八批批注）★ 假 A 和小忆公主**只差发色**，所以这唯一的差别必须
 *  同时经得起两件事：① 正常色觉看得出换了色；② 色盲/色弱的人看不出色相时，
 *  仍然看得出**深浅**不同。所以除了 RGB 色距，再加一条"亮度差"的硬门槛。
 *  ★ 门槛从 .14 提到 .28（第八批第二批批注：「区分度还是太低了」）★
 *  原来 .14 允许 ink→chestnut（明度差 .147）这种对子：两个都是深棕，
 *  在手机上（一个角色才 140px 宽、背景还是暗紫）**看上去就是同一个人**。
 *  现在要求"一眼看得出深浅"，成对的会是 ink→caramel（.30）、chestnut→honey（.29）这类。
 *  （怎么挑在 colorblind.js 的 shadeCandidates，那边有自检脚本。） */
const MIN_COLOR_D = .13;
const MIN_LUMA_D = .28;

// 发型家族 —— 假 B 要换到【另一个家族】，才叫"改了发型"。
// ★ 第八批加强 ★ 光换家族还不够：家族里的"长直"和"卷"只差质感，在手机上读不出来。
//   所以按**剪影**再粗分一次（长 / 短 / 蓬 / 扎），并按"离小忆公主多远"排优先级：
//   扎起来（双马尾/丸子）和短发在手机尺寸下剪影差最大，排最前；卷只差质感，排最后。
const HAIR_SHAPE = {
  midi: 'long', layers: 'long', long: 'long', hime: 'long', curtain: 'long', side: 'long',
  bob: 'short',
  wavy: 'vol', curly: 'vol',
  twin: 'up', pony: 'up', buns: 'up',
};
const SHAPE_PREF = {
  long:  ['up', 'short', 'vol'],
  vol:   ['short', 'up', 'long'],
  short: ['up', 'long', 'vol'],
  up:    ['short', 'long', 'vol'],
};

/** 假 A：同发型、同服装、同肤色，只改发色。
 *  ★ 两条约束要同时满足 ★
 *   ① 发色要"一眼看得出深浅"（明度差 ≥ MIN_LUMA_D）—— 这是这一关唯一的线索；
 *   ② 衣服必须和小忆公主一样 —— 布料颜色是拿发色推出来的（`pickOutfit`），
 *      换了发色它会跟着变，那就把 clothIx 在 10 档里搜一遍找回最接近的一块布。
 *  但这两条会打架：跨度大的发色往往复原不住布色（实测能看到 0.634 的误差，
 *  等于白送玩家一个"她衣服不一样"的错误线索）。所以这里**遍历候选**：
 *  从最近的发色开始试，谁的布色复原得住（误差 ≤ CLOTH_OK）就用谁；
 *  实在都不行，取误差最小的那一个。 */
const CLOTH_OK = .12;
function makeFakeA(real) {
  const a = clone(real);
  const cur = real.parts.hair.params.color;
  const curHex = HAIR_BY_ID[cur]?.hex ?? '#2B2422';
  const all = PRINCESS_HAIR_COLOR.filter(c => c !== cur);
  const cands = shadeCandidates(curHex, all, c => HAIR_BY_ID[c].hex,
    { minRGB: MIN_COLOR_D, minLuma: MIN_LUMA_D });
  const list = cands.length ? cands : [pickNearestShadeApart(curHex, all, c => HAIR_BY_ID[c].hex,
    { minRGB: MIN_COLOR_D, minLuma: MIN_LUMA_D })];

  const target = clothOf(real);
  let best = null;
  for (const want of list) {
    a.parts.hair.params.color = want;
    let bestIx = a.parts.frame?.params?.clothIx ?? 0, bestD = Infinity;
    if (a.parts.frame?.params) {
      for (let i = 0; i < 10; i++) {
        a.parts.frame.params.clothIx = i;
        const d = rgbDist(rgb(clothOf(a)), rgb(target));
        if (d < bestD) { bestD = d; bestIx = i; }
      }
    }
    const dl = Math.abs(luma(HAIR_BY_ID[want].hex) - luma(curHex));
    if (!best || bestD < best.bestD) best = { want, bestIx, bestD, dl };
    if (bestD <= CLOTH_OK) break;                 // 布色也复原得住，就用这一档
  }
  a.parts.hair.params.color = best.want;
  if (a.parts.frame?.params) a.parts.frame.params.clothIx = best.bestIx;
  // note 里带上"明度差"：这是这一关唯一的区分线索，QA 要能一眼看到够不够
  return {
    recipe: a,
    note: `A 只换发色 ${cur}→${best.want}（明度差 ${best.dl.toFixed(3)}，布色误差 ${best.bestD.toFixed(3)}）`,
  };
}

/** 假 B：同发色、同服装，换一个**剪影一眼看得出**的发型 */
function makeFakeB(real) {
  const b = clone(real);
  const cur = real.parts.hair.params.style;
  const mine = HAIR_SHAPE[cur] ?? 'long';
  const order = SHAPE_PREF[mine] ?? ['up', 'short', 'vol', 'long'];
  let pool = [];
  for (const cls of order) {                     // 取优先级最高、且真的有货的那一类
    const p = PRINCESS_HAIR.filter(s => s !== cur && (HAIR_SHAPE[s] ?? 'long') === cls);
    if (p.length) { pool = p; break; }
  }
  // 马尾从正面可能整个被头挡住 —— 有双马尾/丸子可选时就不用它
  const front = pool.filter(s => s !== 'pony');
  if (front.length) pool = front;
  const use = pool.length ? pool[(Math.random() * pool.length) | 0]
    : (PRINCESS_HAIR.find(s => s !== cur) ?? cur);
  b.parts.hair.params.style = use;
  return { recipe: b, note: `B 只换发型 ${cur}（${mine}）→${use}（${HAIR_SHAPE[use]}）` };
}

// ---------------------------------------------------------------
// 建角色（8ms/帧的时间预算，和上游一致）
// ---------------------------------------------------------------
function buildSlot(s) {
  clearSlot(s);
  if (!s.recipe) return;
  const built = buildGloss(s.recipe, { materialFor });
  const holder = new THREE.Group();
  holder.add(built.group);
  scene.add(holder);
  s.built = built; s.holder = holder;
  s.height = built.bounds.h;
  s.feetLocal = built.bounds.minY;
  s.width = built.bounds.w;
  // 脖子 = 头的下沿。这几个角色的头占了身高的七成，用身高的比例去猜
  // 脖子一定会把项链挂到脸上 —— 要用 layout 里头的中心 + 头高。
  s.neckY = (built.L?.cy ?? 0) - (built.L?.H ?? 0) * .50;
  s.headW = built.L?.W ?? built.bounds.w * .5;
  s.life = createGlossFace(built, { gaze: true });
  recomputeScale();
}

let queue = [];
function rebuildAll() {
  for (const s of slots) clearSlot(s);
  queue = slots.filter(s => s.recipe).slice();
}

const setFace = (s, id) => s?.life?.setFace(id);

function placeSlot(s) {
  if (!s.holder) return;
  const sc = DRAW_K * s.reveal;
  s.holder.scale.setScalar(sc);
  s.holder.position.set(s.x, s.floorY + s.lift - (1 - s.reveal) * DRAWN_H * .22 - s.feetLocal * sc, 0);
}

// ---------------------------------------------------------------
// 思念之链（成功那一幕戴到她脖子上）
// ---------------------------------------------------------------
let chain = null;
function removeChain() {
  if (!chain) return;
  chain.parent?.remove(chain);
  chain.traverse(o => { o.geometry?.dispose(); });
  chain = null;
}
function addChain(s) {
  removeChain();
  if (!s.built) return;
  const R = Math.max(.10, (s.headW ?? s.width * .5) * .52), Ry = R * .70;
  const grp = new THREE.Group();
  const beadMat = new THREE.MeshStandardMaterial({
    color: '#F2E8FF', emissive: '#A566FF', emissiveIntensity: 3.1, roughness: .16, metalness: .40 });
  const beads = [];
  const M = 15;
  for (let i = 0; i < M; i++) {
    const th = Math.PI / 180 * (22 + (136 * i) / (M - 1));
    const bead = new THREE.Mesh(new THREE.SphereGeometry(Math.max(.013, R * .145), 10, 8), beadMat);
    bead.position.set(Math.cos(th) * R, -Math.sin(th) * Ry, R * .20);
    bead.scale.setScalar(0);
    beads.push(bead); grp.add(bead);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(R * .34, 0),
    new THREE.MeshStandardMaterial({ color: '#FBF4FF', emissive: '#C089FF',
      emissiveIntensity: 3.4, roughness: .08, metalness: .25 }));
  gem.position.set(0, -Ry - R * .34, R * .26);
  gem.scale.setScalar(0);
  grp.add(gem);
  grp.position.set(0, s.neckY, 0);
  s.holder.add(grp);
  chain = grp;
  chain.userData = { beads, gem, grow: 0 };

  // 链条后面再加一团光晕（必须带贴图，没 map 的 SpriteMaterial 是个实心方块）
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: DOT_TEX, color: '#C9A6FF', transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending }));
  glow.scale.set(R * 4.0, R * 3.4, 1);
  glow.position.set(0, s.neckY - R * .35, R * .05);
  s.holder.add(glow);

  // 她整个人罩一层紫光
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: DOT_TEX, color: '#C9A6FF', transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending }));
  halo.scale.set(s.width * 1.7, s.height * 1.5, 1);
  halo.position.set(0, (s.feetLocal + s.neckY) / 2, -.12);
  s.holder.add(halo);
  chain.userData.halo = halo;
  chain.userData.glow = glow;
}

// ---------------------------------------------------------------
// DOM 特效：紫光汇聚 / 镜片 / ✓✗ / 说话圈
// ---------------------------------------------------------------
function toScreen(x, y) {
  const v = new THREE.Vector3(x, y, 0).project(camera);
  return { x: (v.x + 1) / 2 * stageEl.clientWidth, y: (1 - v.y) / 2 * stageEl.clientHeight };
}
function toScreenH(s) {
  const a = toScreen(s.x, s.floorY), b = toScreen(s.x, s.floorY + DRAWN_H);
  return Math.abs(b.y - a.y);
}

/** 一束从顶上打下来的光，落在她身上（DOM 画，比在 3D 里搭锥体省事得多） */
function shootBeam(s) {
  const W = stageEl.clientWidth, H = stageEl.clientHeight;
  const p = toScreen(s.x, s.floorY);
  const hw = toScreenH(s) * .30;                   // 她的半宽（屏幕 px）
  const cx = p.x, bot = p.y + 6;
  const halfTop = W * .210, halfBot = hw * 1.32;
  const poly = [
    [cx - halfTop, 0], [cx + halfTop, 0],
    [cx + halfBot, bot / H * 100], [cx - halfBot, bot / H * 100],
  ].map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(2)}%`).join(',');
  beamCone.style.clipPath = `polygon(${poly})`;
  beamEl.classList.add('on');
}

function shootRays(s) {
  raysEl.innerHTML = '';
  const p = toScreen(s.x, s.floorY + DRAWN_H * .30);   // 汇聚在胸口，别横穿她的脸
  const W = stageEl.clientWidth, H = stageEl.clientHeight;
  const corners = [[-30, -30], [W + 30, -30], [-30, H + 30], [W + 30, H + 30]];
  corners.forEach(([cx, cy], i) => {
    const dx = p.x - cx, dy = p.y - cy;
    const len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) * 180 / Math.PI;
    const d = document.createElement('div');
    d.className = 'ray';
    d.style.left = cx + 'px'; d.style.top = cy + 'px';
    d.style.width = len + 'px';
    d.style.transform = `rotate(${ang}deg)`;
    d.style.animationDelay = (i * .08) + 's';
    raysEl.appendChild(d);
  });
  raysEl.classList.add('on');
  setTimeout(() => raysEl.classList.remove('on'), 2800);
}

const FRAGMENTS = [
  { ico: '👑', txt: '金色花园' },
  { ico: '🏪', txt: '热闹集市' },
  { ico: '🗡️', txt: '三片领地' },
  { ico: '💭', txt: '褪色的记忆' },
];

// 点错：那位公主碎成一地镜片，其中三四片映着前几关
function shatter(s) {
  const p = toScreen(s.x, s.floorY + DRAWN_H * .5);
  const h = toScreenH(s), w = h * .56;
  const left = p.x - w / 2, top = p.y - h * .5;
  const COLS = 3, ROWS = 3;
  const fragSlots = new Set([1, 5, 12, 16]);
  const frags = FRAGMENTS.slice().sort(() => Math.random() - .5);
  let k = 0, fi = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    for (const tri of [
      [[c, r], [c + 1, r], [c + 1, r + 1]],
      [[c, r], [c + 1, r + 1], [c, r + 1]],
    ]) {
      const d = document.createElement('div');
      d.className = 'shard';
      d.style.clipPath = 'polygon(' + tri.map(([x, y]) =>
        `${(x / COLS * 100).toFixed(2)}% ${(y / ROWS * 100).toFixed(2)}%`).join(',') + ')';
      d.style.left = left + 'px'; d.style.top = top + 'px';
      d.style.width = w + 'px'; d.style.height = h + 'px';
      const gx = tri.reduce((a, q) => a + q[0], 0) / 3 / COLS;
      const gy = tri.reduce((a, q) => a + q[1], 0) / 3 / ROWS;
      const m = 70 + Math.random() * 110;
      d.style.setProperty('--dx', ((gx - .5) * m * 1.25 + (Math.random() * 40 - 20)).toFixed(0) + 'px');
      d.style.setProperty('--dy', ((gy - .5) * m * 1.05 + 14 + Math.random() * 34).toFixed(0) + 'px');
      d.style.setProperty('--rot', ((Math.random() * 2 - 1) * 74).toFixed(0) + 'deg');
      if (fragSlots.has(k)) {
        const f = frags[fi++ % frags.length];
        const el = document.createElement('div');
        el.className = 'frag';
        el.style.left = (gx * 100).toFixed(1) + '%';
        el.style.top = (gy * 100).toFixed(1) + '%';
        el.innerHTML = `<div class="i">${f.ico}</div><div class="t">${f.txt}</div>`;
        d.appendChild(el);
      }
      shardsEl.appendChild(d);
      setTimeout(() => d.remove(), 1150);
      k++;
    }
  }
}

function mark(s, kind) {
  const p = toScreen(s.x, s.floorY + DRAWN_H * 1.06);
  const d = document.createElement('div');
  d.className = 'mark ' + kind;
  d.textContent = kind === 'ok' ? '✓' : '✗';
  d.style.left = p.x + 'px'; d.style.top = p.y + 'px';
  marksEl.appendChild(d);
  setTimeout(() => d.classList.add('out'), kind === 'ok' ? 2400 : 900);
  setTimeout(() => d.remove(), kind === 'ok' ? 3200 : 2400);
}

const rings = [];
function mkSpeakRings() {
  for (let i = 0; i < N; i++) {
    const d = document.createElement('div');
    d.className = 'spkring';
    marksEl.appendChild(d);
    rings.push(d);
  }
}
function placeRings() {
  for (let i = 0; i < N && i < rings.length; i++) {
    const s = slots[i];
    const p = toScreen(s.x, s.floorY + DRAWN_H * .03);
    // 圈的尺寸按台座在屏幕上的实际宽度算 —— 换了视口也不会跑偏
    const a = toScreen(s.x - DRAWN_H * .30, s.floorY);
    const b = toScreen(s.x + DRAWN_H * .30, s.floorY);
    rings[i].style.left = p.x + 'px';
    rings[i].style.top = p.y + 'px';
    rings[i].style.width = Math.round(b.x - a.x) + 'px';
    rings[i].style.height = Math.round((b.x - a.x) * .40) + 'px';
    rings[i].classList.toggle('on', G.speaker === i && !s.gone);
  }
}

// ---------------------------------------------------------------
// HUD
// ---------------------------------------------------------------
const setHint = t => { hintEl.innerHTML = t || ''; };   // 名字要带高亮标签
function say(who, txt, face = '😈') {
  bubbleWho.textContent = who; bubbleTxt.innerHTML = txt; bubbleFace.textContent = face;
  bubbleEl.classList.add('on');
}
const hideBubble = () => bubbleEl.classList.remove('on');
function verdict(txt, good) {
  verdictTxt.textContent = txt; verdictTxt.className = good ? 'good' : '';
  verdictEl.classList.add('on');
  clearTimeout(verdict._t);
  verdict._t = setTimeout(() => verdictEl.classList.remove('on'), good ? 1900 : 900);
}
function showTag(s, txt) {
  const p = toScreen(s.x, s.floorY + DRAWN_H * 1.06);
  fragTagEl.style.left = p.x + 'px'; fragTagEl.style.top = p.y + 'px';
  fragTagEl.innerHTML = txt;   // 名字要带高亮标签
  fragTagEl.classList.add('on');
}

// ---------------------------------------------------------------
// 游戏状态
// ---------------------------------------------------------------
const G = {
  phase: 'idle', t: 0,
  realSlot: 0, taps: 0, firstTry: null, wrongCount: 0, t0: 0,
  fallback: false, notes: [],
  speaker: -1, lines: [], lineI: -1, lineT: 0,
  hintUsed: false,
};

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 三位依次开口 —— 台词刻意不提供任何身份线索。
// 玩家会本能地想从语气里找答案，然后发现没有用，只能回到记忆。
const SPEECH = [
  { txt: '我记得你。你在花园里数过我们。', face: 'happy' },
  { txt: '我也记得。你救了我。', face: 'happy' },
  { txt: '……你们都别说了。', face: 'sad' },
];

function newRound() {
  removeChain();
  shardsEl.innerHTML = ''; raysEl.innerHTML = ''; rings.length = 0;
  // 只清掉上一轮的 ✓✗ 和说话圈 —— marksEl 里还住着 #fragTag，
  // 用 innerHTML='' 会把它一起删掉，之后再找就找不到了（踩过一次）
  for (const el of [...marksEl.children]) if (el.id !== 'fragTag') el.remove();
  mkSpeakRings();
  glowEl.classList.remove('on');
  beamEl.classList.remove('on');
  whisperEl.classList.remove('on');
  fogEl.classList.remove('on');
  askEl.classList.remove('on');
  fragTagEl.classList.remove('on');
  btnMain.hidden = true; btnHint.hidden = true;
  verdictEl.classList.remove('on');
  hideBubble();
  stageEl.classList.add('faded'); stageEl.classList.remove('solved');
  setHint('');
  barNote.textContent = '';
  G.notes = [];

  // ---- 真公主 ----
  let real = loadPrincess();
  G.fallback = !real;
  if (!real) {
    real = makeRecipe((Math.random() * 1e9) | 0);
    savePrincess(real);   // 让第 5 关结局从光里走出来的还是这一张脸
    G.notes.push('没接到 sessionStorage，改用现场生成的公主 + 开场记忆碎片');
  }
  const A = makeFakeA(real), B = makeFakeB(real);
  G.notes.push(A.note, B.note);

  // ---- 摆位 ----
  // 有"记忆碎片"那一段时，她先站在中间；到"现身"再滑到边上，
  // 免得"刚才站中间"变成位置提示。
  G.phase = 'setup';
  if (G.fallback) {
    G.realSlot = Math.random() < .5 ? 0 : 2;
    const others = [0, 1, 2].filter(i => i !== G.realSlot);
    slots[G.realSlot].recipe = real;
    slots[others[0]].recipe = A.recipe;
    slots[others[1]].recipe = B.recipe;
  } else {
    const order = shuffle([0, 1, 2]);
    G.realSlot = order[0];
    slots[order[0]].recipe = real;
    slots[order[1]].recipe = A.recipe;
    slots[order[2]].recipe = B.recipe;
  }

  for (const s of slots) {
    s.gone = false; s.wrong = false; s.flash = 0; s.dissolve = false; s.near = 0;
    s.lift = 0; s.liftUntil = 0; s.reveal = 0; s.ringWant = 0;
    // 碎片那一段她站正中；但把她"最终的位置"留给 homeX，
    // 现身时再滑过去 —— 别让 homeX 也是 0 的那位跟她叠在一起
    s.homeX = (s.i - (N - 1) / 2) * CELL_W;
    s.tx = (G.fallback && s.i === G.realSlot) ? 0 : s.homeX;
    s.x = s.tx;
    s.ped.position.x = s.x;
  }

  rebuildAll();

  G.phase = 'whisper'; G.t = 0;
  G.taps = 0; G.firstTry = null; G.wrongCount = 0; G.hintUsed = false;
  G.speaker = -1; G.lineI = -1; G.lineT = 0; G.lines = [];
  G.t0 = performance.now();
  G.buildT0 = G.t0;              // 建人开始；只用来量"被排除掉的等待"

  whisperSub.innerHTML = '接下来：三个人里，点出<b class="nm">小忆公主</b>。';
  whisperEl.classList.add('on');
  fogEl.classList.add('on');
  barNote.textContent = G.fallback ? '你没走过第 1 关 —— 先补给你一段记忆碎片' : '';
}

function startFragment() {
  fogEl.classList.remove('on');
  whisperEl.classList.remove('on');
  G.phase = 'fragment'; G.t = 0;

  const real = slots[G.realSlot];
  real.tx = 0; real.x = 0;                 // 碎片这一段她站中间
  real.ped.position.x = 0;
  real.ringWant = .9;
  // 把她的建人顺序提到最前（队列里还有两个假人，8ms/帧足够快）
  queue = [real, ...slots.filter(s => s !== real)];
  setHint('');
  say('镜厅', '记忆的碎片浮上来了。<b>看清楚</b>。', '👑');
  setTimeout(() => showTag(real, '这是<b class="nm">小忆公主</b>'), 300);
}

/** 把颜色还给玩家 —— 现身（startAppear）和调试直达"选择"（toChoose）都要用。
 *  为什么必须复色：见 startAppear 里的批注（这一关的差别只在发色上）。 */
function restoreColour() { stageEl.classList.remove('faded'); }

function startAppear() {
  fogEl.classList.remove('on');
  whisperEl.classList.remove('on');
  fragTagEl.classList.remove('on');
  G.phase = 'appearSlide'; G.t = 0;
  setHint('');
  say('魔王', '三个都是我送你的礼物。<b>挑一个带走吧</b>。', '😈');

  // ★ 把颜色还回来（第八批批注：「第四关认出念念，因为颜色被消除了，认不出来，
  //   建议恢复颜色」）★
  // 这一关要在三张几乎一样的脸里认人，而"假 A"和小忆公主的差别**只在发色**上。
  // 全程压着 saturate(.42)，等于把唯一的那条线索也一起擦掉了 —— 那不是难，是不可能。
  // 所以雾一散、三位现身就复色；"复色"不再当通关奖励，奖励交给光芒、锁链
  // 和那句「就是她！」。（下一局 newRound() 会把 faded 加回来。）
  restoreColour();

  for (const s of slots) {
    // 碎片那一段骗过位置的那位，这时候滑到真正的位置去。
    // 不要重置她的 reveal —— 她已经在台上了，重新淡入会闪一下。
    s.tx = s.homeX;
    s.ringWant = 0;
  }
  askEl.classList.add('on');
}

function startTalk() {
  G.phase = 'talk'; G.t = 0;
  // 台词随机分给三位 —— 内容和身份必须正交
  const assign = shuffle([0, 1, 2]);
  G.lines = assign.map((slot, k) => ({ slot, ...SPEECH[k], ms: LINE_MS }));
  G.lineI = -1; G.lineT = -1000;          // 先让魔王那句停 1 秒
  say('魔王', '她们都说自己是真的。<b>你只能信你的记忆</b>。', '😈');
}

function startChoose() {
  G.phase = 'choose'; G.t = 0;
  G.speaker = -1;
  // 快进到"可以选"时，三位候选人可能还没完全显形；先把 reveal 推满，
  // 否则画面近乎空的，玩家却能点中透明的人（交付前审计发现）。
  for (const s of slots) s.reveal = 1;
  // 「这是小忆公主」那块牌子是碎片那一段用的，进"选择"之前必须收掉 ——
  // 真实流程里 startAppear() 已经收过；这里再收一次，让调试直达路径和真实流程一致
  // （不然截图出来的状态会带着一块牌子，位置还是上一阶段的）。
  fragTagEl.classList.remove('on');
  setHint('谁才是<b class="nm">小忆公主</b>？点她就行');
  say('魔王', '不急。想好了再点。', '😈');
}

function judge(s) {
  if (G.phase !== 'choose' || s.gone) return;
  const ok = s.i === G.realSlot;
  if (G.firstTry === null) G.firstTry = ok;
  if (ok) solve(s); else miss(s);
}

function miss(s) {
  G.taps++; G.wrongCount++;
  s.gone = true; s.wrong = true; s.ringWant = 0;
  mark(s, 'no');
  shatter(s);
  verdict('……不是她', false);
  setTimeout(() => { s.gone = false; s.wrong = false; }, 1500);
  if (G.wrongCount === 1) {
    say('魔王', '……再看清楚一点。', '😈');
    btnHint.hidden = false;
  } else {
    say('魔王', '……算了。我给你看一眼，就一眼。', '😈');
    setTimeout(() => flashReal(HINT_MS), 900);
  }
}

function flashReal(ms) {
  if (G.phase !== 'choose') return;
  const s = slots[G.realSlot];
  G.hintUsed = true;
  s.flash = 1; s.ringWant = 1;
  btnHint.hidden = true;
  showTag(s, '这是<b class="nm">小忆公主</b>的样子');
  setTimeout(() => {
    s.flash = 0; s.ringWant = 0;
    fragTagEl.classList.remove('on');
  }, ms);
}

function solve(s) {
  G.taps++;
  G.phase = 'solved'; G.t = 0;
  G.speaker = -1;
  btnHint.hidden = true;
  askEl.classList.remove('on');
  setHint('');
  s.ringWant = 1;
  setFace(s, 'happy');
  mark(s, 'ok');
  shootRays(s);
  shootBeam(s);
  addChain(s);
  stageEl.classList.remove('faded');
  stageEl.classList.add('solved');
  const gp = toScreen(s.x, s.floorY + DRAWN_H * .52);
  glowEl.style.background =
    `radial-gradient(circle at ${gp.x.toFixed(0)}px ${gp.y.toFixed(0)}px, ` +
    `rgba(210,180,255,.52) 0%, rgba(150,105,235,.24) 24%, rgba(150,105,235,0) 62%)`;
  glowEl.classList.add('on');
  verdict('就是她！', true);

  // 两个假公主悄悄化掉 —— 她们本来就不是人
  for (const o of slots) if (o !== s) o.dissolve = true;

  setTimeout(() => say('小忆', '那天你也在花园里。<b>我看见你了。</b>', '👸'), 1000);
  setTimeout(() => {
    verdictEl.classList.remove('on');
    const secs = ((performance.now() - G.t0) / 1000).toFixed(0);
    // 记进这一局的档案：最后那张通关证书要用
    record('l4', { taps: G.taps, wrong: G.wrongCount, hint: G.hintUsed, secs: +secs });
    btnMain.hidden = false; btnMain.textContent = '收下思念之链';
  }, 2900);
}

// ---------------------------------------------------------------
// 逐帧
// ---------------------------------------------------------------
function animateSlot(s, t, dt) {
  // 位置滑移（碎片那一段之后归位）
  s.x += (s.tx - s.x) * Math.min(1, dt * 4.2);
  s.ped.position.x = s.x;

  if (!s.built || !s.holder) {
    s.ped.userData.ring.material.opacity = 0;
    return;
  }

  if (s.dissolve) s.reveal += (0 - s.reveal) * Math.min(1, dt * 1.5);
  const vis = s.reveal > .015 && !s.gone;
  s.holder.visible = vis;
  if (!vis) {
    s.ped.userData.ring.material.opacity = 0;
    return;
  }

  const own = t * s.rate + s.phase;
  const head = s.life.update(own, dt);

  s.lift += ((t < s.liftUntil ? DRAWN_H * .10 : 0) - s.lift) * Math.min(1, dt * 7);
  placeSlot(s);

  // 呼吸 + 轻微摇摆 —— 三个人都在动，才像三个活人而不是三张贴图
  const sy = 1 + Math.sin(own * 1.75) * .009;
  const swayX = Math.sin(own * .52) * CELL_W * .007;
  // 认出来之后她朝你走近一步 —— 镜头是正的，"往前"只能靠变大 + 微微下沉
  const near = s.near ?? 0;
  const sc = DRAW_K * s.reveal * (1 + near * .09);
  s.holder.position.x = s.x + swayX;
  s.holder.position.y += Math.cos(own * .35) * DRAWN_H * .006 - near * DRAWN_H * .015;
  s.holder.scale.set(sc / Math.sqrt(sy), sc * sy, sc / Math.sqrt(sy));

  const hd = s.built.head;
  hd.position.set(head.x, hd.userData.restY + head.y, 0);
  hd.rotation.set(head.pitch, head.yaw, head.rot);

  // 台座脚圈
  const want = Math.max(s.ringWant, s.flash ? 1 : 0);
  s.ring += (want - s.ring) * Math.min(1, dt * 6);
  const pulse = .78 + Math.sin(t * 2.4 + s.phase) * .22;
  s.ped.userData.ring.material.opacity = s.ring * .85 * pulse;

  // 思念之链一珠一珠亮起来
  if (chain && chain.parent === s.holder) {
    const u = chain.userData;
    u.grow = Math.min(1, u.grow + dt * .85);
    u.beads.forEach((b, i) => {
      b.scale.setScalar(Math.max(0, Math.min(1, u.grow * 1.6 - i * .055)));
      b.position.y += Math.sin(t * 2.1 + i * .55) * .00035;
    });
    u.gem.scale.setScalar(Math.max(0, Math.min(1, u.grow * 1.4 - .55)));
    u.gem.rotation.y += dt * 1.4;
    u.halo.material.opacity = u.grow * .10;
    u.glow.material.opacity = u.grow * .30 * (.82 + .18 * Math.sin(t * 2.6));
  }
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
  if (G.phase === 'whisper') {
    if (G.t * 1000 >= WHISPER_MS) (G.fallback ? startFragment() : startAppear());
  } else if (G.phase === 'fragment') {
    const r = slots[G.realSlot];
    r.reveal += (1 - r.reveal) * Math.min(1, dt * 5);
    if (G.t * 1000 >= FRAG_MS) startAppear();
  } else if (G.phase === 'appearSlide') {
    for (const s of slots) s.reveal += (1 - s.reveal) * Math.min(1, dt * 3.4);
    if (G.t * 1000 >= 2200) startTalk();
  } else if (G.phase === 'talk') {
    G.lineT += dt * 1000;
    if (G.lineT >= 0 && (G.lineI < 0 || G.lineT >= G.lines[G.lineI].ms)) {
      if (G.lineI >= 0) setFace(slots[G.lines[G.lineI].slot], 'idle');
      G.lineI++; G.lineT = 0;
      if (G.lineI >= G.lines.length) startChoose();
      else {
        const L = G.lines[G.lineI];
        G.speaker = L.slot;
        say('一位公主', L.txt, '👸');
        setFace(slots[L.slot], L.face);
        slots[L.slot].liftUntil = t + .35;
      }
    }
  } else if (G.phase === 'solved') {
    slots[G.realSlot].near = Math.min(1, G.t / 1.6);   // 向你走一步
  }

  for (const s of slots) animateSlot(s, t, dt);
  for (const d of dust.items) {
    d.sp.position.y += d.vy * dt;
    if (d.sp.position.y > EXT.cy + VIS.hh) d.sp.position.y = EXT.cy - VIS.hh;
    d.sp.material.opacity = .18 + .30 * (.5 + .5 * Math.sin(t * .8 + d.ph));
  }
  placeRings();

  camera.position.set(0, EXT.cy, dist);
  camera.lookAt(0, EXT.cy, 0);
  renderer.render(scene, camera);
}

const MIN_FRAME_MS = 1000 / 30;
let lastDraw = -1e9;
let loopErrLogged = false;
function loop() {
  const now = performance.now();
  if (now - lastDraw < MIN_FRAME_MS - .5) return;
  lastDraw = now;
  // ★ 一帧出错不能把整关冻住。three 的 setAnimationLoop 里，回调抛一次异常就
  //   不会再排下一帧 —— 表现是"画面停在最后一帧、角色再也不出现"，而且控制台
  //   只留一条红字，很难从屏幕上看出是代码死了。这里兜住，记一次日志继续跑。
  try {
    frame(now);
  } catch (e) {
    if (!loopErrLogged) {
      loopErrLogged = true;
      console.error('[level4] frame error（已兜住，继续渲染）', e);
    }
  }
}

// ---------------------------------------------------------------
// 相机适配：CONTAIN，永远不出画；顺便把构图上要用到的世界尺寸反推出来
// ---------------------------------------------------------------
function fit() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  const aspect = w / Math.max(1, h);
  const halfW = EXT.w / 2, halfH = EXT.h / 2;
  dist = Math.max(halfH / TAN_V, halfW / (TAN_V * aspect)) + 1;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);

  // 真正能看见的世界矩形（z=0 那一层）
  const hh = dist * TAN_V, hw = hh * aspect;
  VIS = { hh, hw };
  TARGET_H = hh * 2 * CHAR_FRAC;
  CELL_W = hw * CELL_FRAC;
  FLOOR = EXT.cy + hh - hh * 2 * FLOOR_FRAC;
  applyLayout();
}

// ---------------------------------------------------------------
// 输入：只有"点击"。判定用【屏幕距离最近】—— 40–60 岁手抖，
// 命中区要比角色本身宽松得多。
// ---------------------------------------------------------------
function pickAt(clientX, clientY) {
  const r = stageEl.getBoundingClientRect();
  const px = clientX - r.left, py = clientY - r.top;
  let best = null, bestD = Infinity;
  for (const s of slots) {
    // 判定的是【从脚到头顶这一整条竖线】的距离，不是一个中心点：
    // 大家的第一直觉是点"那个人"——点脸、点衣服、点脚边，都该算中。
    // 只盯着一个点的话，点在她脸上反而会没反应，玩家会以为卡了。
    const a = toScreen(s.x, s.floorY + DRAWN_H * .02);
    const b = toScreen(s.x, s.floorY + DRAWN_H * 1.02);
    const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const d = Math.hypot(a.x - px, Math.min(Math.max(py, y0), y1) - py);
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
  if (!d || d.moved > 8) return;
  // ★ 批注（第九批）：「前面的介绍还未结束，用户会急于去点正确的公主，但是没有反应」。
  //   所以介绍阶段**整段可点**：
  //     · 低语屏点一下   → 直接进现身（＝「跳过低语」）
  //     · 点到某一位公主 → **立刻判定**，不等魔王那三句台词念完 —— 玩家想选，就让他选
  //     · 点空白         → 快进到"可以选"（省下剩下的台词）
  //   这样从进关到可以动手，任何一刻点下去都有反应。
  if (G.phase === 'whisper') { (G.fallback ? startFragment() : startAppear()); return; }
  if (G.phase === 'appearSlide' || G.phase === 'talk') {
    const early = pickAt(e.clientX, e.clientY);
    // 提前判定要先把状态摆成"可以选"的样子：判定入口自身会检查 phase，
    // 说话圈跟的是 G.speaker，清掉它免得停在某一位脚下当提示。
    if (early) { G.phase = 'choose'; G.speaker = -1; judge(early); return; }
    startChoose(); return;
  }
  if (G.phase !== 'choose') return;
  const s = pickAt(e.clientX, e.clientY);
  if (s) judge(s);
});

btnMain.onclick = () => { location.href = 'story.html?at=4'; };
btnHint.onclick = () => flashReal(HINT_MS);

document.getElementById('bubbleSpk').onclick = () => {
  try {
    const u = new SpeechSynthesisUtterance(bubbleTxt.textContent);
    u.lang = 'zh-CN'; speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* 不可用就静默 */ }
};

// ---------------------------------------------------------------
// 启动
// ---------------------------------------------------------------
fit();
layOut();
newRound();
frame(performance.now());
renderer.setAnimationLoop(loop);
let rzT = 0;
addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(fit, 180); });

// 调试入口（截图 / 自动化用）
window.__l4 = (() => {
  const flush = () => { while (queue.length) buildSlot(queue.shift()); };
  // 直接把画面推到"题面"状态：雾和低语全收掉，提问条打开
  const pre = () => {
    flush();
    for (const s of slots) { s.tx = s.homeX; s.x = s.homeX; s.ped.position.x = s.x; }
    whisperEl.classList.remove('on');
    fogEl.classList.remove('on');
    fragTagEl.classList.remove('on');
    askEl.classList.add('on');
  };
  // 让三位立刻站在最终位置上、完全不透明（跳过滑移和淡入）
  const settle = () => {
    flush();
    for (const s of slots) { s.x = s.tx; s.reveal = 1; s.ped.position.x = s.x; }
    frame(performance.now());
  };
  return {
    G, slots, scene, camera, renderer, frame, judge, pickAt, clothOf,
    reset: newRound, flush, settle,
    toWhisper() { flush(); G.phase = 'whisper'; G.t = 0; },
    toFragment() { flush(); startFragment(); },
    toAppear() { pre(); startAppear(); },
    toTalk() { pre(); settle(); startTalk(); settle(); },
    toChoose() { pre(); settle(); startTalk(); startChoose(); settle(); restoreColour(); },
    flash() { window.__l4.toChoose(); flashReal(HINT_MS); },
    toWrong() {
      window.__l4.toChoose();
      const w = slots.find(s => s.i !== G.realSlot);
      if (w) { G.phase = 'choose'; judge(w); }
    },
    toSolved() {
      window.__l4.toChoose();
      const r = slots[G.realSlot];
      if (r) { G.phase = 'choose'; judge(r); }
    },
    stats: () => ({
      phase: G.phase, realSlot: G.realSlot, fallback: G.fallback,
      taps: G.taps, firstTry: G.firstTry, wrongCount: G.wrongCount, hintUsed: G.hintUsed,
      TARGET_H, CELL_W, FLOOR, dist, VIS,
      built: slots.filter(s => s.built).length,
      notes: G.notes,
      cast: slots.map(s => s.recipe && ({
        slot: s.i, real: s.i === G.realSlot,
        hair: s.recipe.parts.hair.params.style,
        color: s.recipe.parts.hair.params.color,
        clothIx: s.recipe.parts.frame?.params?.clothIx,
        cloth: clothOf(s.recipe),
        eyes: s.recipe.parts.eyes.params.style,
        mouth: s.recipe.parts.mouth.params.style,
      })),
    }),
  };
})();
// 右上角的「?」：这一关测什么、对应哪个认知范式、文献出处
installHelp('l4');
