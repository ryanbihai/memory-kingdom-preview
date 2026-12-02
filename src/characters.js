// =====================================================================
// 角色的共用规则 —— 关卡和选角都从这里取，避免各写一份走样
//
// 这里最核心的一件事是【选角】：上游 gloss rig 的 humanoid 是个通用
// "人"，什么长相都会抽到（方块头、小豆眼、龅牙、眉毛倒竖）。放进
// "可爱盲盒"里那叫性格，放进一个 40–60 岁用户要玩三分钟的公主游戏里
// 就是不合格的美术。所以公主和间谍各自有一套收窄过的取值：
//   · 公主：大眼睛、笑嘴、软眉、腮红、不戴眼镜  —— 好看、偏女性
//   · 间谍：短硬发型、平眉、抿嘴、无腮红、戴护目镜 —— 和公主一眼分得开
// =====================================================================

// ---------------------------------------------------------------
// 公主
// ---------------------------------------------------------------
// 上游 19 种发型里，spiky / crop / pixie / quiff 读起来是男士寸头
export const PRINCESS_HAIR = [
  'midi', 'layers', 'bob', 'wavy', 'long', 'hime',
  'side', 'curtain', 'curly', 'twin', 'pony', 'buns',
];
// 去掉 ash / silver（灰发读起来"上了年纪"，和这一版要的年轻好看不搭）
export const PRINCESS_HAIR_COLOR = [
  'ink', 'espresso', 'chocolate', 'chestnut', 'caramel', 'honey',
  'blonde', 'platinum', 'ginger', 'rose', 'lilac', 'mint', 'sky',
];
// 眼睛只用又大又圆的这几款。bead 太小、star 太花、happy/sleepy 是闭眼
export const PRETTY_EYES = ['orb', 'pupil', 'round', 'oval', 'sparkle'];
// 嘴只用笑的。grin 会露出一整排牙、flat 读起来是面无表情
export const PRETTY_MOUTH = ['smile', 'cat'];
// 眉毛要么没有要么是圆弧。flat 会读成严肃，sad/worry 会读成苦相
export const PRETTY_BROWS = ['none', 'round'];
export const PRETTY_NOSE = ['none', 'dot'];

// ---------------------------------------------------------------
// 间谍（全男性）
// ---------------------------------------------------------------
export const MALE_HAIR = ['crop', 'pixie', 'quiff', 'swept', 'spiky', 'bowl'];
// 男性发色：去掉 rose / lilac / mint / sky 这几个染发色（读起来偏女性），
// 以及 platinum / silver / blonde 里过于浅的那几个
export const MALE_HAIR_COLOR = [
  'ink', 'espresso', 'chocolate', 'chestnut', 'caramel', 'honey', 'ginger', 'ash',
];
// 眉毛平直/倒竖 —— 这是"男相"最省力的一个信号
export const MALE_BROWS = ['flat', 'angry'];
export const MALE_MOUTH = ['flat', 'smile'];
export const MALE_EYES = ['pupil', 'round', 'orb', 'oval'];
// 间谍小队的统一记号。用 goggles 而不是 sunnies：goggles 是浅色镜片，
// 眼睛还透得出来，脸仍然可辨，整屏也不会变成一排墨镜。
export const SPY_SPECS = 'goggles';

// ---------------------------------------------------------------
// 通用
// ---------------------------------------------------------------
export const EYES_OK = ['orb', 'pupil', 'bead', 'happy', 'sparkle', 'round', 'oval', 'star'];
export const MOUTH_OK = ['smile', 'cat', 'grin', 'flat'];
export const BROWS_OK = ['flat', 'round', 'none'];
export const NOSE_OK = ['none', 'dot', 'button'];

/**
 * 把某个零件的某个字段收窄到允许的一档。
 * 必须【先 ensureGParams 再覆盖】—— params 是整体 ??= 的，
 * 先塞进去会让那个零件别的字段 roll 不出来。
 */
