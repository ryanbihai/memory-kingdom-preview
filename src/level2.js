// =====================================================================
// 记忆王国 · 第二关「抓住间谍」 — 可运行原型
//
// 科学范式：数字取消测验 / 视觉搜索（Libon 2026；Rowan Digital
// Cancellation Protocol）+ Foldi 2005 的"目标-干扰物相似度效应"。
// Foldi 的结论是：相似度越高，漏检与误报越多 —— 这直接给了本关
// 唯一的难度旋钮，见下面 SIM 那张表。
//
// 关卡流程（v3 §5.2 / v4 §4.2）：
//   ① 队长给出三张画像，停留 6 秒
//   ② 画像向上收起成一条窄带，人群出现
//   ③ 在九人集市里点出那三个间谍
//      点中 → 蓝光框住 + 周围人齐齐转头看他
//      点错 → 他歪头说一句平民台词；同时附近真间谍会"心虚地偷瞄一眼"
//   ④ 集齐三个 → 蓝光扫过全场，瞭望塔复色
//
// 只记录【第一次的那三次点击】用于计分（交互无限重试）。
// =====================================================================
import * as THREE from '../vendor/three.module.min.js';
import { buildGloss, newGRecipe, ensureGParams } from './gloss/grig.js';
import { studioEnv, makeMaterialFactory, dressScene } from './gloss/gmedia.js';
import { createGlossFace } from './gloss/gface.js';
import { HAIR_IDS, PALETTE_BY_ID } from './gloss/gpalette.js';
import { MALE_HAIR, MALE_BROWS, MALE_EYES, SPY_SPECS, makeSpy } from './characters.js';
import { pickShadeApart, pickShadeIndexApart, hairHex, MIN_HAIR_LUMA, MIN_SKIN_LUMA } from './colorblind.js';
import { makeRng, hashStr } from './rng.js';
import { installHelp } from './help.js';
import { record } from './progress.js';

// ---------------------------------------------------------------
// 参数
// ---------------------------------------------------------------
const COLS = 3, ROWS = 3;
const CELL_W = 1.24, CELL_H = 1.48;
const CROWD_TOP = .55;         // 第一排人群（中心线）
const STRIP_Y = 2.30;          // 画像条的位置
const JITTER = .05;            // 集市感：位置和大小都抖一点 —— 不能抖出遮挡，也不能抖到点不准
// 人群里的角色目标身高（世界单位）与"画像"放大倍率。
// 上一版这里只有 ~1.06，屏幕上一共 100px 高，眉毛只有 4px ——
// 用户的原话是"是不是区分在低像素小物件上了"，答案就是。所以整体放大。
const WANT_H = 1.45;
const MAX_W_FRAC = .86;        // 人物宽度最多占格子的多少（留左右缝，别顶住隔壁）
const MUG_SPACING = 1.32;
// 画像比人群里的人稍小一点：画像条在上面占的那一块高度，
// 直接决定下面三排人能有多大。
const MUG_BIG = .66, MUG_ADD = .10;
// 三排人各自往后站一点，给人群一点纵深。
// ★ 第八批第三批（批注：「九宫格人物太大了，互相形成了遮挡」）★
//   上一版行距 1.10 < 人高 1.60 —— 每排都盖住后一排三成；而且点人用的是【射线】，
//   前排会先把点击接住，后排那几位又挤又点不准。现在：
//     行距 1.48 ≥ 人高 1.45（前后不叠） · 列距 1.24 + 宽度上限 86%（左右留缝）
//     抖动 .10 → .05（抖动不能再制造遮挡）
//   镜头距离在竖屏下由"列距总和"决定，所以列距没敢加太多：
//   人物在屏幕上约 143px 高，只比上一版小 6%，但不再互相压住。
const ROW_Z = .22;

const MUG_MS = 6000;           // 画像展示时长
const COLLAPSE_MS = 800;       // 收起时长

