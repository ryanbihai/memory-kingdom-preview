// =====================================================================
// 一局游戏的"档案" —— 五关各自把成绩写进来，最后那页证书读它。
//
// 存在 sessionStorage 里（同一个标签页跨页面共享，关掉就没了）：
// 不上传、不落地、不跨设备 —— 这条是站规，写在 PRD 的红线里。
//
// 只记数字，不记人：没有任何身份信息，也没有健康相关的字段。
// =====================================================================

const KEY = 'mk.run';

function read() {
  try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}
function write(o) {
  try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* 隐私模式就静默 */ }
}

/** 某一关打完了，把成绩并进档案。level 用 'l1'…'l5'。 */
export function record(level, patch) {
  const r = read();
  if (!r.id) r.id = newRunId();
  r[level] = { ...(r[level] || {}), ...patch };
  write(r);
  return r;
}

/** 局号：第一关记成绩时生成，跟成绩无关 —— 重玩一局就是新的，上报去重要用 */
const newRunId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const raw = () => read();
export const clear = () => write({});

const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);

/**
 * 整局汇总。**只汇总记录里真有的那些关** —— 从第 5 关直接进来调试时，
 * 证书上就不该写"走过 3 片领地"这种没发生过的事。
 */
export function summary() {
  const r = read();
  const L = k => r[k] || {};
  const has = k => !!r[k];
  const l1 = L('l1'), l2 = L('l2'), l3 = L('l3'), l4 = L('l4'), l5 = L('l5');

  const taps = ['l1', 'l2', 'l3', 'l4', 'l5'].reduce((a, k) => a + num(L(k).taps), 0);
  const wrong = ['l1', 'l2', 'l3', 'l4', 'l5'].reduce((a, k) => a + num(L(k).wrong), 0);
  const secs = ['l1', 'l2', 'l3', 'l4', 'l5'].reduce((a, k) => a + num(L(k).secs), 0);
  return {
    taps, wrong, secs,
    // 原始记录也带上（**只带真玩过的关**）：结果页的四维分数要按关算分。
    // 早先这里无条件给五个空对象，算分那头就把"没走过的关"读成了"一次都没错"，
    // 于是**一关都没玩也能算出 81 分**（还配好四段评语）。别再踩。
    rec: Object.fromEntries(['l1', 'l2', 'l3', 'l4', 'l5'].filter(has).map(k => [k, r[k]])),
    // "一眼就中"：第 1 关第一次就点对、第 2 关前三下抓全、第 4 关一下点中
    firstTry: (l1.firstTry ? 1 : 0) + (num(l2.first3) >= 3 ? 1 : 0) + (num(l4.taps) === 1 ? 1 : 0),
    hintUsed: !!l4.hint,
    done: {
      l1: has('l1'), l2: has('l2'), l3: has('l3'), l4: has('l4'), l5: has('l5'),
    },
    played: ['l1', 'l2', 'l3', 'l4', 'l5'].filter(has).length,
  };
}

/** 用时写成"3 分 20 秒 / 48 秒" */
export function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  return s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分 ${s % 60} 秒`;
}
