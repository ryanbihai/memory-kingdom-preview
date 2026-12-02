// =====================================================================
// 记忆王国 · 第五关「封印魔王」
//
// 角色引擎来自 kindergrimm (Unlicense, public domain) 的 gloss rig。
//
// 科学范式：事件序列记忆 / 时序记忆（Temporal Order Memory）。
//
// 关卡流程（设计方案 v3 §5.5 / v4 §4.5）：
//   ① 魔王开口
//   ② 记忆闪回：五件信物按【这一局的顺序】依次掠过（每件 1.1 秒）
//   ③ 祭坛五色归位：按【刚才闪过的顺序】把信物放上去
//      放对：那个方位亮起 + 那一色光晕从祭坛扩散出去
//            魔王开始说假话，屏幕上飘过假的提示条
//      放错：信物轻轻弹回、抖一下，可以重来
//   ④ 只剩最后一件时【整个世界安静下来】
//   ⑤ 五件归位 → 全屏复色 → 定格
//
// 三条来自设计文档的硬要求，都落在具体的地方：
//
// 1. **记忆闪回这一步不能省，但顺序必须每局重排。** 原注释写着「这是给玩家的编码机会，
//    不给的话这一关不公平」。所以五件信物会按本局顺序、一件 1.1 秒地走一遍。
//    顺序不能固定成 1→2→3→4→5：那样玩过一遍的人不用看闪回就能做完，
//    对第一次玩的人不公平。设定上说得通 —— 是魔王把顺序打乱了。
//
// 2. **假提示条必须一眼看出是魔王在说话。** 它用灰底 + 虚线框 + 😈 + 歪斜横扫，
//    和底部那条青色真提示完全不是一个长相。而且**魔王永远是错的** ——
//    所以"学着不信他"这件事没有任何代价，不会真的把人带沟里。
//
// 3. **最后一件要安静。** 排除法已经把答案送到手上了，那一下不该再考记忆，
//    该考仪式感：魔王闭嘴、假提示条停发、画面压暗、只剩祭坛在亮。
// =====================================================================
import * as THREE from '../vendor/three.module.min.js';
import { buildGloss, newGRecipe, ensureGParams } from './gloss/grig.js';
import { studioEnv, makeMaterialFactory, dressScene } from './gloss/gmedia.js';
import { createGlossFace } from './gloss/gface.js';
import { makeRng, hashStr } from './rng.js';
import { makePretty, loadPrincess } from './characters.js';
import { ARTIFACTS, ICONS } from './artifacts.js';
import { installHelp } from './help.js';
import { record, summary } from './progress.js';


// ---------------------------------------------------------------
// 参数
// ---------------------------------------------------------------
const EXT = { w: 4.0, h: 4.6, cy: .10 };
const ALTAR_Y = -.62;              // 祭坛台面
const SOCKET_R = .30;
const WALL_Z = .7;
const KINGDOM_ZOOM = 1.55;         // 王国全景画得比取景框大一圈，终局"拉开"才有东西可露

const NONO_Z = -1.30;              // 小忆公主站在祭坛后面（五色要留在她前面）
const FB_MS = 1100;                // 闪回每件停留（原来 700ms 太快，一晃就过去了）
const FB_GAP = 280;                // 两件之间留一个空档，免得前后糊在一起
const FB_LEAD = 900;               // 点完"准备好了"之后先只留字幕，再出第一件
const QUIET_AFTER = 4;             // 放对几件之后进入"安静"

// 这一局的正确顺序 = 闪回里展示的顺序。**每局重新打乱** ——
// 固定成关卡顺序（1→2→3→4→5）的话，玩过一次的人不用看闪回就能背出来。
let SEQUENCE = ARTIFACTS.slice();
function shuffleSequence() {
  const a = ARTIFACTS.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  SEQUENCE = a;
}

// ---------------------------------------------------------------
// 舞台
// ---------------------------------------------------------------
const stageEl = document.getElementById('stage');
const washEl = document.getElementById('wash');
const veilEl = document.getElementById('veil');
const flashEl = document.getElementById('flash');
const fbEl = document.getElementById('flashback');
const fbBox = document.getElementById('fbBox');
const readyEl = document.getElementById('ready');
const fbIcon = document.getElementById('fbIcon');
const fbName = document.getElementById('fbName');
const fbSeq = document.getElementById('fbSeq');
const lieBarEl = document.getElementById('lieBar');
const lieTxt = document.getElementById('lieTxt');
const hintEl = document.getElementById('hint');
const trayEl = document.getElementById('tray');
const barEl = document.getElementById('bar');
const verdictEl = document.getElementById('verdict');
const verdictTxt = document.getElementById('verdictTxt');
const bubbleEl = document.getElementById('bubble');
const bubbleWho = document.getElementById('bubbleWho');
const bubbleTxt = document.getElementById('bubbleTxt');
const bubbleFace = document.getElementById('bubbleFace');
const shotEl = document.getElementById('shot');
const shotBig = document.getElementById('shotBig');
const shotCap = document.getElementById('shotCap');
const shotBtn = document.getElementById('btnShot');
const btnMain = document.getElementById('btnMain');
const barNote = document.getElementById('barNote');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const dressed = dressScene(scene, renderer, { shadows: 'wall', span: 9, wallZ: WALL_Z });
renderer.toneMappingExposure = 1.16;
const materialFor = makeMaterialFactory(studioEnv(renderer));
const camera = new THREE.PerspectiveCamera(26, 1, .1, 100);
const TAN_V = Math.tan(26 * Math.PI / 360);
scene.background = new THREE.Color('#050F13');