// ---------------------------------------------------------------
// 舞台
// ---------------------------------------------------------------
const stageEl = document.getElementById('stage');
const fogEl = document.getElementById('fog');
const hintEl = document.getElementById('hint');
const tauntsEl = document.getElementById('taunts');
const verdictEl = document.getElementById('verdict');
const verdictTxt = document.getElementById('verdictTxt');
const bubbleEl = document.getElementById('bubble');
const bubbleWho = document.getElementById('bubbleWho');
const bubbleTxt = document.getElementById('bubbleTxt');
const bubbleFace = document.getElementById('bubbleFace');
const btnMain = document.getElementById('btnMain');
const barNote = document.getElementById('barNote');
const stripbarEl = document.getElementById('stripbar');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const dressed = dressScene(scene, renderer, { shadows: 'wall', span: 9, wallZ: .55 });
// 第一关是金色花园，第二关换成冷灰的石板集市 —— 两个关卡第一眼就不一样
renderer.toneMappingExposure = 1.16;
if (dressed?.wall) dressed.wall.material.color.set('#DDD9D0');
scene.background = new THREE.Color('#DDD9D0');
const materialFor = makeMaterialFactory(studioEnv(renderer));
const camera = new THREE.PerspectiveCamera(26, 1, .1, 100);

// ---------------------------------------------------------------
// 座位
// ---------------------------------------------------------------
const rowY = r => CROWD_TOP - r * CELL_H;
const BOT = rowY(ROWS - 1) - .86;
const TOP = STRIP_Y + .63;
const CY = (TOP + BOT) / 2;
const HALF_H = (TOP - BOT) / 2;

let slots = [], mugs = [], crowd = [];

function mkSlot(kind, i, x, y, z = 0) {
  return {
    kind, i, x, y, z, jx: 0, jy: 0, jsc: 1,
    built: null, holder: null, recipe: null, life: null,
    scale: 1, phase: Math.random() * 20, rate: .85 + Math.random() * .35,
    lift: 0, liftUntil: 0, reveal: 0, mk: 0, gone: false,
    isSpy: false, caught: false, spyOf: -1, line: '',
  };
}

function layOut() {
  slots = []; mugs = []; crowd = [];
  for (let i = 0; i < 3; i++) {
    const s = mkSlot('mug', i, (i - 1) * 1.38, CY);   // 大图位置（阶段一）
    mugs.push(s); slots.push(s);
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const s = mkSlot('crowd', crowd.length,
      (c - (COLS - 1) / 2) * CELL_W, rowY(r), -(ROWS - 1 - r) * ROW_Z);
    crowd.push(s); slots.push(s);
  }
}

function clearSlot(s) {
  if (!s.built) return;
  scene.remove(s.holder);
  s.built.group.traverse(o => o.geometry?.dispose());
  s.built = null; s.life = null; s.holder = null;
}

// ---------------------------------------------------------------
// 造人：本关【全是男性】。
//
// 这一条是设计上的硬要求，不是审美偏好：公主是长发、大眼睛、腮红、笑嘴，
// 间谍如果也是那个长相，"记住三张脸再在人群里认出来"这件事会被性别
// 这层最大的差异冲淡 —— 玩家会先按"男的女的"分组，而不是按脸记。
// 所以间谍走另一套取值：短硬发型、平眉、抿嘴、无腮红、戴护目镜。
// 规则在 characters.js 的 makeSpy 里，和公主共用同一份文件，不会走样。
// ---------------------------------------------------------------
// 注意：beanie / band 是"戴在光头上的"，上游 layout 里 hatBare 会直接把
// hasHair 置 false —— 头发整个不画。那会把最强的一个区分特征抹掉，
// 所以间谍直接不给帽子。（帽子也不进相似度的账：间谍全都不戴，它做不了区分。）
function makeRecipe(seed) {
  const r = newGRecipe(seed);
  r.species = 'humanoid';
  r.stance = 'biped';
  ensureGParams(r);
  r.body = 'sphere';
  return makeSpy(makeRng(hashStr(`${seed}:spy`)), r);
}

