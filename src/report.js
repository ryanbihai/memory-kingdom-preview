// =====================================================================
// 计时上报 —— 把这一局每一关的用时交给后端。
//
// 身份只有两个字段：partner_id 和 openid。两个值由 launching.html 取到之后写进
// localStorage（见 partners/00000006-template-pid/memory-kingdom/launching.html）。
// 游戏自己没有账号体系，取不到就不发 —— 直接用网址打开游戏就是这种情况。
//
// 同一局只发一次：靠 progress.js 给每一局生成的局号判断，
// 刷新结算页、返回再进都不重复；重玩一局局号是新的，照发。
//
// 用的是 fetch：失败也不影响成绩单。
// =====================================================================

import { raw } from './progress.js';

const ENDPOINT = '/util/memorykindom/add';
const KEY_PARTNER = 'mk.partner_id';
const KEY_OPENID = 'mk.openid';
const KEY_REPORTED = 'mk.reported_run';
const LEVELS = ['l1', 'l2', 'l3', 'l4', 'l5'];

function read(key) {
  try { return localStorage.getItem(key) || ''; } catch (e) { return ''; }
}

function write(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* 隐私模式就静默 */ }
}

/** `s` 是 progress.js 的 summary()。time 是五关各自的秒数，没走过的关记 0。 */
export function reportRun(s) {
  // 调试/截图参数（?run / ?grid / ?norm）造出来的成绩不是真玩出来的，不上报。
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('run') || q.has('grid') || q.has('norm')) return false;
  } catch (e) { /* 没有 location 就照常走身份判断 */ }

  const partner_id = read(KEY_PARTNER);
  const openid = read(KEY_OPENID);
  if (!partner_id || !openid) return false;

  const runId = raw().id;
  if (runId && read(KEY_REPORTED) === runId) return false;

  const rec = s.rec || {};
  const time = LEVELS.map(k => {
    const secs = rec[k] && rec[k].secs;
    return typeof secs === 'number' && isFinite(secs) ? secs : 0;
  });

  const body = JSON.stringify({ partner_id, openid, time });
  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  }).then(
    res => { if (res.ok && runId) write(KEY_REPORTED, runId); },
    () => {}
  );
  return true;
}