// 一个软光点贴图，给祭坛的光晕用（没有 map 的 SpriteMaterial 是个实心方块）
const DOT_TEX = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,1)');
  rg.addColorStop(.32, 'rgba(255,255,255,.55)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

// ---------------------------------------------------------------
// 背景：两张烘焙贴图 —— 洞窟（正常）和王国全景（终局）
// ---------------------------------------------------------------
let dist = 12;
function rectAtWall(zoom = 1) {
  const hh = (dist + WALL_Z) * TAN_V, hw = hh * camera.aspect;
  const M = 1.06;
  return { W: hw * 2 * M * zoom, H: hh * 2 * M * zoom, cy: EXT.cy, PX: 200 };
}

function tex(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy?.() ?? 1;
  return t;
}

function canvasFor(zoom) {
  const r = rectAtWall(zoom);
  const cv = document.createElement('canvas');
  cv.width = Math.round(r.W * r.PX);
  cv.height = Math.round(r.H * r.PX);
  const g = cv.getContext('2d');
  const X = x => (x + r.W / 2) * r.PX;
  const Y = y => (r.cy + r.H / 2 - y) * r.PX;
  return { cv, g, X, Y, r, top: r.cy + r.H / 2, bot: r.cy - r.H / 2 };
}

function bakeCavern() {
  const { cv, g, X, Y, r, top, bot } = canvasFor(1);
  const { W, H, PX } = r;
  const SW = cv.width, SH = cv.height;
  const R = makeRng(0x5EA17);

  const bg = g.createLinearGradient(0, Y(top), 0, Y(bot));
  bg.addColorStop(0, '#0B2A30');
  bg.addColorStop(.45, '#0A2026');
  bg.addColorStop(1, '#050F13');
  g.fillStyle = bg; g.fillRect(0, 0, SW, SH);

  // 岩层
  for (let i = 0; i < 9; i++) {
    const y = Y(R.r(bot, top)), h = PX * R.r(.10, .34);
    g.fillStyle = `rgba(0,0,0,${R.r(.10, .26).toFixed(3)})`;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= SW; x += SW / 8) g.lineTo(x, y + Math.sin(x * .0026 + i) * PX * .07);
    g.lineTo(SW, y + h); g.lineTo(0, y + h);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(120,200,190,.055)'; g.lineWidth = PX * .008;
    g.beginPath();
    for (let x = 0; x <= SW; x += SW / 8) {
      const yy = y + Math.sin(x * .0026 + i) * PX * .07;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }

  // 钟乳石
  for (let x = -W / 2 - .2; x < W / 2 + .2; x += R.r(.22, .42)) {
    const w = PX * R.r(.05, .13), h = PX * R.r(.22, .78);
    g.fillStyle = 'rgba(6,20,26,.85)';
    g.beginPath(); g.moveTo(X(x) - w, Y(top)); g.lineTo(X(x) + w, Y(top));
    g.lineTo(X(x), Y(top) - h); g.closePath(); g.fill();
  }

  // 祭坛背后的大圆符阵
  {
    const cx = X(0), cyy = Y(.05), rr = PX * 1.45;
    const rg = g.createRadialGradient(cx, cyy, 0, cx, cyy, rr);
    rg.addColorStop(0, 'rgba(52,179,160,.20)');
    rg.addColorStop(.62, 'rgba(52,179,160,.07)');
    rg.addColorStop(1, 'rgba(52,179,160,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(cx, cyy, rr, 0, 7); g.fill();
    g.strokeStyle = 'rgba(127,227,210,.30)'; g.lineWidth = PX * .016;
    for (const q of [.62, 1.0, 1.34]) { g.beginPath(); g.arc(cx, cyy, PX * q, 0, 7); g.stroke(); }
    g.strokeStyle = 'rgba(127,227,210,.18)'; g.lineWidth = PX * .012;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * PX, cyy + Math.sin(a) * PX);
      g.lineTo(cx + Math.cos(a) * PX * 1.34, cyy + Math.sin(a) * PX * 1.34);
      g.stroke();
    }
  }

  // 石地
  const fy = Y(ALTAR_Y - .30);
  const fg = g.createLinearGradient(0, fy, 0, SH);
  fg.addColorStop(0, '#153036');
  fg.addColorStop(.4, '#0C2027');
  fg.addColorStop(1, '#050E12');
  g.fillStyle = fg; g.fillRect(0, fy, SW, SH - fy);
  g.strokeStyle = 'rgba(127,227,210,.10)'; g.lineWidth = PX * .01;
  for (let k = 1; k <= 5; k++) {
    const dy = Math.pow(k, 1.7) * .16;
    g.beginPath(); g.moveTo(0, fy + PX * dy); g.lineTo(SW, fy + PX * dy); g.stroke();
  }

  const vg = g.createLinearGradient(0, Y(top), 0, Y(top - H * .3));
  vg.addColorStop(0, 'rgba(2,8,10,.86)'); vg.addColorStop(1, 'rgba(2,8,10,0)');
  g.fillStyle = vg; g.fillRect(0, Y(top), SW, Y(top - H * .3) - Y(top));

  return tex(cv);
}