// ---------------------------------------------------------------
// 相似度：Foldi 2005 的那个旋钮，在这里落成【四个大特征】。
//
// 上一版算在 5 个特征上（specs / brows / hair / hairColor / skin），实测出两个问题：
//   · 30 局 1080 个对子里，出现 1 对 5 个特征全同（真·双胞胎），
//     84 对共享 3 个、228 对共享 2 个 —— 而其中"只差眉毛"的那些，
//     眉毛在屏幕上只有 4 个像素，看上去就是同一个人。
//   · 平民可以只和间谍差"发色 chocolate → ash"，两个都是深棕。
// 所以：**相似度只算四个大特征，而且每换一项都必须"看得出不同"。**
// 眉毛退成纯噪声 —— 它可以是额外的差异，但永远不能是唯一的差异。
// ---------------------------------------------------------------
// 眉毛和眼睛【不进相似度的账】，但对平民自由随机 ——
// 它们永远不是两个人之间唯一的区别（大特征至少有 2 项不同），
// 只是让九个人看起来真的像九个不同的人，而不是同一张脸换了头发。
const BIG = ['specs', 'hair', 'hairColor', 'skin'];
// 眼镜只有"不戴 / 墨镜"两档。原本还有 round / square 两种细框，
// 但放大了之后发现一个坑：**这些角色本身的大白眼珠就读起来像圆眼镜**，
// 再加一圈细框，满屏都是"戴眼镜的人"，这条线索反而糊掉了。
// 现在三档分得很开：不戴 / 墨镜（实心深色）/ 护目镜（间谍小队记号，浅色片）。
const SPECS_POOL = ['none', 'sunnies'];
const HAIR_POOL = MALE_HAIR;
// 色距 ≥ 0.20 的一档男发色。上游的 ink/espresso/chocolate/chestnut
// 是四个彼此很近的深棕，混进来就会出现"发色不同但看着一样"的对子。
const COLOR_POOL = ['ink', 'chestnut', 'caramel', 'honey', 'ginger', 'ash'];
// 眼睛不进相似度的账，但它决定这九个人"像不像九个人"。
// 掺两个 bead（小豆眼）：这几个角色的大白眼珠本身就读起来像圆眼镜，
// 全是大的话满屏都是"戴眼镜的人"。
const EYE_POOL = ['bead', 'bead', 'pupil', 'round', 'orb', 'oval'];
const SKIN_MIN_D = .22;        // 换肤色至少要拉开这么多
const PAIR_MAX = 2;            // 任意两个人最多只许共享 2 个大特征

const feat = r => [
  r.parts.specs?.params?.style,
  r.parts.hair?.params?.style,
  r.parts.hair?.params?.color,
  r.colorIx,
];
const bigShared = (a, b) => {
  const A = feat(a), B = feat(b);
  let n = 0; for (let i = 0; i < A.length; i++) if (A[i] === B[i]) n++;
  return n;
};
const cloneR = r => JSON.parse(JSON.stringify(r));

