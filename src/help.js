// =====================================================================
// 每关右上角的「?」—— 点开说明这一关测什么、对应哪个认知范式、文献出处。
//
// 为什么要做这个：整站的设计公理是"零健康断言"，科学只当彩蛋，不当结论。
// 但总有人会好奇"这到底测什么"，与其让他去猜或者去搜，不如给一个
// 【需要主动点开】的小窗口把话讲清楚 —— 主动点开就不算说教。
//
// 一个模块注入全部 DOM 和 CSS，五关共用，避免五个页面各写一遍走样。
//
// ★ 2026-09-17 按批注精简：弹窗不讲故事 ★
//   正文只有一段：这个范式是什么 + 它和认知的关系，每句后面挂出处。
//   下面是文献依据 —— 每条都写清【它为什么算数】（研究设计、样本、期刊地位）。
//   关卡怎么玩、为什么这么设计，这里一律不说：玩家玩一关就知道了，
//   弹窗只负责回答"这题科学上算什么"。
//
// ★ 用词 ★ 正文不写 AD / MCI 这类缩写，一律写「阿尔茨海默病」「轻度认知障碍」；
//   只有文献题名里的缩写保留原样（那是论文自己的标题）。
// =====================================================================

export const CONTENT = {
  l1: {
    n: '第 1 关', name: '失踪的公主',
    what: '视觉短时记忆 / 变化检测',
    body: '这一关测**视觉短时记忆**：把一张脸短暂地"存住"，再和眼前对比。重点在**特征绑定**——记住的不是零散的五官，而是"这一整套长在同一个人身上"。这类任务在家族性阿尔茨海默病的**临床前阶段**就已经变差（Parra 等，2010），而且**不受年龄和教育程度影响**（Yassuda 等，2020）。',
    refs: [
      {
        why: '这个范式的代表作。"特征绑定"在**家族性**阿尔茨海默病队列里就已经出现缺陷 —— 那些受试者带着致病基因、症状还没出现。这是"比记忆下降更早"的直接证据。',
        cite: 'Parra, M. A., Abrahams, S., Logie, R. H., Méndez, L. G., Lopera, F., & Della Sala, S. (2010). Visual short-term memory binding deficits in familial Alzheimer\'s disease. <i>Brain</i>, 133(9), 2702–2713. doi:10.1093/brain/awq148',
      },
      {
        why: '专门回答"文化程度会不会影响成绩"：126 位健康人按年龄分五档、按教育分五档，绑定带来的那部分代价**不随年龄和教育改变**。这是它能用在多教育背景人群里的直接依据。',
        cite: 'Yassuda, M. S., Carthery-Goulart, M. T., Cecchini, M. A., et al. (2020). Free recall of bound information held in short-term memory is unimpaired by age and education. <i>Archives of Clinical Neuropsychology</i>, 35(2), 165–175. doi:10.1093/arclin/acz015',
      },
      {
        why: '视觉工作记忆的奠基文献：容量只有三四个客体，而且特征是以"绑定好的整体"被记住的。本关"看一眼要记住几个人"的容量前提来自这里。',
        cite: 'Luck, S. J., & Vogel, E. K. (1997). The capacity of visual working memory for features and conjunctions. <i>Nature</i>, 390, 279–281.',
      },
    ],
  },
  l2: {
    n: '第 2 关', name: '抓住间谍',
    what: '视觉搜索 / 选择性注意',
    body: '这一关测**视觉搜索**：在一群人里把符合目标的挑出来。难度只有一个旋钮 —— **干扰物和目标有多像**。研究里，目标和干扰项越像，阿尔茨海默病患者漏检和误报涨得越快（Foldi 等，2005）；眼动研究也看到，轻度认知障碍的人搜索时"眼睛走的路径"已经和同龄人不一样了（Eraslan Boz 等，2024）。',
    refs: [
      {
        why: '本关难度的**原始出处**：把干扰项按"有多像"、画面按"有多挤"分成几档，阿尔茨海默病患者在高相似、高密度条件下明显更差。九个人里那四位"只差一两项"的干扰项就是照这个做的。',
        cite: 'Foldi, N. S., Schaefer, L. A., White, R. E., et al. (2005). Effects of graded levels of physical similarity and density on visual selective attention in patients with Alzheimer\'s disease. <i>Neuropsychology</i>, 19(1), 5–17. PMID 15656758',
      },
      {
        why: '**阿尔茨海默病协会**官方期刊上的眼动研究：患者与轻度认知障碍者的注视路径、扫视幅度都和同龄健康人不同 —— 说明先变的是"怎么找"，不是"看不看得见"。',
        cite: 'Eraslan Boz, H., Koçoğlu, K., Akkoyun, M., Tüfekci, I. Y., Ekin, M., & Akdal, G. (2024). Visual search in Alzheimer\'s disease and amnestic mild cognitive impairment: An eye-tracking study. <i>Alzheimer\'s & Dementia</i>, 20(2), 759–768. doi:10.1002/alz.13478',
      },
      {
        why: '同一类"在方格里找目标"的临床测验的近期版本，本关"九宫格里找人"的形式参考它。（这一条目前只有会议摘要可查。）',
        cite: 'De Anda-Duran, I., Bazzano, L., Urbina, E., Woo, J., Baliga, G., & Libon, D. J. (2024). Visual search assessed with the Rowan Digital Cancellation Protocol. <i>Alzheimer\'s & Dementia</i>, 20(S7)（会议摘要）.',
      },
    ],
  },
  l3: {
    n: '第 3 关', name: '三片领地',
    what: '线索化任务切换（源头是 WCST）',
    body: '这一关测**规则换了以后你转不转得过来**：每过一片领地，看守者给一条新标准，标准都明说，难的是上一片领地留下的习惯。研究里，这种"认知灵活性"在轻度认知障碍里就已经下降（Guarino 等，2020 的系统综述）；WCST 上最先变化的是**持续性错误**——规则换了还按老规矩做（Nagahama 等，2003）；换成电脑上的任务切换范式，**切换代价**同样变大（Schmitter-Edgecombe & Sanders，2009）。',
    refs: [
      {
        why: '把**任务切换范式直接用在轻度认知障碍**上：换规则的那一下，代价比同龄健康人更大 —— 本关真正在测的就是这一下。',
        cite: 'Schmitter-Edgecombe, M., & Sanders, C. (2009). Task switching in mild cognitive impairment: Switch and nonswitch costs. <i>Journal of the International Neuropsychological Society</i>, 15(1), 103–111. doi:10.1017/S1355617708090140',
      },
      {
        why: '**系统综述**（把多个研究合起来看）：轻度认知障碍老人在抑制、冲突控制和**认知灵活性**上一致地差于同龄健康人。这条是"这类能力值得看"的整体结论。',
        cite: 'Guarino, A., Forte, G., Giovannoli, J., & Casagrande, M. (2020). Executive functions in the elderly with mild cognitive impairment: A systematic review on motor and cognitive inhibition, conflict control and cognitive flexibility. <i>Aging & Mental Health</i>, 24(7), 1028–1045. doi:10.1080/13607863.2019.1584785',
      },
      {
        why: '用因子分析拆 WCST：**持续性错误**（规则换了还按老规矩做）在阿尔茨海默病和轻度认知障碍里都差于健康对照，作者认为这一项最能代表执行功能的问题。',
        cite: 'Nagahama, Y., Okina, T., Suzuki, N., et al. (2003). Factor structure of a modified version of the Wisconsin Card Sorting Test: An analysis of executive deficit in Alzheimer\'s disease and mild cognitive impairment. <i>Dementia and Geriatric Cognitive Disorders</i>, 16(2), 103–112. doi:10.1159/000070683',
      },
    ],
  },
  l4: {
    n: '第 4 关', name: '真假公主',
    what: '延迟再认记忆',
    body: '这一关测**延迟再认**：隔一段时间之后，还认不认得出见过的那张脸。要紧的不是"认脸"，是中间那**三分钟** —— 加了延迟的记忆测验，是区分正常老化和早期阿尔茨海默病最有力的一步（Sarazin 等，2007）。再认比凭空回想容易，早期常常还做得出来，所以要把"认得出"和"有没有乱认"分开来算，才看得出差别（Russo 等，2017）。',
    refs: [
      {
        why: '**随访研究**：带延迟的记忆测验（自由回忆 + 线索回忆）能把"后来会发展成阿尔茨海默病"的轻度认知障碍患者提前挑出来，敏感度和特异度都高。发表在**美国神经病学学会**会刊《Neurology》上。',
        cite: 'Sarazin, M., Berr, C., De Rotrou, J., et al. (2007). Amnestic syndrome of the medial temporal type identifies prodromal AD: A longitudinal study. <i>Neurology</i>, 69(19), 1859–1867. PMID 17984454',
      },
      {
        why: '把再认成绩拆成"认得出（判别力）"和"有没有乱认（反应偏向）"两个指标，看它们在轻度认知障碍和阿尔茨海默病里各自怎么变 —— 本关"点错不惩罚、只看认不认得出她"的算法思路和它一致。',
        cite: 'Russo, M. J., Cohen, G., Campos, J., et al. (2017). Usefulness of discriminability and response bias indices for the evaluation of recognition memory in mild cognitive impairment and Alzheimer disease. <i>Dementia and Geriatric Cognitive Disorders</i>, 43(1–2), 1–14. doi:10.1159/000452255',
      },
      {
        why: '检验"隔一会儿再问"这类记忆测验在**轻度阿尔茨海默病**里的敏感度和重测信度 —— 说明这种题不只是灵敏，重复做也稳。',
        cite: 'Thompson, T. A., Wilson, P. H., Snyder, P. J., et al. (2011). Sensitivity and test-retest reliability of the International Shopping List Test in assessing verbal learning and memory in mild Alzheimer\'s disease. <i>Archives of Clinical Neuropsychology</i>, 26(5), 412–424. doi:10.1093/arclin/acr039',
      },
    ],
  },
  l5: {
    n: '第 5 关', name: '封印魔王',
    what: '事件序列记忆 / 时序记忆',
    body: '这一关测**时序记忆**：记住"有哪些东西"和记住"它们先后来"，用的是两套本事。研究里顺序丢得更早 —— 让受试者复述走过的路线顺序，轻度认知障碍和阿尔茨海默病的人都明显更差，而且**"顺序"比"记住了哪些东西"更能挑出早期的病人**（Bellassen 等，2012）。日常动作的先后也被单独当成一项能力来测（Hartman-Maeir 等，2009）。',
    refs: [
      {
        why: '让受试者在虚拟环境里走一条路线、再复述走过的转弯顺序：轻度认知障碍与阿尔茨海默病两组都明显更差，而且**顺序记忆比"记住了几个路标"更能区分出轻度阿尔茨海默病**。发表在**美国神经科学学会**会刊《The Journal of Neuroscience》上。',
        cite: 'Bellassen, V., Iglói, K., Cruz de Souza, L., Dubois, B., & Rondi-Reig, L. (2012). Temporal order memory assessed during spatiotemporal navigation as a behavioral cognitive marker for differential Alzheimer\'s disease diagnosis. <i>The Journal of Neuroscience</i>, 32(6), 1942–1952. doi:10.1523/JNEUROSCI.4556-11.2012',
      },
      {
        why: '把"按顺序做完一件家常事（烧水泡茶）"整个当成一项测验来打分，并做了信效度检验（作业治疗领域用得较多的一份功能性认知测评）—— 本关"按顺序放信物"的日常化思路来自它。',
        cite: 'Hartman-Maeir, A., Harel, H., & Katz, N. (2009). Kettle Test — a brief measure of cognitive functional performance: Reliability and validity in stroke rehabilitation. <i>American Journal of Occupational Therapy</i>, 63(5), 592–599. doi:10.5014/ajot.63.5.592',
      },
    ],
  },
};

