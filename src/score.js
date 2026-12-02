// =====================================================================
// 计分 —— 只看两件事：**这一关花了多久**，以及**错了几次**。
//
// 规则（按批注定的）：
//   1. 基础是【耗时】：从进入这一关、真正开始做题那一刻起，到做完为止。
//   2. 每错一次给一个【罚时】，罚时直接加进耗时里 —— 所以"错得多"和
//      "做得慢"是同一把尺子量出来的，不叠加两套惩罚。
//   3. 计分**只在后台算**：玩家在关卡里看不到任何分数，只在最后那页
//      认知成绩单上看到结果。
//
// ★ 达标时长（PAR）是这套计分里唯一需要"人定"的数 ★
//   它现在是【暂定值】，来自每关的必经流程（记忆阶段、闪回阶段）加一点
//   操作时间。这没关系 —— 常模一建起来（见 norm.js），绝对分就不重要了，
//   重要的是"同一把尺子量所有人"。但**一旦开始收集常模，PAR 就必须冻结**，
//   否则前一批人的分数和后一批人不可比。
//
// ★ 关于"半小时的等待" ★ 第 5 关有一道「准备好了吗」的闸门，玩家可能
//   停在那里找眼镜。所以那一关的计时起点被挪到按下按钮之后
//   （见 level5.js 的 flashStart），蹲在闸门前的工夫不算成绩。
// =====================================================================

/**
 * 每一关的达标时长（秒）与"错一次的罚时"（秒）。
 * par 里已经含了必经的记忆/闪回阶段 —— 那不是玩家慢，是流程本身要那么久。
 */
export const PAR = {
  l1: { par: 12, penalty: 4 },   // 记忆之镜：点名看脸 ~7s + 找回来
  l2: { par: 28, penalty: 5 },   // 洞察之眼：九个人里挑三个
  l3: { par: 45, penalty: 6 },   // 应变之剑：三片领地各一场
  l4: { par: 20, penalty: 5 },   // 思念之链：低语 + 三个小忆公主里认人
  l5: { par: 32, penalty: 4 },   // 时光沙漏：闪回 ~12s + 放五件
};

/** 这一关错了几次。第 5 关记的字段叫 bad，别的关叫 wrong。 */
export function wrongOf(key, rec) {
  if (!rec) return 0;
  if (key === 'l5') return Math.max(0, rec.bad ?? 0);
  if (key === 'l4' && rec.hint) return Math.max(0, rec.wrong ?? 0);
  return Math.max(0, rec.wrong ?? 0);
}

/**
 * 一次记录 → 0–100 的原始分（越高越好）。
 *   T = 实际耗时 + 错几次 × 罚时       ← "罚时"就体现在这里
 *   T ≤ 达标时长 → 100
 *   否则按 (par/T)^0.9 衰减，最低压到 40（不出现"0 分"这种毁人的东西）
 * 没有耗时记录（老数据 / 调试）时按达标时长算，不猜。
 */
export function levelRaw(key, rec) {
  if (!rec) return null;
  const p = PAR[key];
  if (!p) return null;
  const secs = Number(rec.secs);
  const t = (isFinite(secs) && secs > 0 ? secs : p.par) + wrongOf(key, rec) * p.penalty;
  if (t <= p.par) return 100;
  return Math.max(40, 100 * Math.pow(p.par / t, .9));
}

/** 这一关实际花了多久（含罚时）—— 只用于后台统计与文案里的"用时" */
export function effectiveSecs(key, rec) {
  const p = PAR[key];
  const secs = Number(rec?.secs);
  const base = isFinite(secs) && secs > 0 ? secs : (p?.par ?? 0);
  return base + wrongOf(key, rec) * (p?.penalty ?? 0);
}