const rgbOf = hex => { const n = parseInt(hex.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const cdist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** 一套配色里第 i 个颜色 —— 和 glayout 的 colorsFor 用的是同一条规则 */
function skinHexAt(r, i) {
  const cs = PALETTE_BY_ID[r.palette]?.colors ?? ['#E8C9A8'];
  return cs[((i % cs.length) + cs.length) % cs.length];
}

function mutateKey(r, k, rng) {
  // 关键：必须挑一个【和当前值不同】的。列表里含当前值时随机挑会挑回原样，
  // 那这个特征就没变，"共享几个"的账整个算错 —— 会冒出 share=4 的平民。
  const other = (cur, list) => {
    const opts = list.filter(v => v !== cur);
    return opts.length ? opts[(rng.next() * opts.length) | 0] : cur;
  };
  if (k === 'specs') r.parts.specs.params.style = other(r.parts.specs.params.style, SPECS_POOL);
  else if (k === 'hair') r.parts.hair.params.style = other(r.parts.hair.params.style, HAIR_POOL);
  else if (k === 'hairColor') r.parts.hair.params.color = other(r.parts.hair.params.color, COLOR_POOL);
  else if (k === 'skin') {
    // 肤色也只换"看得出不同"的一档：在够远的那几个里随机挑，
    // 一个都没有够远的（同一套五色可能整体很接近）才退而取最远的。
    const cur = rgbOf(skinHexAt(r, r.colorIx));
    const far = [], all = [];
    for (let i = 0; i < 5; i++) {
      if (i === r.colorIx) continue;
      const d = cdist(rgbOf(skinHexAt(r, i)), cur);
      all.push([i, d]);
      if (d >= SKIN_MIN_D) far.push(i);
    }
    if (far.length) r.colorIx = far[(rng.next() * far.length) | 0];
    else {
      all.sort((a, b) => b[1] - a[1]);
      r.colorIx = all.length ? all[0][0] : r.colorIx;
    }
  }
  else if (k === 'brows') r.parts.brows.params.style = other(r.parts.brows.params.style, MALE_BROWS);
}

const shuffleWith = (arr, rng) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (rng.next() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * 九人集市 = 3 间谍 + 6 平民
 *   4 个高混淆：与自己的"原型间谍"共享 2/4 个大特征（差 2 个）
 *     其中 2 个是【只差颜色】档：护目镜、发型轮廓都和画像一模一样，
 *     只有发色和肤色不同 —— 这是最像的一档干扰项。
 *     ★ 色盲安全（第八批批注）★ 既然只差颜色，颜色就必须同时差在**深浅**上：
 *     色盲/色弱看不出色相、看得出明度，见 colorblind.js 与下面的 mutateByShade。
 *   2 个中混淆：共享 1/4
 * **所有 36 个对子都必须 ≤ 2** —— 这是"绝不会出现两个看起来一样的人"的保证。
 * 平民里有人保留护目镜（specs 是共享项之一），所以"把所有戴护目镜的挑出来"
 * 这个捷径会给出 5 个人而不是 3 个，玩家还得回头核对画像。
 *
 * 难度靠"像的人变多了"来加，不靠"让人分不出来"：
 * 每个干扰项都是从画像**微调出来的**（clone 之后只动一两项），
 * 不是重新随机生成一个陌生人 —— 所以"像是真像，但一定能分辨"。
 */
function buildCast() {
  const rng = makeRng((Math.random() * 1e9) | 0);
  const placed = [];
  const ok = r => placed.every(p => bigShared(r, p) <= PAIR_MAX);

  // 三个间谍必须是【三个明显不同的人】—— 他们都戴护目镜（共享 specs），
  // 所以另外三个大特征必须全部不同，互相只共享 1 个。
  const spies = [];
  for (let i = 0; i < 3; i++) {
    let r = null;
    for (let a = 0; a < 600; a++) {
      const c = makeRecipe((Math.random() * 1e9) | 0);
      c.parts.specs.params.style = SPY_SPECS;
      c.parts.hair.params.style = rng.pick(HAIR_POOL);
      c.parts.hair.params.color = rng.pick(COLOR_POOL);
      c.colorIx = rng.ri(0, 4);
      c.parts.eyes.params.style = rng.pick(EYE_POOL);
      if (spies.every(s => bigShared(c, s) <= 1)) { r = c; break; }
    }
    if (!r) {                                   // 兜底：至少保证小队记号还在
      r = makeRecipe((Math.random() * 1e9) | 0);
      r.parts.specs.params.style = SPY_SPECS;
    }
    spies.push(r); placed.push(r);
  }

  // 六个平民，一人一档。keepSpecs = 保留护目镜；colorOnly = 连发型轮廓都不动，
  // 只换发色和肤色（最像的那一档）。
  const TIERS = [
    { share: 2, keepSpecs: true,  colorOnly: true  },
    { share: 2, keepSpecs: true,  colorOnly: true  },
    { share: 2, keepSpecs: false, colorOnly: false },
    { share: 2, keepSpecs: false, colorOnly: false },
    { share: 1, keepSpecs: false, colorOnly: false },
    { share: 1, keepSpecs: false, colorOnly: false },
  ];
  const commoners = [];
  TIERS.forEach((tier, idx) => {
    const { share, keepSpecs, colorOnly } = tier;
    const spy = spies[idx % 3];
    const nChange = BIG.length - share;
    const pickChange = () => {
      if (share === 0) return shuffleWith(BIG, rng).slice(0, nChange);   // 全改
      if (keepSpecs) return shuffleWith(BIG.filter(k => k !== 'specs'), rng).slice(0, nChange);
      // 其余几位要让 specs 【一定变】—— 做法是把它放进"要改的名单"，
      // 而不是从名单里拿掉：拿掉等于永远不改（这个反了，踩过一次，
      // 结果九个人里八个戴护目镜）。
      return ['specs', ...shuffleWith(BIG.filter(k => k !== 'specs'), rng).slice(0, nChange - 1)];
    };

    // 「只差颜色」那一档（最像的两个干扰项）：护目镜、发型轮廓都不动，
    // 只换发色 + 肤色。
    // ★ 色盲安全（第八批批注）★ 既然差别只有颜色，那就必须有一个差别**差在深浅上**：
    //   色盲/色弱看不出色相，而原来的池子里 caramel/ginger、caramel/ash 这些对子
    //   明度只差 0.02–0.05 —— 抽到它们，这两个人在 ta 眼里和间谍一模一样。
    //   现在发色一律走"明度差 ≥ .16"的门槛（见 colorblind.js 的自检脚本）。
    //   肤色做不到这一点：14 条 palette 全是"等明度、换色相"（实测明度差 ≤ 0.07），
    //   所以它只是正常色觉的额外线索 —— **这一档的可分性由发色保证**。
    const mutateByShade = cand => {
      cand.parts.hair.params.color = pickShadeApart(
        hairHex(cand.parts.hair.params.color), COLOR_POOL, hairHex, MIN_HAIR_LUMA, () => rng.next());
      cand.colorIx = pickShadeIndexApart(
        cand.colorIx, 5, i => skinHexAt(cand, i), MIN_SKIN_LUMA, () => rng.next());
    };
    const applyChanges = cand => {
      if (colorOnly) mutateByShade(cand);
      else for (const k of pickChange()) mutateKey(cand, k, rng);
    };

    let c = null;
    // 第一遍：既满足"只差这么多"，又满足"和谁都别撞"
    for (let a = 0; a < 600 && !c; a++) {
      const cand = cloneR(spy);
      applyChanges(cand);
      cand.parts.brows.params.style = rng.pick(MALE_BROWS);
      cand.parts.eyes.params.style = rng.pick(EYE_POOL);
      if (bigShared(cand, spy) === share && ok(cand)) c = cand;
    }
    // 第二遍：相似度档次可以松，但"别撞"不能松
    for (let a = 0; a < 600 && !c; a++) {
      const cand = cloneR(spy);
      applyChanges(cand);
      cand.parts.brows.params.style = rng.pick(MALE_BROWS);
      cand.parts.eyes.params.style = rng.pick(EYE_POOL);
      if (ok(cand)) c = cand;
    }
    if (!c) {                                   // 最后兜底：保证不空
      c = cloneR(spy);
      applyChanges(c);
      c.parts.brows.params.style = rng.pick(MALE_BROWS);
      c.parts.eyes.params.style = rng.pick(EYE_POOL);
    }
    commoners.push(c); placed.push(c);
  });

  // 打乱座位
  const all = [];
  spies.forEach((r, i) => all.push({ r, spy: true, spyOf: i }));
  commoners.forEach((r, i) => all.push({ r, spy: false, spyOf: i % 3 }));
  for (let i = all.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [all[i], all[j]] = [all[j], all[i]];
  }
  return { spies, all };
}

// 「选错」时的台词。上一版全是职业（卖菜的、磨刀的、送信的）——
// 问题是画面里根本看不出谁是什么职业，台词和人物对不上，笑点也就没了。
// 这一版全改成【被冤枉的人会怎么喊冤】：不依赖职业，谁都能说。
const LINES = [
  '冤枉啊！我连鸡都不敢抓！',
  '凭什么抓我？我娘说我长得最老实了！',
  '我？间谍？你看我这肚子像吗？',
  '我就是来看热闹的呀！',
  '别抓我，我钱袋还在那边摊上呢！',
  '长官，你是不是看花眼了？',
  '我发誓，我昨晚一直在家睡觉！',
  '抓错人啦！我连路都不认识！',
  '哎哟，我这腿是上回赶集摔的，不是跑路跑的！',
  '你再仔细看看，我眉毛比他粗多了！',
  '我可是有良民证的啊！',
  '我要是间谍，我至于穿成这样吗？',
];

// ---------------------------------------------------------------
// 建角色
// ---------------------------------------------------------------
function buildSlot(s) {
  clearSlot(s);
  const built = buildGloss(s.recipe, { materialFor });
  const B = built.bounds;
  // 人群里所有人的身高统一到 WANT_H，同时不许宽到顶住隔壁
  const scale = Math.min(WANT_H / B.h, (CELL_W * MAX_W_FRAC) / B.w);
  const holder = new THREE.Group();
  holder.position.set(s.x, s.y, s.z);
  built.group.position.y = -(B.cy + built.L.cy) / 2;
  holder.add(built.group);
  scene.add(holder);
  s.built = built; s.holder = holder; s.scale = scale;
  // 脚底在本组坐标系里的位置 —— 抓捕光环要挂在脚上，不能算错
  s.feetY = B.minY - (B.cy + built.L.cy) / 2;
  s.life = createGlossFace(built, { gaze: true });
}

let queue = [];
function rebuildAll() {
  for (const s of slots) clearSlot(s);
  queue = slots.filter(s => s.recipe).slice();
}

// 抓捕标记：脚下一圈蓝光。挂在角色自己的 holder 上，
// 这样它永远跟着他走、跟着他缩放，不用手算世界坐标。
function catchRing(s) {
  const r = s.built.L.H * .52;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r * .78, r, 48),
    new THREE.MeshBasicMaterial({ color: 0x4E86D8, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide }));
  ring.position.set(0, s.feetY + r * .10, .02);
  ring.userData.spin = Math.random() * 6;
  s.holder.add(ring);
  return { mesh: ring, slot: s };
}
let rings = [];

// ---------------------------------------------------------------
// 状态
// ---------------------------------------------------------------
const G = {
  phase: 'idle',   // idle | mugshot | collapse | hunt | done
  t: 0, caught: 0, taps: 0, firstHits: [], t0: 0,
};

const setHint = t => { hintEl.textContent = t || ''; hintEl.classList.toggle('on', !!t); };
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
  verdict._t = setTimeout(() => verdictEl.classList.remove('on'), good ? 1700 : 900);
}