const CSS = `
#helpBtn{pointer-events:auto;flex:none;width:34px;height:34px;border-radius:50%;
  border:1.5px solid currentColor;opacity:.55;background:none;color:inherit;
  font-family:inherit;font-size:16px;font-weight:800;line-height:1;cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;padding:0;
  transition:opacity .15s,transform .15s}
#helpBtn:hover{opacity:.95;transform:scale(1.06)}
#helpMask{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
  padding:18px;background:rgba(20,14,28,.62);opacity:0;pointer-events:none;transition:opacity .22s}
#helpMask.on{opacity:1;pointer-events:auto}
#helpCard{width:100%;max-width:420px;max-height:88vh;display:flex;flex-direction:column;
  background:#FFFDF9;color:#2A2118;border-radius:20px;padding:20px 20px 18px;
  box-shadow:0 24px 60px rgba(20,10,40,.44);
  font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif;
  transform:translateY(12px);transition:transform .22s}
#helpMask.on #helpCard{transform:translateY(0)}
#helpCard .hd{flex:none}
#helpCard h3{font-size:19px;font-weight:900;margin:0 0 14px}
#helpCard .kind{display:inline-block;font-size:13px;font-weight:800;color:#7B3FD4;
  border:1.5px solid #7B3FD4;border-radius:20px;padding:3px 11px}
/* 正文自己滚，「知道了」永远钉在卡片底部 —— 不然要滚到底才能关掉 */
#helpCard .body{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;margin-top:18px}
#helpCard p{font-size:16px;line-height:1.72;margin:0}
#helpCard p b{color:#7B3FD4;font-weight:800}
#helpCard h4{font-size:14px;font-weight:800;color:#8A7A68;margin:20px 0 12px;letter-spacing:.04em}
/* 文献：先一句"它为什么算数"（中文、正常字重、可读），再小字给完整引用 */
#helpCard ol.refs{margin:0;padding:0;list-style:none;counter-reset:r}
#helpCard ol.refs>li{position:relative;padding:0 0 0 21px;margin-bottom:16px;counter-increment:r}
#helpCard ol.refs>li:last-child{margin-bottom:0}
#helpCard ol.refs>li::before{content:counter(r);position:absolute;left:0;top:1px;
  font-size:12px;font-weight:800;color:#7B3FD4}
#helpCard .why{font-size:14.5px;line-height:1.65}
#helpCard .why b{color:#7B3FD4;font-weight:800}
#helpCard .cite{font-size:12px;line-height:1.6;color:#9A8C7C;margin-top:6px;word-break:break-word}
#helpCard .foot{margin-top:18px;padding-top:14px;border-top:1px solid rgba(42,33,24,.12);
  font-size:14px;line-height:1.65;color:#8A7A68}
#helpCard .close{flex:none;margin-top:16px;width:100%;min-height:56px;font-family:inherit;font-size:18px;font-weight:800;
  color:#fff;border:0;border-radius:28px;padding:16px;cursor:pointer;
  background:linear-gradient(180deg,#A97BF0,#5B34A0);box-shadow:0 4px 0 #3B2170}
#helpCard .close:active{transform:translateY(3px);box-shadow:0 1px 0 #3B2170}
`;

