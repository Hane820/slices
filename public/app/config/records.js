/* config/records.js — 记录页与 PDF */
/* 改右边的文字即可；左边是定位用的原文，不要改。 */
(function(){
  var T = window.OLText;
  if(!T || typeof T.register !== "function") return;

  T.register('records', {
    '切换 ▾': '切换 ▾',
    '多': '多',
    '少': '少',
    '手账': '手账',
    '近两周还没有记录。': '近两周还没有记录。',
    '还没有记录。勾一个待办、写两句话，这里就会出现。': '还没有记录。勾一个待办、写两句话，这里就会出现。',
    '那天': '那天',
  });

  /* ===== 英文语义 key · 记录 / 月历 / 时间轴（第一批迁移：index.html 静态文案） ===== */
  T.register('records', {
    'records.page.title': '生活记录',
    'records.page.subtitle': '往前是计划，往后是记录。',
    'records.empty.main': '还没有记录。勾一个待办、写两句话，这里就会出现。',
    'records.empty.recent': '近两周还没有记录。',
    'records.label.thatDay': '那天',
    'records.label.note': '手账',
    'records.legend.less': '少',
    'records.legend.more': '多',
    'records.action.toggle': '切换 ▾',
    'records.action.exportPdf': '导出 PDF ↗',
    'records.tab.plan': '计划',
    'records.tab.timeline': '时间轴',
    'records.tab.month': '月历',
    'records.tab.item': '项目',
    'records.tab.diet': '饮食',
    'records.field.date': '给哪一天',
    'records.placeholder.planInput': '那天要做什么',
    'records.section.plans': '定好的事',
    'records.action.loadMore': '加载更早的记录',
    'records.action.thisMonth': '今',
    'records.hint.heatLegend': '颜色越深，那天记的东西越多。点上面的类型可以只看某几类。',
    'records.section.heatmap': '热力图',
    'records.hint.mark': '点日期可以标记这一天，也能看到那天做了什么。',
    'records.filter.recent2w': '近两周',
    'records.section.recent': '最近',
  });

  /* ===== 英文语义 key · 第二批迁移（JS 动态文案：时间轴 / 月历 / 日期详情 / 项目） ===== */
  T.register('records', {
    /* 类目名（时间轴行标签、日志流 kind、月历筛选共用；「健身」筛选与「训练」类目同名异义，各自独立） */
    'records.cat.task': '任务',
    'records.cat.plan': '计划',
    'records.cat.gym': '训练',
    'records.cat.study': '学习',
    'records.cat.decided': '定了',
    'records.cat.focus': '重点',
    'records.cat.flash': '灵光',
    'records.label.done': '完成',
    'records.label.did': '做了',
    'records.label.decidedThen': '当时定了',
    'records.label.mark': '标记',
    'records.label.noParts': '未记部位',
    'records.label.noDuration': '未记时长',
    /* 筛选豆（v 是业务值不迁移，只迁移显示名） */
    'records.filter.all': '全部',
    'records.filter.todo': '待办',
    'records.filter.gym': '健身',
    /* 当日摘要 */
    'records.sum.done': '完成 {n} 件',
    'records.sum.focusMin': '重点 {n} 分钟',
    'records.sum.focusN': '重点 {n} 条',
    'records.sum.flash': '灵光 {n} 条',
    'records.sum.mark': '标记 · {list}',
    /* 数字与日期格式 */
    'records.sep': ' · ',
    'records.fmt.minutes': '{n} 分钟',
    'records.fmt.minutesDot': '{n} 分钟 · ',
    'records.fmt.items': '{n} 项',
    'records.fmt.days': '{n} 天',
    'records.fmt.times': '{n} 次',
    'records.fmt.andMore': ' 等 {n} 件',
    'records.fmt.optYear': '{y}年',
    'records.fmt.optMonth': '{m} 月',
    'records.fmt.calTitle': '{y} 年 {m} 月',
    'records.fmt.recordedDays': '记录了 {n} 天',
    'records.fmt.sheetTitle': '{m} 月 {d} 日 · {wd}',
    'records.fmt.twoWeekSum': '近两周 {n} 次 · 合计 {t} {unit}',
    'records.stat.last7': '最近 7 天',
    /* 空状态与兜底 */
    'records.empty.thatDay': '还没有内容',
    'records.empty.none': '还没有',
    'records.empty.noItems': '还没有项目',
    'records.empty.noItemsHint': '还没有项目。去设置 → 今日重点加一条，这里会自动跟着出现。',
    'records.empty.noItemsPicker': '还没有项目。去设置 → 今日重点加一条。',
    'records.empty.monthBlank': '这个月还是空白的',
    'records.pen.unnamed': '未命名',
    'records.item.defaultTitle': '记了一次',
    /* 日期详情弹层 */
    'records.hint.today': '今天。',
    'records.hint.dayDetail': '可以补标记，也可以看看那天做了什么。',
    'records.field.marks': '这一天的标记（点一下加入/取消，长按可改）',
    'records.field.oneLine': '一句话',
    'records.field.dayWhat': '那天做了什么',
    'records.placeholder.note': '那天过得怎么样',
    'records.action.clearMarks': '擦掉标记',
    'records.action.save': '保存',
    /* 项目视图 */
    'records.hint.itemEdit': '点记录可以改或删',
    'records.title.itemPicker': '看哪个项目',
    'records.hint.itemPicker': '列表跟着「今日重点」走，在设置里增删改。',
    'records.item.noGoal': '不设目标',
    'records.item.viewing': '正在看',
    'records.action.dismiss': '关掉',
    'records.action.loadMoreN': '加载更早的记录（还有 {n} 天）',
  });
})();