/** 终局用的王国全景：花园 / 瞭望塔 / 演武场 / 镜厅，都在晨光里 */
function bakeKingdom() {
  const { cv, g, X, Y, r, top, bot } = canvasFor(KINGDOM_ZOOM);
  const { PX } = r;
  const SW = cv.width, SH = cv.height;

  const sky = g.createLinearGradient(0, Y(top), 0, Y(-.4));
  sky.addColorStop(0, '#8FD7E8');
  sky.addColorStop(.45, '#CFE7DA');
  sky.addColorStop(1, '#FFE9C0');
  g.fillStyle = sky; g.fillRect(0, Y(top), SW, Y(-.4) - Y(top));

  // 远山
  g.fillStyle = 'rgba(120,150,160,.32)';
  g.beginPath(); g.moveTo(0, Y(-.35));
  for (let x = 0; x <= SW; x += SW / 12) g.lineTo(x, Y(-.35 - Math.abs(Math.sin(x * .0031)) * .55));
  g.lineTo(SW, Y(-2.2)); g.lineTo(0, Y(-2.2)); g.closePath(); g.fill();

  // 草地
  const gr = g.createLinearGradient(0, Y(-.4), 0, Y(bot));
  gr.addColorStop(0, '#A8CF9A');
  gr.addColorStop(.5, '#BFD8A6');
  gr.addColorStop(1, '#D9E4BA');
  g.fillStyle = gr; g.fillRect(0, Y(-.4), SW, Y(bot) - Y(-.4));

  // 一栋建筑：从 y=0 长到 y=h，带砖缝、拱窗、门、檐口、瓦顶和旗帜。
  // 终局会把它拉开给玩家看，纯色方块撑不住，所以细节都画在这一层贴图上。
  const tower = (x, w, h, c, c2, roof) => {
    const L = X(x - w / 2), R = X(x + w / 2), cx = X(x);
    const yTop = Y(h), yBase = Y(0);
    const wpx = PX * w, hpx = yBase - yTop;

    // 塔身 + 左侧阴影 / 右侧受光，先做出体积
    g.fillStyle = c; g.fillRect(L, yTop, wpx, hpx);
    const body = g.createLinearGradient(L, 0, R, 0);
    body.addColorStop(0, 'rgba(0,0,0,.18)');
    body.addColorStop(.30, 'rgba(0,0,0,0)');
    body.addColorStop(.72, 'rgba(255,255,255,.10)');
    body.addColorStop(1, 'rgba(255,255,255,.02)');
    g.fillStyle = body; g.fillRect(L, yTop, wpx, hpx);

    // 砖缝：横向 + 错缝竖线
    const brickH = Math.max(4, PX * .055);
    g.lineWidth = Math.max(1, PX * .006);
    g.strokeStyle = 'rgba(40,40,50,.11)';
    for (let yy = yTop + brickH; yy < yBase; yy += brickH) {
      g.beginPath(); g.moveTo(L, yy); g.lineTo(R, yy); g.stroke();
    }
    g.strokeStyle = 'rgba(40,40,50,.06)';
    let row = 0;
    for (let yy = yTop + brickH; yy < yBase; yy += brickH, row++) {
      const off = row % 2 ? wpx * .25 : wpx * .5;
      g.beginPath(); g.moveTo(L + off, yy); g.lineTo(L + off, Math.min(yy + brickH, yBase)); g.stroke();
      g.beginPath(); g.moveTo(R - off, yy); g.lineTo(R - off, Math.min(yy + brickH, yBase)); g.stroke();
    }

    // 腰线
    g.fillStyle = c2; g.fillRect(L, Y(h * .55), wpx, Math.max(2, PX * .05));

    // 拱窗（三扇，按塔高分布）
    const win = (wx, wy, ww, wh) => {
      g.fillStyle = 'rgba(38,42,55,.42)';
      g.beginPath();
      g.moveTo(wx, wy + wh);
      g.lineTo(wx, wy + ww / 2);
      g.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
      g.lineTo(wx + ww, wy + wh);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.16)';
      g.lineWidth = Math.max(1, PX * .008);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.20)';
      g.fillRect(wx - ww * .12, wy + wh, ww * 1.24, Math.max(1, PX * .012));
    };
    const ww = Math.min(wpx * .22, PX * .13), wh = ww * 1.5;
    win(cx - ww / 2, yTop + hpx * .16, ww, wh);
    win(cx - ww / 2, yTop + hpx * .38, ww, wh);
    win(cx - ww / 2, yTop + hpx * .60, ww, wh);

    // 底部拱门
    const dw = wpx * .30, dh = Math.min(PX * .20, hpx * .25);
    g.fillStyle = 'rgba(32,35,46,.50)';
    g.beginPath();
    g.moveTo(cx - dw / 2, yBase);
    g.lineTo(cx - dw / 2, yBase - dh + dw / 2);
    g.arc(cx, yBase - dh + dw / 2, dw / 2, Math.PI, 0);
    g.lineTo(cx + dw / 2, yBase);
    g.closePath(); g.fill();

    // 檐口
    g.fillStyle = 'rgba(0,0,0,.16)';
    g.fillRect(L - PX * .05, yTop, wpx + PX * .10, Math.max(2, PX * .035));
    g.fillStyle = c2;
    g.fillRect(L - PX * .05, yTop - PX * .01, wpx + PX * .10, Math.max(1, PX * .018));

    // 尖顶 + 受光面 + 瓦纹
    const roofTop = yTop - PX * roof;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(L - PX * .07, yTop);
    g.lineTo(cx, roofTop);
    g.lineTo(R + PX * .07, yTop);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.14)';
    g.beginPath();
    g.moveTo(cx, roofTop);
    g.lineTo(R + PX * .07, yTop);
    g.lineTo(cx, yTop);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.14)';
    g.lineWidth = Math.max(1, PX * .007);
    for (let k = 1; k <= 4; k++) {
      const yy = yTop - PX * roof * k / 5;
      const spread = ((R - L) / 2 + PX * .07) * k / 5;
      g.beginPath(); g.moveTo(cx - spread, yy); g.lineTo(cx + spread, yy); g.stroke();
    }

    // 旗杆 + 三角旗
    g.strokeStyle = 'rgba(60,50,40,.55)';
    g.lineWidth = Math.max(1, PX * .010);
    g.beginPath(); g.moveTo(cx, roofTop); g.lineTo(cx, roofTop - PX * .22); g.stroke();
    g.fillStyle = c2;
    g.beginPath();
    g.moveTo(cx, roofTop - PX * .22);
    g.lineTo(cx + PX * .14, roofTop - PX * .18);
    g.lineTo(cx, roofTop - PX * .14);
    g.closePath(); g.fill();
  };

  // 金色花园：一片圆树冠
  g.fillStyle = 'rgba(232,163,61,.40)';
  g.fillRect(X(-1.78), Y(.16), PX * .98, Y(-.4) - Y(.16));
  for (let i = 0; i < 5; i++) {
    const x = -1.68 + i * .19, hh = .44 + (i % 2) * .18;
    g.fillStyle = i % 2 ? '#D9A94E' : '#C9922F';
    g.beginPath(); g.arc(X(x), Y(hh), PX * .23, 0, 7); g.fill();
    g.fillStyle = '#7A5A22';
    g.fillRect(X(x) - PX * .03, Y(hh - .22), PX * .06, Y(-.4) - Y(hh - .22));
  }
  // 远处一圈城墙，把地平线填住（砖缝 + 垛口明暗）
  const wallTop = Y(.10), wallBot = Y(-.02);
  g.fillStyle = 'rgba(196,170,132,.55)';
  g.fillRect(0, wallTop, SW, wallBot - wallTop);
  g.strokeStyle = 'rgba(120,95,65,.14)';
  g.lineWidth = Math.max(1, PX * .005);
  for (let yy = wallTop + PX * .03; yy < wallBot; yy += PX * .035) {
    g.beginPath(); g.moveTo(0, yy); g.lineTo(SW, yy); g.stroke();
  }
  for (let x = -3.2; x < 3.2; x += .30) {
    const bx = X(x), bw = PX * .17, by = Y(.22), bh = Y(.10) - Y(.22);
    g.fillStyle = 'rgba(200,176,140,.72)';
    g.fillRect(bx, by, bw, bh);
    g.fillStyle = 'rgba(0,0,0,.10)';
    g.fillRect(bx + bw * .70, by, bw * .30, bh);
  }
  tower(-.78, .42, 1.75, '#5B84C4', '#8FB2E4', .48);   // 瞭望塔（蓝）
  tower(-.06, .52, 1.22, '#D2705A', '#E8A08C', .36);    // 演武场（朱）
  tower(.92, .74, 2.05, '#9B7FD4', '#C3AEEE', .62);     // 镜厅（紫）
  tower(1.95, .44, 1.10, '#34B3A0', '#7FE3D2', .30);     // 摆渡口（青）
  tower(-2.15, .40, 1.32, '#8FA36A', '#BCCB9A', .38);    // 集市（绿）

  // 晨光
  const sun = g.createRadialGradient(X(0), Y(2.1), 0, X(0), Y(2.1), PX * 3.4);
  sun.addColorStop(0, 'rgba(255,246,214,.55)');
  sun.addColorStop(1, 'rgba(255,246,214,0)');
  g.fillStyle = sun; g.fillRect(0, 0, SW, SH);

  return tex(cv);
}

