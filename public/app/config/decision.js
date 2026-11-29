/* config/decision.js — 决策页 */
/* 改右边的文字即可；左边是定位用的原文，不要改。 */
(function(){
  var T = window.OLText;
  if(!T || typeof T.register !== "function") return;

  T.register('decide', {
    '管理情景': '管理情景',
    '完成': '完成',
    '自定义': '自定义',
    '还没有情景': '还没有情景',
    '新建情景': '新建情景',
    '系统': '系统',
    '停用': '停用',
    '编辑': '编辑',
    '不参与随机': '不参与随机',
    '今天吃了': '今天吃了',
    '加入待办': '加入待办',
    '就吃这个': '就吃这个',
    '换一个': '换一个',
    '现在开始': '现在开始',
    '这个情境下还没有建议，或者今天都做过了。到建议库新建一条，勾上这个情境就行。': '这个情境下还没有建议，或者今天都做过了。到建议库新建一条，勾上这个情境就行。',
    '随机抽到': '随机抽到',
  });

  /* ===== 英文语义 key · 决策页（第二批迁移：JS 渲染文案） ===== */
  T.register('decide', {
    'decide.scene.manageTitle': '管理情景',
    'decide.scene.askTitle': '你现在是什么情况',
    'decide.scene.doneBtn': '完成',
    'decide.scene.customBtn': '自定义',
    'decide.scene.empty': '还没有情景',
    'decide.scene.tagSystem': '系统',
    'decide.scene.tagDisabled': '停用',
    'decide.scene.actionEdit': '编辑',
    'decide.scene.addNew': '新建情景',
    'decide.empty.sceneNoSuggestion': '这个情境下还没有建议，或者今天都做过了。到建议库新建一条，勾上这个情境就行。',
    'decide.action.startNow': '现在开始',
    'decide.action.addToTodo': '加入待办',
    'decide.action.another': '换一个',
    'decide.result.label': '随机抽到',
    'decide.label.notRandom': '不参与随机',
    'decide.eat.loggedLabel': '今天吃了',
    'decide.eat.chooseThis': '就吃这个',
  });

  /* ===== 英文语义 key · 决策页 / 吃什么（第一批迁移：index.html 静态文案） ===== */
  T.register('decide', {
    'decide.action.backToday': '← 返回今日',
    'decide.page.title': '现在做什么',
    'decide.page.subtitle': '想不清楚的时候，让它替你挑一件。',
    'decide.tab.do': '做什么',
    'decide.tab.eat': '吃什么',
    'decide.section.scene': '你现在是什么情况',
    'decide.action.customScene': '自定义',
    'decide.action.random': '随便抽一件',
    'decide.action.filterAll': '全部类型',
    'decide.section.library': '建议库',
    'decide.placeholder.librarySearch': '找一下，比如 下课',
    'decide.hint.library': '每条建议可以绑几个情境，选了才会出现在上面。开关决定它参不参与随机抽取。',
    'decide.section.eatScene': '现在这个饭点，想吃什么',
    'decide.action.randomEat': '随便抽一个',
    'decide.section.menu': '我的菜单',
    'decide.hint.menu': '每道菜可以勾几个饭点，抽的时候只从对得上的里出。今天已经记过的先跳过，都吃过了才会重复。',
  });

  /* ===== 第二批迁移 · 决策页（抽取结果 / 番茄钟 / 建议库 / 菜单） ===== */
  T.register('decide', {
    /* 抽取候选与结果 */
    'decide.task.subUndone': '你清单里还没勾的',
    'decide.task.catMust': '待办 · 必须处理',
    'decide.task.catWant': '待办 · 今天想完成',
    'decide.result.approx': '大约 {time}',
    'decide.scene.canDoSuffix': '可以做的事',
    'decide.scene.note': '你选了「{scene}」。下面这些绑在这个情境上，可以在建议库里改。',

    /* 番茄钟 */
    'decide.pomo.min1': '1 分钟',
    'decide.pomo.min5': '5 分钟',
    'decide.pomo.min15': '15 分钟',
    'decide.pomo.min25': '25 分钟',
    'decide.pomo.min45': '45 分钟',
    'decide.pomo.titleDone': '✅ 完成了 - {title}',
    'decide.pomo.notifyTitle': '番茄钟完成 · {name}',
    'decide.pomo.notifyBody': '时间到了，回来看看做完了没',
    'decide.pomo.pause': '暂停',
    'decide.pomo.resume': '继续',
    'decide.pomo.done': '完成',
    'decide.pomo.running': '计时中',
    'decide.action.collapse': '收起',
    'decide.action.exitFullscreen': '退出全屏',
    'decide.action.confirmCancel': '确认取消',
    'decide.confirm.cancelPomoTitle': '取消本次专注？',
    'decide.confirm.cancelPomoBody': '本次时长不会计入统计。',

    /* 建议库 */
    'decide.empty.libSearch': '没找到「{q}」相关的建议。',
    'decide.empty.libCat': '这个分类下还没有建议，点「+ 新建」加一条。',
    'decide.label.scenes': '情境：{list}',
    'decide.action.expandAll': '展开全部 {n} 条',
    'decide.sheet.newSuggestion': '新建一条建议',
    'decide.sheet.editSuggestion': '改这条建议',
    'decide.hint.suggestionScene': '给它绑上情境，选那个情境时就会出现。',
    'decide.placeholder.suggestionName': '写一件具体的事',
    'decide.placeholder.suggestionNote': '具体怎么做',
    'decide.field.what': '做什么',
    'decide.field.category': '分类',
    'decide.field.duration': '专注时长',
    'decide.field.whenFit': '什么时候适合',
    'decide.field.scenesMulti': '适用情境（可多选）',
    'decide.field.shortNote': '一句话备注',
    'decide.unit.minute': '分',
    'decide.unit.second': '秒',
    'decide.times.morning': '上午',
    'decide.times.afternoon': '下午',
    'decide.times.evening': '傍晚',
    'decide.times.night': '夜里',
    'decide.times.any': '随时',
    'decide.label.randomToggle': '参与随机抽取',
    'decide.hint.randomToggleScene': '关掉就只在情境里看得到',
    'decide.action.delete': '删除',
    'decide.action.save': '保存',
    'decide.confirm.deleteSuggestionTitle': '删掉这条建议？',
    'decide.confirm.deleteSuggestionBody': '它不会再出现在情境和随机里。',

    /* 吃什么 */
    'decide.page.titleEat': '现在吃什么',
    'decide.page.subtitleEat': '到饭点还没主意，让它替你挑一道。',
    'decide.eat.labelNow': '现在',
    'decide.eat.relaxed': '今天都吃过了，再抽一道',
    'decide.eat.picked': '抽到',
    'decide.empty.foodCat': '这个分类下还没有菜。',
    'decide.empty.foodMenu': '菜单还是空的，点「+ 新建」加一道。',
    'decide.action.expandAllDish': '展开全部 {n} 道',
    'decide.sheet.newFood': '加一道菜',
    'decide.sheet.editFood': '改这道菜',
    'decide.hint.foodSlots': '勾上适合的饭点，抽的时候只会从对得上的里出。',
    'decide.field.foodName': '吃什么',
    'decide.field.slotsMulti': '适合饭点（可多选）',
    'decide.placeholder.foodName': '比如 牛肉面',
    'decide.placeholder.foodNote': '哪家、口味、要注意的',
    'decide.hint.randomToggleFood': '关掉就只在菜单里看得到',
    'decide.confirm.deleteFoodTitle': '删掉「{name}」？',
    'decide.confirm.deleteFoodBody': '它不会再出现在抽取里，吃过的记录还留着。',

    /* 饭点时段描述 */
    'decide.slot.breakfast': '5-10 点',
    'decide.slot.lunch': '10-14 点',
    'decide.slot.tea': '14-17 点',
    'decide.slot.dinner': '17-21 点',
    'decide.slot.night': '21 点以后',
  });
})();
