/* config/diet.js — 饮食记录 */
/* 改右边的文字即可；左边是定位用的原文，不要改。 */
(function(){
  var T = window.OLText;
  if(!T || typeof T.register !== "function") return;

  T.register('diet', {
    '今天的记录见上面「今日饮食」，同样可以编辑删除。': '今天的记录见上面「今日饮食」，同样可以编辑删除。',
  });

  /* ===== 英文语义 key · 饮食记录（第二批迁移：JS 渲染文案） ===== */
  T.register('diet', {
    'diet.hint.history': '今天的记录见上面「今日饮食」，同样可以编辑删除。',
  });

  /* ===== 英文语义 key · 饮食记录（第四批迁移：diet.js 全量） ===== */
  T.register('diet', {
    /* 时长单位（dietDur，仅显示用） */
    'diet.dur.min': '{n}分钟',
    'diet.dur.hourMin': '{h}小时{m}分',
    /* 摘要行 dietSummaryLine */
    'diet.empty.noFood': '没填食物',
    'diet.warn.invalidCount': '{n} 条记录时间无效，未计入时间统计',
    'diet.empty.noRecords': '这天没有进食记录',
    'diet.sum.line': '第一顿 {a} · 最后一顿 {b} · 进食窗口 {c}',
    'diet.sum.oneMeal': '—（只有一餐）',
    'diet.sum.gaps': '间隔 {list}',
    /* 今日概览卡 */
    'diet.k.first': '第一顿',
    'diet.k.last': '最后一顿',
    'diet.k.window': '进食窗口',
    'diet.live.sinceLast': '距上一顿约 {d}（实时估算，吃过下一顿才会确认完整间隔）',
    'diet.warn.todayInvalid': '今天有 {n} 条记录时间无效，未计入以上计算',
    'diet.tip.health': '只做作息观察：进食窗口不等于摄入热量，也不构成健康建议。',
    /* 区块与列表 */
    'diet.sec.today': '今日饮食',
    'diet.label.slots': '餐次',
    'diet.empty.today': '今天还没记，下面随手添一条。',
    'diet.slot.unassigned': '未分餐次',
    'diet.warn.invalidTime': '时间无效',
    'diet.action.edit': '编辑',
    'diet.action.delete': '删除',
    'diet.confirm.deleteTitle': '删除这条进食记录？',
    'diet.confirm.deleteBody': '记录会从存档里删掉，不影响其他数据。',
    /* 添加进食表单 */
    'diet.sec.add': '添加进食',
    'diet.action.copyLast': '复制上一餐',
    'diet.label.time': '时间',
    'diet.label.foodsWithPortion': '吃了什么（份量可空）',
    'diet.label.foods': '吃了什么',
    'diet.action.addFood': '+ 再吃一样',
    'diet.label.noteOptional': '备注（可选）',
    'diet.label.note': '备注',
    'diet.ph.noteExample': '比如：和朋友一起吃的',
    'diet.ph.optional': '可留空',
    'diet.ph.food': '食物',
    'diet.ph.portion': '份量（可空）',
    'diet.action.logMeal': '记下这一餐',
    /* 历史与统计 */
    'diet.sec.history': '历史与统计',
    'diet.hist.today': '（今天）',
    'diet.chip.meals': '{n}餐',
    'diet.stats.title': '最近 7 天（只统计已结束且无异常的日子）',
    'diet.stats.avgWindow': '平均进食窗口',
    'diet.stats.avgFirst': '平均第一顿',
    'diet.stats.avgLast': '平均最后一顿',
    'diet.stats.completeDays': '完整记录天数',
    'diet.stats.tip': '带 ! 的那天有无效记录，未纳入平均；进食窗口只是作息观察，不构成健康建议。',
    /* 编辑弹层 */
    'diet.edit.title': '编辑这条进食',
    'diet.action.save': '保存',
    /* 餐次自定义弹层（默认餐次数组是数据值，不在此注册） */
    'diet.slots.hint': '早餐、午餐、晚餐、加餐都能改',
    'diet.ph.newSlot': '新餐次，比如：下午茶',
    'diet.action.done': '好了',
  });
})();