function setBackdrop(texture, zoom = 1) {
  const wall = dressed?.wall;
  if (!wall || !texture) return;
  if (!wall.userData.unit) {
    wall.geometry.dispose();
    wall.geometry = new THREE.PlaneGeometry(1, 1);
    wall.userData.unit = true;
    wall.material.color.set('#ffffff');
    wall.material.roughness = 1;
    wall.material.metalness = 0;
  }
  const r = rectAtWall(zoom);
  wall.scale.set(r.W, r.H, 1);
  wall.position.set(0, r.cy, -WALL_Z);
  const old = wall.material.map;
  wall.material.map = texture;
  wall.material.needsUpdate = true;
  if (old && old !== texture) old.dispose();
}

// ---------------------------------------------------------------
// 祭坛 + 五个方位
// ---------------------------------------------------------------
const socketY = i => ALTAR_Y + .10 + (1 - Math.abs(i - 2) / 2) * .16;
const socketX = i => (i - 2) * .60;
const sockets = [];

function buildAltar() {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#40727A', roughness: .84, metalness: .08 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.86, .42, 48), stone);
  base.position.y = ALTAR_Y - .21;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.6, .035, 10, 60),
    new THREE.MeshStandardMaterial({ color: '#77B0B6', roughness: .45, metalness: .3 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = ALTAR_Y;
  g.add(base, rim);

  for (let i = 0; i < 5; i++) {
    const grp = new THREE.Group();
    grp.position.set(socketX(i), socketY(i), .12);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(SOCKET_R * .82, SOCKET_R, .07, 28),
      new THREE.MeshStandardMaterial({ color: '#2C5A62', roughness: .7, metalness: .12 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(SOCKET_R, .024, 10, 40),
      new THREE.MeshStandardMaterial({ color: '#6FA8AE', roughness: .45, metalness: .3 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = .045;
    // 光晕用【球】而不是平躺的圆盘：相机基本是正对着的，
    // 平盘在这个角度上只剩一条边，五色全变成五根白条。
    const orb = new THREE.Mesh(new THREE.SphereGeometry(SOCKET_R * .52, 20, 16),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .22, metalness: .25,
        emissive: '#ffffff', emissiveIntensity: 0 }));
    orb.position.y = .13;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: DOT_TEX, color: '#ffffff', transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = .13;
    halo.scale.setScalar(SOCKET_R * 4.4);
    grp.add(cup, ring, orb, halo);
    g.add(grp);
    sockets.push({ grp, ring, orb, halo, lit: 0, want: 0 });
  }
  scene.add(g);
}

// ---------------------------------------------------------------
// 魔王 与 小忆公主
// ---------------------------------------------------------------
/** 把一组网格的材料克隆一份再往灰里拉、同时压暗。
 *  不能直接改 materialFor 缓存的材质 —— 那会把别处用同一份材质的角色一起弄灰。
 *  只去饱和是不够的：'mist' 那套配色本来就浅，光去饱和会变成一大团发白的棉花。 */
function grayOut(group, t, dark = 1) {
  group.traverse(o => {
    if (!o.isMesh || !o.material) return;
    if (!o.material.userData.mkGray) {
      const old = o.material;
      o.material = old.clone();
      o.material.userData.mkGray = true;
      o.material.userData.baseColor = old.color ? old.color.clone() : null;
      o.material.userData.baseEmissive = old.emissiveIntensity ?? 0;
    }
    const m = o.material;
    if (m.userData.baseColor) {
      const b = m.userData.baseColor;
      const l = b.r * .299 + b.g * .587 + b.b * .114;
      m.color.setRGB(
        (b.r + (l - b.r) * t) * dark,
        (b.g + (l - b.g) * t) * dark,
        (b.b + (l - b.b) * t) * dark);
    }
    if (m.emissiveIntensity !== undefined) m.emissiveIntensity = m.userData.baseEmissive * (1 - t);
  });
}

let demon = null, demonHolder = null, demonFace = null, demonBaseScale = 1, demonBaseY = .95;
let nono = null, nonoHolder = null, nonoFace = null;
let nonoReal = false;   // 结局那位是不是"玩家记住的那张脸"（没走过第 1 关时为 false）

function buildDemon() {
  const r = newGRecipe(90210);
  r.species = 'monster';
  r.stance = 'none';
  r.palette = 'mist';                       // 最灰的一套配色
  ensureGParams(r);
  const built = buildGloss(r, { materialFor });
  const B = built.bounds;
  demonBaseScale = 1.60 / B.h;
  demonBaseY = .52 - B.minY * demonBaseScale;
  demonHolder = new THREE.Group();
  demonHolder.scale.setScalar(demonBaseScale);
  demonHolder.position.set(0, demonBaseY, -.75);
  demonHolder.add(built.group);
  scene.add(demonHolder);
  demon = built;
  demonFace = createGlossFace(built, { gaze: true });
  demonFace.setFace('angry');
  grayOut(built.group, .84, DEMON_DARK);
}

/** 结局里从光里走出来的那位，**必须**是玩家在第 1 关记住的那张脸。
 *  ★ 原来这里是 Math.random() 现造一位公主 ★ —— 最后一幕换了个陌生人，
 *  整条故事线（记住她 → 认出她 → 她回来了）在这一秒断掉。
 *  存的是【配方】，几关用同一个 rig 重建，长相一模一样；
 *  只有"没走过第 1 关、直接跳进第 5 关"才现场补一位。 */
function buildNono() {
  let r = loadPrincess();
  nonoReal = !!r;
  if (!r) {
    const seed = (Math.random() * 1e9) | 0;
    r = newGRecipe(seed);
    r.species = 'humanoid';
    r.stance = 'biped';
    ensureGParams(r);
    r.body = 'sphere';
    makePretty(makeRng(hashStr(`${seed}:pretty`)), r);
  }
  const built = buildGloss(r, { materialFor });
  const B = built.bounds;
  const sc = 1.95 / B.h;
  nonoHolder = new THREE.Group();
  nonoHolder.scale.setScalar(sc);
  // 站在祭坛【后面】：五色要留在她前面亮着，那是这一幕的主角。
  // 站在台上会把她正前方三个方位的颜色全挡住。
  nonoHolder.position.set(0, ALTAR_Y - B.minY * sc, NONO_Z);
  nonoHolder.add(built.group);
  nonoHolder.visible = false;
  scene.add(nonoHolder);
  nono = built;
  nonoFace = createGlossFace(built, { gaze: true });
  nonoFace.setFace('happy');
}

// ---------------------------------------------------------------
// 状态
// ---------------------------------------------------------------
const G = {
  phase: 'idle',   // idle | intro | flash | place | quiet | finale | freeze | end
  t: 0, fbIdx: -1, fbT: 0, fbGap: false,
  step: 0, taps: 0, bad: 0, lieAt: 0, finIdx: 0,
};
let grayTo = 0, pullBack = 0, demonQuiet = 0, nonoUp = 0;
const DEMON_DARK = .46;   // 只去饱和还不够 —— 还得压暗，否则是一大团发白的棉花
const veiled = { r: 0 };
const placed = new Set();

const setHint = t => { hintEl.textContent = t || ''; };
function say(who, txt, face = '😈') {
  bubbleWho.textContent = who; bubbleTxt.innerHTML = txt; bubbleFace.textContent = face;
  bubbleEl.classList.add('on');
}
const hideBubble = () => bubbleEl.classList.remove('on');
function verdict(txt, good) {
  verdictTxt.textContent = txt; verdictTxt.className = good ? 'good' : '';
  verdictEl.classList.add('on');
  clearTimeout(verdict._t);
  verdict._t = setTimeout(() => verdictEl.classList.remove('on'), good ? 1500 : 900);
}

/** 重播一次 CSS 动画（先把类摘掉再强制重排） */
function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// ---------------------------------------------------------------
// 信物托盘
// ---------------------------------------------------------------
const cards = new Map();

function buildTray() {
  trayEl.innerHTML = '';
  cards.clear();
  // 托盘【固定】按信物的本来顺序摆，不跟着本局答案洗牌：
  // 要记的是闪回顺序，托盘只是货架。货架每局都换位置，只会让
  // 40–60 岁的人每局多找一次按钮 —— 那是负担，不是难度。
  for (const a of ARTIFACTS) {
    const d = document.createElement('button');
    d.type = 'button';
    d.className = 'card-art';
    d.style.borderColor = a.c + '66';
    d.innerHTML = `<span style="color:${a.c}">${ICONS[a.icon]}</span><span class="nm">${a.name}</span>`;
    d.onclick = () => pick(a);
    trayEl.appendChild(d);
    cards.set(a.key, d);
  }
}

// 魔王说的话。**全部是假的**，而且他只在你还会犹豫的时候才开口。
const DEMON_LINES = [
  '……你确定？我记着可不是这个。',
  '刚才那件，你不是第二个拿到的吧？',
  '慢着。你再想想。',
  '顺序错了，整座祭坛都得推倒重来哦。',
  '你要是记错了，那五色可就永远回不来了。',
];
const SULK_LINES = ['……哼。', '……运气好而已。', '……你记性倒是不差。'];

/** 魔王飘过去的假提示条：永远是错的，所以不信他没有代价 */
function showLie() {
  const pool = SEQUENCE.filter(a => !placed.has(a.key) && a.key !== SEQUENCE[G.step]?.key);
  if (!pool.length) return;
  const a = pool[(Math.random() * pool.length) | 0];
  lieTxt.innerHTML = `下一个：<b>${a.name}</b>`;
  replay(lieBarEl, 'on');
}

// ---------------------------------------------------------------
// 放信物
// ---------------------------------------------------------------
function pick(a) {
  if (G.phase !== 'place' && G.phase !== 'quiet') return;
  if (placed.has(a.key)) return;
  G.taps++;
  const want = SEQUENCE[G.step];

  if (a.key === want.key) { placeCorrect(a); return; }

  G.bad++;
  const c = cards.get(a.key);
  if (c) { replay(c, 'nope'); }
  verdict('……再想想', false);
  // 灰雾涌一下：信物被弹回来
  washEl.style.background = 'radial-gradient(circle at 50% 58%, rgba(170,170,170,.55) 0%, rgba(130,130,130,0) 70%)';
  replay(washEl, 'on');
}

function placeCorrect(a) {
  placed.add(a.key);
  const i = G.step;
  G.step++;
  cards.get(a.key)?.classList.add('used');
  sockets[i].want = 1;
  sockets[i].ring.material.color.set(a.c);
  sockets[i].orb.material.color.set(a.c);
  sockets[i].orb.material.emissive.set(a.c);
  sockets[i].halo.material.color.set(a.c);

  washEl.style.background =
    `radial-gradient(circle at 50% 58%, ${a.c}CC 0%, ${a.c}66 34%, ${a.c}00 72%)`;
  replay(washEl, 'on');
  verdict(`「${a.name}」归位`, true);

  if (G.step >= SEQUENCE.length) { startFinale(); return; }
  // 只剩最后一件 → 安静下来。排除法已经把答案送到手上了，
  // 那一下不该再考记忆，该考仪式感。
  if (G.step >= QUIET_AFTER) { startQuiet(); return; }

  G.lieAt = performance.now() + 650;
  const sulk = Math.random() < .35;
  say('魔王', sulk
    ? SULK_LINES[(Math.random() * SULK_LINES.length) | 0]
    : DEMON_LINES[(G.step - 1) % DEMON_LINES.length], '😈');
}

function startQuiet() {
  G.phase = 'quiet';
  hideBubble();
  lieBarEl.classList.remove('on');
  setHint('最后一件。慢一点。');
  barNote.textContent = '魔王不说话了 —— 剩下的你自己知道。';
  setTimeout(() => {
    if (G.phase === 'quiet') say('魔王', '……你怎么不说话了。', '😈');
  }, 1500);
}

// ---------------------------------------------------------------
// 终局：七拍（设计文档里的五拍 + 换背景 + 收尾）
// ---------------------------------------------------------------
function startFinale() {
  G.phase = 'finale'; G.t = 0; G.finIdx = 0;
  // 记进这一局的档案（放在终局动画【之前】：终局那 11 秒不算玩的时间）
  record('l5', {
    bad: G.bad, taps: G.taps,
    secs: +((performance.now() - G.t0) / 1000).toFixed(1),
  });
  hideBubble(); lieBarEl.classList.remove('on');
  setHint(''); barNote.textContent = '';
  verdictEl.classList.remove('on');
  barEl.style.transition = 'opacity .8s';
  barEl.style.opacity = '0';
}

const FINALE = [
  [0, () => {
    // 拍 1：五色同时亮起
    sockets.forEach(s => { s.want = 1; });
    stageEl.classList.remove('faded');
    stageEl.classList.add('lit');
    washEl.style.background =
      'radial-gradient(circle at 50% 58%, rgba(255,255,255,.92) 0%, rgba(255,240,200,.5) 30%, rgba(255,240,200,0) 70%)';
    replay(washEl, 'on');
  }],
  [900, () => {
    // 拍 2：白闪盖住背景替换，镜头同时拉开
    replay(flashEl, 'on');
    setBackdrop(kingdomTex, KINGDOM_ZOOM);
    pullBack = 1;
  }],
  [2000, () => {
    // 拍 3：涟漪复色（mask 半径每帧推一点）
    veilEl.classList.add('on');
    veiled.r = 0;
  }],
  [4400, () => { demonQuiet = 1; document.body.classList.add('demon-gone'); }],  // 拍 4：魔王缩成一片安静的灰色，雾里的红眼一起熄灭
  [5800, () => { nonoHolder.visible = true; nonoUp = 1; }],   // 拍 5：小忆公主从光里走出来
  [8000, () => {
    // 定格：这一刻值得截图
    G.phase = 'freeze';
    veilEl.classList.remove('on');
    veilEl.style.opacity = '0';
    stageEl.style.transition = 'filter 1.2s';
    shotBig.textContent = '五 色 归 位';
    // ★ 第八批批注：「第五关结束后，现在是引导截屏？不需要引导截屏，
    //   应该引导去看结算页面」★
    //   原来这里写的是「📸 这一刻，值得记下来」—— 等于让玩家自己去截图，
    //   成绩单在哪、怎么发全靠猜。现在改成把成绩单直接递到手上：
    //   一句话 + 一颗按钮，点不点都进得去（不点的话 6 秒后自动过去）。
    shotCap.textContent = '你的认知成绩单已经出来了';
    shotEl.classList.add('on');
    shotBtn.hidden = false;
  }],
  [14000, () => goResult()],
];

// ---------------------------------------------------------------
// 结局 → 跳转到【独立的】认知成绩单页面。
//
// 原来这里是一层浮层（在游戏画面上盖一个盒子），按批注改成单独一页：
// 成绩单是要发出去的东西，独立成页才撑得起，也才能按海报的版式 1:1 做。
// 记录（progress.js 的 sessionStorage）在同一个标签页里跨页面共享，直接跳即可。
// ---------------------------------------------------------------
function goResult() {
  G.phase = 'end';
  shotEl.classList.remove('on');
  location.href = 'result.html';
}
// ---------------------------------------------------------------
// 逐帧
// ---------------------------------------------------------------
let last = performance.now();
function frame(now = performance.now()) {
  const t = now / 1000, dt = Math.max(0, Math.min(.1, (now - last) / 1000));
  last = now;
  G.t += dt;

  // 闪回：先只留字幕（FB_LEAD）→ 每件停留 FB_MS → 每件之间留 FB_GAP 的空档。
  // 空档是必要的：五件连着闪，前后两件会糊成一个印象。
  if (G.phase === 'flash') {
    G.fbT += dt * 1000;
    if (G.fbIdx < 0) {
      if (G.fbT >= FB_LEAD) { G.fbT = 0; G.fbIdx = 0; showFb(0); }
    } else if (G.fbGap) {
      if (G.fbT >= FB_GAP) {
        G.fbT = 0; G.fbGap = false; G.fbIdx++;
        if (G.fbIdx >= SEQUENCE.length) { fbEl.classList.remove('on'); startPlace(); }
        else showFb(G.fbIdx);
      }
    } else if (G.fbT >= FB_MS) {
      G.fbT = 0; G.fbGap = true;
      fbBox.classList.remove('on');          // 只收卡片，字幕留着
    }
  }
  if (G.lieAt && now >= G.lieAt && G.phase === 'place') { G.lieAt = 0; showLie(); }

  // 终局时间轴
  if (G.phase === 'finale') {
    const ms = G.t * 1000;
    while (G.finIdx < FINALE.length && ms >= FINALE[G.finIdx][0]) {
      FINALE[G.finIdx][1](); G.finIdx++;
    }
  }
  // 涟漪：mask 半径每帧写一次（CSS 不会对渐变做插值）
  if (pullBack && veiled.r < 168 && G.phase === 'finale') {
    veiled.r += dt * 40;
    const m = `radial-gradient(circle at 50% 62%, transparent 0%, transparent ${veiled.r}%, #000 ${veiled.r + 14}%)`;
    veilEl.style.webkitMaskImage = m;
    veilEl.style.maskImage = m;
  }

  // 祭坛
  for (const s of sockets) {
    s.lit += ((s.want ? 1 : 0) - s.lit) * Math.min(1, dt * 3.2);
    s.ring.material.emissive.copy(s.ring.material.color);
    s.ring.material.emissiveIntensity = s.lit * 2.2;
    s.orb.material.emissiveIntensity = s.lit * 2.8;
    s.orb.scale.setScalar(.30 + s.lit * .70);
    s.halo.material.opacity = s.lit * (.60 + .22 * Math.sin(t * 2.2 + s.grp.position.x * 3));
    s.halo.scale.setScalar(SOCKET_R * (3.4 + s.lit * 1.6));
  }
  // 魔王
  if (demon) {
    const own = t * .8;
    const head = demonFace.update(own, dt);
    const h = demon.head;
    h.position.set(head.x, h.userData.restY + head.y, 0);
    h.rotation.set(head.pitch, head.yaw, head.rot);
    if (demonQuiet) {
      demonHolder.scale.setScalar(demonHolder.scale.x
        + (demonBaseScale * .36 - demonHolder.scale.x) * Math.min(1, dt * 2.2));
      demonHolder.position.y += ((ALTAR_Y + .20) - demonHolder.position.y) * Math.min(1, dt * 2.2);
      grayTo = Math.min(1, grayTo + dt * .8);
      grayOut(demon.group, .84 + grayTo * .16, DEMON_DARK * (1 - grayTo * .35));
      if (demonFace.face() !== 'sad') demonFace.setFace('sad');
    } else {
      demonHolder.position.y = demonBaseY + Math.sin(own * .8) * .03;
    }
  }
  // 小忆公主
  if (nono && nonoUp) {
    const head = nonoFace.update(t * .9, dt);
    const h = nono.head;
    h.position.set(head.x, h.userData.restY + head.y, 0);
    h.rotation.set(head.pitch, head.yaw, head.rot);
    nonoHolder.position.z += (NONO_Z + .55 - nonoHolder.position.z) * Math.min(1, dt * 1.6);
  }
  if (pullBack) pullBack = Math.min(1, pullBack + dt * .5);

  const d = dist + pullBack * 3.6;
  camera.position.set(0, EXT.cy, d);
  camera.lookAt(0, EXT.cy - .06, 0);
  renderer.render(scene, camera);
}

function showFb(i) {
  const a = SEQUENCE[i];
  fbIcon.innerHTML = ICONS[a.icon];
  fbIcon.style.color = a.c;
  fbName.textContent = a.name;
  fbName.style.color = a.c;
  // 只报"第几件"，不再报出处 —— 顺序每局都打乱，
  // "第 1 件 · 第 3 关 · 三片领地"这种话自己跟自己打架。
  fbSeq.textContent = `第 ${i + 1} 件`;
  fbBox.classList.add('on');
}

const MIN_FRAME_MS = 1000 / 30;
let lastDraw = -1e9;
function loop() {
  const now = performance.now();
  if (now - lastDraw < MIN_FRAME_MS - .5) return;
  lastDraw = now;
  frame(now);
  // 这一关没有流式队列（同步建完才起循环），第一帧画出来就是"画面齐了"
  if (window.__uiReady) window.__uiReady();
}

// ---------------------------------------------------------------
// 流程
// ---------------------------------------------------------------
function startIntro() {
  G.phase = 'intro'; G.t = 0;
  setHint('');
  say('魔王', '五件信物……你以为凑齐了，就赢得了我？', '😈');
  setTimeout(() => { if (G.phase === 'intro') showReady(); }, 2400);
}

/** 「准备好了吗」—— 闪回不自动开始。
 *  40–60 岁的人可能正在低头找眼镜、或者刚把手机拿稳，一晃而过等于没给。 */
function showReady() {
  G.phase = 'ready'; G.t = 0;
  hideBubble();
  readyEl.classList.add('on');
  setHint('');
  barNote.textContent = '';
}

function flashStart() {
  readyEl.classList.remove('on');
  hideBubble();
  // 这一关的计时起点：按下「我准备好了」、闪回真的开始那一刻。
  // （闸门前的等待不算成绩 —— 见 newRound 里的说明。）
  G.t0 = performance.now();
  // fbIdx = -1 → 先只留字幕，等用户的眼睛落定
  G.phase = 'flash'; G.fbIdx = -1; G.fbT = 0; G.fbGap = false;
  fbBox.classList.remove('on');
  fbEl.classList.add('on');
}

function startPlace() {
  G.phase = 'place'; G.t = 0;
  fbEl.classList.remove('on');            // 调试入口会直接跳到这里，顺手收掉
  readyEl.classList.remove('on');
  setHint('按亮过的顺序，一件一件放上去');
  barNote.textContent = '放错了也没关系 —— 放上去的不会掉下来';
  say('魔王', '顺序错了，我可是会笑的。', '😈');
}

function newRound() {
  placed.clear();
  G.step = 0; G.taps = 0; G.bad = 0; G.lieAt = 0; G.finIdx = 0; G.t = 0;
  // 注意：计时不在这里起。这一关开头有一道「准备好了吗」的闸门，
  // 玩家可能蹲在那儿找眼镜 —— 那段工夫不该算进成绩。
  // 计时起点挪到 flashStart()（按下按钮、闪回真的开始那一刻）。
  G.fbIdx = -1; G.fbT = 0; G.fbGap = false;
  G.phase = 'idle';
  document.body.classList.remove('demon-gone');
  grayTo = 0; pullBack = 0; demonQuiet = 0; nonoUp = 0; veiled.r = 0;
  sockets.forEach(s => { s.want = 0; s.lit = 0; });
  demonHolder.scale.setScalar(demonBaseScale);
  demonHolder.position.set(0, demonBaseY, -.75);
  demonFace.setFace('angry');
  grayOut(demon.group, .84, DEMON_DARK);
  nonoHolder.visible = false;
  nonoHolder.position.z = NONO_Z;
  stageEl.classList.add('faded'); stageEl.classList.remove('lit');
  veilEl.classList.remove('on'); veilEl.style.opacity = '';
  veilEl.style.maskImage = ''; veilEl.style.webkitMaskImage = '';
  shotEl.classList.remove('on');
  shotBtn.hidden = true;
  lieBarEl.classList.remove('on');
  readyEl.classList.remove('on');
  fbBox.classList.remove('on');
  washEl.classList.remove('on');
  verdictEl.classList.remove('on');
  hideBubble(); setHint('');
  barNote.textContent = '';
  barEl.style.opacity = '';
  btnMain.hidden = true;
  setBackdrop(cavernTex, 1);
  shuffleSequence();          // 先定这一局的顺序，再摆托盘（托盘的摆放和答案无关）
  buildTray();
  startIntro();
}

// ---------------------------------------------------------------
// 启动
// ---------------------------------------------------------------
function fit() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  const aspect = w / Math.max(1, h);
  const halfW = EXT.w / 2, halfH = EXT.h / 2;
  dist = Math.max(halfH / TAN_V, halfW / (TAN_V * aspect)) + 1;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

/** 视口变了就重烤两张背景，再按当前阶段贴回去 */
function relayout() {
  const keep = (G.phase === 'finale' || G.phase === 'freeze' || G.phase === 'end');
  if (cavernTex) cavernTex.dispose();
  if (kingdomTex) kingdomTex.dispose();
  cavernTex = bakeCavern();
  kingdomTex = bakeKingdom();
  setBackdrop(keep ? kingdomTex : cavernTex, keep ? KINGDOM_ZOOM : 1);
}

let cavernTex = null, kingdomTex = null;
fit();
relayout();
buildAltar();
buildDemon();
buildNono();
newRound();
frame(performance.now());
renderer.setAnimationLoop(loop);

let rzT = 0;
addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { fit(); relayout(); }, 200); });

