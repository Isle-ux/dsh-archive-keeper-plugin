/**
 * dsh-archive-keeper — 浏览器半边（挂在每个对话头部的工具条上）。
 *
 * 座位：`conversation.session.header.utilities`（list-kind, scope: session），
 * 也就是对话头部右侧那排工具按钮，**每个对话都有**。
 *
 * 历史（避免再放错）：最初用户口径是「把新功能做到工作区的视图选项里」，
 * 即侧栏工作区头部「视图选项 / 添加工作区」之间。但查证源码后确认：
 * ui-workspace 的那两个按钮是写死的数组（`headerActions` 里 ViewOptionsMenu
 * 紧接 add-workspace 按钮），中间没有插槽；ui-workspace 总共只声明 6 个槽，
 * 没有一个是工作区头部那一行。所以改挂到对话头部工具条。
 *
 * 契约要点：
 *   - 本座位 owner props 是 `children?: never`，组件拿不到宿主传值，
 *     必须自带数据源（本插件自己 fetch 同源路由 /archive-keeper/*）。
 *   - 必须导出 `apply` + `inject`，且不能导出 `default`。
 *   - 只在桌面版 / 网页版这种有对话区的宿主里存在；其它宿主（headless 等）
 *     本座位不存在，inject 回调不跑，插件自然不激活——即「只做桌面版」。
 *   - 本文件必须保持浏览器安全：无 import / require / Node API，只从 factory 取 React。
 *
 * 选项模型（两选项，2026-10-03 收敛）：
 *   keepBoth    —— 保留原文：什么都不删，归入「已保留·原文在」。
 *   keepSummary —— 只留摘要：保留摘要，原文移入回收站，归入「已保留·已精简」，
 *                  可随时「恢复原文」（回收站没清空就能恢复）。
 *
 * 数据来自宿主同源路由 /archive-keeper/*（见 lib/index.js）。
 */