export function pinStyle(rng, recipe, id, key, allowed) {
  const p = recipe.parts?.[id]?.params;
  if (p) p[key] = Array.isArray(allowed) ? rng.pick(allowed) : allowed;
}

/** 按上面那几套规则，把一个人物改成公主 */
export function makePretty(rng, r) {
  pinStyle(rng, r, 'eyes', 'style', PRETTY_EYES);
  pinStyle(rng, r, 'mouth', 'style', PRETTY_MOUTH);
  pinStyle(rng, r, 'brows', 'style', PRETTY_BROWS);
  pinStyle(rng, r, 'nose', 'style', PRETTY_NOSE);
  pinStyle(rng, r, 'blush', 'style', 'round');      // 腮红是"好看"里最便宜的一笔
  pinStyle(rng, r, 'specs', 'style', 'none');
  pinStyle(rng, r, 'hat', 'style', rng.chance(.12) ? 'crown' : 'none');
  r.parts.hair.params.style = rng.pick(PRINCESS_HAIR);
  r.parts.hair.params.color = rng.pick(PRINCESS_HAIR_COLOR);
  return r;
}

/** 按上面那几套规则，把一个人物改成男性间谍 */
export function makeSpy(rng, r) {
  pinStyle(rng, r, 'eyes', 'style', MALE_EYES);
  pinStyle(rng, r, 'mouth', 'style', MALE_MOUTH);
  pinStyle(rng, r, 'brows', 'style', MALE_BROWS);
  pinStyle(rng, r, 'nose', 'style', ['button', 'dot', 'none']);
  pinStyle(rng, r, 'blush', 'style', 'none');       // 无腮红 —— 和公主拉开距离
  pinStyle(rng, r, 'specs', 'style', SPY_SPECS);
  pinStyle(rng, r, 'hat', 'style', 'none');
  r.parts.hair.params.style = rng.pick(MALE_HAIR);
  r.parts.hair.params.color = rng.pick(MALE_HAIR_COLOR);
  return r;
}

// ---------------------------------------------------------------
// 小忆公主这张脸：第 1 关存，第 4 关和第 5 关取
//
// ★ 为什么必须共用同一份 ★
//   第 1 关玩家记住的那张脸，是第 4 关"从三个小忆公主里认出她"的钥匙，
//   也是第 5 关结局里"从光里走出来"的那个人。
//   第 5 关原来是自己 Math.random() 现造一位 —— 最后一幕换了个陌生人，
//   整条故事线（记住她 → 认出她 → 她回来了）在这一秒断掉（已修）。
//   存的是【配方】不是图片：几关用同一个 rig 重建，长相一模一样。
//   所以：任何一关要显示小忆公主，都必须走 loadPrincess()。
// ---------------------------------------------------------------
export const KEY_PRINCESS = 'mk.princess';
export const KEY_CLEARED = 'mk.cleared';

/** 第 1 关答对时调用：把这位小忆公主的配方存进 sessionStorage */
export function savePrincess(recipe) {
  try {
    sessionStorage.setItem(KEY_PRINCESS, JSON.stringify(recipe));
    sessionStorage.setItem(KEY_CLEARED, '1');
  } catch (e) { /* 隐私模式下写不了就算了 */ }
}

/** 取回玩家记住的那位小忆公主。没走过第 1 关、或存下来的配方不完整 → null。 */
export function loadPrincess() {
  try {
    const raw = sessionStorage.getItem(KEY_PRINCESS);
    if (!raw) return null;
    const r = JSON.parse(raw);
    if (!r || typeof r !== 'object') return null;
    if (r.species !== 'humanoid') return null;
    if (!r.parts?.hair?.params?.color) return null;
    if (!r.parts?.frame?.params) return null;   // 老版本没存 frame，第 4 关就派生不了假 A
    return r;
  } catch (e) { return null; }
}