// 世界坐标 → 舞台内像素（给平民台词气泡定位用）
function toScreen(x, y) {
  const v = new THREE.Vector3(x, y, 0).project(camera);
  return {
    x: (v.x + 1) / 2 * stageEl.clientWidth,
    y: (1 - v.y) / 2 * stageEl.clientHeight,
  };
}

function taunt(s, text, hit) {
  // 相邻两个人同时说话时会叠在一起，所以按座位号错开一点高度。
  // 起点要在头顶之上 —— 人物放大之后 0.56 已经落在脸上了。
  const top = s.y + WANT_H / 2 + .16 + s.lift + (s.i % 2) * .13;
  const p = toScreen(s.x + s.jx, top);
  // 第一排的头顶离画像条很近，气泡顶上去会压住画像 —— 顶多压到分隔线下面
  const guard = stripbarEl.classList.contains('on')
    ? (parseFloat(stripbarEl.style.top) || 0) + 46 : 1e9;
  const el = document.createElement('div');
  el.className = 'taunt' + (hit ? ' hit' : '');
  el.textContent = text;
  tauntsEl.appendChild(el);
  // 先插进去量出真实尺寸，再摆位置 —— 最左/最右那一列的气泡会顶出画面，
  // 第一排的又会顶到画像条上，两个方向都要夹一下
  const bw = el.offsetWidth, bh = el.offsetHeight;
  const x = Math.max(bw / 2 + 6, Math.min(stageEl.clientWidth - bw / 2 - 6, p.x));
  const y = Math.max(bh + 6, p.y, guard);
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, hit ? 700 : 1900);
}

