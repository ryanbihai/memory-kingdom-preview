// =====================================================================
// 五件信物 —— 剧情页、第 5 关、以及将来的结果页共用同一份。
// 名字、颜色、图标都从这里取，避免三处各写一遍走样。
//
// 图标是 24×24 视框、用 currentColor 填色的单色 SVG：
// 锁着的信物会整枚转成灰问号，所以每个图标都得在单色下也认得出。
// =====================================================================

export const ARTIFACTS = [
  { key: 'mirror', name: '记忆之镜', c: '#E8A33D', d: '#A9691B', icon: 'mirror', from: '第 1 关 · 失踪的公主' },
  { key: 'eye', name: '洞察之眼', c: '#4A7FE0', d: '#2A4E92', icon: 'eye', from: '第 2 关 · 抓住间谍' },
  { key: 'sword', name: '应变之剑', c: '#E2603F', d: '#9E3F27', icon: 'sword', from: '第 3 关 · 三片领地' },
  { key: 'chain', name: '思念之链', c: '#8E6BD9', d: '#5B34A0', icon: 'chain', from: '第 4 关 · 真假公主' },
  { key: 'glass', name: '时光沙漏', c: '#34B3A0', d: '#2C6B6B', icon: 'glass', from: '第 5 关 · 封印魔王' },
];

export const ICONS = {
  mirror: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <ellipse cx="12" cy="9.6" rx="6.1" ry="7.1" fill="currentColor" fill-opacity=".16"/>
    <path d="M12 16.7v3.6"/>
    <path d="M9 21.4h6"/>
    <path d="M9.7 6.2c.5-1.2 1.5-1.9 2.8-2"/>
  </svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M2.4 12S5.9 5.6 12 5.6 21.6 12 21.6 12 18.1 18.4 12 18.4 2.4 12 2.4 12z" fill="currentColor" fill-opacity=".16"/>
    <circle cx="12" cy="12" r="3.3" fill="currentColor" fill-opacity=".92" stroke="none"/>
  </svg>`,
  sword: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 2.8l2.9 3.6V14h-5.8V6.4z" fill="currentColor" fill-opacity=".9" stroke="none"/>
    <path d="M9.1 6.4h5.8"/>
    <path d="M6.4 14h11.2"/>
    <path d="M12 14v5.6"/>
    <path d="M10 21.2h4"/>
  </svg>`,
  chain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
    <ellipse cx="7.2" cy="12" rx="4.3" ry="5.3"/>
    <ellipse cx="12" cy="12" rx="4.3" ry="5.3"/>
    <ellipse cx="16.8" cy="12" rx="4.3" ry="5.3"/>
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>
  </svg>`,
  glass: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6.8 3.4h10.4"/>
    <path d="M6.8 20.6h10.4"/>
    <path d="M8 3.4v3.3c0 2.6 4 3.3 4 5.3s4-2.7 4-5.3V3.4" fill="currentColor" fill-opacity=".2"/>
    <path d="M8 20.6v-3.3c0-2.6 4-3.3 4-5.3"/>
    <path d="M16 20.6v-3.3c0-2.6-4-3.3-4-5.3"/>
  </svg>`,
};

/** 按 key 取信物；找不到返回 null（不抛，调用方好写） */
export const artifactByKey = k => ARTIFACTS.find(a => a.key === k) ?? null;