document.getElementById('btnReady').onclick = () => flashStart();
// 终局的「看我的认知成绩单」——和结局动画末尾的自动跳转是同一个出口
shotBtn.onclick = () => goResult();
btnMain.onclick = () => { location.href = 'story.html?at=5'; };
document.getElementById('bubbleSpk').onclick = () => {
  try {
    const u = new SpeechSynthesisUtterance(bubbleTxt.textContent);
    u.lang = 'zh-CN'; speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* 不可用就静默 */ }
};

// 调试入口（截图 / 自动化用）
//
// 说明：内部标识符里的 nono（buildNono / nonoHolder / NONO_Z / nonoReal / rebuildNono）
// 是旧名「念念」的遗留。玩家可见文案已经全部改成「小忆公主」，但这几个内部名字**不改** ——
// `__l5.rebuildNono()` 写进了 README 和之前的排查记录，改名只会让文档对不上。
window.__l5 = {
  G, sockets, ARTIFACTS, scene, camera, renderer, frame, pick,
  get nonoReal() { return nonoReal; },   // 结局那位是不是"玩家记住的那张脸"
  /** 截图/自动化：按当前 sessionStorage 重新建一次小忆公主（验"结局用的是记住的那位"） */
  rebuildNono() { if (nonoHolder) scene.remove(nonoHolder); buildNono(); return nonoReal; },
  // SEQUENCE 每局都会被换成新数组，这里必须用 getter 拿"当前这一局"的
  get SEQUENCE() { return SEQUENCE; },
  reset: newRound,
  toReady() { showReady(); },
  toFlash() { flashStart(); G.fbIdx = 0; G.fbT = 0; G.fbGap = false; showFb(0); },
  toFlashIdx(n) { G.phase = 'flash'; G.fbIdx = n; G.fbT = 0; G.fbGap = false; readyEl.classList.remove('on'); fbEl.classList.add('on'); showFb(n); frame(performance.now()); },
  toPlace() { G.phase = 'flash'; G.fbIdx = SEQUENCE.length; G.fbT = 0; frame(performance.now()); startPlace(); frame(performance.now()); },
  /** 直接把前 n 件放对，停在"该放第 n+1 件"的状态 */
  toStep(n) {
    G.phase = 'flash'; G.fbIdx = SEQUENCE.length; G.fbT = 0;
    frame(performance.now());
    startPlace();
    for (let i = 0; i < n; i++) {
      if (!placed.has(SEQUENCE[i].key)) placeCorrect(SEQUENCE[i]);
    }
    if (G.step >= SEQUENCE.length) return G.step;
    G.phase = G.step >= QUIET_AFTER ? 'quiet' : 'place';
    if (G.phase === 'quiet') setHint('最后一件。慢一点。');
    frame(performance.now());
    return G.step;
  },
  toWrong() { this.toStep(0); G.phase = 'place'; pick(ARTIFACTS.find(a => a.key !== SEQUENCE[0].key)); },
  toLie() { this.toStep(1); G.phase = 'place'; showLie(); },
  toQuiet() { this.toStep(QUIET_AFTER); },
  toFinale() { this.toStep(SEQUENCE.length - 1); G.phase = 'place'; pick(SEQUENCE[SEQUENCE.length - 1]); },
  toEnd() { this.toFinale(); G.t = 20; frame(performance.now()); },
  /** 截图/自动化：跳过 11 秒的终局动画，直接出成绩单 */
  toEndNow() { goResult(); },
  stats: () => ({
    phase: G.phase, step: G.step, taps: G.taps, bad: G.bad,
    placed: [...placed], litSockets: sockets.filter(s => s.want).length,
    lie: lieBarEl.className,
  }),
};

installHelp('l5');
