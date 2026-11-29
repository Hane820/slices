/* config/today.js — 今日页（分区标题、入口按钮、激励文案）
 * 左边是语义 key（不要改），右边是屏幕上显示的文字（要改就改这里）。
 * 第一批只登记 index.html 里用到的 key；批次三里 JS 渲染的文案再往这里补。
 * 旧的 config/home.js 仍按中文 key 管理首页其余文案，等批次三统一并入本文件。 */
(function(){
  var T = window.OLText;
  if(!T || typeof T.register !== "function") return;

  T.register('today', {
    'today.greeting.morning': '早上好',
    'today.section.schedule': '今天的安排',
    'today.placeholder.flash': '随手记',
    'today.hint.flash': '随手写，松手自动存',
    'today.action.saveFlash': '记下来',
  });

  /* ===== 英文语义 key · 今日页（第二批迁移：JS 渲染文案） ===== */
  T.register('today', {
    'today.empty.tasksExpand': '点一下展开，回到今天的事',
    'today.action.addFocus': '新建',
    'today.action.editFocus': '设置',
    'today.empty.planEmpty': '还没有定过计划。选好日期，在下面输入一行就行。',
    'today.label.dueToday': '今天到期',
    'today.remind.planPrefix': '今天的安排：',
    'today.action.goPlanShort': '去计划',
    'today.card.tasks': '待办事项',
    'today.empty.tasks': '还没有待办，点下面加一条。',
    'today.placeholder.task': '要做什么',
    'today.section.routine': '每天重复',
    'today.empty.routine': '还没有每天重复的事，下面加一条。',
    'today.action.addRoutine': '加一条重复',
    'today.repeat.once': '不重复',
    'today.repeat.daily': '每天',
    'today.repeat.weekly': '每周',
    'today.repeat.weekPrefix': '每周',
  });

  /* ===== 第二批迁移 · 今日页（待办清单 / 计划 / 日程 / 记录表单） ===== */
  T.register('today', {
    /* 待办清单：到期徽标与空态 */
    'today.label.overdueDays': '逾期 {n} 天',
    'today.label.dueTodayTag': '今天到期',
    'today.label.dueTomorrow': '明天到期',
    'today.label.dueDate': '{m} 月 {d} 日到期',
    'today.empty.groupDone': '这一组都做完了',
    'today.empty.must': '没有赶时间的事',
    'today.empty.want': '今天还没想好要做什么',
    'today.empty.routineCat': '还没有每天要做的事',
    'today.action.addTaskInline': '加一条',
    'today.action.expandTasks': '展开待办',
    'today.action.foldTasks': '收起待办',
    'today.label.routineResetSuffix': '，{h} 点清零',
    'today.label.onceTask': '一次性任务',

    /* 操作菜单（任务 / 计划共用编辑、删除两词） */
    'today.menu.edit': '编辑',
    'today.menu.editTaskSub': '改名字、重复方式、时长、备注',
    'today.menu.postpone': '延期到明天',
    'today.menu.postponeSub': '不改内容，只往后推一天',
    'today.menu.postponePlan': '推到明天',
    'today.menu.postponePlanSub': '不改内容，只换一天',
    'today.menu.skipToday': '今天跳过',
    'today.menu.skipTodaySub': '今天不显示这条，下次照常',
    'today.action.delete': '删除',
    'today.menu.deleteSub': '删掉之后找不回来',
    'today.menu.editPlanSub': '改日期、内容和备注',
    'today.menu.deletePlanSub': '删掉之后找不回来',

    /* 确认框 */
    'today.confirm.deleteTaskTitle': '删掉「{name}」？',
    'today.confirm.deleteTaskBody': '这条会从清单里消失，历史记录保留。',
    'today.confirm.deleteLogTitle': '删掉这条记录？',
    'today.confirm.deleteLogBody': '这条会消失，那天的统计也跟着变。',
    'today.confirm.deletePlanTitle': '删掉「{name}」？',
    'today.confirm.deletePlanBody': '这条计划会消失。',
    'today.confirm.deletePlanShortTitle': '删掉这条计划？',
    'today.confirm.deletePlanShortBody': '找不回来了。',
    'today.confirm.deleteSchTitle': '删掉这条安排？',
    'today.confirm.deleteSchBody': '只是不再显示，已经过去的记录不受影响。',

    /* 任务编辑表单 */
    'today.sheet.editTask': '编辑这条',
    'today.field.content': '内容',
    'today.field.repeat': '重复',
    'today.field.dueDate': '截止日期',
    'today.field.duration': '专注时长',
    'today.unit.minute': '分',
    'today.unit.second': '秒',
    'today.field.note': '备注',
    'today.action.cancel': '取消',
    'today.action.save': '保存',

    /* 重点记录表单 */
    'today.log.newPrefix': '记一次 · ',
    'today.log.editPrefix': '改这条 · ',
    'today.log.subMinutes': '填分钟就行，卡片会按小时显示。',
    'today.log.subDetail': '多久、做了什么，感觉随口写一句就行。',
    'today.log.countSub': '一次算 1 {unit}，数字改大就是这次记好几个。',
    'today.field.minutes': '几分钟',
    'today.field.feel': '感觉',
    'today.field.feelPlaceholder': '做完什么感觉，可留空',
    'today.action.logIt': '记上',
    'today.field.whatMulti': '做了什么（可多选）',
    'today.field.what': '做了什么',
    'today.field.whatPlaceholder': '跑步 / 背单词…（可留空）',
    'today.field.optional': '可留空',
    'today.option.oneEntry': '记了一笔',
    'today.field.countLabel': '几{unit}',
    'today.label.quickCount': '快捷数量',
    'today.msg.needCount': '填一下数量',

    /* 计划：倒计时与快捷日期 */
    'today.label.pastDays': '已过 {n} 天',
    'today.label.today': '就是今天',
    'today.label.tomorrow': '明天',
    'today.label.dayAfter': '后天',
    'today.label.leftDays': '还有 {n} 天',
    'today.quick.tomorrow': '明天',
    'today.quick.in3Days': '3 天后',
    'today.quick.in7Days': '7 天后',
    'today.action.hideDone': '隐藏已完成',
    'today.action.showDone': '显示已完成',
    'today.label.monthDay': '{m} 月 {d} 日',
    'today.label.planAt': '定在 {date} · {when}',

    /* 计划编辑表单 */
    'today.sheet.editPlan': '改这条计划',
    'today.field.whichDay': '哪一天',
    'today.field.whatDo': '做什么',

    /* 到期计划分组 */
    'today.label.dueCount': '{n} 件',
    'today.label.overdueShort': '逾期 {n} 天',
    'today.label.todayShort': '今天',

    /* 日程 */
    'today.label.scheduleLeft': '还有 {h} 小时 {m} 分',
    'today.label.scheduleLeftMin': '{n} 分钟',
    'today.label.now': '就是现在',
    'today.sheet.newSch': '加一条安排',
    'today.sheet.editSch': '改这条安排',
    'today.hint.schScope': '只写今天的，或者设成每周固定。',
    'today.placeholder.schTitle': '比如：高数课',
    'today.field.repeatMode': '重复方式',
    'today.option.repeatWeek': '每周固定（按星期）',
    'today.option.repeatDate': '只这一次（按日期）',
    'today.field.weekday': '星期几',
    'today.field.date': '日期',
    'today.field.start': '开始',
    'today.field.end': '结束',
    'today.field.place': '地点',
  });
})();