/** 文案里用 **粗体** 写强调，这里转成 <b> —— 直接写 HTML 太容易漏转义 */
const md = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/** 把「?」按钮和说明弹窗装进当前页面。key 见 CONTENT。 */
export function installHelp(key) {
  const c = CONTENT[key];
  if (!c) return;

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // 按钮挂进已有的 HUD —— 那里本来就是一条 flex 行，末尾加一个就行
  const hud = document.getElementById('hud');
  const btn = document.createElement('button');
  btn.id = 'helpBtn';
  btn.type = 'button';
  btn.textContent = '?';
  btn.setAttribute('aria-label', '这一关测什么');
  btn.title = '这一关测什么？';
  (hud ?? document.body).appendChild(btn);

  const mask = document.createElement('div');
  mask.id = 'helpMask';
  mask.innerHTML = `
    <div id="helpCard" role="dialog" aria-modal="true">
      <div class="hd">
        <h3>${c.n} · ${c.name}</h3>
        <span class="kind">${c.what}</span>
      </div>
      <div class="body">
        <p>${md(c.body)}</p>
        <h4>文献依据</h4>
        <ol class="refs">${c.refs.map(r => `
          <li>
            <div class="why">${md(r.why)}</div>
            <div class="cite">${r.cite}</div>
          </li>`).join('')}
        </ol>
        <div class="foot">
          想再看一遍，随时点右上角的「?」。
        </div>
      </div>
      <button class="close" type="button">知道了</button>
    </div>`;
  document.body.appendChild(mask);

  const close = () => mask.classList.remove('on');
  btn.onclick = e => { e.stopPropagation(); mask.classList.add('on'); };
  mask.querySelector('.close').onclick = close;
  mask.addEventListener('click', e => { if (e.target === mask) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  return { open: () => mask.classList.add('on'), close };
}