function newRound() {
  for (const s of slots) {
    s.gone = false; s.caught = false; s.lift = 0; s.liftUntil = 0;
    s.reveal = 0; s.mk = 1; s.isSpy = false;
  }
  for (const r of rings) r.slot?.holder?.remove(r.mesh);
  rings = [];
  tauntsEl.querySelectorAll('.taunt').forEach(e => e.remove());   // 别用 textContent='' —— 会把分隔线一起删掉
  hideBubble(); verdictEl.classList.remove('on');
  stageEl.classList.add('faded'); stageEl.classList.remove('solved');
  stripbarEl.classList.remove('on');
  setHint('');

  const { all } = buildCast();
  crowd.forEach((s, i) => {
    const a = all[i];
    s.recipe = a.r; s.isSpy = a.spy; s.spyOf = a.spyOf;
    s.line = LINES[(Math.random() * LINES.length) | 0];
    // 集市感：位置和大小都抖一点。抖幅很小，绝不能抖到点不准。
    s.jx = (Math.random() - .5) * JITTER * 2;
    s.jy = (Math.random() - .5) * JITTER * 2;
    s.jsc = .95 + Math.random() * .09;
  });
  const spies = crowd.filter(s => s.isSpy);
  mugs.forEach((s, i) => { s.recipe = spies[i]?.recipe ?? crowd[i].recipe; });

  rebuildAll();

  G.phase = 'mugshot'; G.t = 0;
  G.caught = 0; G.taps = 0; G.firstHits = []; G.t0 = performance.now();
  G.buildT0 = G.t0;              // 建人开始；只用来量"被排除掉的等待"

  btnMain.hidden = true;
  barNote.textContent = '';
  // 画像阶段不能点，所以这一行给的是「记住」（和开场那句逐字一致）。
  setHint('先记住这三张脸');
  say('侦查队长', '带走<b class="nm">小忆公主</b>的就是他们三个。<b>先记住这三张脸</b>。', '🛡️');
}

function startCollapse() {
  hideBubble(); setHint('');
  G.phase = 'collapse'; G.t = 0;
}

function startHunt() {
  G.phase = 'hunt'; G.t = 0;
  setHint('点出那三个间谍');
  placeStripBar();
  stripbarEl.classList.add('on');
  say('侦查队长', '他们三个就在里面。<b>点出那三个间谍</b>。', '🛡️');
}

/** 分隔线要落在画像条和第一排人群之间（世界坐标 → 舞台像素） */
function placeStripBar() {
  const mugBottom = STRIP_Y - (WANT_H * MUG_BIG) / 2;
  const rowTop = CROWD_TOP + WANT_H / 2;
  const p = toScreen(0, (mugBottom + rowTop) / 2);
  stripbarEl.style.top = p.y + 'px';
}