window.__ModuleLoader__.load({
  id: 'dsh-archive-keeper',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const React = require('react');
    const h = React.createElement;

    const VIEW_ID = 'archive-keeper';
    const BASE = '/archive-keeper';
    const MNEMON_INTERNAL_RE = /^(?:mnemon-review|mnemon-task)-/i;

    const T = {
      view: '归档守护',
      loading: '加载中…',
      empty: '还没有提炼过任何归档会话。',
      refresh: '刷新',
      rerunning: '提炼中…',
      pending: '待提炼',
      // 两个选项
      keepBoth: '保留原文',
      keepSummary: '只留摘要',
      keepBothHint: '原文一直保留，什么都不删。之后想精简，可在「已保留」里再选「只留摘要」。',
      keepSummaryHint: '保留摘要，原文移入回收站。之后可在「已保留」里「恢复原文」。',
      // 恢复
      restore: '恢复原文',
      restoring: '恢复中…',
      restored: '原文已恢复',
      restoreFail: '恢复失败',
      // 彻底删除 / 已删除
      hardDelete: '彻底删除',
      hardDeleting: '删除中…',
      hardDeleteHint: '原文和摘要一起移入回收站，进入「回收站」。之后可恢复。',
      confirmHardDelete: '确定移入回收站？原文与摘要会移入回收站，之后可从「回收站」恢复。',
      deleteAllLabel: '同时永久删除会话文件等全部数据',
      deleteAllHint: '勾选后，彻底删除会连同会话目录、摘要、回收站副本、决策状态和标签一起永久删除。',
      deleteAllOnHint: '将永久删除会话目录、摘要、回收站副本、决策状态和标签，不可恢复。',
      confirmPermanentDelete: '确定永久删除？会话文件、摘要、回收站副本、决策状态和标签都会一起删除，无法恢复。',
      stPermanentlyDeleted: '已永久删除，不可恢复',
      deleteDialogTrashTitle: '移入回收站',
      deleteDialogPermanentTitle: '永久删除这条对话？',
      deleteDialogTrashBody: '原文和摘要会移入回收站，之后仍可从「回收站」恢复。',
      deleteDialogPermanentBody: '会话目录、摘要、回收站副本、决策状态、标签和引用都会永久删除，无法恢复。',
      deleteDialogBgNote: (n) => `这条对话还有 ${n} 个后台任务子会话，本次不会一并删除。`,
      deleteDialogConfirmPermanent: '确认永久删除',
      deleteDialogConfirmTrash: '移入回收站',
      deleteDialogCancel: '取消',
      restoreDeleted: '恢复',
      restoredTo: '已恢复',
      stDeleted: '已移入回收站',
      filterDeleted: '回收站',
      deletedEmpty: '回收站里还没有内容。',
      // ── 提炼失败（error）──────────────────────────────────────────────
      // 用户要求（2026-10-03）：提炼失败的会话要能自己选「重试」还是「删掉」。
      filterFailed: '提炼失败',
      failedEmpty: '没有提炼失败的会话。',
      stFailed: '提炼失败',
      failedReason: '失败原因',
      failedAt: '失败于',
      failedIntro: '这些会话归档了但没提炼成功（通常是网络超时、额度用尽之类的临时故障）。插件会自动重试，你不用管；如果它一直失败，也可以直接删掉。',
      // 「重新提炼」按钮已移除（2026-10-04）—— 提炼全自动，无手工入口。
      // 只保留「提炼中…」这个纯展示用的状态字，给顶部状态指示用。
      retrying: '提炼中…',
      runningHint: '插件正在后台自动提炼，不需要手动操作。',
      autoRetryNote: '插件会自动重试这条会话；如果长时间仍然失败，再考虑删掉它。',
      dropFailed: '移出归档',
      retry: '重试提炼',
      retryStarted: '已开始重试这条会话',
      retryAll: '全部重试',
      retryAllStarted: '已开始重试全部失败会话',
      confirmDropFailed: '确定把它移出归档守护？对话本身不会被删除，只会回到普通会话列表。',
      dropFailedHint: '不删除对话内容；仅从归档守护和归档标记中移除。',
      droppedOk: '已移出归档',
      prevWas: '删除前',
      restoredToState: '已恢复到',
      // 状态
      stOriginal: '原文在',
      stSlim: '已精简',
      stLost: '原文已丢失',
      disposable: '可丢弃',
      archivedTotal: '归档总数',
      processed: '已提炼',
      errLoad: '读取失败',
      errDecide: '操作失败',
      keyPoints: '要点',
      decisions: '决定',
      facts: '事实',
      deliverables: '交付物',
      openThreads: '待办',
      obsolete: '已作废',
      userTurns: '轮',
      // 筛选
      filterAll: '全部',
      filterTodo: '待决定',
      filterKept: '已保留',
      filterOriginal: '原文在',
      filterSlim: '已精简',
      filterDeleted: '回收站',
      // 回收站
      trash: '回收站',
      trashEmpty: '回收站是空的。',
      trashCount: '份',
      emptyTrash: '清空回收站',
      emptying: '清理中…',
      trashWarn: '以下内容将被永久删除，不可恢复：',
      trashConfirm: '确认永久删除',
      trashCancel: '取消',
      trashed: '已永久删除',
      // 折叠
      expandAll: '全部展开',
      collapseAll: '全部折叠',
      confirmSlim: '确定只留摘要？原文会移入回收站（可恢复）。',
      storage: '占用',
      storageTitle: '存储占用与清理预览',
      storageFiles: '归档原文',
      storageTrash: '回收站占用',
      storageDeleted: '已移入回收站',
      storageLost: '原文丢失',
      storageLargest: '最大的归档',
      storageExport: '备份摘要',
      storageExportHint: '导出当前选中条目；未选中时导出全部摘要。不包含会话原文文件。',
      exportJson: '导出 JSON',
      exportMd: '导出 Markdown',
      exportEmpty: '没有可导出的摘要记录',
      exportDone: (n) => `已导出 ${n} 条摘要备份`,
      batchSelected: (n) => `已选择 ${n} 条`,
      batchKeep: '保留原文',
      batchTrash: '移入回收站',
      batchRestore: '恢复',
      batchClear: '取消选择',
      batchUndo: '撤销',
      batchDone: (n, action) => `已对 ${n} 条执行：${action}`,
      batchPartial: (ok, fail) => `成功 ${ok} 条，失败 ${fail} 条`,
      confirm: '确定',
      cancel: '取消',
      decidedHint: '已选择',

      // ── 自定义标签与规则 ──
      gear: '标签与规则',
      gearTitle: '自定义标签与自动规则',
      gearLead: '规则只负责给归档自动打标签；保留、精简还是删除，仍由你在这里逐条决定。',
      gearNoCustom: '目前没有自定义标签或规则。',
      tabTags: '标签',
      tabRules: '收纳规则',
      tabAuto: '自动打标签',
      tagPool: '我的标签',
      tagPresets: '常见标签（点一下加入）',
      tagNew: '新建标签',
      tagNamePh: '标签名',
      tagAdd: '加入',
      tagDelete: '删除标签',
      confirmDeleteTag: '删除这个标签？所有会话上的该标签会一起移除，规则里引用它的也会被清空。',
      tagEmpty: '还没有标签。可以从下面的常见标签里挑，或自己新建。',
      ruleNew: '新建规则',
      ruleEmpty: '还没有规则。',
      ruleKeywords: '关键词（用逗号分隔，命中任一）',
      ruleKeywordsPh: '例如：插件, DSH, 归档',
      ruleCategories: '分类（命中任一）',
      ruleTurns: '用户轮数',
      ruleMinTurns: '最少轮数',
      ruleMaxTurns: '最多轮数',
      ruleTag: '同时打上标签（可选）',
      ruleNoTag: '（不打标签）',
      ruleNote: '备注（可选）',
      ruleNotePh: '这条规则是干什么的',
      ruleSave: '保存规则',
      ruleCancel: '取消',
      ruleEnable: '启用',
      ruleDisable: '停用',
      ruleEnabled: '启用中',
      ruleDisabled: '已停用',
      ruleDelete: '删除规则',
      ruleFirstPriority: '自动标签',
      ruleNeedsCondition: '至少要填一个条件（关键词或分类），否则会命中所有对话。',
      autoHint: '自动打标签只影响标签，不改变收纳 —— 收纳请用「收纳规则」。',
      keepByCustom: '规则收纳',
      keepByDefault: '默认收纳',
      customBadge: '个性',

      // ── 时间段分组 ──
      periodMorning: '上午',
      periodAfternoon: '下午',
      periodEvening: '晚上',
      untagged: '未分类',

      // ── 引用开新对话 ──
      quoteOpen: '引用到新对话',
      quoteClose: '收起',
      quoteHint: '发送后会打开一个新对话，并把这条归档作为引用带入。',
      quotePlaceholder: '问点什么…（Enter 发送，Shift+Enter 换行）',
      quoteSend: '发送',
      quoteSending: '打开中…',
      quoteLabel: '引用',
      quoteCurrent: '引用',
      quoteCurrentHint: '把这条归档引用到当前对话的输入框',
      quoteCurrentDone: '已插入当前输入框',
      quoteCurrentFailed: '当前输入框不可用',
      quoteFailed: '打开新对话失败',
      uiDshgo: '雾蓝玻璃',
      uiDark: '深色',
      uiStyleTitle: '界面风格',
      memory: '记忆',
      memoryTitle: '动态记忆索引',
      memoryPause: '暂停自动召回',
      memoryResume: '开启自动召回',
      memoryRebuild: '重建索引',
      memoryBuilding: '重建中…',
      memoryClear: '清空索引',
      memoryClearOk: '记忆索引已清空',
      memoryClearConfirm: '清空本地记忆索引？会话原文不会被删除，但需要重建后才会重新出现。',
      memoryLocked: '当前会话作用域',
      memoryNoScope: '当前会话尚未锁定作用域',
      memoryLast: '最近召回',
      memoryRecent: '最近索引',
      memoryNoHit: '暂无召回记录',
      memoryReset: '解除当前锁定',
      memoryToggleOk: '记忆开关已更新',
      memoryRebuildOk: '索引重建已开始',
      memoryResetOk: '已解除当前会话锁定',
      memoryUnavailable: '记忆索引不可用',
      memoryGraph: '记忆图谱',
      memoryGraphTitle: '原子记忆图谱',
      memoryGraphBack: '返回上一层',
      memoryGraphSearch: '搜索标题、关键词或记忆内容…',
      memoryGraphAll: '全部类型',
      memoryGraphReset: '重置视角',
      memoryGraphNodes: '原子',
      memoryGraphLinks: '隧道',
      memoryGraphSelected: '选中的记忆',
      memoryGraphEmpty: '还没有可绘制的原子记忆',
      memoryGraphOpenSession: '打开原会话',
      memorySidebarAction: '记忆图谱',
      memoryIntro: '本地索引，不读取全文；首轮锁定作用域，后续轮低预算召回。',

      // ── 后台任务对话计数 / 永久删除 ──
      backgroundTasks: '后台任务对话',
      bgTaskCount: (n) => `后台任务对话：${n} 个`,
      bgDelete: '永久删除',
      bgDeleting: '删除中…',
      bgDeleteHint: '永久删除后不可恢复；只删除这些后台任务，不会动当前对话。',
      bgConfirm: (n) => `确定永久删除这 ${n} 个后台任务对话？删除后不可恢复，但不会影响当前对话。`,
      bgDeleted: (n) => `已永久删除 ${n} 个后台任务对话`,
      bgDeleteFailed: '删除后台任务失败',
    };

    const CATEGORY_LABEL = {
      decision: '决定',
      preference: '偏好',
      fact: '事实',
      lesson: '教训',
      deliverable: '交付',
      todo: '待办',
      trivial: '琐碎',
    };

    // dsh-go 的「雾蓝玻璃」取向：低饱和中性面、发丝描边、少量强调色、
    // 明确层级、150–220ms 的平滑过渡。颜色全部优先取 DSH 主题 token。
    const UI = {
      text: 'light-dark(#0f1115, #e6e9f0)',
      secondary: 'light-dark(#4f5562, #b6bbc5)',
      tertiary: 'light-dark(#646974, #9a9ea9)',
      disabled: 'light-dark(#a1a5ac, #656971)',
      line: 'light-dark(rgba(15,17,21,0.12), rgba(255,255,255,0.10))',
      lineStrong: 'light-dark(rgba(15,17,21,0.16), rgba(255,255,255,0.14))',
      surface: 'light-dark(rgba(15,17,21,0.035), rgba(255,255,255,0.05))',
      surface2: 'light-dark(rgba(15,17,21,0.06), rgba(255,255,255,0.075))',
      elevated: 'light-dark(#f8faff, #1d222c)',
      composerBg: 'light-dark(#ffffff, #232730)',
      hover: 'light-dark(rgba(15,17,21,0.045), rgba(255,255,255,0.06))',
      accent: 'light-dark(#4b67b4, #97b1f0)',
      accentSoft: 'light-dark(rgba(75,103,180,0.12), rgba(151,177,240,0.14))',
      onAccent: 'light-dark(#ffffff, #11151f)',
      danger: 'light-dark(#a54743, #e69089)',
      dangerSoft: 'light-dark(rgba(165,71,67,0.09), rgba(230,144,137,0.10))',
      dangerLine: 'light-dark(rgba(165,71,67,0.30), rgba(230,144,137,0.34))',
    };
    const NO_LINE = '0.5px solid transparent';
    const HAIRLINE = `0.5px solid ${UI.line}`;
    const HAIRLINE_STRONG = `0.5px solid ${UI.lineStrong}`;

    const CSS_MIST = {
      wrap: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, fontSize: 13, lineHeight: 1.55, color: UI.text, overflow: 'hidden' },
      bar: { display: 'flex', alignItems: 'center', gap: 8, padding: '14px 16px 9px', border: 0, flex: '0 0 auto', flexWrap: 'wrap' },
      btn: { cursor: 'pointer', border: HAIRLINE, background: 'transparent', color: UI.secondary, borderRadius: 9, padding: '5px 10px', fontSize: 12, fontFamily: 'inherit' },
      activeBtn: { cursor: 'pointer', border: NO_LINE, background: UI.accentSoft, color: UI.text, borderRadius: 9, padding: '5px 10px', fontSize: 12, fontFamily: 'inherit', fontWeight: 600 },
      pill: { cursor: 'pointer', border: NO_LINE, background: 'transparent', color: UI.tertiary, borderRadius: 999, padding: '5px 11px', fontSize: 11.5, fontFamily: 'inherit', whiteSpace: 'nowrap' },
      pillOn: { cursor: 'pointer', border: NO_LINE, background: UI.accentSoft, color: UI.text, borderRadius: 999, padding: '5px 11px', fontSize: 11.5, fontFamily: 'inherit', fontWeight: 600, whiteSpace: 'nowrap' },
      primaryBtn: { cursor: 'pointer', border: NO_LINE, background: UI.accent, color: UI.onAccent, borderRadius: 9, padding: '6px 13px', fontSize: 12, fontFamily: 'inherit', fontWeight: 600 },
      danger: { cursor: 'pointer', border: `0.5px solid ${UI.dangerLine}`, background: 'transparent', color: UI.danger, borderRadius: 9, padding: '5px 10px', fontSize: 12, fontFamily: 'inherit' },
      list: { flex: '1 1 auto', overflowY: 'auto', minHeight: 0, padding: '2px 14px 16px', overscrollBehavior: 'contain', scrollBehavior: 'smooth' },
      card: { border: HAIRLINE, borderRadius: 16, marginBottom: 10, background: UI.surface, overflow: 'hidden', transition: 'filter 180ms ease, border-color 180ms ease' },
      // 折叠标题行：整行可点
      cardHead: { display: 'flex', gap: 9, alignItems: 'center', padding: '12px 14px', cursor: 'pointer', userSelect: 'none', transition: 'background 180ms ease' },
      caret: { flex: '0 0 auto', width: 10, opacity: 0.45, fontSize: 10, transition: 'transform 180ms ease' },
      cardTitle: { fontWeight: 600, fontSize: 13, lineHeight: 1.45, flex: '1 1 auto', wordBreak: 'break-word', minWidth: 0, color: UI.text },
      cardBody: { padding: '0 14px 14px', borderTop: HAIRLINE, paddingTop: 12 },
      tag: { flex: '0 0 auto', fontSize: 10.5, padding: '2px 7px', borderRadius: 7, border: HAIRLINE, background: UI.surface2, color: UI.secondary, opacity: 0.86, whiteSpace: 'nowrap' },
      tagOk: { flex: '0 0 auto', fontSize: 10.5, padding: '2px 7px', borderRadius: 7, border: '0.5px solid rgba(116,178,143,0.32)', background: 'rgba(116,178,143,0.10)', color: 'var(--dsw-alias-state-success-primary, #9bc7ad)', whiteSpace: 'nowrap' },
      tagWarn: { flex: '0 0 auto', fontSize: 10.5, padding: '2px 7px', borderRadius: 7, border: '0.5px solid rgba(204,166,105,0.32)', background: 'rgba(204,166,105,0.10)', color: 'var(--dsw-alias-state-warning-primary, #d8b886)', whiteSpace: 'nowrap' },
      tagErr: { flex: '0 0 auto', fontSize: 10.5, padding: '2px 7px', borderRadius: 7, border: `0.5px solid ${UI.dangerLine}`, background: UI.dangerSoft, color: UI.danger, whiteSpace: 'nowrap' },
      btnWarn: { cursor: 'pointer', border: '0.5px solid rgba(204,166,105,0.4)', background: 'transparent', color: 'var(--dsw-alias-state-warning-primary, #d8b886)', borderRadius: 9, padding: '5px 10px', fontSize: 12, fontFamily: 'inherit' },
      activeBtnWarn: { cursor: 'pointer', border: '0.5px solid rgba(204,166,105,0.55)', background: 'rgba(204,166,105,0.13)', color: 'var(--dsw-alias-state-warning-primary, #d8b886)', borderRadius: 9, padding: '5px 10px', fontSize: 12, fontFamily: 'inherit', fontWeight: 600 },
      btnDanger: { cursor: 'pointer', border: `0.5px solid ${UI.dangerLine}`, background: UI.dangerSoft, color: UI.danger, borderRadius: 9, padding: '5px 10px', fontSize: 12, fontFamily: 'inherit' },
      failedBox: { marginTop: 10, padding: '10px 12px', borderRadius: 12, border: `0.5px solid ${UI.dangerLine}`, background: UI.dangerSoft, color: UI.secondary, fontSize: 12 },
      failedBar: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', margin: '4px 0 12px', borderRadius: 12, border: `0.5px solid ${UI.dangerLine}`, background: UI.dangerSoft, flexWrap: 'wrap' },
      quoteActions: { display: 'inline-flex', alignItems: 'center', gap: 3, marginTop: 14, padding: 3, borderRadius: 999, border: HAIRLINE, background: UI.surface2 },
      quoteBtn: { cursor: 'pointer', border: NO_LINE, background: UI.accentSoft, color: UI.text, borderRadius: 999, padding: '0 12px', height: 29, fontSize: 12.5, fontFamily: 'inherit', fontWeight: 600, whiteSpace: 'nowrap' },
      quoteBtnAlt: { cursor: 'pointer', border: NO_LINE, background: 'transparent', color: UI.secondary, borderRadius: 999, padding: '0 12px', height: 29, fontSize: 12.5, fontFamily: 'inherit', whiteSpace: 'nowrap' },
      memoryPill: { cursor: 'pointer', border: HAIRLINE, background: 'transparent', color: UI.secondary, borderRadius: 999, padding: '2px 8px', fontSize: 10.5, fontFamily: 'inherit', whiteSpace: 'nowrap' },
      memoryPillOn: { cursor: 'pointer', border: NO_LINE, background: UI.accentSoft, color: UI.text, borderRadius: 999, padding: '3px 8px', fontSize: 10.5, fontFamily: 'inherit', fontWeight: 600, whiteSpace: 'nowrap' },
      memoryPanel: { flex: '0 0 auto', margin: '0 14px 12px', padding: '10px 12px', border: HAIRLINE_STRONG, borderRadius: 14, background: UI.surface2, boxShadow: '0 8px 24px rgba(0,0,0,0.10)' },
      memoryHead: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 },
      memoryStat: { fontSize: 10.5, color: UI.tertiary, lineHeight: 1.5 },
      memoryRow: { display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginTop: 7 },
      memoryAction: { cursor: 'pointer', border: HAIRLINE, background: 'transparent', color: UI.secondary, borderRadius: 999, padding: '3px 9px', fontSize: 10.5, fontFamily: 'inherit' },
      memoryMono: { fontSize: 10.5, color: UI.tertiary, lineHeight: 1.55, wordBreak: 'break-word' },
      memoryNotice: { fontSize: 10.5, color: UI.accent, marginTop: 6 },
      memoryPage: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, background: '#0b1120', color: '#e6ebf7', fontFamily: 'inherit' },
      memoryPageHead: { flex: '0 0 auto', display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 8, gap: 10, padding: '14px 18px', borderBottom: '0.5px solid rgba(180,205,255,0.16)', background: 'linear-gradient(180deg, rgba(20,31,54,0.96), rgba(11,17,32,0.92))' },
      memoryPageTitle: { fontSize: 17, fontWeight: 700, letterSpacing: '0.02em', color: '#f1f5ff', whiteSpace: 'nowrap', flex: '0 0 auto' },
      memoryPageSub: { fontSize: 10.5, color: '#93a6c4', lineHeight: 1.5, flex: '1 1 auto', minWidth: 100 },
      memoryGraphBody: { flex: '1 1 auto', display: 'flex', minHeight: 0, flexWrap: 'wrap' },
      memoryCanvasWrap: { flex: '1 1 380px', minWidth: 300, minHeight: 360, position: 'relative', overflow: 'hidden', background: 'radial-gradient(circle at 50% 45%, rgba(58,87,150,0.22), transparent 58%), #0b1120' },
      memoryCanvas: { display: 'block', width: '100%', height: '100%', cursor: 'grab', touchAction: 'none' },
      memorySide: { flex: '0 0 290px', minWidth: 250, maxWidth: 330, minHeight: 340, borderLeft: '0.5px solid rgba(180,205,255,0.16)', background: 'rgba(15,24,44,0.88)', padding: 18, overflowY: 'auto' },
      memorySideTitle: { fontSize: 13, fontWeight: 700, color: '#dfe8fa', marginBottom: 10 },
      memoryDetailTitle: { fontSize: 16, fontWeight: 650, color: '#f1f5ff', lineHeight: 1.45, marginBottom: 7 },
      memoryDetailMeta: { fontSize: 12, color: '#9eb2d0', lineHeight: 1.65, marginBottom: 9 },
      memoryDetailText: { fontSize: 13.5, color: '#cbd7ea', lineHeight: 1.7, whiteSpace: 'pre-wrap', wordBreak: 'break-word' },
      memoryGraphInput: { flex: '1 1 180px', minWidth: 120, border: '0.5px solid rgba(180,205,255,0.22)', background: 'rgba(10,17,33,0.7)', color: '#e6ebf7', borderRadius: 999, padding: '6px 11px', fontSize: 11.5, fontFamily: 'inherit', outline: 'none' },
      memoryGraphSelect: { border: '0.5px solid rgba(180,205,255,0.22)', background: 'rgba(10,17,33,0.7)', color: '#e6ebf7', borderRadius: 999, padding: '6px 9px', fontSize: 11.5, fontFamily: 'inherit', outline: 'none' },
      memoryGraphBtn: { cursor: 'pointer', border: '0.5px solid rgba(180,205,255,0.22)', background: 'rgba(255,255,255,0.05)', color: '#dfe8fa', borderRadius: 999, padding: '5px 10px', fontSize: 11, fontFamily: 'inherit' },
      memoryGraphHint: { position: 'absolute', left: 12, bottom: 10, fontSize: 10.5, color: '#7086a8', pointerEvents: 'none' },
      memoryLegend: { position: 'absolute', right: 12, top: 12, display: 'flex', gap: 8, flexWrap: 'wrap', maxWidth: 210, pointerEvents: 'none' },
      memoryLegendItem: { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#9eb2d0' },
      memorySidebarAction: { cursor: 'pointer', width: '100%', display: 'flex', alignItems: 'center', gap: 8, border: 0, background: 'transparent', color: 'inherit', padding: '7px 10px', borderRadius: 8, fontSize: 12, fontFamily: 'inherit', textAlign: 'left' },
      bgCount: { border: 0, background: 'transparent', color: UI.accent, cursor: 'pointer', padding: '0 2px', font: 'inherit', fontWeight: 600, whiteSpace: 'nowrap' },
      bgPanel: { margin: '0 14px 12px', padding: '10px 12px', borderRadius: 12, border: `0.5px solid ${UI.dangerLine}`, background: UI.dangerSoft, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12 },
      bgHint: { flex: '1 1 190px', color: UI.tertiary, fontSize: 11.5, lineHeight: 1.45 },
      composerFloat: { marginTop: 8, padding: 10, borderRadius: 14, border: HAIRLINE_STRONG, background: UI.composerBg, boxShadow: '0 12px 30px rgba(0,0,0,0.18)', display: 'flex', flexDirection: 'column', gap: 8 },
      composerTop: { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 },
      composerQuoteChip: { display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '88%', padding: '3px 9px', borderRadius: 999, border: HAIRLINE, background: UI.accentSoft, color: UI.secondary, fontSize: 10.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      composerClose: { marginLeft: 'auto', border: 0, background: 'transparent', color: UI.tertiary, cursor: 'pointer', fontSize: 15, lineHeight: 1, padding: '0 2px', fontFamily: 'inherit' },
      composerRow: { display: 'flex', alignItems: 'flex-end', gap: 6, minWidth: 0 },
      composerArea: { flex: '1 1 auto', width: '100%', minWidth: 0, minHeight: 40, maxHeight: 160, resize: 'none', overflowY: 'auto', boxSizing: 'border-box', padding: '9px 10px', border: 0, borderRadius: 10, background: UI.surface, color: UI.text, fontSize: 13, lineHeight: 1.5, fontFamily: 'inherit', outline: 'none' },
      composerSend: { flex: '0 0 auto', cursor: 'pointer', border: NO_LINE, background: UI.accent, color: UI.onAccent, borderRadius: 999, padding: '0 14px', height: 34, fontSize: 12, fontWeight: 600, fontFamily: 'inherit' },
      composerSendOff: { flex: '0 0 auto', cursor: 'default', border: HAIRLINE, background: 'transparent', color: UI.tertiary, borderRadius: 999, padding: '0 14px', height: 34, fontSize: 12, fontWeight: 600, fontFamily: 'inherit', opacity: 0.5 },
      composerHint: { fontSize: 10.5, color: UI.tertiary, lineHeight: 1.4 },
      composerErr: { fontSize: 11.5, color: UI.danger, lineHeight: 1.45, wordBreak: 'break-word' },
      runningTag: { flex: '0 0 auto', fontSize: 10.5, padding: '3px 8px', borderRadius: 999, border: HAIRLINE, background: UI.accentSoft, color: UI.secondary, whiteSpace: 'nowrap', alignSelf: 'center' },
      summary: { color: UI.secondary, marginBottom: 8, wordBreak: 'break-word', lineHeight: 1.62 },
      secTitle: { fontWeight: 600, color: UI.tertiary, fontSize: 11, letterSpacing: '0.02em', marginTop: 12 },
      ul: { margin: '4px 0 0', paddingLeft: 16 },
      li: { marginBottom: 3, wordBreak: 'break-word', color: UI.secondary },
      actions: { display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' },
      muted: { color: UI.tertiary },
      hint: { fontSize: 11, color: UI.tertiary, marginBottom: 4, lineHeight: 1.45 },
      optBox: { border: HAIRLINE, borderRadius: 12, padding: 10, marginTop: 8, background: UI.surface2 },
      optTitle: { fontWeight: 600, marginBottom: 3, fontSize: 12.5 },
      choiceRow: { display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' },
      choiceBtn: { flex: '1 1 96px', cursor: 'pointer', border: HAIRLINE, background: UI.surface2, color: UI.text, borderRadius: 999, padding: '7px 13px', fontSize: 12, fontFamily: 'inherit', fontWeight: 500 },
      choiceDanger: { flex: '1 1 96px', cursor: 'pointer', border: `0.5px solid ${UI.dangerLine}`, background: UI.dangerSoft, color: UI.danger, borderRadius: 999, padding: '7px 13px', fontSize: 12, fontFamily: 'inherit', fontWeight: 500 },
      deleteOption: {
        display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 10, padding: '10px 12px',
        border: `0.5px solid ${UI.dangerLine}`, borderRadius: 12,
        background: 'linear-gradient(135deg, light-dark(rgba(220,80,72,0.08), rgba(220,80,72,0.12)), transparent 72%)',
        cursor: 'pointer', userSelect: 'none',
      },
      deleteCheckbox: { margin: '2px 0 0', width: 15, height: 15, accentColor: UI.danger, flex: '0 0 auto', cursor: 'pointer' },
      deleteOptionText: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 },
      deleteOptionTitle: { fontSize: 12, fontWeight: 650, color: UI.danger, lineHeight: 1.35 },
      deleteOptionHint: { fontSize: 11, color: UI.tertiary, lineHeight: 1.45 },
      confirmRow: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 10 },
      trashBox: { border: `0.5px solid ${UI.dangerLine}`, borderRadius: 12, padding: 12, margin: '0 0 12px', background: UI.dangerSoft },
      modalOverlay: { position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'rgba(3,8,18,0.48)', backdropFilter: 'blur(5px)' },
      modalCard: { width: 'min(420px, 100%)', boxSizing: 'border-box', padding: 18, borderRadius: 18, border: `0.5px solid ${UI.dangerLine}`, background: 'light-dark(rgba(255,255,255,0.96), rgba(25,31,44,0.97))', color: UI.text, boxShadow: '0 24px 60px rgba(0,0,0,0.32)' },
      modalKicker: { fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: UI.danger, marginBottom: 6 },
      modalTitle: { fontSize: 17, fontWeight: 700, lineHeight: 1.4, marginBottom: 8, wordBreak: 'break-word' },
      modalBody: { fontSize: 12.5, lineHeight: 1.65, color: UI.secondary, marginBottom: 8 },
      modalNote: { fontSize: 11.5, lineHeight: 1.5, color: UI.tertiary, padding: '8px 10px', borderRadius: 10, background: UI.surface2, marginTop: 8 },
      modalActions: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16, flexWrap: 'wrap' },
      batchBar: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', margin: '0 0 10px', borderRadius: 12, border: `0.5px solid ${UI.accentLine || UI.line}`, background: UI.accentSoft, fontSize: 12 },
      batchNotice: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '8px 10px', margin: '0 0 10px', borderRadius: 12, border: HAIRLINE, background: UI.surface2, fontSize: 12 },
      batchSelect: { width: 15, height: 15, margin: '0 2px 0 0', accentColor: UI.accent, cursor: 'pointer', flex: '0 0 auto' },
      storagePanel: { margin: '0 14px 12px', padding: '11px 13px', borderRadius: 14, border: HAIRLINE_STRONG, background: UI.surface2, fontSize: 12 },
      storageRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '3px 0', color: UI.secondary },
      storageNum: { fontWeight: 650, color: UI.text, fontVariantNumeric: 'tabular-nums' },
      storageLargestRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '3px 0', fontSize: 11.5, color: UI.secondary },
      trigger: { display: 'inline-flex', alignItems: 'center', height: 30, padding: '0 9px', fontSize: 12, borderRadius: 9, border: NO_LINE, background: 'transparent', color: UI.text, cursor: 'pointer', whiteSpace: 'nowrap' },
      styleSwitch: { display: 'inline-flex', alignItems: 'center', gap: 2, padding: 2, borderRadius: 8, border: HAIRLINE, background: 'transparent' },
      styleOpt: { cursor: 'pointer', border: 0, background: 'transparent', color: UI.tertiary, borderRadius: 6, padding: '3px 7px', fontSize: 10.5, fontFamily: 'inherit' },
      styleOptOn: { cursor: 'pointer', border: 0, background: UI.accentSoft, color: UI.text, borderRadius: 6, padding: '3px 7px', fontSize: 10.5, fontFamily: 'inherit', fontWeight: 600 },
      popover: { position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 60, width: 520, maxWidth: '94vw', maxHeight: '78vh', display: 'flex', flexDirection: 'column', overflow: 'visible', padding: 0, borderRadius: 18, border: HAIRLINE_STRONG, backgroundColor: UI.elevated, backgroundImage: 'linear-gradient(180deg, light-dark(rgba(75,103,180,0.07), rgba(77,107,254,0.07)), transparent)', boxShadow: '0 18px 50px rgba(0,0,0,0.22)', textAlign: 'left', color: UI.text, fontFamily: 'inherit' },
      gearBtn: { cursor: 'pointer', border: HAIRLINE, background: 'transparent', color: UI.secondary, borderRadius: 9, padding: '4px 8px', fontSize: 13, lineHeight: 1, fontFamily: 'inherit' },
      gearBtnOn: { cursor: 'pointer', border: NO_LINE, background: UI.accentSoft, color: UI.text, borderRadius: 9, padding: '4px 8px', fontSize: 13, lineHeight: 1, fontFamily: 'inherit' },
      gearPanel: { border: HAIRLINE, borderRadius: 14, padding: 12, margin: '4px 0 12px', background: UI.surface },
      gearLead: { fontSize: 12, color: UI.secondary, marginBottom: 10, lineHeight: 1.6 },
      tabRow: { display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' },
      field: { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 },
      label: { fontSize: 10.5, color: UI.tertiary },
      input: { border: HAIRLINE, background: UI.surface2, color: UI.text, borderRadius: 8, padding: '6px 9px', fontSize: 12, fontFamily: 'inherit', minWidth: 0, width: '100%', boxSizing: 'border-box' },
      row: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' },
      chipWrap: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 },
      chip: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, padding: '3px 8px', borderRadius: 999, border: HAIRLINE, background: UI.surface2, color: UI.secondary, cursor: 'pointer', whiteSpace: 'nowrap' },
      chipOn: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, padding: '3px 8px', borderRadius: 999, border: NO_LINE, background: UI.accentSoft, color: UI.text, cursor: 'pointer', whiteSpace: 'nowrap' },
      dot: { width: 6, height: 6, borderRadius: '50%', flex: '0 0 auto' },
      ruleCard: { border: HAIRLINE, borderRadius: 12, padding: 10, marginBottom: 8, background: UI.surface },
      ruleOff: { border: HAIRLINE, borderRadius: 12, padding: 10, marginBottom: 8, background: UI.surface, opacity: 0.5 },
      catRow: { display: 'flex', gap: 5, flexWrap: 'wrap' },
      sep: { display: 'inline-flex', alignItems: 'center', gap: 6, paddingLeft: 0, marginLeft: 0, borderLeft: 0 },
      subPlane: { position: 'absolute', top: '100%', left: 0, zIndex: 30, marginTop: 6, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 4, width: 176, minWidth: 176, padding: 6, borderRadius: 14, background: UI.elevated, border: HAIRLINE_STRONG, boxShadow: '0 16px 34px rgba(0,0,0,0.26), 0 2px 7px rgba(0,0,0,0.10)', whiteSpace: 'nowrap', transition: 'opacity 160ms ease, transform 160ms ease' },
      subPlaneOpen: { opacity: 1, transform: 'translateY(0) scale(1)', pointerEvents: 'auto' },
      subPlaneClosed: { opacity: 0, transform: 'translateY(-4px) scale(0.98)', pointerEvents: 'none' },
      subPlaneTitle: { fontSize: 10.5, color: UI.tertiary, marginRight: 2 },
      subOption: { cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7, width: '100%', border: HAIRLINE, background: UI.surface2, color: UI.secondary, borderRadius: 999, padding: '8px 10px', fontSize: 12, fontFamily: 'inherit', textAlign: 'left', whiteSpace: 'nowrap', transition: 'background 140ms ease, color 140ms ease, border-color 140ms ease' },
      subOptionOn: { cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7, width: '100%', border: `0.5px solid ${UI.accent}`, background: UI.accentSoft, color: UI.text, borderRadius: 999, padding: '8px 10px', fontSize: 12, fontFamily: 'inherit', fontWeight: 600, textAlign: 'left', whiteSpace: 'nowrap', transition: 'background 140ms ease, color 140ms ease, border-color 140ms ease' },
      subMark: { width: 12, flex: '0 0 auto', textAlign: 'center', color: UI.disabled, fontSize: 12 },
      subMarkOn: { width: 12, flex: '0 0 auto', textAlign: 'center', color: UI.accent, fontSize: 12, fontWeight: 700 },
      subLabel: { flex: '1 1 auto' },
      subCheck: { color: UI.accent, fontSize: 12, fontWeight: 700, marginLeft: 8 },
      sectionHead: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', margin: '18px 0 8px', paddingBottom: 6, borderBottom: HAIRLINE },
      sectionHeadFirst: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', margin: '4px 0 8px', paddingBottom: 6, borderBottom: HAIRLINE },
      sectionTitle: { fontSize: 11.5, fontWeight: 600, letterSpacing: '0.03em', color: UI.tertiary },
      sectionCount: { fontSize: 10.5, color: UI.disabled },
      yearHead: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', margin: '22px 0 8px', paddingBottom: 6, borderBottom: HAIRLINE },
      yearHeadFirst: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', margin: '2px 0 8px', paddingBottom: 6, borderBottom: HAIRLINE },
      yearText: { fontSize: 12.5, fontWeight: 600, letterSpacing: '0.04em', color: UI.tertiary },
      timeHead: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', margin: '14px 0 6px', paddingBottom: 4, borderBottom: 0 },
      timeHeadFirst: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', margin: '6px 0 6px', paddingBottom: 4, borderBottom: 0 },
      timeDate: { fontSize: 13, fontWeight: 600, letterSpacing: 0.1, color: UI.secondary },
      timePeriod: { fontSize: 11.5, fontWeight: 600, color: UI.accent },
      periodRow: { display: 'flex', alignItems: 'baseline', gap: 8, margin: '10px 0 4px', paddingLeft: 2 },
      timeCount: { fontSize: 10.5, fontWeight: 400, color: UI.disabled },
      labelHead: { display: 'flex', alignItems: 'center', gap: 6, margin: '8px 0 6px', fontWeight: 500, fontSize: 11.5, color: UI.tertiary },
      labelBar: { width: 2, height: 11, borderRadius: 2, flex: '0 0 auto' },
      labelCount: { fontSize: 10.5, fontWeight: 400, color: UI.disabled, marginLeft: 2 },
    };

    // ── dsh-go 皮肤：半透明玻璃、柔和蓝色洗色、更轻的卡片面 ──
    const CSS_DSHGO = {
      ...CSS_MIST,
      popover: {
        ...CSS_MIST.popover,
        backgroundColor: 'light-dark(rgba(248,250,255,0.76), rgba(29,34,44,0.78))',
        backgroundImage: 'linear-gradient(145deg, rgba(75,103,180,0.10), rgba(151,177,240,0.05) 52%, transparent)',
        backdropFilter: 'blur(28px) saturate(1.12)',
        boxShadow: '0 18px 50px rgba(0,0,0,0.26)',
      },
      card: {
        ...CSS_MIST.card,
        background: 'light-dark(rgba(255,255,255,0.64), rgba(255,255,255,0.055))',
        border: '0.5px solid light-dark(rgba(15,17,21,0.10), rgba(255,255,255,0.10))',
      },
      composerFloat: {
        ...CSS_MIST.composerFloat,
        background: 'light-dark(rgba(255,255,255,0.78), rgba(35,40,50,0.82))',
        backdropFilter: 'blur(18px) saturate(1.08)',
      },
      subPlane: {
        ...CSS_MIST.subPlane,
        background: 'light-dark(rgba(255,255,255,0.92), rgba(35,40,50,0.94))',
        backdropFilter: 'blur(18px) saturate(1.08)',
      },
    };
    let CSS = CSS_DSHGO;

    // 平滑但不抢戏：只做 150–220ms 的位移/透明度/亮度变化，遵守 reduced-motion。
    const UI_CSS = `
      [data-archive-keeper-shell] { font-family: var(--dsw-font-family, inherit); }
      [data-archive-keeper-shell] button {
        transition: transform 150ms ease, filter 150ms ease, background-color 180ms ease, border-color 180ms ease, opacity 180ms ease;
      }
      [data-archive-keeper-shell] button:not(:disabled):hover { filter: brightness(1.08); }
      [data-archive-keeper-shell] button:not(:disabled):active { transform: scale(0.97); }
      [data-archive-keeper-shell] button:disabled { filter: none; transform: none; }
      [data-archive-keeper-shell] button:focus-visible,
      [data-archive-keeper-shell] textarea:focus-visible,
      [data-archive-keeper-shell] input:focus-visible,
      [data-archive-keeper-shell] select:focus-visible {
        outline: 2px solid var(--dsw-alias-border-selected, rgba(151,177,240,0.7));
        outline-offset: 2px;
      }
      [data-archive-keeper-shell] .ak-card { will-change: filter; }
      [data-archive-keeper-shell] .ak-card:hover { filter: brightness(1.035); }
      [data-archive-keeper-shell] .ak-card-head:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,0.025)); }
      [data-archive-keeper-shell] .ak-pill-action { box-shadow: inset 0 0 0 0.5px light-dark(rgba(15,17,21,0.06), rgba(255,255,255,0.06)); }
      [data-archive-keeper-shell] .ak-pill-action:not(:disabled):hover {
        background-color: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,0.07)) !important;
      }
      [data-archive-keeper-shell] .ak-pill-action:not(:disabled):active {
        transform: scale(0.96) !important;
        filter: brightness(0.97);
      }
      [data-archive-keeper-shell] .ak-choice {
        box-shadow: 0 1px 0 light-dark(rgba(15,17,21,0.04), rgba(255,255,255,0.04));
      }
      [data-archive-keeper-shell] .ak-choice:not(:disabled):hover {
        background-color: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,0.07)) !important;
      }
      [data-archive-keeper-shell] .ak-choice-danger:not(:disabled):hover {
        background-color: light-dark(rgba(165,71,67,0.14), rgba(230,144,137,0.18)) !important;
      }
      [data-archive-keeper-shell] .ak-choice:not(:disabled):active {
        transform: scale(0.965) !important;
        box-shadow: inset 0 1px 2px rgba(0,0,0,0.10);
      }
      [data-archive-keeper-shell] .ak-delete-option {
        transition: border-color 160ms ease, box-shadow 160ms ease, background 160ms ease;
      }
      [data-archive-keeper-shell] .ak-delete-option:hover {
        border-color: var(--dsw-alias-danger-border, rgba(220,110,100,0.55)) !important;
        box-shadow: 0 4px 14px rgba(150,50,45,0.08);
      }
      [data-archive-keeper-shell] .ak-delete-option:has(input:checked) {
        border-color: var(--dsw-alias-danger-border, rgba(220,110,100,0.62)) !important;
        background: linear-gradient(135deg, light-dark(rgba(220,80,72,0.13), rgba(220,80,72,0.19)), transparent 78%) !important;
        box-shadow: 0 0 0 2px light-dark(rgba(220,80,72,0.08), rgba(220,80,72,0.12));
      }
      [data-archive-keeper-shell] .ak-suboption:not(:disabled):hover {
        background-color: var(--dsw-alias-interactive-bg-hover, rgba(255,255,255,0.07)) !important;
      }
      [data-archive-keeper-shell] .ak-suboption[aria-checked="true"] {
        box-shadow: inset 0 0 0 1px var(--dsw-alias-border-selected, rgba(151,177,240,0.45));
      }
      [data-archive-keeper-shell] .ak-suboption:not(:disabled):active { transform: scale(0.97) !important; }
      [data-archive-keeper-shell] .ak-panel { animation: akPanelIn 180ms ease-out both; }
      [data-archive-keeper-shell] .ak-reveal { animation: akReveal 180ms ease-out both; }
      [data-archive-keeper-shell] .ak-composer { animation: akComposerIn 200ms ease-out both; }
      [data-archive-keeper-shell] .ak-composer:focus-within {
        border-color: var(--dsw-alias-border-selected, rgba(151,177,240,0.55));
        box-shadow: 0 14px 34px rgba(0,0,0,0.30);
      }
      [data-archive-keeper-shell] .ak-input:focus {
        box-shadow: 0 0 0 3px var(--dsw-alias-interactive-bg-hover-accent, rgba(151,177,240,0.16));
      }
      [data-archive-keeper-shell].ak-scroll::-webkit-scrollbar,
      [data-archive-keeper-shell] .ak-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
      [data-archive-keeper-shell].ak-scroll::-webkit-scrollbar-thumb,
      [data-archive-keeper-shell] .ak-scroll::-webkit-scrollbar-thumb {
        background: var(--dsw-alias-fill-l2, rgba(255,255,255,0.14)); border-radius: 999px;
      }
      [data-archive-keeper-shell] .ak-scroll { scrollbar-width: thin; scrollbar-color: var(--dsw-alias-fill-l2, rgba(255,255,255,0.14)) transparent; }
      @keyframes akPanelIn { from { opacity: 0; transform: translateY(-4px) scale(0.995); } to { opacity: 1; transform: none; } }
      @keyframes akReveal { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: none; } }
      @keyframes akComposerIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
      .ak-mem-page { container-type: inline-size; }
      @container (max-width: 680px) {
        .ak-mem-head {
          flex-wrap: wrap !important;
          align-items: flex-start !important;
        }
        .ak-mem-title {
          flex: 1 1 100% !important;
          white-space: normal !important;
          font-size: 16px !important;
        }
        .ak-mem-sub { flex: 1 1 auto !important; }
        .ak-mem-body {
          flex-direction: column !important;
          flex-wrap: nowrap !important;
          overflow-y: auto !important;
        }
        .ak-mem-canvas {
          flex: 0 0 auto !important;
          width: 100% !important;
          height: min(52vh, 520px) !important;
          min-height: 340px !important;
        }
        .ak-mem-side {
          flex: 0 0 auto !important;
          width: 100% !important;
          max-width: none !important;
          min-width: 0 !important;
          max-height: 42vh !important;
          border-left: 0 !important;
          border-top: 0.5px solid rgba(180,205,255,0.16) !important;
          padding: 14px !important;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        [data-archive-keeper-shell] *, [data-archive-keeper-shell] *::before, [data-archive-keeper-shell] *::after {
          animation: none !important; transition: none !important; scroll-behavior: auto !important;
        }
      }
    `;

    const UI_STYLE_KEY = 'dsh-archive-keeper:ui-style';
    function readUiStyle() {
      try {
        return localStorage.getItem(UI_STYLE_KEY) === 'dark' ? 'dark' : 'dshgo';
      } catch {
        return 'dshgo';
      }
    }
    function saveUiStyle(style) {
      try { localStorage.setItem(UI_STYLE_KEY, style); } catch { /* ignore */ }
    }

    // ── 数据访问 ────────────────────────────────────────────────────────
    async function fetchList() {
      const r = await fetch(`${BASE}/list`, { headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    }
    async function postJson(p, body) {
      const r = await fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }
    const postDecide = (id, decision) => postJson(`${BASE}/decide`, { id, decision });
    const postRestore = (id) => postJson(`${BASE}/restore`, { id });
    const postHardDelete = (id, purge = false) => postJson(`${BASE}/hard-delete`, purge
      ? { id, deleteFiles: true, confirm: true }
      : { id });
    const postRestoreDeleted = (id) => postJson(`${BASE}/restore-deleted`, { id });
    const postTag = (payload) => postJson(`${BASE}/tag`, payload);
    const postRule = (payload) => postJson(`${BASE}/rule`, payload);
    const postDropFailed = (id) => postJson(`${BASE}/drop-failed`, { id });
    const postRetry = (id) => postJson(`${BASE}/retry`, { id });
    const postRetryFailedAll = () => postJson(`${BASE}/retry-failed`, {});
    const postDeleteBackgroundTasks = (id) => postJson(`${BASE}/delete-background-tasks`, { id, confirm: true });
    const postEmptyTrash = (ids) => postJson(`${BASE}/empty-trash`, { confirm: true, ids });

    function fmtSize(bytes) {
      if (!bytes) return '0 B';
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
      return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    }
    function fmtDate(ms) {
      if (!ms) return '';
      try { return new Date(ms).toLocaleString('zh-CN', { hour12: false }); } catch { return ''; }
    }

    // ── 「引用开新对话」：把归档内容变成新会话的引用上下文 ──────────────
    // 原文还在时用 DSH 原生的 @session 引用（模型会收到该会话的跨会话快照）；
    // 原文已精简/丢失时退回成 Markdown 引用块，至少把摘要本身带过去。
    function hasDigestContent(it) {
      return !!(
        (it && it.summary) ||
        (it && Array.isArray(it.keyPoints) && it.keyPoints.length) ||
        (it && Array.isArray(it.decisions) && it.decisions.length) ||
        (it && Array.isArray(it.facts) && it.facts.length) ||
        (it && Array.isArray(it.deliverables) && it.deliverables.length) ||
        (it && Array.isArray(it.openThreads) && it.openThreads.length) ||
        (it && Array.isArray(it.obsolete) && it.obsolete.length)
      );
    }

    function escapeMentionLabel(label) {
      return String(label == null ? '' : label).replace(/\\/g, '\\\\').replace(/\]/g, '\\]');
    }

    function base64UrlOfJson(value) {
      const binary = JSON.stringify(value).replace(/[^\x00-\x7F]/g, (ch) => {
        // Session ids are ASCII; keep this branch only as a defensive fallback.
        return unescape(encodeURIComponent(ch));
      });
      return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    }

    function sessionMentionOf(it) {
      const label = escapeMentionLabel((it && (it.title || it.id)) || '归档会话');
      return `@[${label}](dsh-session:${base64UrlOfJson(String(it.id))})`;
    }

    function digestBlockquoteOf(it) {
      // 注意：DSH 的引用预览按纯文本显示，不会再解析 Markdown。这里不能写
      // `**加粗**`、`- 列表` 之类的标记，否则会在引用气泡里原样露出星号/短横线。
      const out = [];
      const put = (s) => {
        const text = s == null ? '' : String(s);
        for (const line of text.split(/\r?\n/)) out.push('> ' + line);
      };
      put(`归档会话：${(it && (it.title || it.id)) || '归档会话'}`);
      if (it && it.summary) {
        put('');
        put(`摘要：${it.summary}`);
      }
      const groups = [
        [T.keyPoints, it && it.keyPoints],
        [T.decisions, it && it.decisions],
        [T.facts, it && it.facts],
        [T.deliverables, it && it.deliverables],
        [T.openThreads, it && it.openThreads],
        [T.obsolete, it && it.obsolete],
      ];
      for (const [title, values] of groups) {
        const list = Array.isArray(values) ? values.filter((x) => x != null && String(x).trim() !== '') : [];
        if (!list.length) continue;
        put('');
        put(`${title}：`);
        for (const item of list) put(`· ${item}`);
      }
      if (it) {
        put('');
        put(`归档于 ${fmtDate(it.createdAt)} · ${it.userTurnCount || 0} ${T.userTurns}`);
      }
      return out.join('\n');
    }

    function buildQuotePrompt(it, userText) {
      // 原文还能被 Session Query 读到时，用原生 @session 引用，效果等同在
      // 正常输入框里 @ 一个会话；否则退回归档摘要引用块。
      if (it && it.fileExists === true) {
        return `${sessionMentionOf(it)}\n\n${userText}`;
      }
      return `${digestBlockquoteOf(it)}\n\n${userText}`;
    }

    function currentQuoteText(it) {
      return it && it.fileExists === true ? sessionMentionOf(it) : digestBlockquoteOf(it);
    }

    function quotePlainTextOf(it) {
      return digestBlockquoteOf(it).replace(/^> ?/gm, '');
    }

    // conversation.input.overlay 的 owner props 里带 InputActions；
    // 用 null 渲染的桥接组件把当前 session 的 insertQuote 能力接出来。
    const composerInputActions = new Map();
    function ComposerBridge({ sessionId, inputActions }) {
      React.useEffect(() => {
        if (!sessionId || !inputActions) return undefined;
        composerInputActions.set(sessionId, inputActions);
        return () => {
          if (composerInputActions.get(sessionId) === inputActions) composerInputActions.delete(sessionId);
        };
      }, [sessionId, inputActions]);
      return null;
    }

    /**
     * 把引用文本放进「当前已经打开的对话」的输入框，不发送。
     *
     * DSH 的主输入框在不同布局下可能是 textarea，也可能是 contenteditable；
     * 这里按可见性从下往上找，命中后按原生输入事件写入，让 React/编辑器同步。
     */
    function insertIntoCurrentComposer(text) {
      const visible = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 40 && r.height > 18 && s.visibility !== 'hidden' && s.display !== 'none';
      };
      const candidates = [
        ...document.querySelectorAll('textarea[data-dsh-composer], textarea[placeholder*="描述"], textarea[placeholder*="消息"], textarea[placeholder*="Message"]'),
        ...document.querySelectorAll('[contenteditable="true"][role="textbox"], [contenteditable="true"]'),
      ].filter(visible);
      const el = candidates[candidates.length - 1];
      if (!el) return false;
      try { el.focus({ preventScroll: false }); } catch { try { el.focus(); } catch { /* ignore */ } }

      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
        const proto = Object.getPrototypeOf(el);
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        const old = String(el.value || '');
        const start = Number.isInteger(el.selectionStart) ? el.selectionStart : old.length;
        const end = Number.isInteger(el.selectionEnd) ? el.selectionEnd : old.length;
        const prefix = old && start === old.length && !old.endsWith('\n') ? '\n' : '';
        const suffix = text.endsWith('\n') ? '' : '\n';
        const next = old.slice(0, start) + prefix + text + suffix + old.slice(end);
        if (setter) setter.call(el, next); else el.value = next;
        const caret = start + prefix.length + text.length + suffix.length;
        try { el.selectionStart = el.selectionEnd = caret; } catch { /* ignore */ }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }

      try {
        const sel = window.getSelection();
        if (sel && !sel.rangeCount) {
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          sel.addRange(range);
        }
        return document.execCommand('insertText', false, text);
      } catch {
        return false;
      }
    }

    /**
     * 卡片下方的小型「悬浮输入框」。
     * 状态完全独立：草稿、发送中、错误都只影响这一张卡。
     */
    function NewChatComposer({ item, ctx, sourceSessionId, onClose, onSent }) {
      const [text, setText] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [err, setErr] = React.useState(null);
      const boxRef = React.useRef(null);
      const areaRef = React.useRef(null);

      /**
       * 只把输入框“露出”到面板可视区即可，绝不滚到面板最底部。
       * 卡片后面可能还有别的归档；滚到底会跳过这些卡片，正是点击后界面猛跳的根因。
       */
      const reveal = () => {
        const box = boxRef.current;
        if (!box) return;
        const panel = box.closest('[data-archive-keeper-panel]');
        if (!panel) return;
        const b = box.getBoundingClientRect();
        const p = panel.getBoundingClientRect();
        const margin = 8;
        let delta = 0;
        if (b.bottom > p.bottom - margin) delta = b.bottom - p.bottom + margin;
        else if (b.top < p.top + margin) delta = b.top - p.top - margin;
        if (delta !== 0) panel.scrollTop += delta;
      };

      const fit = () => {
        const el = areaRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
        requestAnimationFrame(reveal);
      };

      React.useEffect(() => { fit(); }, [text]);
      React.useEffect(() => {
        const el = areaRef.current;
        if (!el) return undefined;
        const timer = setTimeout(() => {
          try { el.focus({ preventScroll: true }); } catch { try { el.focus(); } catch { /* ignore */ } }
          requestAnimationFrame(reveal);
        }, 40);
        return () => clearTimeout(timer);
      }, []);

      const send = async () => {
        const prompt = text.trim();
        if (!prompt || busy) return;
        setBusy(true);
        setErr(null);
        try {
          const sessions = ctx.get('sessions');
          const workspaces = ctx.get('workspaces');
          const uiWorkspace = ctx.get('uiWorkspace');
          if (!sessions || typeof sessions.create !== 'function') throw new Error('sessions 服务不可用');
          if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') throw new Error('uiWorkspace 服务不可用');

          const summary = sourceSessionId ? sessions.list.getSnapshot().byId[sourceSessionId] : undefined;
          const workspace = workspaces
            ? workspaces.list.getSnapshot().items.find((w) => Array.isArray(w.sessionIds) && w.sessionIds.includes(sourceSessionId))
            : undefined;

          const createOptions = {};
          if (workspace) createOptions.workspaceId = workspace.workspaceId;
          else if (summary && summary.cwd) createOptions.cwd = summary.cwd;
          const preset = summary && summary.projectionValues && summary.projectionValues.agentPreset;
          if (typeof preset === 'string' && preset !== '') createOptions.agentPreset = preset;

          const newSessionId = await sessions.create(createOptions);
          uiWorkspace.openSession(newSessionId);

          const reference = sessions.retain(newSessionId, { source: 'archiveKeeper' });
          try {
            await reference.ready;
            // 新会话默认会用首条用户消息自动生成标题；引用块前缀会污染标题，
            // 所以先显式命名（显式标题会钉住，不再被自动标题覆盖）。
            const archiveTitle = String((item && (item.title || item.id)) || '归档会话')
              .replace(/\s+/g, ' ').trim().slice(0, 60);
            try { await reference.binding.session.rename(`引用：${archiveTitle}`); } catch { /* 标题失败不影响发送 */ }
            const result = await reference.binding.session.prompt(
              [{ type: 'text', text: buildQuotePrompt(item, prompt) }],
              'queue',
            );
            if (!result || result.ok !== true) {
              const detail = result && result.error ? `${result.error.code}: ${result.error.message}` : '发送被拒绝';
              throw new Error(detail);
            }
          } finally {
            reference.release();
          }
          onSent && onSent();
        } catch (e) {
          setErr(String((e && e.message) || e));
        } finally {
          setBusy(false);
        }
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); onClose && onClose(); return; }
        const composing = !!(e.nativeEvent && e.nativeEvent.isComposing);
        if (e.key === 'Enter' && !e.shiftKey && !composing) {
          e.preventDefault();
          void send();
        }
      };

      return h('div', { ref: boxRef, className: 'ak-composer', style: CSS.composerFloat, 'data-archive-keeper-quote-composer': '1' },
        h('div', { style: CSS.composerTop },
          h('span', { style: CSS.composerQuoteChip, title: item.title || item.id },
            `${T.quoteLabel} · ${item.title || item.id}`),
          h('button', {
            type: 'button', style: CSS.composerClose, title: T.quoteClose,
            'aria-label': T.quoteClose, onClick: () => onClose && onClose(),
          }, '×'),
        ),
        h('div', { style: CSS.composerRow },
          h('textarea', {
            ref: areaRef,
            rows: 1,
            className: 'ak-input',
            style: CSS.composerArea,
            placeholder: T.quotePlaceholder,
            value: text,
            disabled: busy,
            'data-archive-keeper-quote-input': '1',
            onChange: (e) => setText(e.target.value),
            onKeyDown,
          }),
          h('button', {
            type: 'button',
            style: busy || !text.trim() ? CSS.composerSendOff : CSS.composerSend,
            disabled: busy || !text.trim(),
            'data-archive-keeper-quote-send': '1',
            title: busy ? T.quoteSending : T.quoteSend,
            onClick: () => { void send(); },
          }, busy ? T.quoteSending : T.quoteSend),
        ),
        err ? h('div', { style: CSS.composerErr }, `⚠ ${T.quoteFailed}：${err}`) : null,
      );
    }

    // ── 自定义标签与规则面板 ─────────────────────────────────────────────
    function CustomizePanel({ data, load, tab, setTab }) {
      const cust = (data && data.customization) || { available: false, tags: [], auto: [], rules: [], presets: { tags: [], categories: [] } };
      const [newTag, setNewTag] = React.useState('');
      const [err, setErr] = React.useState(null);
      const [busyKey, setBusyKey] = React.useState(null);

      // 新建规则的表单
      const [draft, setDraft] = React.useState({ keywords: '', categories: [], minTurns: '', maxTurns: '', tag: '', note: '' });

      const act = async (key, fn) => {
        setBusyKey(key);
        setErr(null);
        try {
          const r = await fn();
          if (r && r.ok === false) setErr(r.error || '操作失败');
          await load();
        } catch (e) {
          setErr(String(e?.message || e));
        } finally {
          setBusyKey(null);
        }
      };

      const addTag = (name, color, note) =>
        act('tag:' + name, () => postTag({ action: 'add', name, color, note }));

      const delTag = (name) => {
        if (!window.confirm(T.confirmDeleteTag)) return;
        return act('deltag:' + name, () => postTag({ action: 'remove', name }));
      };

      const saveRule = (kind) => {
        const kw = draft.keywords.split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
        const match = {};
        if (kw.length) match.keywords = kw;
        if (draft.categories.length) match.categories = draft.categories;
        if (draft.minTurns !== '' && !Number.isNaN(Number(draft.minTurns))) match.minTurns = Number(draft.minTurns);
        if (draft.maxTurns !== '' && !Number.isNaN(Number(draft.maxTurns))) match.maxTurns = Number(draft.maxTurns);
        if (!Object.keys(match).length) {
          setErr(T.ruleNeedsCondition);
          return;
        }
        return act('newrule', () =>
          postRule({ action: 'add', kind, rule: { match, tag: draft.tag || null, note: draft.note } }),
        ).then(() => setDraft({ keywords: '', categories: [], minTurns: '', maxTurns: '', tag: '', note: '' }));
      };

      const tagColor = (name) => (cust.tags.find((t) => t.name === name) || {}).color || '#6b7280';

      const describe = (m) => {
        const x = m || {};
        const p = [];
        if (Array.isArray(x.keywords) && x.keywords.length) p.push(`关键词：${x.keywords.join(' / ')}`);
        if (Array.isArray(x.categories) && x.categories.length) p.push(`分类：${x.categories.map((c) => CATEGORY_LABEL[c] || c).join(' / ')}`);
        if (typeof x.minTurns === 'number') p.push(`≥ ${x.minTurns} 轮`);
        if (typeof x.maxTurns === 'number') p.push(`≤ ${x.maxTurns} 轮`);
        return p.length ? p.join('，') : '（无条件）';
      };

      if (!cust.available) {
        return h('div', { style: CSS.gearPanel }, h('div', { style: CSS.muted }, '自定义规则模块（tags.cjs）未加载，暂时不可用。'));
      }

      // ── 标签页 ──
      const tagsTab = h('div', null,
        cust.hasCustom
          ? null
          : h('div', { style: { ...CSS.muted, fontSize: 12, marginBottom: 8 } }, T.gearNoCustom),
        h('div', { style: CSS.label }, T.tagPool),
        !cust.tags.length
          ? h('div', { style: { ...CSS.muted, fontSize: 12, marginBottom: 8 } }, T.tagEmpty)
          : h('div', { style: CSS.chipWrap },
              ...cust.tags.map((t) =>
                h('span', { key: t.name, style: CSS.chip, title: t.note || '' },
                  h('span', { style: { ...CSS.dot, background: t.color } }),
                  t.name,
                  h('span', { style: { ...CSS.muted, cursor: 'pointer', marginLeft: 2 }, onClick: () => delTag(t.name) }, '×'),
                ),
              ),
            ),
        h('div', { style: CSS.label }, T.tagPresets),
        h('div', { style: CSS.chipWrap },
          ...cust.presets.tags
            .filter((p) => !cust.tags.some((t) => t.name === p.name))
            .map((p) =>
              h('span', {
                key: p.name,
                style: { ...CSS.chip, opacity: busyKey === 'tag:' + p.name ? 0.5 : 1 },
                title: p.note,
                onClick: () => addTag(p.name, p.color, p.note),
              }, h('span', { style: { ...CSS.dot, background: p.color } }), p.name, ' ＋'),
            ),
          cust.presets.tags.every((p) => cust.tags.some((t) => t.name === p.name))
            ? h('span', { style: { ...CSS.muted, fontSize: 11 } }, '预设标签都加完了。')
            : null,
        ),
        h('div', { style: { ...CSS.row, marginTop: 10 } },
          h('input', {
            style: { ...CSS.input, flex: '1 1 160px', width: 'auto' },
            placeholder: T.tagNamePh,
            value: newTag,
            onChange: (e) => setNewTag(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter' && newTag.trim()) { addTag(newTag.trim()); setNewTag(''); } },
          }),
          h('button', {
            style: CSS.primaryBtn,
            disabled: !newTag.trim(),
            onClick: () => { addTag(newTag.trim()); setNewTag(''); },
          }, T.tagAdd),
        ),
        h('div', { style: { ...CSS.muted, fontSize: 11, marginTop: 6 } },
          '加好标签后，到「收纳规则」里用它，或直接点某个对话里的「标签」按钮手工打。'),
      );

      // ── 规则表单（收纳规则 / 自动打标签共用）──
      const ruleForm = (kind) =>
        h('div', { style: { ...CSS.ruleCard, marginTop: 8, background: 'rgba(128,128,128,0.05)' } },
          h('div', { style: { fontWeight: 600, marginBottom: 6 } }, kind === 'rules' ? T.ruleNew : T.tabAuto),
          h('div', { style: CSS.field },
            h('span', { style: CSS.label }, T.ruleKeywords),
            h('input', {
              style: CSS.input,
              placeholder: T.ruleKeywordsPh,
              value: draft.keywords,
              onChange: (e) => setDraft({ ...draft, keywords: e.target.value }),
            }),
          ),
          h('div', { style: CSS.field },
            h('span', { style: CSS.label }, T.ruleCategories),
            h('div', { style: CSS.catRow },
              ...cust.presets.categories.map((c) => {
                const on = draft.categories.includes(c);
                return h('span', {
                  key: c,
                  style: on ? CSS.chipOn : CSS.chip,
                  onClick: () =>
                    setDraft({ ...draft, categories: on ? draft.categories.filter((x) => x !== c) : [...draft.categories, c] }),
                }, CATEGORY_LABEL[c] || c);
              }),
            ),
          ),
          h('div', { style: CSS.row },
            h('div', { style: { ...CSS.field, flex: '1 1 100px' } },
              h('span', { style: CSS.label }, T.ruleMinTurns),
              h('input', { style: CSS.input, type: 'number', value: draft.minTurns, onChange: (e) => setDraft({ ...draft, minTurns: e.target.value }) }),
            ),
            h('div', { style: { ...CSS.field, flex: '1 1 100px' } },
              h('span', { style: CSS.label }, T.ruleMaxTurns),
              h('input', { style: CSS.input, type: 'number', value: draft.maxTurns, onChange: (e) => setDraft({ ...draft, maxTurns: e.target.value }) }),
            ),
            h('div', { style: { ...CSS.field, flex: '1 1 140px' } },
              h('span', { style: CSS.label }, T.ruleTag),
              h('select', {
                style: CSS.input,
                value: draft.tag,
                onChange: (e) => setDraft({ ...draft, tag: e.target.value }),
              },
                h('option', { value: '' }, T.ruleNoTag),
                ...cust.tags.map((t) => h('option', { key: t.name, value: t.name }, t.name)),
              ),
            ),
          ),
          h('div', { style: CSS.field },
            h('span', { style: CSS.label }, T.ruleNote),
            h('input', { style: CSS.input, placeholder: T.ruleNotePh, value: draft.note, onChange: (e) => setDraft({ ...draft, note: e.target.value }) }),
          ),
          h('button', { style: CSS.primaryBtn, disabled: busyKey === 'newrule', onClick: () => saveRule(kind) }, T.ruleSave),
        );

      const ruleList = (kind) => {
        const list = cust[kind] || [];
        return h('div', null,
          cust.hasCustom
            ? null
            : h('div', { style: { ...CSS.muted, fontSize: 12, marginBottom: 8 } }, T.gearNoCustom),
          kind === 'auto' ? h('div', { style: { ...CSS.muted, fontSize: 12, marginBottom: 8 } }, T.autoHint) : null,
          kind === 'rules'
            ? h('div', { style: { fontSize: 12, marginBottom: 8, opacity: 0.85 } },
                h('b', null, T.ruleFirstPriority), '：命中后自动打上你设置的标签。')
            : null,
          !list.length ? h('div', { style: { ...CSS.muted, fontSize: 12, marginBottom: 8 } }, T.ruleEmpty) : null,
          ...list.map((r) =>
            h('div', { key: r.id, style: r.enabled === false ? CSS.ruleOff : CSS.ruleCard },
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                h('span', { style: { fontWeight: 600, fontSize: 12 } }, describe(r.match)),
                r.tag
                  ? h('span', { style: { ...CSS.chip, cursor: 'default' } },
                      h('span', { style: { ...CSS.dot, background: tagColor(r.tag) } }), `打标签：${r.tag}`)
                  : null,
                h('span', { style: { flex: '1 1 auto' } }),
                h('span', { style: { ...CSS.muted, fontSize: 11 } }, r.enabled === false ? T.ruleDisabled : T.ruleEnabled),
                h('button', {
                  style: CSS.btn,
                  onClick: () => act('tog:' + r.id, () => postRule({ action: 'update', id: r.id, patch: { enabled: r.enabled === false } })),
                }, r.enabled === false ? T.ruleEnable : T.ruleDisable),
                h('button', { style: CSS.danger, onClick: () => act('rm:' + r.id, () => postRule({ action: 'remove', id: r.id })) }, T.ruleDelete),
              ),
              r.note ? h('div', { style: { ...CSS.muted, fontSize: 11, marginTop: 4 } }, r.note) : null,
            ),
          ),
          ruleForm(kind),
        );
      };

      return h('div', { style: CSS.gearPanel },
        h('div', { style: { fontWeight: 600, marginBottom: 4 } }, '⚙ ' + T.gearTitle),
        h('div', { style: CSS.gearLead }, T.gearLead),
        h('div', { style: CSS.tabRow },
          h('button', { style: tab === 'tags' ? CSS.activeBtn : CSS.btn, onClick: () => setTab('tags') }, `${T.tabTags}（${cust.tags.length}）`),
          h('button', { style: tab === 'rules' ? CSS.activeBtn : CSS.btn, onClick: () => setTab('rules') }, `${T.tabRules}（${cust.rules.length}）`),
          h('button', { style: tab === 'auto' ? CSS.activeBtn : CSS.btn, onClick: () => setTab('auto') }, `${T.tabAuto}（${cust.auto.length}）`),
        ),
        err ? h('div', { style: { fontSize: 12, marginBottom: 8, color: 'rgb(220,120,120)' } }, '⚠ ' + err) : null,
        tab === 'tags' ? tagsTab : tab === 'rules' ? ruleList('rules') : ruleList('auto'),
      );
    }

    // ── 时间段 + 标签 两级分组 ──────────────────────────────────────────
    // 时段只有三个：上午 / 下午 / 晚上（按需求，只加这三个）。
    // 边界：< 12:00 上午；12:00–17:59 下午；>= 18:00 晚上。
    const pad2 = (n) => String(n).padStart(2, '0');

    function periodOf(d) {
      const hh = d.getHours();
      if (hh < 12) return { key: 'am', label: T.periodMorning, order: 0 };
      if (hh < 18) return { key: 'pm', label: T.periodAfternoon, order: 1 };
      return { key: 'ev', label: T.periodEvening, order: 2 };
    }

    function dayKeyOf(d) {
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    }

    // 一天的时段：固定 上午→下午→晚上（当天的自然顺序，不随时间倒序）
    const PERIODS = [
      { key: 'am', label: T.periodMorning, order: 0 },
      { key: 'pm', label: T.periodAfternoon, order: 1 },
      { key: 'ev', label: T.periodEvening, order: 2 },
    ];

    /**
     * 把会话列表分组为四级：年份 → 日期 → 时段 → 标签。
     * 返回 [{ year, yearTotal, days: [{ dayKey, dateLabel, stamp, total,
     *          periods: [{ key, label, total, labels: [{ name, color, items }] }] }] }]
     *
     * 排序：整列「从远到近、从下到上」⇒ 越靠上越新。
     *   - 年份：倒序（新的年在上面）。
     *   - 日期：倒序（新的天在上面）。
     *   - 时段：上午 → 下午 → 晚上（当天自然顺序）。
     *   - 组内对话：从远到近（旧的在上、新的在下）。
     */
    function groupByTimeAndLabel(items, allTags) {
      const byYear = new Map();
      for (const it of items) {
        const raw = it.createdAt || it.decidedAt || it.generatedAt;
        const d = raw ? new Date(raw) : null;
        const ok = d && !Number.isNaN(d.getTime());
        const year = ok ? d.getFullYear() : 0;
        const dayKey = ok ? dayKeyOf(d) : 'unknown';
        const per = ok ? periodOf(d) : { key: 'am', label: T.periodMorning, order: 0 };
        if (!byYear.has(year)) byYear.set(year, { year, stamp: ok ? new Date(year, 0, 1).getTime() : 0, days: new Map() });
        const y = byYear.get(year);
        if (!y.days.has(dayKey)) y.days.set(dayKey, { dayKey, stamp: ok ? d.getTime() : 0, periods: new Map() });
        const day = y.days.get(dayKey);
        if (!day.periods.has(per.key)) day.periods.set(per.key, { key: per.key, label: per.label, order: per.order, items: [] });
        day.periods.get(per.key).items.push({ it, t: ok ? d.getTime() : 0 });
      }

      const out = [];
      for (const y of [...byYear.values()].sort((a, b) => b.year - a.year)) { // 新的年在上
        const days = [];
        for (const day of [...y.days.values()].sort((a, b) => b.stamp - a.stamp)) { // 新的天在上
          const sample = new Date(day.stamp || 0);
          const dateLabel = day.dayKey === 'unknown'
            ? '时间未知'
            : `${sample.getMonth() + 1} 月 ${sample.getDate()} 日`;
          const periods = [];
          for (const p of PERIODS) {
            const got = day.periods.get(p.key);
            if (!got) continue;
            const list = got.items.slice().sort((a, b) => a.t - b.t).map((x) => x.it); // 组内：远 → 近
            periods.push({ key: p.key, label: p.label, order: p.order, total: list.length, labels: groupByLabel(list, allTags) });
          }
          days.push({ dayKey: day.dayKey, dateLabel, stamp: day.stamp, total: periods.reduce((n, p) => n + p.total, 0), periods });
        }
        out.push({
          year: y.year,
          yearLabel: y.year === 0 ? '时间未知' : `${y.year} 年`,
          yearTotal: days.reduce((n, d) => n + d.total, 0),
          days,
        });
      }
      return out;
    }

    /** 时段内按标签再分：每个标签一组，没标签的归到「未分类」放最后。 */
    function groupByLabel(list, allTags) {
      const known = (allTags || []).map((t) => t.name);
      const colorOf = (n) => ((allTags || []).find((t) => t.name === n) || {}).color || '#6b7280';
      const map = new Map();
      for (const it of list) {
        const ls = (it.labels || []).filter(Boolean);
        if (ls.length) {
          // 一个会话有多个标签就进多组（每个标签下一份），便于按标签找
          for (const n of ls) {
            if (!map.has(n)) map.set(n, []);
            map.get(n).push(it);
          }
        } else {
          if (!map.has(null)) map.set(null, []);
          map.get(null).push(it);
        }
      }
      // 排序：有标签的按标签名（先按 knownTag 顺序，其次字母）；「未分类」永远最后。
      const named = [...map.keys()].filter((k) => k !== null);
      named.sort((a, b) => {
        const ia = known.indexOf(a); const ib = known.indexOf(b);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        return String(a).localeCompare(String(b), 'zh');
      });
      const out = named.map((n) => ({ name: n, color: colorOf(n), items: map.get(n) }));
      if (map.has(null)) out.push({ name: null, color: null, items: map.get(null) });
      return out;
    }

    // ── 主视图 ──────────────────────────────────────────────────────────
    function ArchiveKeeperView({ ctx, sessionId, uiStyle, setUiStyle }) {
      CSS = uiStyle === 'dark' ? CSS_MIST : CSS_DSHGO;
      const [state, setState] = React.useState({ phase: 'loading', data: null, error: null });
      const [filter, setFilter] = React.useState('all');
      const [composerFor, setComposerFor] = React.useState(null);
      const [bgOpen, setBgOpen] = React.useState(null);
      const [pendingSlim, setPendingSlim] = React.useState(null);
      const [purgePick, setPurgePick] = React.useState({});
      const [deleteDialog, setDeleteDialog] = React.useState(null);
      const [selectedIds, setSelectedIds] = React.useState({});
      const [storageOpen, setStorageOpen] = React.useState(false);
      const [batchNotice, setBatchNotice] = React.useState(null);
      const [busy, setBusy] = React.useState(null);
      const [notice, setNotice] = React.useState(null);
      const [expanded, setExpanded] = React.useState({}); // 默认全折叠
      const [trashConfirm, setTrashConfirm] = React.useState(false);
      const [gearOpen, setGearOpen] = React.useState(false);
      const [keptOpen, setKeptOpen] = React.useState(false); // 「已保留」的子项是否展开
      const [gearTab, setGearTab] = React.useState('tags');
      const [memoryOpen, setMemoryOpen] = React.useState(false);
      const [memoryData, setMemoryData] = React.useState(null);
      const [memoryBusy, setMemoryBusy] = React.useState(false);
      const [memoryNotice, setMemoryNotice] = React.useState(null);
      const keptMenuRef = React.useRef(null);

      React.useEffect(() => {
        if (!keptOpen || typeof document === 'undefined') return undefined;
        const closeOutside = (event) => {
          const root = keptMenuRef.current;
          if (root && !root.contains(event.target)) setKeptOpen(false);
        };
        const closeOnEscape = (event) => {
          if (event.key === 'Escape') setKeptOpen(false);
        };
        document.addEventListener('pointerdown', closeOutside, true);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
          document.removeEventListener('pointerdown', closeOutside, true);
          document.removeEventListener('keydown', closeOnEscape);
        };
      }, [keptOpen]);

      const load = React.useCallback(async () => {
        try {
          const data = await fetchList();
          setState({ phase: 'ready', data, error: null });
          return data;
        } catch (err) {
          setState({ phase: 'error', data: null, error: String(err?.message || err) });
          return null;
        }
      }, []);

      // 轮询：空闲时 15s 一次（省资源）；**提炼进行中时 1.5s 一次**，
      // 这样点完「重新提炼」能很快看到 running 变 false、数字刷新，
      // 不会出现「点了没反应、以为卡住」的观感。
      const runningNow = !!(state.data && state.data.running);
      React.useEffect(() => {
        load();
        const period = runningNow ? 1500 : 15000;
        const t = setInterval(load, period);
        return () => clearInterval(t);
      }, [load, runningNow]);

      const data = state.data;
      const all = (data && data.items) || [];
      const trash = (data && data.trash) || { count: 0, bytes: 0, items: [] };
      const selectedList = all.filter((it) => selectedIds[it.id]);
      const selectedCount = selectedList.length;

      const items = all.filter((it) => {
        // ── 「提炼失败」是完全独立的一个分组 ──────────────────────────────
        // 用户要求（2026-10-03）：提炼失败的会话只在「提炼失败」里出现，
        // 「全部」以及其它任何分组里都**不出现**。
        // 重新提炼成功后它会生成摘要、failed 标记消失，那时才自动纳入「全部」，
        // 并按正常分类归档；在此之前一律只待在「提炼失败」里。
        if (filter === 'failed') return it.failed === true;
        if (it.failed === true) return false; // 其它任何分组（含 all）都不含它
        // 「已删除」独立成组，其它分组都不含它。
        if (filter === 'deleted') return it.decision === 'deleted';
        if (it.decision === 'deleted') return filter === 'all';
        if (filter === 'todo') return !it.decidedAt;
        // 「已保留」是个分组，下面只含两类；待决定的不会进这两类。
        if (filter === 'kept') {
          return !!it.decidedAt && (it.decision === 'keepBoth' || it.decision === 'keepSummary');
        }
        if (filter === 'original') return !!it.decidedAt && it.decision === 'keepBoth';
        if (filter === 'slim') return !!it.decidedAt && it.decision === 'keepSummary';
        return true;
      });

      // ── 时间段 + 标签 两级分组 ──
      // 时间：先按天分（远 → 近），天内再分上午/下午/晚上。
      // 排序：越新的越靠上（组与组之间倒序），组内对话按时间从远到近（越旧越靠上）。
      const groups = groupByTimeAndLabel(items);

      const toggle = (id) => {
        setExpanded((s) => ({ ...s, [id]: !s[id] }));
        setComposerFor((cur) => (cur === id ? null : cur));
        setBgOpen((cur) => (cur === id ? null : cur));
      };
      const allExpanded = items.length > 0 && items.every((it) => expanded[it.id]);
      const toggleAll = () =>
        setExpanded((s) => {
          const next = { ...s };
          for (const it of items) next[it.id] = !allExpanded;
          return next;
        });

      // 操作完成后自动折叠这张卡：把 id 记进 collapsedRef，
      // 等 list 刷新回来（卡片状态变了）再统一收起，避免刷新期间又弹开。
      const collapsedRef = React.useRef(null);
      React.useEffect(() => {
        const id = collapsedRef.current;
        if (!id) return;
        collapsedRef.current = null;
        setExpanded((s) => (s[id] ? { ...s, [id]: false } : s));
      });

      const run = async (fn, id, okMsg) => {
        setBusy(id);
        setNotice(null);
        try {
          await fn();
          if (okMsg) setNotice(okMsg);
          // 只有针对具体会话的操作才自动折叠；回收站 / 重新提炼等不折叠。
          if (id && id !== '__trash__' && id !== '__run__') collapsedRef.current = id;
          await load();
        } catch (err) {
          setNotice(`${T.errDecide}: ${err?.message || err}`);
        } finally {
          setBusy(null);
          setPendingSlim(null);
        }
      };

      const loadMemory = React.useCallback(async () => {
        try {
          const q = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
          const r = await fetch(`${BASE}/memory${q}`, { headers: { accept: 'application/json' } });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          setMemoryData(await r.json());
        } catch (err) {
          setMemoryNotice(`${T.memoryUnavailable}: ${err?.message || err}`);
        }
      }, [sessionId]);

      React.useEffect(() => {
        if (memoryOpen) loadMemory();
      }, [memoryOpen, loadMemory]);

      const memoryAction = async (body, okMsg) => {
        setMemoryBusy(true);
        setMemoryNotice(null);
        try {
          const j = await postJson(`${BASE}/memory`, { ...body, sessionId });
          setMemoryData(j);
          if (okMsg) setMemoryNotice(okMsg);
          if (body.action === 'rebuild') setTimeout(loadMemory, 900);
        } catch (err) {
          setMemoryNotice(String(err?.message || err));
        } finally {
          setMemoryBusy(false);
        }
      };

      const openMemoryGraph = () => {
        const layout = ctx.get && ctx.get('layout');
        if (layout && typeof layout.selectPanel === 'function') layout.selectPanel('archive-memory');
      };

      // 「重新提炼」的动作已整体移除（2026-10-04）：提炼全自动，没有手工入口，
      // 也就不需要 doRerun / postRun。保留 postRetry 仅供宿主自动补跑使用。

      const decide = (id, decision) => run(() => postDecide(id, decision), id, decision === 'keepSummary' ? null : null);
      const restore = (id) => run(() => postRestore(id), id, T.restored);
      const hardDelete = (id, forcePermanent = false) => {
        const permanent = forcePermanent || !!purgePick[id];
        const item = all.find((entry) => entry.id === id) || {};
        setDeleteDialog({
          id,
          permanent,
          title: item.title || id,
          backgroundTaskCount: Number(item.backgroundTaskCount) || 0,
        });
      };
      const confirmDelete = () => {
        if (!deleteDialog) return undefined;
        const { id, permanent } = deleteDialog;
        setDeleteDialog(null);
        return run(
          () => postHardDelete(id, permanent),
          id,
          permanent ? T.stPermanentlyDeleted : T.stDeleted + ' —— 原文与摘要已移入回收站，可从「回收站」恢复',
        );
      };
      const toggleSelect = (id, on) => setSelectedIds((cur) => {
        const next = { ...cur };
        if (on) next[id] = true;
        else delete next[id];
        return next;
      });
      const batchExec = async (ids, action, label) => {
        if (!ids.length) return;
        setBusy('__batch__');
        setNotice(null);
        setBatchNotice(null);
        const done = [];
        let failed = 0;
        for (const id of ids) {
          try {
            if (action === 'trash') await postHardDelete(id, false);
            else if (action === 'keepBoth') await postDecide(id, 'keepBoth');
            else if (action === 'restore') await postRestoreDeleted(id);
            done.push(id);
          } catch {
            failed += 1;
          }
        }
        await load();
        setSelectedIds({});
        setBusy(null);
        if (done.length) {
          setBatchNotice({
            text: failed ? T.batchPartial(done.length, failed) : T.batchDone(done.length, label),
            undoIds: action === 'trash' ? done : [],
          });
        } else {
          setNotice(T.batchPartial(0, failed));
        }
      };
      const batchTrash = () => batchExec(
        selectedList.filter((it) => it.failed !== true && it.decision !== 'deleted').map((it) => it.id),
        'trash',
        T.batchTrash,
      );
      const batchKeepBoth = () => batchExec(
        selectedList.filter((it) => it.failed !== true && it.decision !== 'deleted' && it.decision !== 'keepBoth').map((it) => it.id),
        'keepBoth',
        T.batchKeep,
      );
      const batchRestore = () => batchExec(
        selectedList.filter((it) => it.decision === 'deleted' && it.canRestoreDeleted).map((it) => it.id),
        'restore',
        T.batchRestore,
      );
      const undoBatch = async () => {
        const ids = (batchNotice && batchNotice.undoIds) || [];
        if (!ids.length) return;
        await batchExec(ids, 'restore', T.batchRestore);
        setBatchNotice(null);
      };
      const storageInfo = (() => {
        const live = all.filter((it) => it.failed !== true);
        const fileBytes = live.reduce((sum, it) => sum + (it.fileExists ? (it.fileSize || 0) : 0), 0);
        const trashBytes = trash.bytes || 0;
        const deleted = live.filter((it) => it.decision === 'deleted').length;
        const lost = live.filter((it) => it.lost).length;
        const largest = live
          .filter((it) => it.fileExists && it.fileSize)
          .slice()
          .sort((a, b) => (b.fileSize || 0) - (a.fileSize || 0))
          .slice(0, 5);
        return { fileBytes, trashBytes, deleted, lost, largest };
      })();
      const exportBackup = (format) => {
        const targets = selectedCount
          ? selectedList.filter((it) => it.failed !== true && it.decision !== 'deleted')
          : all.filter((it) => it.failed !== true && it.decision !== 'deleted');
        if (!targets.length) {
          setNotice(T.exportEmpty);
          return;
        }
        const records = targets.map((it) => ({
          id: it.id,
          title: it.title,
          summary: it.summary || '',
          keyPoints: it.keyPoints || [],
          decisions: it.decisions || [],
          facts: it.facts || [],
          deliverables: it.deliverables || [],
          openThreads: it.openThreads || [],
          createdAt: it.createdAt || null,
          userTurnCount: it.userTurnCount || 0,
        }));
        const stamp = new Date().toISOString().slice(0, 10);
        let content;
        let type;
        let ext;
        if (format === 'json') {
          content = JSON.stringify({ exportedAt: new Date().toISOString(), count: records.length, items: records }, null, 2);
          type = 'application/json;charset=utf-8';
          ext = 'json';
        } else {
          content = [
            `# 归档守护摘要备份 (${stamp})`,
            '',
            ...records.flatMap((it) => [
              `## ${it.title || it.id}`,
              '',
              `- 来源：session:${it.id}`,
              `- 创建：${fmtDate(it.createdAt)} · ${it.userTurnCount} 轮`,
              '',
              it.summary || '',
              '',
              ...(it.keyPoints || []).map((x) => `- 要点：${x}`),
              ...(it.decisions || []).map((x) => `- 决定：${x}`),
              ...(it.facts || []).map((x) => `- 事实：${x}`),
              ...(it.deliverables || []).map((x) => `- 交付：${x}`),
              ...(it.openThreads || []).map((x) => `- 待办：${x}`),
              '',
            ]),
          ].join('\n');
          type = 'text/markdown;charset=utf-8';
          ext = 'md';
        }
        try {
          const blob = new Blob([content], { type });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `archive-keeper-summaries-${stamp}.${ext}`;
          document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          setNotice(T.exportDone(records.length));
        } catch (err) {
          setNotice(String(err?.message || err));
        }
      };
      const restoreDeleted = (id) => run(() => postRestoreDeleted(id), id, T.restored);

      const quoteCurrent = (it) => {
        let ok = false;
        const inputActions = composerInputActions.get(sessionId);
        if (inputActions && typeof inputActions.insertQuote === 'function') {
          try {
            ok = inputActions.insertQuote(quotePlainTextOf(it));
          } catch { ok = false; }
        }
        if (!ok) ok = insertIntoCurrentComposer(currentQuoteText(it));
        setNotice(ok ? T.quoteCurrentDone : T.quoteCurrentFailed);
        if (ok) setComposerFor(null);
      };

      // 「（N）」里的后台任务：只提供永久删除，不做归档/恢复等其他动作。
      const deleteBackgroundTasks = (it) => {
        const n = it.backgroundTaskCount || 0;
        if (n <= 0) return undefined;
        if (!window.confirm(T.bgConfirm(n))) return undefined;
        return run(
          () => postDeleteBackgroundTasks(it.id),
          it.id,
          T.bgDeleted(n),
        ).then(() => setBgOpen(null));
      };

      // ── 提炼失败的唯一操作：删除 ──
      // 「重新提炼」按钮已移除（用户要求 2026-10-04）：
      //   · 提炼本来就是全自动的（归档后由宿主自动触发，见 index.js 的自动触发），
      //     失败也由宿主自动补跑，不需要用户手动点；
      //   · 原先的实现是「点一下 → 在客户端 for 循环轮询最多 2 分钟」，
      //     期间叠加宿主 1.5s 轮询，把界面卡死，用户要再点一次才恢复
      //     （这正是用户报的「点击重新提炼后又无法对话，再点一次又能行」）。
      // 现在失败会话只是告诉你「它失败了」，删除也只需一次确认。
      const dropFailed = (id) => {
        if (!window.confirm(T.confirmDropFailed)) return undefined;
        return run(() => postDropFailed(id), id, T.droppedOk);
      };

      const retry = (id) => run(() => postRetry(id), null, T.retryStarted);
      const retryAll = () => run(() => postRetryFailedAll(), '__run__', T.retryAllStarted);

      const emptyTrash = () => run(() => postEmptyTrash(null), '__trash__', T.trashed).then(() => setTrashConfirm(false));

      // ── 头部计数：全部走「实时」口径 ────────────────────────────────────
      // 归档总数 / 已提炼 / 待提炼 都来自当前实际存在的归档会话，
      // 取消归档、彻底删除、新增归档后立刻同步；不再显示只增不减的历史累计。
      const cnt = {
        archived: data ? data.archivedTotal : 0,
        processed: data ? data.processedTotal : 0,
        pending: data ? (data.pendingTotal != null ? data.pendingTotal : Math.max(0, (data.archivedTotal || 0) - (data.processedTotal || 0))) : 0,
        // 无法提炼：keeper 现在会自动把「原文已删」的归档记录清掉，正常情况下恒为 0。
        // 仍保留兜底显示：万一自动清理没跑成（例如写入被拒），如实显示，
        // 而不是让「归档 19 / 已提炼 13 / 待提炼 0」看起来对不上账（2026-10-03）。
        unprocessable: data ? (data.unprocessableTotal || 0) : 0,
        // 提炼失败：原文还在、还能重试。宿主给了 failedTotal 就用，
        // 没给（旧宿主）就从 items 里数，保证这个入口不会因为宿主版本旧就消失。
        failed: data
          ? (data.failedTotal != null
              ? data.failedTotal
              : all.filter((it) => it.failed === true).length)
          : 0,
      };
      // 分组按钮上显示的失败数（用 items 实时数，和列表内容永远一致）
      const failedCount = all.filter((it) => it.failed === true).length;

      const styleSwitch = h('div', { style: CSS.styleSwitch, title: T.uiStyleTitle },
        h('button', { style: uiStyle === 'dshgo' ? CSS.styleOptOn : CSS.styleOpt, onClick: () => setUiStyle && setUiStyle('dshgo') }, T.uiDshgo),
        h('button', { style: uiStyle === 'dark' ? CSS.styleOptOn : CSS.styleOpt, onClick: () => setUiStyle && setUiStyle('dark') }, T.uiDark),
      );

      const header = h(
        'div',
        { style: CSS.bar },
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0, flex: '1 1 auto' } },
          h('span', { style: { display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 } },
            h('span', { style: { fontSize: 13, fontWeight: 600, letterSpacing: '0.01em' } }, T.view),
            h('button', {
              style: memoryOpen ? CSS.memoryPillOn : CSS.memoryPill,
              onClick: () => setMemoryOpen((v) => !v),
              title: T.memoryTitle,
            }, T.memory),
            h('button', {
              style: CSS.memoryPill,
              onClick: openMemoryGraph,
              title: T.memoryGraphTitle,
            }, T.memoryGraph),
            h('button', {
              style: storageOpen ? CSS.memoryPillOn : CSS.memoryPill,
              onClick: () => setStorageOpen((v) => !v),
              title: T.storageTitle,
            }, T.storage),
          ),
          data
            ? h('span', { style: { fontSize: 10.5, color: UI.tertiary, lineHeight: 1.35 } },
                `已提炼 ${cnt.processed} / ${cnt.archived}` +
                (cnt.pending > 0 ? ` · 待提炼 ${cnt.pending}` : '') +
                (cnt.failed > 0 ? ` · 失败 ${cnt.failed}` : '') +
                (cnt.unprocessable > 0 ? ` · 无法提炼 ${cnt.unprocessable}` : ''),
              )
            : null,
        ),
        runningNow ? h('span', { style: CSS.runningTag, title: T.runningHint }, '提炼中…') : null,
        h('span', { style: { flex: '0 0 auto', display: 'flex', gap: 4, alignItems: 'center' } },
          styleSwitch,
          h('button', { style: CSS.gearBtn, onClick: toggleAll, title: allExpanded ? T.collapseAll : T.expandAll }, allExpanded ? '⊟' : '⊞'),
          h('button', { style: CSS.gearBtn, onClick: load, title: T.refresh }, '↻'),
          h('button', {
            style: gearOpen ? CSS.gearBtnOn : CSS.gearBtn,
            onClick: () => setGearOpen((v) => !v),
            title: T.gear,
          }, '⚙' + (data?.customization?.hasCustom ? '•' : '')),
        ),
      );

      const memoryPanel = memoryOpen
        ? h('div', { style: CSS.memoryPanel },
            h('div', { style: CSS.memoryHead },
              h('b', { style: { fontSize: 12 } }, T.memoryTitle),
              h('span', { style: CSS.memoryStat },
                memoryData
                  ? `已索引 ${memoryData.indexed || 0} · 归档 ${memoryData.archived || 0} · 未归档 ${memoryData.unarchived || 0}`
                  : '加载中…'),
              h('span', { style: { flex: '1 1 auto' } }),
              h('button', {
                style: CSS.memoryAction,
                disabled: memoryBusy || !memoryData,
                onClick: () => memoryAction({ action: 'toggle', enabled: !memoryData?.enabled }, T.memoryToggleOk),
              }, memoryData?.enabled === false ? T.memoryResume : T.memoryPause),
              h('button', {
                style: CSS.memoryAction,
                disabled: memoryBusy,
                onClick: () => memoryAction({ action: 'rebuild' }, T.memoryRebuildOk),
              }, memoryBusy ? T.memoryBuilding : T.memoryRebuild),
              h('button', {
                style: CSS.memoryAction,
                disabled: memoryBusy,
                onClick: () => {
                  if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(T.memoryClearConfirm)) return;
                  memoryAction({ action: 'clear' }, T.memoryClearOk);
                },
              }, T.memoryClear),
            ),
            h('div', { style: { ...CSS.memoryMono, marginBottom: 6 } }, T.memoryIntro),
            memoryData && memoryData.builtAt
              ? h('div', { style: CSS.memoryMono }, `上次构建 ${memoryData.builtAt}${memoryData.buildMs ? ` · ${memoryData.buildMs}ms` : ''}`)
              : null,
            memoryData?.types?.length
              ? h('div', { style: CSS.memoryMono },
                  `类型分布：${memoryData.types.slice(0, 8).map((t) => `${t.label} ${t.count}`).join(' · ')}`)
              : null,
            memoryData && memoryData.scope
              ? h('div', { style: CSS.memoryRow },
                  h('span', { style: { fontSize: 11, fontWeight: 600 } }, T.memoryLocked),
                  h('span', { style: CSS.memoryStat },
                    `${memoryData.scope.typeLabel || memoryData.scope.type || '综合'} · ${(memoryData.scope.core || []).slice(0, 6).join(' / ') || '无核心词'}`),
                  h('button', {
                    style: CSS.memoryAction,
                    disabled: memoryBusy,
                    onClick: () => memoryAction({ action: 'reset-scope' }, T.memoryResetOk),
                  }, T.memoryReset),
                )
              : h('div', { style: CSS.memoryStat }, T.memoryNoScope),
            h('div', { style: { ...CSS.memoryRow, marginTop: 8 } },
              h('span', { style: { fontSize: 11, fontWeight: 600 } }, T.memoryLast),
              memoryData?.last?.hits?.length
                ? memoryData.last.hits.slice(0, 3).map((hit, i) =>
                    h('span', { key: i, style: CSS.memoryStat }, `${hit.title || hit.id} (${hit.score})`),
                  )
                : h('span', { style: CSS.memoryStat }, T.memoryNoHit),
            ),
            memoryData?.recent?.length
              ? h('div', { style: { ...CSS.memoryRow, marginTop: 7 } },
                  h('span', { style: { fontSize: 11, fontWeight: 600 } }, T.memoryRecent),
                  h('span', { style: CSS.memoryStat },
                    memoryData.recent.slice(0, 4).map((item) => item.title).join(' · ')),
                )
              : null,
            memoryNotice ? h('div', { style: CSS.memoryNotice }, memoryNotice) : null,
          )
        : null;

      const filters = h(
        'div',
        { style: { ...CSS.bar, position: 'relative', padding: '0 14px 12px', gap: 4, borderBottom: 0 } },
        h('button', { style: filter === 'all' ? CSS.pillOn : CSS.pill, onClick: () => setFilter('all') }, T.filterAll),
        h('button', { style: filter === 'todo' ? CSS.pillOn : CSS.pill, onClick: () => setFilter('todo') }, T.filterTodo),
        // 「已保留」分组：点它看全部已保留。
        // 子项（原文在 / 已精简）渲染在**另一个平面**（position:absolute 浮层），
        // 不占筛选栏的布局宽度，所以展开时其它按钮一个都不会位移。
        h('span', { ref: keptMenuRef, style: { ...CSS.sep, position: 'relative' } },
          h('button', {
            style: filter === 'kept' || filter === 'original' || filter === 'slim' ? CSS.pillOn : CSS.pill,
            onClick: () => {
              if (filter === 'kept' && keptOpen) { setKeptOpen(false); return; } // 再点一次收起
              setFilter('kept');
              setKeptOpen(true);
            },
          }, T.filterKept),
          h('div', {
            style: {
              ...CSS.subPlane,
              top: 'calc(100% + 4px)',
              marginTop: 0,
              ...(keptOpen ? CSS.subPlaneOpen : CSS.subPlaneClosed),
            },
            'data-archive-keeper-kept-sub': '1',
            'aria-hidden': keptOpen ? 'false' : 'true',
          },
            h('button', {
              className: 'ak-suboption',
              role: 'menuitemradio',
              'aria-checked': filter === 'original' ? 'true' : 'false',
              style: filter === 'original' ? CSS.subOptionOn : CSS.subOption,
              onClick: () => { setFilter('original'); setKeptOpen(false); },
            },
              h('span', { style: filter === 'original' ? CSS.subMarkOn : CSS.subMark }, filter === 'original' ? '●' : '○'),
              h('span', { style: CSS.subLabel }, T.filterOriginal),
              filter === 'original' ? h('span', { style: CSS.subCheck }, '✓') : null,
            ),
            h('button', {
              className: 'ak-suboption',
              role: 'menuitemradio',
              'aria-checked': filter === 'slim' ? 'true' : 'false',
              style: filter === 'slim' ? CSS.subOptionOn : CSS.subOption,
              onClick: () => { setFilter('slim'); setKeptOpen(false); },
            },
              h('span', { style: filter === 'slim' ? CSS.subMarkOn : CSS.subMark }, filter === 'slim' ? '●' : '○'),
              h('span', { style: CSS.subLabel }, T.filterSlim),
              filter === 'slim' ? h('span', { style: CSS.subCheck }, '✓') : null,
            ),
          ),
        ),
        h('span', { style: CSS.sep },
          h('button', { style: filter === 'deleted' ? CSS.pillOn : CSS.pill, onClick: () => setFilter('deleted') }, T.filterDeleted),
        ),
        // 「提炼失败」：独立分组，位置固定在「已删除」之后。
        // 只在确实有失败会话时才出现（平时不占位），一旦出现就说明有东西等处理。
        failedCount > 0
          ? h('span', { style: CSS.sep },
              h('button', {
                style: filter === 'failed' ? CSS.activeBtnWarn : CSS.btnWarn,
                onClick: () => setFilter('failed'),
                title: T.failedIntro,
              }, `${T.filterFailed} ${failedCount}`),
            )
          : null,
        );

      const trashBar = trash.count
        ? h(
            'div',
            { style: CSS.trashBox },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              h('span', { style: { fontWeight: 600 } }, T.trash),
              h('span', { style: { ...CSS.muted, fontSize: 12 } }, `${trash.count} ${T.trashCount} · ${fmtSize(trash.bytes)}`),
              h('span', { style: { flex: '1 1 auto' } }),
              h('button', { style: CSS.danger, onClick: () => setTrashConfirm((v) => !v) }, T.emptyTrash),
            ),
            trashConfirm
              ? h('div', { style: { marginTop: 8 } },
                  h('div', { style: { fontSize: 12, marginBottom: 6 } }, T.trashWarn),
                  h('ul', { style: CSS.ul },
                    ...trash.items.slice(0, 20).map((t, i) =>
                      h('li', { key: i, style: CSS.li }, `${t.id} — ${fmtSize(t.bytes)}`),
                    ),
                  ),
                  h('div', { style: { display: 'flex', gap: 8, marginTop: 8 } },
                    h('button', { style: CSS.danger, disabled: busy === '__trash__', onClick: emptyTrash }, busy === '__trash__' ? T.emptying : T.trashConfirm),
                    h('button', { style: CSS.btn, onClick: () => setTrashConfirm(false) }, T.trashCancel),
                  ),
                )
              : null,
          )
        : null;

      const storagePanel = storageOpen
        ? h('div', { style: CSS.storagePanel, 'data-archive-keeper-storage': '1' },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 } },
              h('b', { style: { fontSize: 12 } }, T.storageTitle),
              h('span', { style: { flex: '1 1 auto' } }),
              h('button', { style: CSS.memoryAction, onClick: () => setTrashConfirm(true) }, '查看清理预览'),
            ),
            h('div', { style: CSS.storageRow }, h('span', null, T.storageFiles), h('span', { style: CSS.storageNum }, fmtSize(storageInfo.fileBytes))),
            h('div', { style: CSS.storageRow }, h('span', null, T.storageTrash), h('span', { style: CSS.storageNum }, fmtSize(storageInfo.trashBytes))),
            h('div', { style: CSS.storageRow }, h('span', null, T.storageDeleted), h('span', { style: CSS.storageNum }, `${storageInfo.deleted} 条`)),
            h('div', { style: CSS.storageRow }, h('span', null, T.storageLost), h('span', { style: CSS.storageNum }, `${storageInfo.lost} 条`)),
            storageInfo.largest.length
              ? h('div', { style: { marginTop: 7, paddingTop: 7, borderTop: HAIRLINE } },
                  h('div', { style: { ...CSS.muted, fontSize: 11, marginBottom: 3 } }, T.storageLargest),
                  ...storageInfo.largest.map((it) => h('div', { key: it.id, style: CSS.storageLargestRow },
                    h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, it.title || it.id),
                    h('span', { style: CSS.storageNum }, fmtSize(it.fileSize || 0)),
                  )),
                )
              : null,
            h('div', { style: { marginTop: 8, paddingTop: 7, borderTop: HAIRLINE } },
              h('div', { style: { ...CSS.muted, fontSize: 11, marginBottom: 5 } }, T.storageExportHint),
              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                h('button', { style: CSS.memoryAction, onClick: () => exportBackup('json') }, T.exportJson),
                h('button', { style: CSS.memoryAction, onClick: () => exportBackup('markdown') }, T.exportMd),
              ),
            ),
          )
        : null;

      const batchBar = selectedCount > 0
        ? h('div', { style: CSS.batchBar, 'data-archive-keeper-batch': '1' },
            h('span', { style: { fontWeight: 600 } }, T.batchSelected(selectedCount)),
            h('button', { style: CSS.memoryAction, disabled: busy === '__batch__', onClick: batchKeepBoth }, T.batchKeep),
            h('button', { style: CSS.memoryAction, disabled: busy === '__batch__', onClick: batchTrash }, T.batchTrash),
            h('button', { style: CSS.memoryAction, disabled: busy === '__batch__', onClick: batchRestore }, T.batchRestore),
            h('span', { style: { flex: '1 1 auto' } }),
            h('button', { style: CSS.btn, onClick: () => setSelectedIds({}) }, T.batchClear),
          )
        : null;

      const batchNoticeBar = batchNotice
        ? h('div', { style: CSS.batchNotice },
            h('span', null, batchNotice.text),
            batchNotice.undoIds && batchNotice.undoIds.length
              ? h('button', { style: CSS.memoryAction, disabled: busy === '__batch__', onClick: undoBatch }, T.batchUndo)
              : null,
            h('span', { style: { flex: '1 1 auto' } }),
            h('button', { style: CSS.btn, onClick: () => setBatchNotice(null) }, T.cancel),
          )
        : null;

      const body = (() => {
        if (state.phase === 'loading') return h('div', { style: { padding: 24, ...CSS.muted } }, T.loading);
        if (state.phase === 'error') return h('div', { style: { padding: 24 } }, `${T.errLoad}: ${state.error}`);
        return h('div', { className: 'ak-scroll', style: CSS.list, 'data-archive-keeper-panel': '1' },
          gearOpen ? h(CustomizePanel, { data, load, tab: gearTab, setTab: setGearTab }) : null,
          trashBar,
          storagePanel,
          batchBar,
          batchNoticeBar,
          filter === 'failed' && failedCount > 0
            ? h('div', { style: CSS.failedBar },
                h('span', { style: { flex: '1 1 180px', fontSize: 12 } }, `${failedCount} 条会话等待重新提炼或删除`),
                h('button', { style: CSS.primaryBtn, disabled: runningNow, onClick: retryAll }, T.retryAll),
              )
            : null,
          notice ? h('div', { style: { ...CSS.muted, marginBottom: 10, fontSize: 12 } }, notice) : null,
          !items.length ? h('div', { style: { padding: 18, ...CSS.muted } },
            filter === 'deleted' ? T.deletedEmpty
            : filter === 'failed' ? T.failedEmpty
            : T.empty) : null,
          ...renderGroups(groups),
        );
      })();

      function renderGroups(groups) {
        const ctlFor = (it) => ({
          decide, restore, hardDelete, restoreDeleted, busy, expanded: !!expanded[it.id], toggle,
          dropFailed, retry, uiStyle,
        pendingSlim: pendingSlim === it.id, setPendingSlim,
        purgePick,
        onTogglePurge: (id, on) => setPurgePick((cur) => ({ ...cur, [id]: !!on })),
          selected: !!selectedIds[it.id],
          onToggleSelect: (on) => toggleSelect(it.id, on),
          allTags: ((data && data.customization) || {}).tags || [],
          quoteOpen: composerFor === it.id,
          onQuoteToggle: () => setComposerFor((cur) => (cur === it.id ? null : it.id)),
          onQuoteSent: () => setComposerFor(null),
          onQuoteCurrent: () => quoteCurrent(it),
          bgOpen: bgOpen === it.id,
          onBgToggle: () => setBgOpen((cur) => (cur === it.id ? null : it.id)),
          onDeleteBackgroundTasks: () => deleteBackgroundTasks(it),
          ctx,
          sourceSessionId: sessionId,
        });

        // 两种皮肤共用同一布局：年份 · 日期 · 时段 收成一行，下面直接是标签与卡片
        const out = [];
        let lastYear = null;
        let firstHead = true;
        for (const y of groups) {
          for (const d of y.days) {
            for (const p of d.periods) {
              const showYear = lastYear !== y.year;
              const title = [showYear ? y.yearLabel : null, d.dateLabel, p.label].filter(Boolean).join(' · ');
              out.push(h('div', { key: 'p:' + y.year + ':' + d.dayKey + ':' + p.key, style: firstHead ? CSS.sectionHeadFirst : CSS.sectionHead },
                h('span', { style: CSS.sectionTitle }, title),
                h('span', { style: CSS.sectionCount }, `${p.total} 个`),
              ));
              firstHead = false;
              lastYear = y.year;
              for (const g of p.labels) {
                const cards = g.items.map((it) => card(it, ctlFor(it)));
                if (g.name) {
                  out.push(h('div', { key: 'l:' + y.year + ':' + d.dayKey + ':' + p.key + ':' + g.name, style: { marginLeft: 2 } },
                    h('div', { style: CSS.labelHead },
                      h('span', { style: { ...CSS.labelBar, background: g.color || UI.line } }),
                      h('span', null, g.name),
                      h('span', { style: CSS.labelCount }, `${g.items.length} 个`),
                    ),
                    ...cards,
                  ));
                } else {
                  out.push(...cards);
                }
              }
            }
          }
        }
        return out;
      }

      const deleteModal = deleteDialog
        ? h('div', {
            style: CSS.modalOverlay,
            role: 'presentation',
            onClick: (event) => { if (event.target === event.currentTarget) setDeleteDialog(null); },
          },
          h('div', {
            style: CSS.modalCard,
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': deleteDialog.permanent ? T.deleteDialogPermanentTitle : T.deleteDialogTrashTitle,
            'data-archive-keeper-delete-dialog': '1',
          },
            h('div', { style: CSS.modalKicker }, deleteDialog.permanent ? 'DANGER ZONE' : 'RECYCLE BIN'),
            h('div', { style: CSS.modalTitle }, deleteDialog.permanent ? T.deleteDialogPermanentTitle : T.deleteDialogTrashTitle),
            h('div', { style: { ...CSS.modalBody, marginBottom: 6 } }, deleteDialog.title),
            h('div', { style: CSS.modalBody }, deleteDialog.permanent ? T.deleteDialogPermanentBody : T.deleteDialogTrashBody),
            deleteDialog.permanent && deleteDialog.backgroundTaskCount > 0
              ? h('div', { style: CSS.modalNote }, T.deleteDialogBgNote(deleteDialog.backgroundTaskCount))
              : null,
            h('div', { style: CSS.modalActions },
              h('button', { style: CSS.btn, onClick: () => setDeleteDialog(null) }, T.deleteDialogCancel),
              h('button', { style: CSS.danger, onClick: confirmDelete }, deleteDialog.permanent ? T.deleteDialogConfirmPermanent : T.deleteDialogConfirmTrash),
            ),
          ),
        )
        : null;

      return h(React.Fragment, null,
        h('div', { style: CSS.wrap }, header, filters, memoryPanel, body),
        deleteModal,
      );
    }

    function section(title, arr) {
      if (!arr || !arr.length) return null;
      return h('div', null,
        h('div', { style: CSS.secTitle }, title),
        h('ul', { style: CSS.ul }, ...arr.slice(0, 12).map((t, i) => h('li', { key: i, style: CSS.li }, String(t)))),
      );
    }

    const GRAPH_COLORS = {
      tech: '#7da7ff', device: '#6fd6c3', life: '#e6c477', study: '#b38cff',
      work: '#79c7ff', create: '#f29bb5', decision: '#f4b860', general: '#a7b2c5',
    };

    function hashString(value) {
      let n = 2166136261;
      for (let i = 0; i < String(value).length; i += 1) {
        n ^= String(value).charCodeAt(i);
        n = Math.imul(n, 16777619);
      }
      return (n >>> 0) / 4294967295;
    }

    function MemoryGraphCanvas({ nodes, links, selectedId, onSelect, onHover, mode = 'clusters', centerId = null, showTunnels = false }) {
      const canvasRef = React.useRef(null);
      const stateRef = React.useRef({ rotX: -0.24, rotY: 0.34, zoom: 1, dragging: false, lastX: 0, lastY: 0, moved: 0 });
      const layoutRef = React.useRef({ nodes: [], links: [] });
      const selectedRef = React.useRef(selectedId);
      const callbacksRef = React.useRef({ onSelect, onHover });
      const tunnelsRef = React.useRef(showTunnels);
      const drawRef = React.useRef(null);
      React.useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
      React.useEffect(() => { callbacksRef.current = { onSelect, onHover }; }, [onSelect, onHover]);
      React.useEffect(() => { tunnelsRef.current = showTunnels; }, [showTunnels]);

      React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const savedView = (() => {
          try { return JSON.parse(localStorage.getItem('dsh-archive-keeper.graph-view') || 'null'); } catch { return null; }
        })() || {};
        const targetView = {
          rotX: Number.isFinite(savedView.rotX) ? savedView.rotX : -0.24,
          rotY: Number.isFinite(savedView.rotY) ? savedView.rotY : 0.34,
          zoom: Number.isFinite(savedView.zoom) ? savedView.zoom : 1,
        };
        stateRef.current = { ...stateRef.current, ...targetView, introStart: performance.now() };
        const introFrom = { rotX: targetView.rotX - 0.12, rotY: targetView.rotY - 0.24, zoom: targetView.zoom * 0.72 };
        const radiusFor = (i, n) => 150 + (hashString(String(i)) * 54) + (n % 3) * 18;
        const laid = nodes.map((node, i) => {
          if (mode === 'clusters') {
            const a = i * 2.399 + 0.4;
            return {
              ...node,
              x: Math.cos(a) * radiusFor(i, nodes.length),
              y: Math.sin(i * 1.73) * 120,
              z: Math.sin(a) * radiusFor(i, nodes.length),
            };
          }
          if (mode === 'sessions' || mode === 'atoms') {
            if (node.id === centerId) return { ...node, x: 0, y: 0, z: 0, isCenter: true };
            const a = i * 2.399 + 0.4;
            const r = mode === 'sessions' ? 170 : 145;
            return { ...node, x: Math.cos(a) * r, y: Math.sin(i * 1.9) * 95, z: Math.sin(a) * r };
          }
          const ti = i;
          const angle = ti * 2.399 + 0.4;
          const base = [Math.cos(angle) * 230, Math.sin(ti * 1.73) * 145, Math.sin(angle) * 230];
          const h = hashString(node.id);
          const h2 = hashString(`${node.id}:b`);
          const h3 = hashString(`${node.sessionId}:c`);
          return {
            ...node,
            x: base[0] + (h - 0.5) * 94 + Math.cos(h3 * 6.28) * 22,
            y: base[1] + (h2 - 0.5) * 90 + Math.sin(h3 * 6.28) * 20,
            z: base[2] + (h - 0.5) * 92,
          };
        });
        const map = new Map(laid.map((n) => [n.id, n]));
        layoutRef.current = {
          nodes: laid,
          links: links.filter((link) => map.has(link.source) && map.has(link.target)),
        };
        const ctx2d = canvas.getContext('2d');
        let raf = 0;
        let hovered = null;
        const project = (node, width, height, state) => {
          const cy = Math.cos(state.rotY);
          const sy = Math.sin(state.rotY);
          const cx = Math.cos(state.rotX);
          const sx = Math.sin(state.rotX);
          const x1 = node.x * cy - node.z * sy;
          const z1 = node.x * sy + node.z * cy;
          const y1 = node.y * cx - z1 * sx;
          const z2 = node.y * sx + z1 * cx;
          const depth = 720 + z2;
          const scale = 720 / Math.max(220, depth);
          return {
            x: width / 2 + x1 * scale * state.zoom,
            y: height / 2 + y1 * scale * state.zoom,
            s: scale,
            depth: z2,
          };
        };
        let lastDraw = 0;
        const draw = (stamp) => {
          raf = 0;
          if (stamp && stamp - lastDraw < 33) {
            raf = requestAnimationFrame(draw);
            return;
          }
          lastDraw = stamp || lastDraw;
          const width = canvas.clientWidth || 640;
          const height = canvas.clientHeight || 480;
          const dpr = window.devicePixelRatio || 1;
          if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
          }
          ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx2d.clearRect(0, 0, width, height);
          const state = stateRef.current;
          const introT = state.introStart ? Math.min(1, Math.max(0, (performance.now() - state.introStart) / 820)) : 1;
          const view = introT < 1 ? {
            rotX: introFrom.rotX + (targetView.rotX - introFrom.rotX) * introT,
            rotY: introFrom.rotY + (targetView.rotY - introFrom.rotY) * introT,
            zoom: introFrom.zoom + (targetView.zoom - introFrom.zoom) * introT,
          } : state;
          const projected = new Map();
          for (const node of layoutRef.current.nodes) projected.set(node.id, project(node, width, height, view));

          // Space grid: a few ellipse rings give the 3D scene an anchor.
          ctx2d.save();
          ctx2d.strokeStyle = 'rgba(110,142,200,0.12)';
          ctx2d.lineWidth = 1;
          for (let i = 1; i <= 3; i += 1) {
            ctx2d.beginPath();
            ctx2d.ellipse(width / 2, height / 2, 92 * i, 32 * i, -0.18, 0, Math.PI * 2);
            ctx2d.stroke();
          }
          ctx2d.restore();

          for (const link of layoutRef.current.links) {
            const a = projected.get(link.source);
            const b = projected.get(link.target);
            if (!a || !b) continue;
            const alpha = Math.max(0.05, Math.min(0.42, 0.18 + (a.s + b.s) * 0.09));
            ctx2d.strokeStyle = tunnelsRef.current
              ? `rgba(238,246,255,${Math.min(0.72, alpha * 1.8)})`
              : (link.kind === 'term' ? `rgba(126,162,255,${alpha})` : `rgba(110,136,190,${alpha * 0.8})`);
            ctx2d.lineWidth = tunnelsRef.current ? 1.2 : (link.kind === 'term' ? 1 : 0.7);
            ctx2d.beginPath();
            ctx2d.moveTo(a.x, a.y);
            ctx2d.lineTo(b.x, b.y);
            ctx2d.stroke();
          }
          const roundRectPath = (x, y, w, h, r) => {
            const rr = Math.min(r, w / 2, h / 2);
            ctx2d.beginPath();
            ctx2d.moveTo(x + rr, y);
            ctx2d.arcTo(x + w, y, x + w, y + h, rr);
            ctx2d.arcTo(x + w, y + h, x, y + h, rr);
            ctx2d.arcTo(x, y + h, x, y, rr);
            ctx2d.arcTo(x, y, x + w, y, rr);
            ctx2d.closePath();
          };
          for (const node of layoutRef.current.nodes) {
            const p = projected.get(node.id);
            if (!p) continue;
            const active = node.id === selectedRef.current;
            const focused = active || hovered === node.id || (mode === 'clusters' && node.kind === 'cluster');
            const color = GRAPH_COLORS[node.type] || GRAPH_COLORS.general;
            const baseRadius = mode === 'clusters' ? 9 : 4.8;
            const radius = Math.max(2.5, Math.min(mode === 'clusters' ? 16 : 9, p.s * baseRadius * (node.weight || 1) * (active ? 1.35 : 1)));
            const pulse = active ? 1 + Math.sin(performance.now() / 260) * 0.06 : 1;
            ctx2d.save();
            ctx2d.globalAlpha = Math.max(0.4, Math.min(1, 0.56 + p.s * 0.75));
            if (active) {
              ctx2d.globalCompositeOperation = 'lighter';
              const halo = ctx2d.createRadialGradient(p.x, p.y, radius, p.x, p.y, radius * 6 * pulse);
              halo.addColorStop(0, `${color}55`);
              halo.addColorStop(0.45, `${color}20`);
              halo.addColorStop(1, 'transparent');
              ctx2d.fillStyle = halo;
              ctx2d.beginPath();
              ctx2d.arc(p.x, p.y, radius * 6 * pulse, 0, Math.PI * 2);
              ctx2d.fill();
              ctx2d.globalCompositeOperation = 'source-over';
            }
            const fill = ctx2d.createRadialGradient(p.x - radius * 0.35, p.y - radius * 0.4, 0, p.x, p.y, radius * 1.7);
            fill.addColorStop(0, '#f5f8ff');
            fill.addColorStop(0.28, color);
            fill.addColorStop(1, `${color}35`);
            ctx2d.shadowColor = color;
            ctx2d.shadowBlur = active ? 30 : (focused ? 16 : 7);
            ctx2d.fillStyle = fill;
            ctx2d.beginPath();
            ctx2d.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx2d.fill();
            if (focused) {
              ctx2d.shadowBlur = 0;
              ctx2d.strokeStyle = active ? 'rgba(242,248,255,0.92)' : 'rgba(220,235,255,0.42)';
              ctx2d.lineWidth = active ? 1.4 : 0.8;
              ctx2d.beginPath();
              ctx2d.arc(p.x, p.y, radius + (active ? 5 : 3), 0, Math.PI * 2);
              ctx2d.stroke();
            }
            ctx2d.restore();
            if (focused) {
              const label = String(node.title || '').slice(0, 30);
              const times = mode !== 'clusters' && (node.createdAt || node.lastAt)
                ? [
                    node.createdAt ? `创建 ${fmtDate(node.createdAt).slice(0, 10)}` : '',
                    node.lastAt ? `最近 ${fmtDate(node.lastAt).slice(0, 10)}` : '',
                  ].filter(Boolean).join(' · ')
                : '';
              ctx2d.save();
              ctx2d.font = '600 11px system-ui, sans-serif';
              const tw = ctx2d.measureText(label).width;
              const timeW = times ? ctx2d.measureText(times).width : 0;
              const bw = Math.max(tw, timeW) + 16;
              const bh = times ? 32 : 21;
              const bx = Math.min(width - bw - 6, p.x + 10);
              const by = Math.max(6, p.y - bh - 9);
              ctx2d.fillStyle = active ? 'rgba(7,16,32,0.92)' : 'rgba(7,16,32,0.68)';
              ctx2d.strokeStyle = active ? 'rgba(220,235,255,0.55)' : 'rgba(180,205,255,0.18)';
              ctx2d.lineWidth = 0.7;
              roundRectPath(bx, by, bw, bh, 8);
              ctx2d.fill();
              ctx2d.stroke();
              ctx2d.fillStyle = active ? '#f4f8ff' : '#dce8fb';
              ctx2d.fillText(label, bx + 8, by + 14);
              if (times) {
                ctx2d.font = '9px system-ui, sans-serif';
                ctx2d.fillStyle = '#8fa5c6';
                ctx2d.fillText(times, bx + 8, by + 25);
              }
              ctx2d.restore();
            }
          }
          if (performance.now() - (stateRef.current.introStart || 0) < 850) {
            raf = requestAnimationFrame(draw);
          }
        };
        const kick = () => {
          if (!raf) raf = requestAnimationFrame(draw);
        };
        drawRef.current = kick;
        const persistView = () => {
          try {
            const s = stateRef.current;
            localStorage.setItem('dsh-archive-keeper.graph-view', JSON.stringify({ rotX: s.rotX, rotY: s.rotY, zoom: s.zoom }));
          } catch { /* ignore */ }
        };
        const hit = (event) => {
          const rect = canvas.getBoundingClientRect();
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;
          let best = null;
          let bestD = 14;
          for (const node of layoutRef.current.nodes) {
            const p = project(node, rect.width, rect.height, stateRef.current);
            const d = Math.hypot(p.x - x, p.y - y);
            if (d < bestD) { bestD = d; best = node; }
          }
          return best;
        };
        const pointerDown = (event) => {
          const state = stateRef.current;
          state.dragging = true;
          state.lastX = event.clientX;
          state.lastY = event.clientY;
          state.moved = 0;
          canvas.style.cursor = 'grabbing';
          try { canvas.setPointerCapture(event.pointerId); } catch { /* ignore */ }
          kick();
        };
        const pointerMove = (event) => {
          const state = stateRef.current;
          if (state.dragging) {
            const dx = event.clientX - state.lastX;
            const dy = event.clientY - state.lastY;
            state.lastX = event.clientX;
            state.lastY = event.clientY;
            state.moved += Math.abs(dx) + Math.abs(dy);
            state.rotY += dx * 0.006;
            state.rotX = Math.max(-1.35, Math.min(1.35, state.rotX + dy * 0.006));
            kick();
            return;
          }
          const node = hit(event);
          const id = node ? node.id : null;
          if (id !== hovered) {
            hovered = id;
            canvas.style.cursor = id ? 'pointer' : 'grab';
            callbacksRef.current.onHover && callbacksRef.current.onHover(node || null);
            kick();
          }
        };
        const pointerUp = (event) => {
          const state = stateRef.current;
          state.dragging = false;
          canvas.style.cursor = 'grab';
          try { canvas.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
          if (state.moved < 5) {
            const node = hit(event);
            if (node) callbacksRef.current.onSelect && callbacksRef.current.onSelect(node);
          }
          persistView();
          kick();
        };
        const wheel = (event) => {
          event.preventDefault();
          const state = stateRef.current;
          state.zoom = Math.max(0.45, Math.min(2.2, state.zoom * (event.deltaY > 0 ? 0.92 : 1.08)));
          persistView();
          kick();
        };
        canvas.addEventListener('pointerdown', pointerDown);
        canvas.addEventListener('pointermove', pointerMove);
        canvas.addEventListener('pointerup', pointerUp);
        canvas.addEventListener('pointercancel', pointerUp);
        canvas.addEventListener('wheel', wheel, { passive: false });
        raf = requestAnimationFrame(draw);
        return () => {
          cancelAnimationFrame(raf);
          drawRef.current = null;
          persistView();
          canvas.removeEventListener('pointerdown', pointerDown);
          canvas.removeEventListener('pointermove', pointerMove);
          canvas.removeEventListener('pointerup', pointerUp);
          canvas.removeEventListener('pointercancel', pointerUp);
          canvas.removeEventListener('wheel', wheel);
        };
      }, [nodes, links, mode, centerId]);

      React.useEffect(() => {
        if (drawRef.current) drawRef.current();
      }, [selectedId, showTunnels]);

      return h('canvas', { ref: canvasRef, className: 'ak-memory-canvas', style: CSS.memoryCanvas, 'aria-label': T.memoryGraphTitle });
    }

    function MemoryGraphPage({ ctx }) {
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState(null);
      const [query, setQuery] = React.useState('');
      const [typeFilter, setTypeFilter] = React.useState('all');
      const [focusCluster, setFocusCluster] = React.useState(null);
      const [focusSession, setFocusSession] = React.useState(null);
      const [selected, setSelected] = React.useState(null);
      const [lastViewed, setLastViewed] = React.useState(null);
      const [hovered, setHovered] = React.useState(null);
      const [viewEpoch, setViewEpoch] = React.useState(0);
      const [showTunnels, setShowTunnels] = React.useState(() => {
        try { return localStorage.getItem('dsh-archive-keeper.graph-tunnels') === '1'; } catch { return false; }
      });
      React.useEffect(() => {
        const controller = new AbortController();
        fetch(`${BASE}/memory/graph?max=180`, { signal: controller.signal, headers: { accept: 'application/json' } })
          .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
          .then(setData)
          .catch((err) => { if (!controller.signal.aborted) setError(String(err?.message || err)); });
        return () => controller.abort();
      }, []);

      const rootClusters = data?.clusters || [];
      const typeOptions = [...new Set(rootClusters.map((c) => c.typeLabel))];
      const rootNodes = React.useMemo(() => rootClusters
        .filter((c) => typeFilter === 'all' || c.type === typeFilter)
        .filter((c) => {
          if (!query.trim()) return true;
          return `${c.label} ${(c.terms || []).join(' ')}`.toLowerCase().includes(query.toLowerCase());
        })
        .map((c) => ({
          id: `cluster:${c.id}`,
          clusterId: c.id,
          title: c.label,
          type: c.type,
          typeLabel: c.typeLabel,
          kind: 'cluster',
          text: `${c.count} 个会话`,
          lastChangedAt: c.lastChangedAt || null,
          terms: c.terms || [],
          count: c.count || 0,
          sessionIds: c.sessionIds || [],
          weight: Math.min(3, 1 + Math.log10((c.count || 1) + 1)),
        })), [rootClusters, typeFilter, query]);
      const rootLinks = React.useMemo(() => {
        const ids = new Set(rootNodes.map((n) => n.clusterId));
        return (data?.clusterLinks || [])
          .filter((l) => ids.has(l.source) && ids.has(l.target))
          .map((l) => ({ source: `cluster:${l.source}`, target: `cluster:${l.target}`, kind: l.kind || 'term' }));
      }, [data, rootNodes]);

      const clusterAtoms = React.useMemo(() => {
        if (!focusCluster) return [];
        return (data?.nodes || []).filter((n) => n.clusterId === focusCluster.id);
      }, [data, focusCluster]);
      const sessionNodes = React.useMemo(() => {
        if (!focusCluster) return [];
        const grouped = new Map();
        for (const atom of clusterAtoms) {
          if (!grouped.has(atom.sessionId)) grouped.set(atom.sessionId, []);
          grouped.get(atom.sessionId).push(atom);
        }
        return [...grouped.entries()].map(([id, atoms]) => ({
          id: `session:${id}`,
          sessionId: id,
          clusterId: focusCluster.id,
          title: atoms[0].sessionTitle || atoms[0].title || id,
          type: focusCluster.type,
          typeLabel: focusCluster.typeLabel,
          kind: 'session',
          text: `${atoms.length} 个原子`,
          createdAt: atoms[0].createdAt || null,
          lastAt: atoms[0].lastAt || null,
          atomCount: atoms.length,
          weight: Math.min(2.4, 1 + Math.log10(atoms.length + 1)),
        }));
      }, [clusterAtoms, focusCluster]);
      const focusSessionAtoms = React.useMemo(() => {
        if (!focusSession) return [];
        return (data?.nodes || []).filter((n) => n.sessionId === focusSession.sessionId);
      }, [data, focusSession]);

      const mode = focusSession ? 'atoms' : focusCluster ? 'sessions' : 'clusters';
      const nodes = React.useMemo(() => {
        if (mode === 'clusters') return rootNodes;
        if (mode === 'sessions') {
          const center = {
            id: `focus:${focusCluster.id}`,
            clusterId: focusCluster.id,
            title: focusCluster.label,
            type: focusCluster.type,
            typeLabel: focusCluster.typeLabel,
            kind: 'cluster',
            text: `${focusCluster.count} 个会话`,
            lastChangedAt: focusCluster.lastChangedAt || null,
            terms: focusCluster.terms || [],
            count: focusCluster.count || 0,
            weight: 2.8,
            isCenter: true,
          };
          const sessions = sessionNodes.filter((n) => !query.trim() || `${n.title} ${n.text}`.toLowerCase().includes(query.toLowerCase()));
          return [center, ...sessions];
        }
        const center = {
          id: `focus:${focusSession.sessionId}`,
          sessionId: focusSession.sessionId,
          title: focusSession.title,
          type: focusSession.type,
          typeLabel: focusSession.typeLabel,
          kind: 'session',
          text: `${focusSessionAtoms.length} 个原子`,
          createdAt: focusSession.createdAt || null,
          lastAt: focusSession.lastAt || null,
          weight: 2.8,
          isCenter: true,
        };
        const atoms = focusSessionAtoms.filter((n) => !query.trim() || `${n.text} ${n.kind}`.toLowerCase().includes(query.toLowerCase()));
        return [center, ...atoms];
      }, [mode, rootNodes, focusCluster, sessionNodes, query, focusSession, focusSessionAtoms]);
      const links = React.useMemo(() => {
        const ids = new Set(nodes.map((n) => n.id));
        if (mode === 'clusters') return rootLinks.filter((l) => ids.has(l.source) && ids.has(l.target));
        if (mode === 'sessions') {
          const center = nodes[0];
          return sessionNodes.filter((n) => ids.has(n.id)).map((n) => ({ source: center.id, target: n.id, kind: 'session' }));
        }
        const center = nodes[0];
        const atoms = nodes.slice(1);
        return [
          ...atoms.map((n) => ({ source: center.id, target: n.id, kind: 'atom' })),
          ...(data?.links || []).filter((l) => ids.has(l.source) && ids.has(l.target)),
        ];
      }, [mode, nodes, rootLinks, sessionNodes, data]);
      const types = typeOptions;
      const back = () => {
        if (focusSession) { setFocusSession(null); setSelected(null); setLastViewed(null); return; }
        if (focusCluster) { setFocusCluster(null); setSelected(null); setLastViewed(null); return; }
        const layout = ctx.get && ctx.get('layout');
        if (layout && typeof layout.selectPanel === 'function') {
          layout.selectPanel('conversation');
          setTimeout(() => {
            try { window.dispatchEvent(new CustomEvent('archive-keeper:open')); } catch { /* ignore */ }
          }, 90);
        }
      };
      const openSession = () => {
        const target = shown || selected || focusSession;
        if (!target || !target.sessionId) return;
        const uiWorkspace = ctx.get && ctx.get('uiWorkspace');
        if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(target.sessionId);
      };
      const onSelectNode = (node) => {
        if (!node || node.isCenter) return;
        if (mode === 'clusters') {
          const cluster = rootClusters.find((c) => c.id === node.clusterId);
          if (cluster) { setFocusCluster(cluster); setFocusSession(null); setSelected(null); setLastViewed(null); setQuery(''); }
          return;
        }
        if (mode === 'sessions') { setFocusSession(node); setSelected(null); setLastViewed(null); setQuery(''); return; }
        setSelected(node);
      };
      const onHoverNode = (node) => {
        setHovered(node);
        if (node) {
          setSelected(node);
          setLastViewed(node);
        }
      };
      const shown = selected || lastViewed;
      const shownCluster = shown && shown.kind === 'cluster'
        ? (rootClusters.find((c) => c.id === shown.clusterId) || null)
        : null;
      const shownClusterTitles = shownCluster
        ? [...new Set((data?.nodes || [])
            .filter((n) => n.clusterId === shownCluster.id)
            .map((n) => n.sessionTitle)
            .filter(Boolean))].slice(0, 4)
        : [];
      const breadcrumb = [T.memoryGraphTitle];
      if (focusCluster) breadcrumb.push(focusCluster.label);
      if (focusSession) breadcrumb.push(focusSession.title || focusSession.sessionId);
      const statText = mode === 'clusters'
        ? `${rootNodes.length} 类 · ${data?.stats?.sessions || 0} 会话 · ${data?.stats?.atoms || 0} 原子`
        : mode === 'sessions'
          ? `${sessionNodes.length} 个会话 · ${clusterAtoms.length} 个原子`
          : `${focusSessionAtoms.length} 个原子`;

      return h('div', { className: 'ak-mem-page', style: CSS.memoryPage },
        h('div', { className: 'ak-mem-head', style: CSS.memoryPageHead },
          h('button', { style: CSS.memoryGraphBtn, onClick: back }, T.memoryGraphBack),
          h('span', { className: 'ak-mem-title', style: CSS.memoryPageTitle }, breadcrumb.join(' / ')),
          h('span', { className: 'ak-mem-sub', style: CSS.memoryPageSub }, statText),
          h('span', { style: { flex: '1 1 auto' } }),
          h('input', {
            style: CSS.memoryGraphInput,
            value: query,
            placeholder: T.memoryGraphSearch,
            onChange: (e) => setQuery(e.target.value),
          }),
          h('select', {
            style: CSS.memoryGraphSelect,
            value: typeFilter,
            onChange: (e) => setTypeFilter(e.target.value),
          },
            h('option', { value: 'all' }, T.memoryGraphAll),
            ...types.map((t) => {
              const sample = rootClusters.find((n) => n.typeLabel === t);
              return h('option', { key: t, value: sample ? sample.type : t }, t);
            }),
          ),
          h('button', {
            style: showTunnels ? { ...CSS.memoryGraphBtn, background: 'rgba(238,246,255,0.16)' } : CSS.memoryGraphBtn,
            onClick: () => setShowTunnels((v) => {
              const next = !v;
              try { localStorage.setItem('dsh-archive-keeper.graph-tunnels', next ? '1' : '0'); } catch { /* ignore */ }
              return next;
            }),
          }, showTunnels ? '隐藏隧道' : '显示隧道'),
          h('button', {
            style: CSS.memoryGraphBtn,
            onClick: () => {
              try { localStorage.removeItem('dsh-archive-keeper.graph-view'); } catch { /* ignore */ }
              setQuery('');
              setViewEpoch((v) => v + 1);
            },
          }, T.memoryGraphReset),
        ),
        h('div', { className: 'ak-mem-body', style: CSS.memoryGraphBody },
          h('div', { className: 'ak-mem-canvas', style: CSS.memoryCanvasWrap },
            nodes.length
              ? h(MemoryGraphCanvas, {
                  key: `memory-graph-${viewEpoch}`,
                  nodes,
                  links,
                  mode,
                  centerId: mode === 'clusters' ? null : nodes[0] && nodes[0].id,
                  showTunnels,
                  selectedId: selected && selected.id,
                  onSelect: onSelectNode,
                  onHover: onHoverNode,
                })
              : h('div', { style: { ...CSS.memoryDetailMeta, padding: 24 } }, error || T.memoryGraphEmpty),
            h('div', { style: CSS.memoryLegend },
              ...types.slice(0, 8).map((t) => {
                const sample = rootClusters.find((n) => n.typeLabel === t);
                const color = GRAPH_COLORS[sample?.type] || GRAPH_COLORS.general;
                return h('span', { key: t, style: CSS.memoryLegendItem },
                  h('i', { style: { width: 6, height: 6, borderRadius: '50%', background: color, display: 'inline-block' } }), t);
              }),
            ),
            h('div', { style: CSS.memoryGraphHint }, mode === 'clusters'
              ? '拖动旋转 · 滚轮缩放 · 点击大类进入细分'
              : '拖动旋转 · 滚轮缩放 · 点击会话查看原子'),
          ),
          h('div', { className: 'ak-mem-side', style: CSS.memorySide },
            h('div', { style: CSS.memorySideTitle }, T.memoryGraphSelected),
            shown
              ? h(React.Fragment, null,
                  h('div', { style: CSS.memoryDetailTitle }, shown.title || shown.sessionId),
                  h('div', { style: CSS.memoryDetailMeta },
                    `${shown.typeLabel || focusCluster?.typeLabel || ''} · ${shown.kind}${shown.sessionId ? ` · session:${shown.sessionId}` : ''}`),
                  shown.kind === 'cluster'
                    ? h('div', { style: CSS.memoryDetailMeta },
                        `${shown.count || shownCluster?.count || 0} 个会话` +
                        (shown.lastChangedAt ? ` · 最近变更 ${fmtDate(shown.lastChangedAt)}` : ''))
                    : null,
                  shown.kind === 'cluster' && shown.terms && shown.terms.length
                    ? h('div', { style: CSS.memoryDetailMeta }, `关键词：${shown.terms.slice(0, 6).join(' / ')}`)
                    : null,
                  shown.kind === 'cluster' && shownClusterTitles.length
                    ? h('div', { style: CSS.memoryDetailMeta }, `代表会话：${shownClusterTitles.join(' · ')}`)
                    : null,
                  shown.kind !== 'cluster' && shown.lastChangedAt
                    ? h('div', { style: CSS.memoryDetailMeta }, `最近变更：${fmtDate(shown.lastChangedAt)}`)
                    : null,
                  shown.createdAt || shown.lastAt
                    ? h('div', { style: CSS.memoryDetailMeta },
                        [
                          shown.createdAt ? `创建：${fmtDate(shown.createdAt)}` : '',
                          shown.lastAt ? `最近对话：${fmtDate(shown.lastAt)}` : '',
                        ].filter(Boolean).join(' · '))
                    : null,
                  h('div', { style: CSS.memoryDetailText }, shown.text || ''),
                  shown.turns && shown.turns.length > 1
                    ? h('div', { style: { ...CSS.memoryDetailMeta, marginTop: 10 } },
                        ...shown.turns.map((turn, i) => h('div', {
                          key: i,
                          style: { ...CSS.memoryDetailText, fontSize: 12, marginTop: 6 },
                        }, `${turn.name || `T${i + 1}`}：${String(turn.text || '').slice(0, 120)}`)),
                      )
                    : null,
                  shown.sessionId
                    ? h('button', { style: { ...CSS.memoryGraphBtn, marginTop: 12 }, onClick: openSession }, T.memoryGraphOpenSession)
                    : null,
                )
              : h(React.Fragment, null,
                  h('div', { style: CSS.memoryDetailText }, hovered ? hovered.text || hovered.title : (mode === 'clusters'
                    ? '光标对准主题簇，查看最近变更、关键词和代表会话；点击进入下一层。'
                    : '光标对准光点查看内容；点击「返回上一层」回到上一级。')),
                  hovered && hovered.lastChangedAt
                    ? h('div', { style: CSS.memoryDetailMeta }, `最近变更：${fmtDate(hovered.lastChangedAt)}`)
                    : null,
                  hovered && (hovered.createdAt || hovered.lastAt)
                    ? h('div', { style: CSS.memoryDetailMeta },
                        [
                          hovered.createdAt ? `创建：${fmtDate(hovered.createdAt)}` : '',
                          hovered.lastAt ? `最近对话：${fmtDate(hovered.lastAt)}` : '',
                        ].filter(Boolean).join(' · '))
                    : null,
                  h('div', { style: { ...CSS.memoryDetailMeta, marginTop: 12 } }, `${statText} / ${links.length} 条隧道`),
                ),
          ),
        ),
      );
    }

    function MemorySidebarAction({ ctx, onOpen, onDismiss }) {
      return h('button', {
        type: 'button',
        style: CSS.memorySidebarAction,
        onClick: () => {
          const layout = ctx && ctx.get && ctx.get('layout');
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel('archive-memory');
          else if (onOpen) onOpen('archive-memory');
          if (onDismiss) onDismiss();
        },
      }, T.memorySidebarAction);
    }

    /**
     * 单张卡片：默认折叠，只显示标题 + 状态标签。
     * 展开后才显示摘要、要点、以及**按当前状态决定**的操作按钮。
     */
    function card(it, ctl) {
      const {
        decide, restore, hardDelete, restoreDeleted, busy, expanded, toggle, pendingSlim, setPendingSlim, dropFailed, retry, uiStyle, purgePick, onTogglePurge, selected, onToggleSelect,
        quoteOpen, onQuoteToggle, onQuoteSent, onQuoteCurrent, bgOpen, onBgToggle, onDeleteBackgroundTasks, ctx, sourceSessionId,
      } = ctl;
      const allTags = ctl.allTags || [];
      const myLabels = it.labels || [];
      const backgroundTaskCount = Number(it.backgroundTaskCount) || 0;
      const tagColor = (name) => (allTags.find((t) => t.name === name) || {}).color || '#6b7280';
      const isBusy = busy === it.id;
      const undecided = !it.decidedAt;

      // 状态标签
      const tags = [h('span', { key: 'c', style: CSS.tag }, CATEGORY_LABEL[it.category] || it.category)];
      if (it.failed === true) tags.push(h('span', { key: 'f', style: CSS.tagErr }, T.stFailed));
      else if (it.decision === 'deleted') tags.push(h('span', { key: 'x', style: CSS.tagWarn }, T.stDeleted));
      else if (undecided) tags.push(h('span', { key: 'u', style: CSS.tagWarn }, T.filterTodo));
      else if (it.decision === 'keepBoth') tags.push(h('span', { key: 'o', style: CSS.tagOk }, T.stOriginal));
      else if (it.lost) tags.push(h('span', { key: 'l', style: CSS.tagWarn }, T.stLost));
      else tags.push(h('span', { key: 's', style: CSS.tag }, T.stSlim));
      // 自定义标签（打在标题后面，一眼能看到）
      for (const n of myLabels) {
        tags.push(h('span', { key: 'tag:' + n, style: { ...CSS.chip, cursor: 'default', fontSize: 10, padding: '1px 6px' }, title: '自定义标签' },
          h('span', { style: { ...CSS.dot, background: tagColor(n), width: 6, height: 6 } }), n));
      }
      if (it.decision !== 'deleted' && it.customKeep) {
        tags.push(h('span', { key: 'ck', style: CSS.tagOk }, T.keepByCustom));
      }

      const headRow = h('div', { className: 'ak-card-head', style: CSS.cardHead, onClick: () => toggle(it.id), role: 'button', 'aria-expanded': expanded ? 'true' : 'false' },
        h('input', {
          type: 'checkbox',
          className: 'ak-select-box',
          style: CSS.batchSelect,
          checked: !!selected,
          'aria-label': `选择 ${it.title || it.id}`,
          onClick: (e) => e.stopPropagation(),
          onChange: (e) => onToggleSelect && onToggleSelect(!!e.target.checked),
        }),
        h('span', { style: CSS.caret }, expanded ? '▾' : '▸'),
        h('span', { style: CSS.cardTitle },
          h('span', null, it.title || it.id),
          backgroundTaskCount > 0
            ? h('button', {
                type: 'button',
                style: CSS.bgCount,
                title: `查看 ${backgroundTaskCount} 个后台任务对话`,
                'data-archive-keeper-bg-count': '1',
                onClick: (e) => { e.stopPropagation(); onBgToggle && onBgToggle(); },
                onKeyDown: (e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  e.stopPropagation();
                  onBgToggle && onBgToggle();
                },
              }, `（${backgroundTaskCount}）`)
            : null,
        ),
        ...tags,
      );

      const bgPanel = bgOpen
        ? h('div', { className: 'ak-reveal', style: CSS.bgPanel, 'data-archive-keeper-bg-panel': '1' },
            h('span', { style: { fontWeight: 600 } }, T.bgTaskCount(backgroundTaskCount)),
            h('span', { style: CSS.bgHint }, T.bgDeleteHint),
            h('button', {
              type: 'button',
              style: CSS.danger,
              disabled: isBusy,
              'data-archive-keeper-bg-delete': '1',
              onClick: () => onDeleteBackgroundTasks && onDeleteBackgroundTasks(),
            }, isBusy ? T.bgDeleting : T.bgDelete),
          )
        : null;

      if (!expanded) return h('div', { key: it.id, className: 'ak-card', style: CSS.card }, headRow, bgPanel);

      // ── 展开区 ──
      const actions = [];

      // 「引用开新对话」单独一行；紧挨着它的下方就是展开的输入框。
      const quoteButton = it.failed !== true && it.decision !== 'deleted' && hasDigestContent(it)
        ? h('button', {
            key: 'quote',
            type: 'button',
            style: CSS.quoteBtn,
            className: 'ak-pill-action',
            disabled: isBusy,
            'data-archive-keeper-quote-toggle': '1',
            title: T.quoteHint,
            onClick: () => onQuoteToggle && onQuoteToggle(),
          }, quoteOpen ? T.quoteClose : T.quoteOpen)
        : null;
      const quoteCurrentButton = it.failed !== true && it.decision !== 'deleted' && hasDigestContent(it)
        ? h('button', {
            key: 'quote-current',
            type: 'button',
            style: CSS.quoteBtnAlt,
            className: 'ak-pill-action',
            disabled: isBusy,
            'data-archive-keeper-quote-current': '1',
            title: T.quoteCurrentHint,
            onClick: () => onQuoteCurrent && onQuoteCurrent(),
          }, T.quoteCurrent)
        : null;

      if (it.failed === true) {
        // ── 提炼失败：只保留「删除」 ──
        // 用户要求（2026-10-04）：去掉「重新提炼」按钮 —— 提炼改为全自动，
        // 归档后宿主自己触发、失败也由宿主自动补跑，不该让用户手点。
        // 所以这里只如实说明「它失败了、为什么失败」，并给出唯一的处置：删除。
        actions.push(
          h('div', { key: 'fbox', style: CSS.failedBox },
            h('div', { style: { marginBottom: 6 } }, T.failedIntro),
            h('div', { style: { ...CSS.muted, fontSize: 12, marginBottom: 2 } },
              `${T.failedReason}：${it.failureReason || '未知'}`),
            it.failedAt
              ? h('div', { style: { ...CSS.muted, fontSize: 12, marginBottom: 2 } },
                  `${T.failedAt} ${fmtDate(it.failedAt)}`)
              : null,
            h('div', { style: { ...CSS.muted, fontSize: 12 } }, T.autoRetryNote),
          ),
          h('div', { key: 'fbtns', style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 } },
            h('button', {
              key: 'retry',
              style: CSS.primaryBtn,
              disabled: isBusy,
              onClick: () => retry && retry(it.id),
            }, T.retry),
            h('button', {
              key: 'dp',
              style: CSS.btnDanger,
              disabled: isBusy,
              title: T.dropFailedHint,
              onClick: () => dropFailed(it.id),
            }, T.dropFailed),
          ),
        );
      } else if (it.decision === 'deleted') {

        // ── 已删除：支持单条恢复，或只清空这一条的回收站内容 ──
        const backTo = it.prevDecision === 'keepSummary' ? T.stSlim : T.stOriginal;
        actions.push(
          h('span', { key: 'st', style: { ...CSS.muted, fontSize: 12 } },
            `${T.stDeleted}${it.deletedAt ? ` · ${fmtDate(it.deletedAt)}` : ''} · ${T.prevWas}：${backTo}`),
          it.canRestoreDeleted
            ? h('button', { key: 'rd', style: CSS.primaryBtn, disabled: isBusy, onClick: () => restoreDeleted(it.id) },
                isBusy ? T.restoring : `${T.restoreDeleted}（→ ${backTo}）`)
            : h('span', { key: 'nb', style: { ...CSS.muted, fontSize: 12 } }, '回收站已清空，无法恢复'),
          h('button', {
            key: 'pd',
            style: CSS.danger,
            disabled: isBusy,
            title: T.deleteAllHint,
            onClick: () => hardDelete(it.id, true),
          }, T.hardDelete),
        );
      } else if (undecided) {
        actions.push(
          h('div', { key: 'opts', style: { flex: '1 1 100%' } },
            h('div', { style: CSS.choiceRow },
              h('button', { className: 'ak-choice', 'data-ak-action': 'choice', style: CSS.choiceBtn, disabled: isBusy, onClick: () => decide(it.id, 'keepBoth') }, T.keepBoth),
              h('button', { className: 'ak-choice', 'data-ak-action': 'choice', style: CSS.choiceBtn, disabled: isBusy, onClick: () => setPendingSlim(it.id) }, T.keepSummary),
              h('button', { className: 'ak-choice ak-choice-danger', 'data-ak-action': 'choice-danger', style: CSS.choiceDanger, disabled: isBusy, onClick: () => hardDelete(it.id) }, T.hardDelete),
            ),
            pendingSlim
              ? h('div', { style: CSS.confirmRow },
                  h('span', { style: { ...CSS.hint, marginBottom: 0 } }, T.confirmSlim),
                  h('button', { style: CSS.danger, disabled: isBusy, onClick: () => decide(it.id, 'keepSummary') }, T.confirm),
                  h('button', { style: CSS.btn, onClick: () => setPendingSlim(null) }, T.cancel),
                )
              : h('div', { style: { ...CSS.hint, marginTop: 8, marginBottom: 0 } }, T.keepBothHint),
          ),
        );
      } else if (it.decision === 'keepBoth') {
        // 已保留·原文在 → 可转为「只留摘要」，或「彻底删除」
        actions.push(
          h('span', { key: 'st', style: { ...CSS.muted, fontSize: 12 } }, `${T.decidedHint}：${T.keepBoth}`),
          pendingSlim
            ? h('span', { key: 'cf', style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
                h('span', { style: { ...CSS.muted, fontSize: 12 } }, T.confirmSlim),
                h('button', { style: CSS.danger, disabled: isBusy, onClick: () => decide(it.id, 'keepSummary') }, T.confirm),
                h('button', { style: CSS.btn, onClick: () => setPendingSlim(null) }, T.cancel),
              )
            : h('button', { key: 'slim', style: CSS.btn, disabled: isBusy, onClick: () => setPendingSlim(it.id) }, T.keepSummary),
          h('button', { key: 'hd', style: CSS.danger, disabled: isBusy, onClick: () => hardDelete(it.id) },
            isBusy ? T.hardDeleting : T.hardDelete),
        );
      } else {
        // 已保留·已精简 → 能恢复就显示恢复，并可「彻底删除」
        actions.push(
          h('span', { key: 'st', style: { ...CSS.muted, fontSize: 12 } }, `${T.decidedHint}：${T.keepSummary}`),
          it.canRestore
            ? h('button', { key: 'rs', style: CSS.primaryBtn, disabled: isBusy, onClick: () => restore(it.id) }, isBusy ? T.restoring : T.restore)
            : h('span', { key: 'nb', style: { ...CSS.muted, fontSize: 12 } }, it.lost ? '回收站里已无副本' : '回收站里没有可恢复的副本'),
          h('button', { key: 'hd', style: CSS.danger, disabled: isBusy, onClick: () => hardDelete(it.id) },
            isBusy ? T.hardDeleting : T.hardDelete),
        );
      }

      const details = h(React.Fragment, { key: 'details' },
        section(T.keyPoints, it.keyPoints),
        section(T.decisions, it.decisions),
        section(T.facts, it.facts),
        section(T.deliverables, it.deliverables),
        section(T.openThreads, it.openThreads),
        section(T.obsolete, it.obsolete),
      );
      const quoteBlock = h(React.Fragment, { key: 'quote' },
        quoteButton || quoteCurrentButton
          ? h('div', { style: CSS.quoteActions }, quoteButton, quoteCurrentButton)
          : null,
        quoteOpen
          ? h(NewChatComposer, {
              key: 'quote-composer',
              item: it,
              ctx,
              sourceSessionId,
              onClose: () => onQuoteToggle && onQuoteToggle(),
              onSent: () => onQuoteSent && onQuoteSent(),
            })
          : null,
      );

      const purgeChecked = !!(purgePick && purgePick[it.id]);
      const deleteOption = it.failed !== true && it.decision !== 'deleted'
        ? h('label', {
            className: 'ak-delete-option',
            style: CSS.deleteOption,
            title: T.deleteAllHint,
            'data-ak-action': 'delete-option',
          },
          h('input', {
            type: 'checkbox',
            className: 'ak-delete-check',
            style: CSS.deleteCheckbox,
            checked: purgeChecked,
            onChange: (event) => onTogglePurge && onTogglePurge(it.id, !!event.target.checked),
          }),
          h('span', { style: CSS.deleteOptionText },
            h('strong', { style: CSS.deleteOptionTitle }, T.deleteAllLabel),
            h('span', { style: CSS.deleteOptionHint }, purgeChecked ? T.deleteAllOnHint : T.deleteAllHint),
          ),
        )
        : null;

      return h('div', { key: it.id, className: 'ak-card', style: CSS.card },
        headRow,
        bgPanel,
        h('div', { className: 'ak-reveal', style: CSS.cardBody },
          it.summary ? h('div', { style: CSS.summary }, it.summary) : null,
          h('div', { style: { ...CSS.muted, fontSize: 10.5 } },
            `${fmtDate(it.createdAt)} · ${it.userTurnCount} ${T.userTurns}` +
            (it.trashedAt ? ` · ${T.stSlim} ${fmtDate(it.trashedAt)}` : '') +
            (it.fileExists ? ` · ${fmtSize(it.fileSize)}` : ''),
          ),
          quoteBlock,
          details,
          h('div', { style: CSS.actions }, ...actions),
          deleteOption,
        ),
      );
    }

    /**
     * 对话头部工具条上的入口按钮 + 面板。
     *
     * 座位是 `conversation.session.header.utilities`（list-kind, scope: session），
     * 即每个对话头部右侧那排工具按钮 —— 满足「每个对话都有」。
     */
    function createArchiveKeeperButton(ctx) {
      return function ArchiveKeeperButton(props) {
      const [open, setOpen] = React.useState(false);
      const [uiStyle, setUiStyleState] = React.useState(() => readUiStyle());
      const boxRef = React.useRef(null);
      CSS = uiStyle === 'dark' ? CSS_MIST : CSS_DSHGO;
      const setUiStyle = (style) => {
        setUiStyleState(style);
        saveUiStyle(style);
      };

      React.useEffect(() => {
        const openPanel = () => setOpen(true);
        window.addEventListener('archive-keeper:open', openPanel);
        return () => window.removeEventListener('archive-keeper:open', openPanel);
      }, []);

      // 非用户对话（origin=subagent）完全不显示入口，也不响应任何归档操作。
      const currentSessionId = props && props.sessionId;
      let currentSummary = null;
      try {
        const sessions = ctx.get('sessions');
        currentSummary = currentSessionId ? sessions.list.getSnapshot().byId[currentSessionId] : null;
      } catch { /* ignore */ }
      React.useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
          if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
        };
        const onKey = (e) => {
          if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
          document.removeEventListener('mousedown', onDown);
          document.removeEventListener('keydown', onKey);
        };
      }, [open]);

      if (MNEMON_INTERNAL_RE.test(String(currentSessionId || ''))) return null;
      if (currentSummary && currentSummary.origin === 'subagent') return null;

      return h('div', { ref: boxRef, style: { position: 'relative', display: 'inline-flex' } },
        h('button', {
          type: 'button', title: T.view, 'aria-label': T.view,
          'aria-expanded': open ? 'true' : 'false',
          onClick: () => setOpen((v) => !v),
          style: CSS.trigger,
        }, h('span', null, T.view)),
        open ? h('div', { className: 'ak-panel ak-scroll', style: CSS.popover, 'data-archive-keeper-shell': '1', 'data-archive-keeper-style': uiStyle }, h(ArchiveKeeperView, { ctx, sessionId: props && props.sessionId, uiStyle, setUiStyle })) : null,
      );
      };
    }

    // ── 注册进对话头部工具条 ───────────────────────────────────────────
    // `inject` 必须导出：cordis 靠它声明本插件依赖的服务，等服务就绪才调 apply。
    // 少了它，apply 会在 `slots` 还没挂上时被调用，注册失败 → fiber 进入 failed，
    // 前端 boot 检查就会报 “web boot: 1 entry did not activate / dsh-archive-keeper: failed”。
    // 第一方客户端插件（ui-trajectory / ui-sidebar-files / ui-plan …）全都导出 apply + inject。
    const inject = ['slots'];

    function apply(ctx) {
      // 动效/悬停/滚动条只在面板内生效；离开插件时一并移除。
      let disposeStyle = null;
      if (typeof document !== 'undefined' && typeof ctx.effect === 'function') {
        disposeStyle = ctx.effect(() => {
          let style = document.querySelector('style[data-archive-keeper-ui]');
          if (!style) {
            style = document.createElement('style');
            style.setAttribute('data-archive-keeper-ui', '1');
            document.head.appendChild(style);
          }
          style.textContent = UI_CSS;
          return () => { style.remove(); };
        }, 'archive-keeper: interface styles');
      }

      // 只在宿主真的声明了这条座位时才注册（headless/tui 没有 ⇒ 不激活）。
      const disposeSlots = ctx.slots.inject('conversation.session.header.utilities', () =>
        ctx.slots.register(
          { name: 'conversation.session.header.utilities', id: VIEW_ID, order: 50 },
          createArchiveKeeperButton(ctx),
        ),
      );
      const disposeComposerBridge = ctx.slots.inject('conversation.input.overlay', () =>
        ctx.slots.register(
          { name: 'conversation.input.overlay', id: 'archive-keeper.quote-bridge', order: 120 },
          ComposerBridge,
        ),
      );
      const disposeMemoryPage = ctx.slots.inject('main', () =>
        ctx.slots.register(
          { name: 'main', key: 'archive-memory' },
          () => h(MemoryGraphPage, { ctx }),
        ),
      );
      const disposeMemorySidebar = ctx.slots.inject('sidebar.panellist.actions', () =>
        ctx.slots.register(
          { name: 'sidebar.panellist.actions', id: 'archive-keeper.memory-graph', order: 70, label: T.memoryGraph },
          () => h(MemorySidebarAction, { ctx }),
        ),
      );
      return () => {
        try { disposeSlots?.(); } catch { /* ignore */ }
        try { disposeComposerBridge?.(); } catch { /* ignore */ }
        try { disposeMemoryPage?.(); } catch { /* ignore */ }
        try { disposeMemorySidebar?.(); } catch { /* ignore */ }
        try { disposeStyle?.(); } catch { /* ignore */ }
      };
    }

    exports.apply = apply;
    exports.inject = inject;

    return module.exports;
  },
});
