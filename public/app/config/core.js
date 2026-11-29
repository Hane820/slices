/* config/core.js — core.js 工具区（时长/目标/问候/日期/月历选择器）
 * 左边是语义 key（不要改），右边是屏幕上显示的文字（要改就改这里）。
 * 来源：B2-f 审计报告 docs/core-b2f-audit.md C-001~004、007~008、035~042、050~051。
 * 星期简称/全称复用 config/common.js 的 common.weekday* 与 common.weekdayFull*，不在此重复注册。
 * 注意：「小时」「次」等单位中用于 === 比较或落库的值是数据不是文案，永不注册。 */
(function(){
  var T = window.OLText;
  if(!T || typeof T.register !== "function") return;

  T.register('core', {
    /* 时长与计数（durText / focusLogText 输出的固定部分，数字由调用方拼接） */
    'core.fmt.min': ' 分钟',
    'core.fmt.minPart': ' 分 ',
    'core.fmt.sec': ' 秒',
    'core.fmt.times': ' 次',

    /* 重点卡目标行（unit 来自预设数据，插值输出，textContent 渲染） */
    'core.focus.goal': '目标 {n} {u}',

    /* 头部问候（renderHeader 按时段取一条） */
    'core.greet.morning': '早上好',
    'core.greet.noon': '中午好',
    'core.greet.afternoon': '下午好',
    'core.greet.evening': '晚上好',
    'core.greet.lateNight': '还没睡',

    /* 头部日期行：如「11月29日 · 周日」（w 由 common.weekdayFull 查得） */
    'core.header.date': '{m}月{d}日 · {w}',

    /* 月历选择器标题（OLDatePicker.paint，textContent）：如「2026 年 1 月」 */
    'core.picker.monthTitle': '{y} 年 {m} 月',
  });

  /* ===== B2-f-2：core.js 记录弹层（openLogSheet）兜底文案 =====
   * 日期/时间/时长 chip/删除/取消是裸拼进 HTML 的固定词 → 调用方用 UH()；
   * 快捷时长/时长（分钟）/标签/备注/可留空/保存是 esc(cfg.x || 兜底) 的兜底值
   * → 调用方用 U() 取文本、esc() 统一转义，不重复转义。
   * 「标签」沿用现有界面用词；旧式中文 key 无法经 U() 查询（U 只查 messages 不查 legacy），
   * 故按英文语义 key 新建，文字不变。 */
  T.register('core', {
    'core.logsheet.date': '日期',
    'core.logsheet.time': '时间',
    'core.logsheet.quickLabel': '快捷时长',
    'core.logsheet.oneHour': '1 小时',
    'core.logsheet.minutesLabel': '时长（分钟）',
    'core.logsheet.tagLabel': '标签',
    'core.logsheet.note': '备注',
    'core.logsheet.notePh': '可留空',
  });

  /* ===== B2-f-3：core.js 配置导入预览面板（importConfigPreview / ciStatsLines /
   * openImportSheet / renderImportSheetBody）固定文案 =====
   * 裸拼进 HTML 的 → 调用方 UH()；纯文本路径（esc() 之前 / textContent）→ 调用方 U()。
   * 弹层标题复用 settings.data.importConfig.title（同名同义），取消复用 common.action.cancel。
   * 冲突/统计里的数字、文件名、导出日期、插件名都是数据，走 {n}/{name}/{d} 插值参数，
   * 不变成 key。 */
  T.register('core', {
    /* 副标题（fileLabel，纯文本、稍后统一 esc）：「来自 xxx.cfg · 导出于 2026-01-01」 */
    'core.import.fromPrefix': '来自 {name}',
    'core.import.noFileName': '配置文件',
    'core.import.exportedAt': ' · 导出于 {d}',

    /* 统计四行（t 主文案 + sub 说明） */
    'core.import.statAdd': '新增 {n} 条',
    'core.import.statAddSub': '导入文件里有、本机没有的定义与重点/菜单项，追加到末尾',
    'core.import.statConflict': '冲突 {n} 条',
    'core.import.statConflictSub': '两边都有但内容不同，逐条选择：用导入版还是保留本机',
    'core.import.statSame': '相同跳过 {n} 条',
    'core.import.statSameSub': '两边完全一样，不用动',
    'core.import.statKeepLocal': '保留本机 {n} 条',
    'core.import.statKeepLocalSub': '本机有、导入文件里没有，不会被删',

    /* 设置与插件摘要（设置项名、插件名是数据，join 拼在固定前缀后面） */
    'core.import.settingsChanged': '设置变更：',
    'core.import.pluginUpdates': '插件开关更新 {n} 个',
    'core.import.pluginAdds': '补上缺失插件 {n} 个',
    'core.import.mealSlotsReplaced': '餐次清单按导入文件整体替换',
    'core.import.noSettingsChange': '设置与插件：无变更',
    'core.import.noSettingsChangeSub': '文件没提供的设置保持本机原样',

    /* 插件逐项行（onoff 状态值 + 逐项标题/说明） */
    'core.import.on': '开',
    'core.import.off': '关',
    'core.import.pluginUpdateItem': '插件开关更新：',
    'core.import.localLabel': '本机：',
    'core.import.afterImport': ' → 导入后：',
    'core.import.pluginAddItem': '补上缺失插件：',
    'core.import.pluginAddSub': '本机没有这个插件 → 导入后状态：',

    /* 弹层骨架与冲突区（拼 HTML，调用方 UH()） */
    'core.import.confirmBtn': '确认导入',
    'core.import.noEffectHint': '所有冲突都保留本机，且没有其他变化——确认不会改任何数据。',
    'core.import.conflictSection': '冲突（逐条选择）',
    'core.import.incomingLabel': '导入：',
    'core.import.keepLocal': '保留本机',
    'core.import.useIncoming': '用导入版',
    'core.import.conflictFoot': '每一条冲突都必须选过才提交；默认保留本机。',
    'core.import.nothingToDoHint': '导入文件和本机配置一致，没有什么要导入的。直接关闭就行。',

    /* 确认按钮三态（textContent 渲染，调用方 U()） */
    'core.import.okDisabled': '没有要导入的变更',
    'core.import.okDisabledKeep': '没有要导入的变更（冲突均保留本机）',
  });

  /* ===== B2-f-4：core.js 恢复备份弹窗（importJSON → openModal，textContent 渲染）=====
   * openModal 的 title/message 全走 textContent，全部用 U()；\n 保留原样。
   * 备份条数 n 与导出日期是数据，走 {n} 插值或原样拼接。 */
  T.register('core', {
    'core.restore.title': '确认恢复',
    'core.restore.msgPrefix': '这份备份有 {n}',
    'core.restore.msgMid': ' 条数据，导出于 ',
    'core.restore.unknownDate': '未知日期',
    'core.restore.msgTail': '。\n恢复会覆盖这台设备上的现有数据；当前数据会先自动存一份到本地，误操作还有退路。',
    'core.restore.okBtn': '恢复',
  });

  /* ===== B2-f-5：core.js PDF 报告与面板 =====
   * 拼进 HTML 的固定词 → 调用方 UH()；纯文本行（rows.push / stats 数组 / 兜底值）→ U()。
   * 月历表头/热力图表头星期复用 core.js 的 olWeekdayShort()（B2-f-1 已建，common.weekday.*）。
   * 月历标题复用 core.picker.monthTitle（同为「{y} 年 {m} 月」日历标题，同名同义）；
   * 「N 月 N 日」日期行在日页标题与报告副标题两处同文同义，共用 core.pdf.dateMD。
   * 图例少/多、笔名兜底、未记时长、统计「次」复用 records.* 与 core.fmt.times。
   * 分类名/单位（完成/件、记录/条）只做展示（records 页与 PDF 双宿主、无比较逻辑），可迁移；
   * 数字、日期、笔名、插件名等数据一律走插值参数，不变成 key。 */
  T.register('core', {
    /* 热力图两张概览分类（heatCats，records 页与 PDF 共用） */
    'core.heat.done': '完成',
    'core.heat.unitDone': '件',
    'core.heat.records': '记录',
    'core.heat.unitRecords': '条',
    'core.heat.totalPrefix': '共 {n} ',
    'core.heat.daysSuffix': ' · {n} 天有记录',

    /* 统计小结（pdfStatsHtml） */
    'core.pdf.statsTitle': '这段时间',
    'core.pdf.statMark': '标记',
    'core.pdf.statDone': '勾完',
    'core.pdf.statTrain': '训练',
    'core.pdf.statStudy': '学习',
    'core.pdf.statNote': '手账',
    'core.pdf.statPlan': '计划',
    'core.pdf.unitDays': ' 天',
    'core.pdf.unitMinutes': ' 分',
    'core.pdf.unitNotes': ' 篇',
    'core.pdf.unitPlans': ' 件',
    'core.pdf.tidePrefix': '潮汐：',
    'core.pdf.noMarks': '这段时间没有标记',

    /* 每天时间轴（pdfDayHtml）行标签与日期行 */
    'core.pdf.dateMD': '{m} 月 {d} 日',
    'core.pdf.rowMark': '标记',
    'core.pdf.rowDone': '完成',
    'core.pdf.rowPlan': '计划',
    'core.pdf.rowTrain': '训练',
    'core.pdf.rowStudy': '学习',
    'core.pdf.rowDecide': '定了',
    'core.pdf.rowNote': '手账',
    'core.pdf.dayEmpty': '这天没有记录。',

    /* 报告骨架（buildPdfReport） */
    'core.pdf.reportTitle': '地球online · 生活记录',
    'core.pdf.subRecDays': ' · 有记录 {n} 天 · 导出于 ',
    'core.pdf.sectionCalendar': '潮汐月历',
    'core.pdf.sectionHeatmap': '热力图',
    'core.pdf.sectionDays': '每天记了什么',
    'core.pdf.emptyText': '这段时间没有记录，空白也算一种记录。',
    'core.pdf.foot': '地球online · 数据只在你这台设备上 · 全部内容本地生成',

    /* 导出面板（openPdfPanel） */
    'core.pdf.panelDesc': '把月历、时间轴和小结打成一份。生成后在打印窗口选「存储为 PDF」，手机上用分享里的「打印」。',
    'core.pdf.fromLabel': '从',
    'core.pdf.toLabel': '到',
    'core.pdf.includeLabel': '里面放什么',
    'core.pdf.optCalendar': '潮汐月历',
    'core.pdf.optDays': '每天的时间轴记录',
    'core.pdf.optStats': '统计小结',
    'core.pdf.makeBtn': '生成预览',
  });
})();