function judge(slot) {
  if (G.phase !== 'hunt' || slot.caught) return;
  G.taps++;
  if (G.firstHits.length < 3) G.firstHits.push(slot.isSpy);

  if (slot.isSpy) {
    slot.caught = true; G.caught++;
    slot.liftUntil = 1e18;
    if (slot.life) slot.life.setFace('surprised');
    rings.push(catchRing(slot));
    taunt(slot, '逮到了！', true);
    // 周围人齐齐转头看他
    for (const o of crowd) {
      if (o === slot || o.caught || !o.life) continue;
      const d = Math.hypot(o.x - slot.x, o.y - slot.y);
      if (d < 1.35) { o.life.setFace('surprised'); setTimeout(() => { if (o.life) o.life.setFace('idle'); }, 900); }
    }
    if (G.caught >= 3) finish();
  } else {
    if (slot.life) { slot.life.setFace('angry'); setTimeout(() => { if (slot.life) slot.life.setFace('idle'); }, 900); }
    taunt(slot, slot.line, false);
    // 真间谍会心虚地偷瞄一眼 —— 把"视觉搜索"变成"观察行为"（v4 §4.2）
    const spies = crowd.filter(s => s.isSpy && !s.caught);
    if (spies.length) {
      const near = spies.reduce((a, b) =>
        Math.hypot(a.x - slot.x, a.y - slot.y) < Math.hypot(b.x - slot.x, b.y - slot.y) ? a : b);
      if (Math.hypot(near.x - slot.x, near.y - slot.y) < 1.9 && near.life) {
        near.life.setFace('surprised');
        setTimeout(() => { if (near.life && !near.caught) near.life.setFace('idle'); }, 850);
      }
    }
  }
}

function finish() {
  G.phase = 'done';
  verdict('三个全抓到了！', true);
  setTimeout(() => {
    stageEl.classList.remove('faded');
    stageEl.classList.add('solved');
    setHint('');
    say('侦查队长', '他们交代了：<b class="nm">小忆公主</b>在<b>魔王</b>手里。<b>洞察之眼</b>，归你了。', '🛡️');
    btnMain.hidden = false; btnMain.textContent = '下一关';
    const first3 = G.firstHits.filter(Boolean).length;
    const secs = +((performance.now() - G.t0) / 1000).toFixed(1);
    // 记进这一局的档案：最后那张通关证书要用
    record('l2', { taps: G.taps, wrong: Math.max(0, G.taps - 3), first3, secs });
  }, 1400);
}

// ---------------------------------------------------------------
// 逐帧
// ---------------------------------------------------------------
function animateSlot(s, t, dt) {
  if (!s.built || !s.holder) return;

  // 画像：从"大图"（mk=1）滑到"窄带"（mk=0）
  const wantMk = (s.kind === 'mug' && G.phase === 'mugshot') ? 1 : 0;
  s.mk += (wantMk - s.mk) * Math.min(1, dt * (1000 / COLLAPSE_MS) * 1.6);

  // 人群：到了 hunt 才浮出来
  const wantReveal = s.kind === 'crowd' ? (G.phase === 'hunt' || G.phase === 'done' ? 1 : 0) : 1;
  s.reveal += (wantReveal - s.reveal) * Math.min(1, dt * 7);

  const vis = s.reveal > .015 && !s.gone;
  s.holder.visible = vis;
  if (!vis) return;

  const own = t * s.rate + s.phase;
  const head = s.life.update(own, dt);

  const want = t < s.liftUntil ? .16 : 0;
  s.lift += (want - s.lift) * Math.min(1, dt * 7);

  let px, py, psc;
  if (s.kind === 'mug') {
    const stripX = (s.i - 1) * MUG_SPACING, stripYs = STRIP_Y;
    px = s.x * s.mk + stripX * (1 - s.mk);
    py = s.y * s.mk + stripYs * (1 - s.mk);
    psc = s.scale * (MUG_BIG + MUG_ADD * s.mk);   // 大图放大，窄带收小
  } else {
    px = s.x + s.jx; py = s.y + s.jy;
    psc = s.scale * s.jsc;
  }
  psc *= s.reveal;

  const sy = 1 + Math.sin(own * 1.8) * .008;
  const swayX = Math.sin(own * .55) * CELL_W * .008;
  const swayY = Math.cos(own * .37) * CELL_H * .006;

  const h = s.holder;
  h.position.set(px + swayX, py + swayY + s.lift - (1 - s.reveal) * .18, s.z);
  const hd = s.built.head;
  hd.position.set(head.x, hd.userData.restY + head.y, 0);
  hd.rotation.set(head.pitch, head.yaw, head.rot);
  h.scale.set(psc / Math.sqrt(sy), psc * sy, psc / Math.sqrt(sy));

  h.renderOrder = s.kind === 'mug' ? 500 : 0;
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
  if (G.phase === 'mugshot' && G.t * 1000 >= MUG_MS) startCollapse();
  else if (G.phase === 'collapse' && G.t * 1000 >= COLLAPSE_MS) startHunt();

  for (const s of slots) animateSlot(s, t, dt);

  for (const r of rings) { r.mesh.userData.spin += dt * 1.6; r.mesh.rotation.z = r.mesh.userData.spin; }

  camera.position.set(0, CY, dist);
  camera.lookAt(0, CY, 0);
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

let dist = 12;
function fit() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  const aspect = w / Math.max(1, h);
  // 左右留白只留一点点：这决定了人物能有多大，而人物大小决定了
  // 眉毛/眼镜这些特征还剩几个像素。
  const halfW = COLS * CELL_W / 2 + .16;
  const halfH = HALF_H + .24;
  const tanV = Math.tan(26 * Math.PI / 360);
  dist = Math.max(halfH / tanV, halfW / (tanV * aspect)) + 1;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  camera.position.set(0, CY, dist);
  camera.lookAt(0, CY, 0);
  camera.updateMatrixWorld(true);
  if (G.phase === 'hunt' || G.phase === 'done') placeStripBar();
}

// ---------------------------------------------------------------
// 输入：只有"点击"
// ---------------------------------------------------------------
const ray = new THREE.Raycaster();
let down = null;
stageEl.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, moved: 0 }; });
stageEl.addEventListener('pointermove', e => {
  if (down) down.moved += Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y);
});
stageEl.addEventListener('pointerup', e => {
  const d = down; down = null;
  if (!d || d.moved > 8 || G.phase !== 'hunt') return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(
    ((e.clientX - r.left) / r.width) * 2 - 1,
    -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  for (const hit of ray.intersectObjects(scene.children, true)) {
    let o = hit.object;
    while (o && !crowd.some(s => s.holder === o)) o = o.parent;
    const s = crowd.find(s => s.holder === o);
    if (s) { judge(s); return; }
  }
});

btnMain.onclick = () => { location.href = 'story.html?at=2'; };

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

window.__l2 = {
  G, slots, mugs, crowd, scene, camera, renderer, frame, judge,
  get dist() { return dist; },
  reset: newRound,
  toHunt() {
    for (const s of slots) if (s.recipe && !s.built) buildSlot(s);
    queue = [];
    G.phase = 'hunt'; G.t = 0;
    for (const s of crowd) s.reveal = 1;
    for (const s of mugs) s.mk = 0;
    setHint('点出那三个间谍');
    placeStripBar();
    stripbarEl.classList.add('on');
    say('侦查队长', '他们三个就在里面。<b>点出那三个间谍</b>。', '🛡️');
  },
  /** 随便点错一个人，看平民台词 + 间谍偷瞄 */
  toWrong() {
    this.toHunt();
    const w = crowd.find(s => !s.isSpy);
    if (w) judge(w);
  },
  /** 抓到一个间谍 */
  toCaught(n = 1) {
    this.toHunt();
    crowd.filter(s => s.isSpy).slice(0, n).forEach(s => judge(s));
  },
  stats: () => ({
    phase: G.phase,
    built: slots.filter(s => s.built).length,
    queued: queue.length,
    verts: slots.reduce((a, s) => a + (s.built?.stats.verts ?? 0), 0),
    spies: crowd.map(s => s.isSpy),
    caught: G.caught, taps: G.taps, firstHits: G.firstHits,
    bigSharedWithSpy: crowd.map(s => s.isSpy ? 'SPY'
      : Math.max(...crowd.filter(x => x.isSpy).map(x => bigShared(s.recipe, x.recipe)))),
    worstPair: (() => {
      let w = 0;
      for (let i = 0; i < crowd.length; i++)
        for (let j = i + 1; j < crowd.length; j++)
          w = Math.max(w, bigShared(crowd[i].recipe, crowd[j].recipe));
      return w;
    })(),
  }),
};
// 右上角的「?」：这一关测什么、对应哪个认知范式、文献出处
installHelp('l2');
