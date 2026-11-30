/* today.js — 今日：提醒/待办/重点/计划/日程/汇总/标签速记 */
/* ==================== 今日：提醒 ====================
   提醒内容来自计划安排（S.plans）：当天及以前到期、尚未完成的计划。
   不读健身/学习统计、不混入普通待办；无符合条件的计划时整个区域不渲染。 */
function duePlansToday(){
  var t0 = TODAY();
  return planSorted().filter(function(p){ return !p.done && p.date <= t0; });
}
function renderRemind(){
  var box = $('remindWrap');
  if(!box) return;
  box.innerHTML = '';
  var t0 = TODAY();
  if(S.settings.remindDismissed === t0) return;
  var list = duePlansToday();
  if(!list.length) return;

  var wrap = el('div','remind');
  list.slice(0,2).forEach(function(p){
    var row = el('div','remind-line');
    var sp = el('span', null, U('today.remind.planPrefix') + p.title);
    var a = el('button','remind-act', U('today.action.goPlanShort'));
    a.addEventListener('click', openPlanView);
    row.appendChild(sp); row.appendChild(a);
    wrap.appendChild(row);
  });
  var x = el('button','remind-x','×');
  x.title = '今天不再提醒';
  x.addEventListener('click', function(){
    S.settings.remindDismissed = t0; save(); renderRemind();
  });
  var first = wrap.firstChild;
  first.appendChild(x);
  box.appendChild(wrap);
}

/* ==================== 今日：待办 ====================
   taskUI.inline 是「正在加一条」的唯一真源；DOM 只是它的投影。
   renderTasks() 只负责照着 state 重建 DOM 和 data-action，不绑事件、不管焦点、不调别的 render。 */
var taskUI = { inline: null };     // null 或 { cat, value }
var taskBlurTimer = null;
var APP_BOUND = false;

function taskVisible(t, t0){
  if(t.archived) return false;
  if(isRoutineTask(t)) return taskOnDay(t, t0);   // 重复项：到日子就出现，勾选按天记
  if(isDone(t, t0)) return true;
  // 一次性任务：只要以前完成过就不再出现
  return doneCountOn(t) === 0;
}
/* 重复任务：daily = 每天；weekly = 只在选中的星期几出现 */
function isRoutineTask(t){
  return t.repeat === 'daily' || t.repeat === 'weekly';
}
function taskOnDay(t, date){
  if(t.repeat === 'daily') return true;
  if(t.repeat === 'weekly'){
    if(!Array.isArray(t.weekdays) || !t.weekdays.length) return false;
    return t.weekdays.indexOf(parse(date).getDay()) >= 0;
  }
  return true;
}
function weekShort(d){
  if(d === 0) return U('common.weekday.sun');
  if(d === 1) return U('common.weekday.mon');
  if(d === 2) return U('common.weekday.tue');
  if(d === 3) return U('common.weekday.wed');
  if(d === 4) return U('common.weekday.thu');
  if(d === 5) return U('common.weekday.fri');
  return U('common.weekday.sat');
}
/* 星期文案用静态 key 取（动态 key 规范不允许） */
function weekName(d){
  if(d === 0) return U('common.weekday.sun');
  if(d === 1) return U('common.weekday.mon');
  if(d === 2) return U('common.weekday.tue');
  if(d === 3) return U('common.weekday.wed');
  if(d === 4) return U('common.weekday.thu');
  if(d === 5) return U('common.weekday.fri');
  return U('common.weekday.sat');
}
function weekLabel(t){
  if(t.repeat === 'daily') return U('today.repeat.daily');
  if(t.repeat === 'weekly'){
    var wd = (Array.isArray(t.weekdays) ? t.weekdays : []).slice().sort();
    if(!wd.length) return U('today.repeat.weekly');
    return U('today.repeat.weekPrefix') + wd.map(function(n){ return weekShort(n); }).join('、');
  }
  return '';
}
function tasksOf(cat, t0){
  return S.tasks.filter(function(t){
    /* 'today' = 合并视图：旧分类字段原样保留，只是不再分开展示 */
    return (cat === 'today' || t.cat === cat) && taskVisible(t, t0) && !isSkipped(t, t0);
  });
}
/* 合并视图里「普通待办」= 不含重复项；重复项单独成排 */
function tasksOfPlain(cat, t0){
  return tasksOf(cat, t0).filter(function(t){ return !isRoutineTask(t); });
}
function tasksOfRoutine(t0){
  return S.tasks.filter(function(t){
    return isRoutineTask(t) && taskVisible(t, t0) && !isSkipped(t, t0);
  });
}
function dueText(t){
  if(!t.due) return '';
  var d = diffDays(t.due, TODAY());
  if(d < 0) return U('today.label.overdueDays', { n: Math.abs(d) });
  if(d === 0) return U('today.label.dueTodayTag');
  if(d === 1) return U('today.label.dueTomorrow');
  return U('today.label.dueDate', { m: parse(t.due).getMonth()+1, d: parse(t.due).getDate() });
}

function renderTasks(){
  var box = $('taskWrap');
  rvMarkKeep(box);
  box.innerHTML = '';
  var t0 = TODAY();

  /* 折叠态与展开态共用同一批节点：这里只按当前状态生成静态结构，
     折叠/展开动作本身不再重建 DOM，改由 setDeckFold 做双向插值。 */
  box.appendChild(buildTaskDeck(t0));
  tlBindTaskDnd();   /* 待办长按拖入时间轴；容器级委托只绑一次 */
}

/* 一个分类 = 一张卡 */
function buildTaskCard(cat, t0){
  var card = el('div','card tcard');
  card.dataset.cat = cat;
  var list = tasksOfPlain(cat, t0);

  var head = el('div','th');
  head.appendChild(el('div','th-n', cat === 'today' ? U('today.card.tasks') : CAT_LABEL[cat]));
  var doneN = list.filter(function(t){ return isDone(t, t0); }).length;
  head.appendChild(el('div','th-c', list.length ? doneN + '/' + list.length : ''));
  var all = el('button','allbtn' + (list.length && doneN === list.length ? ' on' : ''));
  all.title = '这一组全勾上';
  all.dataset.action = 'group-all';
  head.appendChild(all);
  card.appendChild(head);

  /* 隐藏已完成入口已移除：全部显示，但未完成的排前面、已完成的沉到下面。
     用稳定排序，组内保持原有先后顺序。 */
  var shown = list.slice().sort(function(a, b){
    return (isDone(a, t0) ? 1 : 0) - (isDone(b, t0) ? 1 : 0);
  });
  /* 「待办事项」卡片为空时不再显示"还没有待办，点下面加一条"这行文案：
     卡片里本来就有「+ 加一条」和「每天重复」区块，再补一句是重复信息。
     其它分组（今天必须 / 想做 / 每天重复分类）仍保留各自的空态说明。 */
  if(!shown.length && cat !== 'today'){
    var hint = cat === CAT_MUST ? U('today.empty.must')
      : (cat === CAT_WANT ? U('today.empty.want') : U('today.empty.routineCat'));
    card.appendChild(el('div','empty', hint));
  }
  shown.forEach(function(t){ card.appendChild(buildTaskRow(t, cat)); });

  if(taskUI.inline && taskUI.inline.cat === cat) card.appendChild(buildInlineAdd(taskUI.inline));
  var add = el('div','addline');
  add.dataset.action = 'add-open';
  add.dataset.cat = cat;
  add.innerHTML = '<b>+</b> ' + UH('today.action.addTaskInline');
  card.appendChild(add);

  /* 每天都显示的那一排：重复项单独成段，和普通待办分开 */
  if(cat === 'today') card.appendChild(buildRoutineSection(t0));
  return card;
}

/* 每日重复区：标题 + 各条重复 + 自己的「加一条」 */
function buildRoutineSection(t0){
  var list = tasksOfRoutine(t0);
  var sec = el('div','routine-sec');

  var head = el('div','routine-head');
  head.appendChild(el('div','routine-t', U('today.section.routine')));
  var doneN = list.filter(function(t){ return isDone(t, t0); }).length;
  head.appendChild(el('div','routine-c', list.length ? doneN + '/' + list.length : ''));
  sec.appendChild(head);

  if(!list.length){
    sec.appendChild(el('div','routine-empty', U('today.empty.routine')));
  }
  list.slice().sort(function(a, b){
    return (isDone(a, t0) ? 1 : 0) - (isDone(b, t0) ? 1 : 0);
  }).forEach(function(t){ sec.appendChild(buildTaskRow(t, CAT_ROUTINE)); });

  if(taskUI.inline && taskUI.inline.cat === CAT_ROUTINE) sec.appendChild(buildInlineAdd(taskUI.inline));
  var add = el('div','addline routine-add');
  add.dataset.action = 'add-open';
  add.dataset.cat = CAT_ROUTINE;
  add.innerHTML = '<b>+</b> ' + UH('today.action.addRoutine');
  sec.appendChild(add);
  return sec;
}

/* 输入行只是投影：没有闭包、没有监听、没有焦点副作用 */
function buildInlineAdd(st){
  var wrap = el('div','inline-add');
  var inp = document.createElement('input');
  inp.id = 'taskInlineInput';
  inp.type = 'text';
  inp.maxLength = 30;
  inp.value = st.value || '';
  inp.placeholder = U('today.placeholder.task');
  var ok = el('button','ok',U('common.action.add'));
  ok.dataset.action = 'add-ok';
  var no = el('button','no','×');
  no.dataset.action = 'add-cancel';
  wrap.appendChild(inp); wrap.appendChild(ok); wrap.appendChild(no);
  return wrap;
}

/* 一条待办的行；勾选只改这一行，不重画整张卡 */
function buildTaskRow(t, cat){
  var t0 = TODAY();
  var done = isDone(t, t0);
  var row = el('div','task' + (done ? ' done' : ''));
  row.dataset.tid = t.id;
  row.dataset.action = 'task-toggle';
  var ck = el('div','check' + (done ? ' on' : ''));
  var main = el('div','task-main');
  main.appendChild(el('div','task-t', t.title));

  var metaBits = [];
  /* 截止日期与时长都只属于一次性任务：重复项每天都来，两者都没有去处，不占位 */
  if(t.due && !isRoutineTask(t)) metaBits.push({ txt: dueText(t), cls:'due' });
  var wl = weekLabel(t);
  if(wl) metaBits.push({ txt: wl, cls:'rep' });
  if(t.duration && !isRoutineTask(t)) metaBits.push({ txt: durText(t.duration), cls:'' });
  if(t.note) metaBits.push({ txt: t.note, cls:'' });
  if(metaBits.length){
    var m = el('div','task-m');
    metaBits.forEach(function(b){
      var s = el('span', b.cls || null, b.txt);
      m.appendChild(s);
    });
    main.appendChild(m);
  }

  var more = el('button','task-more','⋯');
  more.title = '更多';
  more.dataset.action = 'task-more';

  row.appendChild(ck); row.appendChild(main); row.appendChild(more);
  return row;
}

/* ===== 通用卡片折叠动画引擎（首页待办 deck / 决策页建议库 / 决策页情景卡 共用） =====
 * 共用一份 WAAPI 双向插值实现，避免多处复制造成视觉分叉：
 *   1) 改状态前快照当前视觉值（含被中断动画的中间帧）；
 *   2) 取消本 root 的旧动画（cancel 后回到当前 data-fold 的 CSS 静态值）；
 *   3) 切 data-fold，让 CSS 成为唯一目标状态；
 *   4) 从快照插值到新 CSS 静态，末帧 cancel 后与静态完全一致。
 * 每个 root 各自保存动画批次（WeakMap）：多张卡可同时折叠互不 cancel；
 * 同一张卡连点由 root→batch 校验兜住，旧批次回调不会取消刚建的新动画。
 * 时长/缓动与 today.css 的折叠静态终点保持一致（改这里要同步检查 CSS）。 */
/* DECK_MS / DECK_EASE 沿用历史命名（测试与运维都按这两个符号识别时长/缓动），
   实际供 today / 建议库 / 情景卡 三处折叠共用。 */
var DECK_MS = 1200;
var DECK_EASE = 'cubic-bezier(.22,1,.36,1)';
var FOLD_ANIM_PROPS = ['transform','opacity','height','paddingTop','paddingBottom','marginTop','borderTopWidth','borderBottomWidth'];
var foldAnimsByRoot = (typeof WeakMap === 'function') ? new WeakMap() : null;
function foldCanAnimate(){
  return !!(window.Element && Element.prototype.animate) &&
    !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function foldVisual(n){
  var cs = getComputedStyle(n), v = {};
  FOLD_ANIM_PROPS.forEach(function(p){ v[p] = cs[p]; });
  return v;
}
/* root：带 data-fold 的容器；toFold：true=收起 / false=展开；
   onState(toFold)：状态落地后的回调（同步书签箭头、业务状态），可选。 */
function applyCardFold(root, toFold, onState){
  if(!root) return;
  var want = toFold ? '1' : '0';
  if(root.dataset.fold === want) return;
  var nodes = [].slice.call(root.querySelectorAll('.deck-l.l1, .deck-l.l2, .deck-stage > .card, .card-body, .deck-peek'));
  var before = nodes.map(foldVisual);
  var old = foldAnimsByRoot && foldAnimsByRoot.get(root);
  if(old){ old.forEach(function(a){ a.cancel(); }); foldAnimsByRoot.delete(root); }
  root.dataset.fold = want;
  if(typeof onState === 'function') onState(toFold);
  if(!foldCanAnimate()) return;
  var after = nodes.map(foldVisual);
  var batch = nodes.map(function(n, i){
    return n.animate([before[i], after[i]], { duration: DECK_MS, easing: DECK_EASE, fill: 'both' });
  });
  if(foldAnimsByRoot) foldAnimsByRoot.set(root, batch);
  var settle = function(){
    if(foldAnimsByRoot && foldAnimsByRoot.get(root) !== batch) return;
    batch.forEach(function(a){ a.cancel(); });
    if(foldAnimsByRoot) foldAnimsByRoot.delete(root);
  };
  var last = batch[batch.length - 1];
  if(last && last.finished && typeof last.finished.then === 'function') last.finished.then(settle, settle);
  else if(last) last.onfinish = settle;
  else settle();
}
/* 同步书签箭头：收起 ▾ / 展开 ▴；aria-label 由调用方按语义传入 */
function syncFoldBookmark(root, toFold, foldLabel, unfoldLabel){
  var bm = root && root.querySelector('.deck-bookmark');
  if(!bm) return;
  bm.textContent = toFold ? '▾' : '▴';
  var label = toFold ? unfoldLabel : foldLabel;
  if(label) bm.setAttribute('aria-label', label);
}

/* 持久 DOM：主卡 + 两张装饰底牌始终存在，内容视图用 opacity/height 切换 */
function buildTaskDeck(t0){
  var deck = el('div','deck');
  deck.dataset.fold = S.settings.tasksFold ? '1' : '0';
  deck.appendChild(deckBackCard('l2'));
  deck.appendChild(deckBackCard('l1'));

  var stage = el('div','deck-stage');
  var due = buildDuePlanGroup();
  if(due){
    var dueCard = el('div','card tcard');
    dueCard.dataset.cat = 'due';
    dueCard.appendChild(due);
    stage.appendChild(dueCard);
  }

  /* 主卡：折叠态只显示 .deck-peek，展开态只显示 .card-body；两视图常驻同一节点 */
  var main = buildTaskCard('today', t0);
  main.classList.add('main');
  main.dataset.action = 'deck-open';
  var body = el('div','card-body');
  var head = main.firstChild;
  Array.prototype.slice.call(main.children).forEach(function(ch){
    if(ch !== head) body.appendChild(ch);
  });
  main.appendChild(body);
  var peek = el('div','deck-peek');
  peek.appendChild(el('div','deck-peek-in', U('today.empty.tasksExpand')));
  main.appendChild(peek);

  stage.appendChild(main);

  /* 卡片上边缘书签：点一下展开 / 收起，始终常驻不随动画重建。
     放在主卡内部（高度 0 的一行，不占布局），卡片上浮 / 缩放时书签跟着一起动 */
  var bmRow = el('div','deck-bm-row');
  var bm = el('button','deck-bookmark');
  bm.dataset.action = 'fold-tasks';
  bm.setAttribute('aria-label', S.settings.tasksFold ? U('today.action.expandTasks') : U('today.action.foldTasks'));
  bm.textContent = S.settings.tasksFold ? '▾' : '▴';
  bmRow.appendChild(bm);
  main.insertBefore(bmRow, main.firstChild);

  deck.appendChild(stage);
  return deck;
}
function deckBackCard(k){
  var d = el('div','deck-l ' + k);
  d.setAttribute('aria-hidden','true');
  return d;
}

/* 首页待办卡：用公共引擎切换折叠，状态仍持久化到 S.settings.tasksFold。
   书签箭头与 aria-label 在状态落地后同步。 */
function setDeckFold(toFold){
  var box = $('taskWrap');
  var deck = box && box.querySelector('.deck');
  if(!deck || deck.dataset.fold === (toFold ? '1' : '0')) return;
  applyCardFold(deck, toFold, function(f){
    S.settings.tasksFold = f;
    save();
    var bm = deck.querySelector('.deck-bookmark');
    if(bm) syncFoldBookmark(deck, f, U('today.action.foldTasks'), U('today.action.expandTasks'));
  });
}
function unfoldTasks(){ setDeckFold(false); }

/* 重算某张卡的计数和全勾按钮（重复项有自己的一行计数） */
function syncGroupHead(card){
  if(!card || !card.dataset.cat || card.dataset.cat === 'due') return;
  var cat = card.dataset.cat, t0 = TODAY();
  var list = tasksOfPlain(cat, t0);
  var doneN = list.filter(function(t){ return isDone(t, t0); }).length;
  var cnt = card.querySelector('.th-c');
  if(cnt) cnt.textContent = list.length ? doneN + '/' + list.length : '';
  var all = card.querySelector('.allbtn');
  if(all) all.classList.toggle('on', !!list.length && doneN === list.length);

  var rc = card.querySelector('.routine-c');
  if(rc){
    var rl = tasksOfRoutine(t0);
    var rd = rl.filter(function(t){ return isDone(t, t0); }).length;
    rc.textContent = rl.length ? rd + '/' + rl.length : '';
  }
}

function toggleTask(t, row){
  var t0 = TODAY();
  if(isDone(t, t0)){ delete t.done[t0]; if(t.doneTime) delete t.doneTime[t0]; }
  else { t.done[t0] = 1; t.doneTime = t.doneTime || {}; t.doneTime[t0] = nowHHMM(); }
  save(); buzz();
  // 只更新被点的那一行：完成 = 划删除线留在原地，不消失
  if(row){
    var done = isDone(t, t0);
    row.classList.toggle('done', done);
    row.querySelector('.check').classList.toggle('on', done);
    syncGroupHead(row.closest('.tcard'));
  }else{
    renderTasks();
  }
  renderRemind();
}
function toggleAll(cat, card){
  var t0 = TODAY();
  var list = tasksOfPlain(cat === 'today' ? 'today' : cat, t0);
  if(!list.length){ toastCfg('focusEmptyHint'); return; }
  var allDone = list.every(function(t){ return isDone(t, t0); });
  list.forEach(function(t){
    if(allDone){ delete t.done[t0]; if(t.doneTime) delete t.doneTime[t0]; }
    else { t.done[t0] = 1; t.doneTime = t.doneTime || {}; t.doneTime[t0] = nowHHMM(); }
  });
  save(); buzz();
  // 只更新这一组里的行，完成的留原地划删除线
  if(card){
    card.querySelectorAll('.task').forEach(function(row){
      var tid = row.dataset.tid;
      var t = null;
      for(var i = 0; i < list.length; i++) if(list[i].id === tid) t = list[i];
      if(!t) return;
      var done = isDone(t, t0);
      row.classList.toggle('done', done);
      row.querySelector('.check').classList.toggle('on', done);
    });
    syncGroupHead(card);
  }else{
    renderTasks();
  }
  renderRemind();
  toastCfg(allDone ? 'taskGroupCancelled' : 'taskGroupAllDone');
}

/* ---------- 输入行的动作：改 state → render → （按需）聚焦 ---------- */
/* 焦点管理只在这里做，且只在用户主动动作之后调用；render 里绝不碰焦点 */
function focusTaskInput(){
  var inp = document.getElementById('taskInlineInput');
  if(inp && document.activeElement !== inp) inp.focus();
}
function openInline(cat){
  clearTimeout(taskBlurTimer);
  if(taskUI.inline && taskUI.inline.cat === cat){ focusTaskInput(); return; }
  taskUI.inline = { cat:cat, value:'' };
  renderTasks();
  focusTaskInput();
}
function commitInline(){
  clearTimeout(taskBlurTimer);
  var st = taskUI.inline;
  if(!st) return;
  var v = String(st.value || '').trim();
  if(v){
    var cat = st.cat === 'today' ? CAT_WANT : st.cat;
    S.tasks.push({
      id: uid('t'), title:v, cat:cat,
      repeat: cat === CAT_ROUTINE ? 'daily' : 'once',
      due:'', duration:0, done:{}, createdAt: Date.now()
    });
    save(function(){ toastCfg(cat === CAT_ROUTINE ? 'taskAddedRoutine' : 'taskAddedTodayList'); });
  }
  /* 加完留一个空输入行，连着加第二条第三条；不再靠 DOM 残留来「保持焦点」 */
  taskUI.inline = { cat:st.cat, value:'' };
  renderTasks();
  focusTaskInput();
}
/* silent = 只摘掉输入行（点击别处时用，避免整卡重渲染打断勾选动画） */
function cancelInline(silent){
  clearTimeout(taskBlurTimer);
  if(!taskUI.inline) return;
  taskUI.inline = null;
  var row = document.querySelector('#taskWrap .inline-add');
  if(silent){
    if(row) row.remove();
  }else{
    renderTasks();
  }
}
function toggleTasksFold(){
  /* 收拢 / 展开走同一套双向状态机，不因方向不同而重建 DOM */
  setDeckFold(!S.settings.tasksFold);
}

/* ==================== 单一事件委托 ====================
   document 上每种事件只绑一次；按钮统一 data-action，closest 分发。
   内容怎么重建、页面怎么切，监听都在；render 不绑事件、不碰焦点。 */
function onAppClick(e){
  var hit = e.target.closest && e.target.closest('[data-action]');
  /* 点输入行以外的地方就收起它：不依赖 focus/blur 事件是否真的派发，
     手机上键盘弹起、指针中断也不会再把输入行卡住 */
  if(taskUI.inline && !(e.target.closest && e.target.closest('.inline-add'))) cancelInline(true);
  if(!hit) return;
  var a = hit.dataset.action, t, p, card, row;

  switch(a){
    case 'go-home':       showPage('pToday'); return;
    case 'scene-full':    chooseScene(hit.dataset.k); return;
    case 'add-open':      openInline(hit.dataset.cat); return;
    case 'add-ok':        commitInline(); return;
    case 'add-cancel':    cancelInline(); return;
    case 'fold-tasks':    toggleTasksFold(); return;
    case 'tl-fold':       tlTogglePlanView(); return;
    case 'plan-add-open':
      var pv = $('tlPlanView'), addBtn = $('planAddOpen'), adding = false;
      if(pv){
        adding = !pv.classList.contains('is-adding');
        if(adding) pv.classList.add('is-adding'); else pv.classList.remove('is-adding');
      }
      if(addBtn) addBtn.setAttribute('aria-expanded', adding ? 'true' : 'false');
      if(adding){
        var planInp = $('planInput');
        if(planInp) setTimeout(function(){ planInp.focus(); }, 0);
      }
      return;
    case 'deck-open':     unfoldTasks(); return;
    case 'group-all':
      card = hit.closest('.tcard');
      if(card && card.dataset.cat) toggleAll(card.dataset.cat, card);
      return;
    case 'task-toggle':
      t = byId(S.tasks, hit.dataset.tid);
      if(t) toggleTask(t, hit);
      return;
    case 'task-more':
      row = hit.closest('.task');
      t = row && byId(S.tasks, row.dataset.tid);
      if(t) openTaskActions(t);
      return;
    case 'due-toggle':
      row = hit.closest('.task');
      p = row && byId(S.plans, row.dataset.pid);
      if(p) togglePlanDone(p);
      return;
    case 'due-more':
      row = hit.closest('.task');
      p = row && byId(S.plans, row.dataset.pid);
      if(p) openPlanActions(p);
      return;
    case 'goal-open':
      t = byId(S.settings.focusItems, hit.dataset.iid);
      if(t) tapFocusItem(t, hit);
      return;
    case 'goal-edit':
      t = byId(S.settings.focusItems, hit.dataset.iid);
      if(t) openFocusEdit(t, false);
      return;
    case 'goal-new':
      openFocusEdit(null, true);
      return;
    case 'fold-lib':      toggleLibFold(); return;
    case 'fold-scene':    toggleSceneFold(); return;
    case 'fold-eat':      toggleEatFold(); return;
    case 'lib-fold':      toggleLibFold(); return;
    case 'menu-fold':     toggleMenuFold(); return;
  }
}
/* 打字只改 state，不重渲染，光标不跳 */
function onAppInput(e){
  if(e.target.id === 'taskInlineInput' && taskUI.inline) taskUI.inline.value = e.target.value;
}
function onAppKeydown(e){
  if(e.key === 'Escape' && typeof pomoLeaveBig === 'function') pomoLeaveBig();
  if(e.target.id !== 'taskInlineInput' || !taskUI.inline) return;
  if(e.key === 'Enter'){ e.preventDefault(); commitInline(); }
  if(e.key === 'Escape'){ e.preventDefault(); cancelInline(); }
}
/* 点「加上 / ×」时别让输入框先失焦，blur 就不会抢在 click 前面 */
function onAppPointerDown(e){
  if(e.target.closest && e.target.closest('[data-action="add-ok"],[data-action="add-cancel"]')) e.preventDefault();
}
/* 焦点真的离开输入行：100ms debounce 后收起，不自动提交、不写数据 */
function onAppFocusOut(e){
  if(e.target.id !== 'taskInlineInput' || !taskUI.inline) return;
  if(e.target.isConnected === false) return;   /* 提交后旧输入框被移除时冒出来的失焦，不算 */
  clearTimeout(taskBlurTimer);
  taskBlurTimer = setTimeout(function(){
    var inp = document.getElementById('taskInlineInput');
    if(!taskUI.inline) return;
    if(inp && document.activeElement === inp) return;
    cancelInline(true);
  }, 100);
}
function bindAppActions(){
  if(APP_BOUND) return;
  APP_BOUND = true;
  document.addEventListener('click', onAppClick);
  document.addEventListener('input', onAppInput);
  document.addEventListener('keydown', onAppKeydown);
  document.addEventListener('pointerdown', onAppPointerDown, true);
  document.addEventListener('focusout', onAppFocusOut);
}

function openTaskActions(t){
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + esc(t.title) + '</div>' +
    '<div class="shd-s">' + (isRoutineTask(t) ? weekLabel(t) + UH('today.label.routineResetSuffix', { h: S.settings.resetHour }) : UH('today.label.onceTask')) + '</div></div>' +
    '<div class="card plain" style="padding:0 14px" id="taAct"></div>'
  );
  var box = body.querySelector('#taAct');
  function row(label, sub, fn, danger){
    var r = el('div','row');
    var m = el('div','row-main');
    m.appendChild(el('div','row-t', label));
    if(sub) m.appendChild(el('div','row-s', sub));
    r.appendChild(m);
    r.appendChild(el('div','row-a','›'));
    if(danger) r.querySelector('.row-t').style.color = 'var(--clay)';
    r.addEventListener('click', fn);
    box.appendChild(r);
    return r;
  }
  row(U('today.menu.edit'), U('today.menu.editTaskSub'), function(){ closeSheet(); setTimeout(function(){ openTaskEdit(t); }, 180); });
  if(!isRoutineTask(t)){
    row(U('today.menu.postpone'), U('today.menu.postponeSub'), function(){
      if(t.due) t.due = addDays(t.due, 1);
      else t.due = addDays(TODAY(), 1);
      save(function(){ toastCfg('taskPostponed'); }); closeSheet(); renderTasks();
    });
  }else if(taskOnDay(t, TODAY())){
    row(U('today.menu.skipToday'), U('today.menu.skipTodaySub'), function(){
      t.done[TODAY()] = 2; save(function(){ toastCfg('taskSkippedToday'); }); closeSheet(); renderTasks();
    });
  }
  /* 拖拽之外的备用入口：一键把待办复制到当前查看日期（原待办保留） */
  row(U('today.tl.menu.toSchedule'), U('today.tl.menu.toScheduleSub'), function(){
    closeSheet(); tlAddFromTask(t);
  });
  row(U('today.action.delete'), U('today.menu.deleteSub'), function(){
    confirmBox(U('today.confirm.deleteTaskTitle', { name: t.title }), U('today.confirm.deleteTaskBody'), function(){
      S.tasks = S.tasks.filter(function(x){ return x.id !== t.id; });
      save(function(){ toastCfg('taskDeleted'); }); closeSheet(); renderTasks();
    });
  }, true);
}

function openTaskEdit(t){
  var rep = (t.repeat === 'daily' || t.repeat === 'weekly') ? t.repeat : 'once';
  var wds = (Array.isArray(t.weekdays) ? t.weekdays.slice() : []);
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + UH('today.sheet.editTask') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.content') + '</div><input class="inp" id="teTitle" maxlength="30" value="' + esc(t.title) + '"></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.repeat') + '</div>' +
      '<div class="chips" id="teRep">' +
        '<button class="chip" data-r="once">' + UH('today.repeat.once') + '</button>' +
        '<button class="chip" data-r="daily">' + UH('today.repeat.daily') + '</button>' +
        '<button class="chip" data-r="weekly">' + UH('today.repeat.weekly') + '</button>' +
      '</div>' +
      '<div class="chips" id="teWds"></div>' +
    '</div>' +
    '<div class="field" id="teDueF"><div class="field-l">' + UH('today.field.dueDate') + '</div><input class="inp" id="teDue" type="date" value="' + esc(t.due || '') + '"></div>' +
    '<div class="field" id="teDurF"><div class="field-l">' + UH('today.field.duration') + '</div><div class="dur-row">' +
      '<input class="inp" id="teMin" type="number" inputmode="numeric" min="0" max="599" value="' + durParts(t.duration).m + '"><span>' + UH('today.unit.minute') + '</span>' +
      '<input class="inp" id="teSec" type="number" inputmode="numeric" min="0" max="59" value="' + durParts(t.duration).s + '"><span>' + UH('today.unit.second') + '</span>' +
    '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.note') + '</div><input class="inp" id="teNote" maxlength="30" value="' + esc(t.note || '') + '"></div>' +
    '<div class="acts"><button class="btn g" id="teNo">' + UH('today.action.cancel') + '</button><button class="btn p" id="teOk">' + UH('today.action.save') + '</button></div>'
  );

  /* 重复方式：不重复 / 每天 / 每周（选星期几） */
  var repBox = body.querySelector('#teRep');
  var wdBox = body.querySelector('#teWds');
  var durField = body.querySelector('#teDurF');
  var dueField = body.querySelector('#teDueF');
  function paintRep(){
    [].forEach.call(repBox.children, function(b){
      b.classList.toggle('on', b.dataset.r === rep);
    });
    wdBox.innerHTML = '';
    wdBox.style.display = rep === 'weekly' ? '' : 'none';
    /* 截止日期、专注时长都只对一次性任务有意义：
       - 时长：一次性任务会进决策页抽取池，作为番茄钟计划时长
       - 截止：重复项每天都会来，没有「什么时候到期」这回事
       重复项不进抽取池，这两个字段都不会被任何地方读取，所以直接不显示。 */
    var once = rep === 'once';
    if(dueField) dueField.style.display = once ? '' : 'none';
    if(durField) durField.style.display = once ? '' : 'none';
    if(rep !== 'weekly') return;
    for(var i = 0; i < 7; i++){
      (function(d){
        var b = el('button','chip' + (wds.indexOf(d) >= 0 ? ' on' : ''), weekName(d));
        b.dataset.wd = String(d);
        b.addEventListener('click', function(){
          var k = wds.indexOf(d);
          if(k >= 0) wds.splice(k, 1); else wds.push(d);
          paintRep();
        });
        wdBox.appendChild(b);
      })(i);
    }
  }
  repBox.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-r]');
    if(!b) return;
    rep = b.dataset.r;
    if(rep === 'weekly' && !wds.length) wds = [parse(TODAY()).getDay()];
    paintRep();
  });
  paintRep();

  if(window.OLDatePicker) OLDatePicker.attach(body.querySelector('#teDue'), { allowEmpty: true });
  body.querySelector('#teNo').addEventListener('click', closeSheet);
  body.querySelector('#teOk').addEventListener('click', function(){
    var v = body.querySelector('#teTitle').value.trim();
    if(!v){ toastCfg('contentEmpty'); return; }
    t.title = v;
    /* 截止日期与时长只有一次性任务会用到；重复项不写，避免留下读不到的死数据 */
    t.due = rep === 'once' ? (body.querySelector('#teDue').value || '') : '';
    /* 时长只有一次性任务会用到（决策页抽取 → 番茄钟计划时长）；重复项不写 */
    t.duration = rep === 'once' ? durFromInputs(body.querySelector('#teMin'), body.querySelector('#teSec')) : 0;
    t.note = body.querySelector('#teNote').value.trim();

    if(rep === 'weekly' && !wds.length) wds = [parse(TODAY()).getDay()];
    if(rep === 'once'){
      t.repeat = 'once';
      delete t.weekdays;
      if(t.cat === CAT_ROUTINE){
        /* 从重复改回一次性：清掉旧的按天完成记录，否则会被当成「早就做完」隐藏 */
        t.cat = CAT_WANT; t.done = {}; t.doneTime = {};
      }
    }else{
      t.repeat = rep;
      t.cat = CAT_ROUTINE;
      if(rep === 'weekly') t.weekdays = wds.slice().sort();
      else delete t.weekdays;
    }
    save(function(){ toastCfg('taskEdited'); }); closeSheet(); renderTasks();
  });
}

/* ==================== 今日：重点 ==================== */
function focusTarget(it){
  return focusHasGoal(it) ? +it.goal.value : 0;
}
/* 一张重点卡的内部结构：名字 / 累计值 /（有目标才有）进度条 + 目标行 */
function goalCardHtml(it){
  var v = focusSum(it, TODAY());
  var unit = focusUnit(it);
  var has = focusHasGoal(it);
  /* 第一行 = 名字 + 右上角书签。书签是卡片的子节点（不是兄弟），
     所以卡片缩放 / 动画时它天然跟着走，不需要额外同步位置。 */
  return '<div class="goal-head">' +
      '<div class="goal-l">' + esc(it.text) + '</div>' +
      '<button class="goal-bm" data-action="goal-edit" data-iid="' + esc(it.id) + '"' +
        ' aria-label="' + UH('today.action.editFocus') + ' ' + esc(it.text) + '"' +
        ' title="' + UH('today.action.editFocus') + '"></button>' +
    '</div>' +
    '<div class="goal-v' + (v ? '' : ' dim') + '">' + fmtNum(v) + '<em>' + esc(unit) + '</em></div>' +
    (has
      ? '<div class="goal-bar"><i style="width:' + clamp(Math.round(v / focusTarget(it) * 100), 0, 100) + '%"></i></div>' +
        '<div class="goal-sub">' + esc(focusGoalText(it)) + '</div>'
      : '');
}
function renderGoals(){
  var box = $('goalWrap');
  rvMarkKeep(box);
  box.innerHTML = '';
  var items = S.settings.focusItems || [];

  /* 卡片内部右上角有书签按钮，所以卡片本身用 div（按钮里不能嵌按钮），
     点击行为仍靠 data-action 委托，跟原来一致。 */
  items.forEach(function(it){
    var b = el('div','goal' + (focusHasGoal(it) ? '' : ' free'));
    b.dataset.iid = it.id;
    b.dataset.action = 'goal-open';
    b.setAttribute('role', 'button');
    b.setAttribute('tabindex', '0');
    b.innerHTML = goalCardHtml(it);
    box.appendChild(b);
  });

  /* 末尾常驻「新建」卡：把设置页那套自定义搬到当前界面 */
  var add = el('button','goal goal-add');
  add.dataset.action = 'goal-new';
  add.innerHTML = '<div class="goal-plus">+</div><div class="goal-add-t">' + UH('today.action.addFocus') + '</div>';
  box.appendChild(add);
}

/* 点今日重点：计时类开记录表单；计数类直接 +1（再点一下就是 2 杯） */
function tapFocusItem(it, node){
  if(focusIsTime(it)){ openFocusLog(it); return; }
  var rec = { id: uid('il'), itemId: it.id, date: TODAY(), time: nowHHMM(), minutes: 0, count: 1, what:'', feel:'', tags:[] };
  S.itemLogs.push(rec);
  save();
  if(node && node.isConnected){
    if(node.getBoundingClientRect){
      var r = node.getBoundingClientRect();
      floatText('+1', r.right - 30, r.top + 34);
    }
    node.innerHTML = goalCardHtml(it);   /* 只重画这一张，连点也不抖 */
    var v = node.querySelector('.goal-v');
    if(v){ v.classList.remove('bump'); void v.offsetWidth; v.classList.add('bump'); }
  }else{
    renderGoals();
  }
  buzz();
  renderRemind();
  if(currentPage === 'pRecords') renderProject();
  toastCfg('focusPlusOne', { name: it.text, unit: focusUnit(it) }, '撤销', function(){
    S.itemLogs = S.itemLogs.filter(function(x){ return x.id !== rec.id; });
    save();
    renderGoals(); renderRemind();
    if(currentPage === 'pRecords') renderProject();
  });
}

/* 点今日重点 → 填一条记录。multi 模式 = chips 多选（同健身表单）；text 模式 = 单行文本（同学习表单）
   计数类条目走 openCountLog，数量按「几杯/几次」填，存的是 count */
function openFocusLog(it, log){
  if(!focusIsTime(it)){ openCountLog(it, log); return; }
  var isNew = !log;
  var isMulti = it.mode === 'multi';
  var rec = log || { id: uid('il'), itemId: it.id, date: TODAY(), time: nowHHMM(), minutes:'', what:'', feel:'', tags:[] };
  var cfg = {
    title: (isNew ? U('today.log.newPrefix') : U('today.log.editPrefix')) + it.text,
    sub: focusUnit(it) === '小时' ? U('today.log.subMinutes') : U('today.log.subDetail'),
    date: rec.date, time: rec.time, minutes: rec.minutes,
    minutesLabel: U('today.field.minutes'),
    noteLabel: U('today.field.feel'), note: rec.feel, notePlaceholder: U('today.field.feelPlaceholder'),
    needMinutes: true, okText: isNew ? U('today.action.logIt') : U('today.action.save'),
    onDelete: isNew ? null : function(){
      confirmBox(U('today.confirm.deleteLogTitle'), U('today.confirm.deleteLogBody'), function(){
        S.itemLogs = S.itemLogs.filter(function(x){ return x.id !== rec.id; });
        save(function(){ toastCfg('itemLogDeleted'); }); closeSheet(); renderGoals(); renderRemind();
        if(currentPage === 'pRecords') renderProject();
      });
    },
    onSave: function(d){
      rec.date = d.date; rec.time = d.time; rec.minutes = d.minutes; rec.feel = d.note;
      if(isMulti){ rec.tags = d.tags || []; rec.what = ''; }
      else { rec.what = d.tagFree || ''; rec.tags = []; }
      if(isNew) S.itemLogs.push(rec);
      save(function(){ toastCfg('focusSavedMinutes', { minutes: fmtNum(d.minutes), unit: OLToastText.text('分钟') }); }); closeSheet(); renderGoals(); renderRemind();
      if(currentPage === 'pRecords') renderProject();
    }
  };
  if(isMulti){
    cfg.tagLabel = it.label || U('today.field.whatMulti');
    cfg.tagOptions = (it.options && it.options.length) ? it.options : [U('today.option.oneEntry')];
    cfg.tags = rec.tags || [];
  }else{
    cfg.tagLabel = it.label || U('today.field.what');
    cfg.tagFree = true;
    cfg.tagValue = rec.what || '';
    cfg.tagPlaceholder = it.ph || U('today.field.whatPlaceholder');
  }
  openLogSheet(cfg);
}

/* 计数类条目（次/杯/页/个/自定义）：记的是数量，不是分钟 */
function openCountLog(it, log){
  var isNew = !log;
  var unit = focusUnit(it);
  var isMulti = it.mode === 'multi';
  var rec = log || { id: uid('il'), itemId: it.id, date: TODAY(), time: nowHHMM(), minutes: 0, count: 1, what:'', feel:'', tags:[] };
  var cfg = {
    title: (isNew ? U('today.log.newPrefix') : U('today.log.editPrefix')) + it.text,
    sub: U('today.log.countSub', { unit: unit }),
    date: rec.date, time: rec.time, minutes: rec.count,
    minutesLabel: U('today.field.countLabel', { unit: unit }),
    quick: [1, 2, 3, 5], quickUnit: unit, quickLabel: U('today.label.quickCount'),
    noteLabel: U('today.field.feel'), note: rec.feel, notePlaceholder: U('today.field.feelPlaceholder'),
    needMinutes: true, needMsg: U('today.msg.needCount'), okText: isNew ? U('today.action.logIt') : U('today.action.save'),
    onDelete: isNew ? null : function(){
      confirmBox(U('today.confirm.deleteLogTitle'), U('today.confirm.deleteLogBody'), function(){
        S.itemLogs = S.itemLogs.filter(function(x){ return x.id !== rec.id; });
        save(function(){ toastCfg('itemLogDeleted'); }); closeSheet(); renderGoals(); renderRemind();
        if(currentPage === 'pRecords') renderProject();
      });
    },
    onSave: function(d){
      rec.date = d.date; rec.time = d.time;
      rec.count = d.minutes; rec.minutes = 0; rec.feel = d.note;
      if(isMulti){ rec.tags = d.tags || []; rec.what = ''; }
      else { rec.what = d.tagFree || ''; rec.tags = []; }
      if(isNew) S.itemLogs.push(rec);
      save(function(){ toastCfg('focusSavedMinutes', { minutes: fmtNum(d.minutes), unit: unit }); }); closeSheet(); renderGoals(); renderRemind();
      if(currentPage === 'pRecords') renderProject();
    }
  };
  if(isMulti){
    cfg.tagLabel = it.label || U('today.field.whatMulti');
    cfg.tagOptions = (it.options && it.options.length) ? it.options : [U('today.option.oneEntry')];
    cfg.tags = rec.tags || [];
  }else{
    cfg.tagLabel = it.label || U('today.field.what');
    cfg.tagFree = true;
    cfg.tagValue = rec.what || '';
    cfg.tagPlaceholder = it.ph || U('today.field.optional');
  }
  openLogSheet(cfg);
}

/* 灵光一闪：今日大文本域，随手写自动存；下方列出前几天的 */
var flashTimer = null;
function todayFlash(){
  var list = S.flashes.filter(function(f){ return f.date === TODAY(); });
  return list.length ? list[0] : null;
}
function renderFlashes(){
  var ta = $('flashTa');
  if(!ta) return;
  var cur = todayFlash();
  ta.value = cur ? cur.text : '';
  var listBox = $('flashList');
  listBox.innerHTML = '';
  var others = S.flashes.filter(function(f){ return f.date !== TODAY() && (f.text || '').trim(); })
    .sort(function(a,b){ return (a.date + (a.time||'')) < (b.date + (b.time||'')) ? 1 : -1; }).slice(0, 5);
  others.forEach(function(f){
    var row = el('div','flash-item');
    row.appendChild(el('div','flash-d', f.date.slice(5).replace('-', '.') + (f.time ? ' ' + f.time : '')));
    row.appendChild(el('div','flash-t', f.text));
    listBox.appendChild(row);
  });
}
function saveFlash(){
  var ta = $('flashTa');
  if(!ta) return;
  var v = ta.value.trim();
  var cur = todayFlash();
  if(!v){
    if(cur){ S.flashes = S.flashes.filter(function(f){ return f.id !== cur.id; }); save(); renderFlashes(); }
    return;
  }
  if(cur){ cur.text = v; cur.time = nowHHMM(); }
  else S.flashes.push({ id: uid('fl'), date: TODAY(), time: nowHHMM(), text: v });
  save(null, { highFrequency:true });   /* 输入停顿自动存：走高频通道 */
  renderFlashes();
}

/* ==================== 计划 / 倒计时 ==================== */
var planDateDraft = addDays(TODAY(), 1);
var planShowDone = false;

function countdownText(key){
  var d = diffDays(key, TODAY());
  if(d < 0) return U('today.label.pastDays', { n: -d });
  if(d === 0) return U('today.label.today');
  if(d === 1) return U('today.label.tomorrow');
  if(d === 2) return U('today.label.dayAfter');
  return U('today.label.leftDays', { n: d });
}
function planSorted(){
  return S.plans.slice().sort(function(a,b){
    if(a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}
function openPlanView(){
  showPage('pRecords');
  recordView = 'plan';
  renderRecords();
  window.scrollTo(0, 0);
}

/* 计划页 */
function renderPlan(){
  var q = $('planQuick');
  q.innerHTML = '';
  [[1,U('today.quick.tomorrow')],[3,U('today.quick.in3Days')],[7,U('today.quick.in7Days')]].forEach(function(pair){
    var b = el('button','chip' + (planDateDraft === addDays(TODAY(), pair[0]) ? ' on' : ''), pair[1]);
    b.addEventListener('click', function(){
      planDateDraft = addDays(TODAY(), pair[0]);
      renderPlan();
    });
    q.appendChild(b);
  });
  var dc = $('planDate');
  dc.value = planDateDraft;
  dc.onchange = function(){ planDateDraft = this.value || addDays(TODAY(), 1); renderPlan(); };

  var box = $('planList');
  box.innerHTML = '';
  var list = planSorted().filter(function(p){ return planShowDone || !p.done; });
  $('planToggleDone').textContent = planShowDone ? U('today.action.hideDone') : U('today.action.showDone');
  if(!list.length){
    box.appendChild(el('div','empty',U('today.empty.planEmpty')));
    return;
  }
  var byDate = {}, order = [];
  list.forEach(function(p){
    if(!byDate[p.date]){ byDate[p.date] = []; order.push(p.date); }
    byDate[p.date].push(p);
  });
  order.forEach(function(key){
    var d = parse(key);
    var g = el('div','pd-group');
    var h = el('div','pd-h');
    h.appendChild(el('div','pd-d', U('today.label.monthDay', { m: d.getMonth()+1, d: d.getDate() })));
    h.appendChild(el('div','pd-w', weekdayCN(d)));
    h.appendChild(el('div','pd-c', countdownText(key)));
    g.appendChild(h);
    var card = el('div','pd-card');
    byDate[key].forEach(function(p){
      var row = el('div','pd-row' + (p.done ? ' is-done' : ''));
      var ck = el('div','pd-check');
      ck.addEventListener('click', function(ev){ ev.stopPropagation(); togglePlanDone(p); });
      row.appendChild(ck);
      var main = el('div','pd-main');
      main.appendChild(el('div','pd-t', p.title));
      if(p.note) main.appendChild(el('div','pd-n', p.note));
      row.appendChild(main);
      var x = el('button','pd-x','×');
      x.addEventListener('click', function(ev){
        ev.stopPropagation();
        confirmBox(U('today.confirm.deletePlanTitle', { name: p.title }), U('today.confirm.deletePlanBody'), function(){
          S.plans = S.plans.filter(function(y){ return y.id !== p.id; });
          save(function(){ toastCfg('planDeleted'); }); renderPlan(); renderTasks(); renderRemind();
        });
      });
      row.appendChild(x);
      row.addEventListener('click', function(){ openPlanEdit(p); });
      card.appendChild(row);
    });
    g.appendChild(card);
    box.appendChild(g);
  });
}
function addPlan(){
  var inp = $('planInput');
  var v = inp.value.trim();
  if(!v){ toastCfg('planTextRequired'); inp.focus(); return; }
  S.plans.push({
    id: uid('pl'), date: planDateDraft, title: v,
    note:'', done:false, createdAt: Date.now()
  });
  save(function(){ toastCfg('planAdded', { date: countdownText(planDateDraft) }); });
  inp.value = '';
  /* 加完就收起标题旁的快速添加卡，回到干净的清单视图 */
  var pv = $('tlPlanView'), addBtn = $('planAddOpen');
  if(pv) pv.classList.remove('is-adding');
  if(addBtn) addBtn.setAttribute('aria-expanded', 'false');
  renderPlan(); renderTasks(); renderRemind();
}
function togglePlanDone(p){
  p.done = !p.done;
  if(p.done){ p.doneAt = TODAY(); p.doneTime = nowHHMM(); } else { delete p.doneAt; delete p.doneTime; }
  save(function(){ toastCfg(p.done ? 'planDone' : 'planUndone'); });
  renderPlan(); renderTasks(); renderRemind(); renderSchedule();
}
function openPlanEdit(p){
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + UH('today.sheet.editPlan') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.whichDay') + '</div><input class="inp" id="peDate" type="date" value="' + esc(p.date) + '"></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.whatDo') + '</div><input class="inp" id="peTitle" maxlength="30" value="' + esc(p.title) + '"></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.note') + '</div><input class="inp" id="peNote" maxlength="30" placeholder="' + UH('today.field.optional') + '" value="' + esc(p.note || '') + '"></div>' +
    '<div class="acts"><button class="btn d fx" id="peDel">' + UH('today.action.delete') + '</button>' +
      '<button class="btn g" id="peNo">' + UH('today.action.cancel') + '</button><button class="btn p" id="peOk">' + UH('today.action.save') + '</button></div>'
  );
  if(window.OLDatePicker) OLDatePicker.attach(body.querySelector('#peDate'), { allowEmpty: false });
  body.querySelector('#peNo').addEventListener('click', closeSheet);
  body.querySelector('#peDel').addEventListener('click', function(){
    confirmBox(U('today.confirm.deletePlanShortTitle'), U('today.confirm.deletePlanShortBody'), function(){
      S.plans = S.plans.filter(function(y){ return y.id !== p.id; });
      save(function(){ toastCfg('planDeleted'); }); closeSheet(); renderPlan(); renderTasks(); renderRemind();
    });
  });
  body.querySelector('#peOk').addEventListener('click', function(){
    var t = body.querySelector('#peTitle').value.trim();
    if(!t){ toastCfg('planTextRequired'); return; }
    p.date = body.querySelector('#peDate').value || p.date;
    p.title = t;
    p.note = body.querySelector('#peNote').value.trim();
    save(function(){ toastCfg('planEdited'); }); closeSheet(); renderPlan(); renderTasks(); renderRemind();
  });
}

/* 到期或逾期的计划，进今天的清单 */
function buildDuePlanGroup(){
  var t0 = TODAY();
  var list = S.plans.filter(function(p){ return !p.done && p.date <= t0; });
  if(!list.length) return null;
  var group = el('div','tgroup');
  var head = el('div','th');
  head.appendChild(el('div','th-n',U('today.label.dueToday')));
  head.appendChild(el('div','th-c', U('today.label.dueCount', { n: list.length })));
  group.appendChild(head);
  list.forEach(function(p){
    var row = el('div','task');
    row.dataset.pid = p.id;
    row.dataset.action = 'due-toggle';
    row.appendChild(el('div','check'));
    var main = el('div','task-main');
    main.appendChild(el('div','task-t', p.title));
    var meta = el('div','task-m');
    var late = diffDays(p.date, t0);
    meta.appendChild(el('span','due', late < 0 ? U('today.label.overdueShort', { n: -late }) : U('today.label.todayShort')));
    if(p.note) meta.appendChild(el('span', null, p.note));
    main.appendChild(meta);
    var more = el('button','task-more','⋯');
    more.title = '更多';
    more.dataset.action = 'due-more';
    row.appendChild(main); row.appendChild(more);
    group.appendChild(row);
  });
  return group;
}
function openPlanActions(p){
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + esc(p.title) + '</div>' +
    '<div class="shd-s">' + UH('today.label.planAt', { date: p.date, when: countdownText(p.date) }) + '</div></div>' +
    '<div class="card plain" id="paAct" style="padding:0 14px"></div>'
  );
  var box = body.querySelector('#paAct');
  function row(label, sub, fn, danger){
    var r = el('div','row');
    var m = el('div','row-main');
    m.appendChild(el('div','row-t', label));
    if(sub) m.appendChild(el('div','row-s', sub));
    r.appendChild(m);
    r.appendChild(el('div','row-a','›'));
    if(danger) r.querySelector('.row-t').style.color = 'var(--clay)';
    r.addEventListener('click', fn);
    box.appendChild(r);
  }
  row(U('today.menu.postponePlan'), U('today.menu.postponePlanSub'), function(){
    p.date = addDays(TODAY(), 1);
    save(function(){ toastCfg('taskPostponed'); }); closeSheet(); renderTasks(); renderPlan(); renderRemind();
  });
  row(U('today.menu.edit'), U('today.menu.editPlanSub'), function(){ closeSheet(); setTimeout(function(){ openPlanEdit(p); }, 180); });
  row(U('today.action.delete'), U('today.menu.deletePlanSub'), function(){
    confirmBox(U('today.confirm.deletePlanTitle', { name: p.title }), U('today.confirm.deletePlanBody'), function(){
      S.plans = S.plans.filter(function(y){ return y.id !== p.id; });
      save(function(){ toastCfg('planDeleted'); }); closeSheet(); renderTasks(); renderPlan(); renderRemind();
    });
  }, true);
}

/* ==================== 今日：日程（双栏时间轴） ====================
   计划栏（陶土橙）与实际栏（青绿）数据独立：
   · 计划 = plan 条目的 pStart/pEnd（+ 当天匹配的模板日程，虚线块）
   · 实际 = 同一条目的 aStart/aEnd（计时中 status='in_progress'，块拉到当前线）
   纯逻辑在 pages/timeline.js（TL 命名空间）；本文件只做渲染、交互和持久化。 */
var TL_PX = 0.8;              /* 每分钟像素数：一小时 48px，想调疏密改这里 */
var TL_SNAP = 5;              /* 拖动吸附粒度（分钟） */
var tlDrag = null;            /* 拖动中状态；渲染函数看到它就跳过整体重绘 */
var tlTimer = null;           /* 30s 轮询：推进当前线与计时中的块 */
/* 正在查看的日期（YYYY-MM-DD）。null = 今天；切换只改变这个视图状态，不动任何记录。 */
var tlViewDate = null;
/* 只在「换日期/首次打开」时自动滚轴：拖动、勾选、30s 轮询等重绘都保持用户当前位置 */
var tlLastScrolledDate = null;
/* 当前滚动容器引用：重绘会销毁重建它，先记下 scrollTop 再原样放回，
   否则每次拖动保存都会把视口弹回顶端（看起来像"莫名跳转"）。 */
var tlScrollerEl = null;
/* 卡片双视图状态：false=时间轴，true=绿色文字版（定好的事）。
   切换只改卡片 class，不重建时间轴；日期、滚动位置、计时状态都原样留着。 */
var tlPlanViewOn = false;
function tlDate(){ return tlViewDate || TODAY(); }
function tlIsToday(){ return tlDate() === TODAY(); }
/* YYYY-MM-DD 字典序即时间序：过去 < 今天 < 未来 */
function tlIsFuture(){ return tlDate() > TODAY(); }
function tlShiftDate(delta){
  var box = $('schWrap');
  if(box){ box.classList.add('is-shift'); setTimeout(function(){ box.classList.remove('is-shift'); }, 200); }
  tlViewDate = delta === 0 ? null : addDays(tlDate(), delta);   /* 0 = 回到今天 */
  renderSchedule();
}

/* 纸面中轴翻页：时间轴 ↔ 绿色文字版双向切换。
   纸张（#schFlip）绕中轴转 -180°：正面时间轴转走、背面绿色清单转正，两个方向是同一个动作。
   两面的翻页三角都长在纸上（#tlFold / #tlFoldBack），跟着纸一起转，不再需要 JS 算位移。
   这里只做三件事：切 .is-text 让 CSS 走 3D 过渡、压一层翻页投影、翻页中锁住重复点击。
   时间轴 DOM 不重建，日期 / 滚动位置 / 计时状态原样保留。 */
var TL_FLIP_MS = 900;      /* 翻页时长（毫秒）：与 today.css 的 --tl-flip-ms 保持一致 */
var tlFlipping = false;    /* 翻页中：忽略重复点击，翻完自动放开 */
function tlTogglePlanView(){
  var box = $('schWrap');
  if(!box || tlFlipping) return;
  var toText = !tlPlanViewOn;
  var pv = $('tlPlanView');

  /* 状态一步到位：CSS 的 transform 过渡负责“翻”，这里不做任何关键帧动画 */
  if(toText) box.classList.add('is-text'); else box.classList.remove('is-text');
  tlPlanViewOn = toText;
  if(toText){
    renderPlan();
    if(pv) pv.scrollTop = 0;      /* 每次翻开都从清单顶部看起 */
  }
  tlPlayFlipShade(box);
}

/* 翻页投影 + 翻页锁：只在真浏览器支持 Web Animations 时启用；
   假 DOM、或用户勾了「减少动态效果」时直接跳过，功能照常。 */
function tlPlayFlipShade(box){
  var shade = $('tlFlipShade');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(reduce || !shade || !shade.animate || !box.classList) return;
  tlFlipping = true;
  box.classList.add('is-flipping');
  var unlock = function(){
    tlFlipping = false;
    box.classList.remove('is-flipping');
  };
  var a = shade.animate([
    { opacity: 0 },
    { opacity: .45, offset: .5 },   /* 半程纸面侧对光源，影子最深 */
    { opacity: 0 }
  ], { duration: TL_FLIP_MS, easing: 'cubic-bezier(.2,.7,.2,1)' });
  a.onfinish = unlock;
  setTimeout(unlock, TL_FLIP_MS + 80);   /* 兜底：动画被打断也一定解锁 */
}

/* 指定日期的模板日程（按每周几或指定日期匹配）——
   查看非今天时也按那天的星期投影，模板本体不写入 plans */
function scheduleFor(date){
  var d = parse(date), wd = d.getDay();
  return S.schedule.filter(function(s){
    if(s.date) return s.date === date;
    return s.weekday != null && +s.weekday === wd;
  }).sort(function(a,b){ return (a.start||'').localeCompare(b.start||''); });
}
function todaySchedule(){ return scheduleFor(TODAY()); }

/* 一次渲染所需的全部块数据：计划列与实际列分开收集 */
function tlCollect(){
  var t0 = tlDate();                         /* 按当前查看日期过滤，绝不拿今天的数据冒充 */
  var now = new Date();
  var nowMin = now.getHours()*60 + now.getMinutes();
  var dayPlans = S.plans.filter(function(p){ return p.date === t0; });
  var tpl = TL.activeTemplates(scheduleFor(t0), dayPlans).map(function(t){
    return { tpl: t, kind: 'tpl', id: t.id, title: t.title,
             s: TL.toMin(t.start), e: t.end ? TL.toMin(t.end) : TL.toMin(t.start) + 60 };
  });
  var planBlocks = dayPlans.filter(function(p){ return p.pStart; }).map(function(p){
    var st = TL.stateOf(p);
    return { entry: p, kind: 'plan', id: p.id, title: p.title, done: st === 'planDone',
             s: TL.toMin(p.pStart), e: p.pEnd ? TL.toMin(p.pEnd) : TL.toMin(p.pStart) + 60 };
  });
  var actBlocks = dayPlans.filter(function(p){ return p.aStart; }).map(function(p){
    /* 计时状态只属于今天：过去日期即使残留 in_progress 也按已结束显示，不拉到当前线 */
    var running = tlIsToday() && (p.status === 'in_progress' || !p.aEnd);
    return { entry: p, kind: 'actual', id: 'a_' + p.id, title: p.title, running: running,
             s: TL.toMin(p.aStart),
             e: running ? Math.max(nowMin, TL.toMin(p.aStart) + 15)
                        : (p.aEnd ? TL.toMin(p.aEnd) : TL.toMin(p.aStart) + 15) };
  });
  /* 计划列冲突标红（模板也参与占位判断；实际与计划重叠不算错——那正是记录的意义） */
  var allPlan = planBlocks.concat(tpl.map(function(t){
    return { id: t.id, s: t.s, e: t.e };
  }));
  return { t0: t0, nowMin: nowMin, dayPlans: dayPlans, tpl: tpl,
           planBlocks: planBlocks, actBlocks: actBlocks,
           conflicts: TL.conflictIds(allPlan) };
}

function renderSchedule(){
  var box = $('schWrap');
  if(!box) return;
  if(tlDrag) return;                       /* 拖动中不整体重绘，防止把正在拖的块抽走 */
  /* 重建前留住滚动位置；换日期时才重新定位，其余重绘（拖动保存/勾选/轮询）保持原样 */
  var keepScroll = tlScrollerEl ? tlScrollerEl.scrollTop : null;
  var dateChanged = tlLastScrolledDate !== tlDate();
  /* 时间轴内容固定生成到纸的正面（#schFront），页脚/绿色清单在宿主和纸背面，不会跟着重建。
     带 .tl-persist 的常驻节点保留；假 DOM 测试里没有 #schFront，退回卡片容器，行为同旧版。 */
  var front = $('schFront') || box;
  Array.prototype.slice.call(front.children).forEach(function(n){
    if(!n.classList || !n.classList.contains('tl-persist')) n.remove();
  });
  var C = tlCollect();

  /* 卡片头：标题随日期变化（今天=今天的安排，其他=11.30 周一）；
     桌面端用 ‹ 今天 › 明确切换，手机上还可以直接在卡片内横滑 */
  var head = el('div','tl-head');
  var hd = parse(tlDate());
  var title = tlIsToday()
    ? U('today.section.schedule')
    : U('today.label.monthDay', { m: hd.getMonth()+1, d: hd.getDate() }) + ' ' + weekdayCN(hd);
  head.appendChild(el('div','tl-head-t', title));
  var nav = el('div','tl-nav');
  var prevB = el('button','tl-navbtn','‹');
  prevB.title = U('today.tl.prevDay');
  prevB.addEventListener('click', function(){ tlShiftDate(-1); });
  var todayB = el('button','tl-navbtn is-today', U('today.tl.backToday'));
  todayB.addEventListener('click', function(){ tlShiftDate(0); });
  var nextB = el('button','tl-navbtn','›');
  nextB.title = U('today.tl.nextDay');
  nextB.addEventListener('click', function(){ tlShiftDate(1); });
  nav.appendChild(prevB); nav.appendChild(todayB); nav.appendChild(nextB);
  head.appendChild(nav);
  front.appendChild(head);

  front.appendChild(el('div','tl-hint', U('today.tl.hint.drag')));

  /* 轴主体：小时刻度列 + 计划栏 + 实际栏（共用一条当前线） */
  var scroller = el('div','tl-scroller');
  tlScrollerEl = scroller;
  var grid = el('div','tl-grid');
  var hours = el('div','tl-hours');
  /* 点小时刻度列 = 回到现在（只有今天有"现在"）。按钮已移除；
     两栏空白处仍是点一下新建，事件块单击仍是设置，互不抢。 */
  if(tlIsToday()){
    hours.classList.add('is-now');
    hours.title = U('today.tl.nowBtn');
    hours.addEventListener('click', function(){ tlScrollToNow(true); });
  }
  for(var h = 0; h <= 24; h++){
    var lab = el('div','tl-hl', (h < 10 ? '0' : '') + h);
    lab.style.top = (h * 60 * TL_PX) + 'px';
    if(h % 2) lab.classList.add('minor');   /* 单数小时淡显示，减少拥挤 */
    hours.appendChild(lab);
  }
  var lanePlan = el('div','tl-lane is-plan');
  var laneAct = el('div','tl-lane is-actual');
  grid.appendChild(hours); grid.appendChild(lanePlan); grid.appendChild(laneAct);

  /* 计划块（条目实体块 + 模板虚线块） */
  C.planBlocks.forEach(function(b){ lanePlan.appendChild(tlBuildBlock(b, C)); });
  C.tpl.forEach(function(b){
    var n = tlBuildBlock(b, C);
    n.classList.add('is-tpl');
    lanePlan.appendChild(n);
  });
  if(!C.planBlocks.length && !C.tpl.length){
    lanePlan.appendChild(el('div','tl-empty', U('today.tl.empty.plan')));
  }
  /* 实际块：未来日期不显示实际记录，也不允许补录 */
  if(!tlIsFuture()){
    C.actBlocks.forEach(function(b){
      var n = tlBuildBlock(b, C);
      if(b.running) n.classList.add('is-running');
      laneAct.appendChild(n);
    });
  }
  if(!laneAct.children.length){
    /* 两个分支分开写：检查器要求 U 的 key 必须是静态字面量 */
    var actEmpty = tlIsFuture() ? U('today.tl.empty.actualFuture') : U('today.tl.empty.actual');
    laneAct.appendChild(el('div','tl-empty', actEmpty));
  }

  /* 当前时间线：只画今天，且只留线条（加粗陶土红，去掉时间标签和圆点） */
  if(tlIsToday()){
    var nowLine = el('div','tl-now');
    nowLine.style.top = (C.nowMin * TL_PX) + 'px';
    grid.appendChild(nowLine);
  }

  scroller.appendChild(grid);
  front.appendChild(scroller);
  /* 原样放回用户之前的视口高度；换日期时下面会重新定位，这里不抢 */
  if(!dateChanged && keepScroll != null) scroller.scrollTop = keepScroll;

  /* 空白处点一下 = 在查看日期的那一天新建；未来日期的实际栏不接新建 */
  tlAttachLongPress(lanePlan, 'plan');
  if(!tlIsFuture()) tlAttachLongPress(laneAct, 'actual');

  /* 卡片内横滑切日期（只认明确横向手势，不碰块拖动和纵向滚动） */
  tlBindSwipe();

  /* 只有首次打开或切换日期才自动滚轴；拖动后的重绘/30s 轮询保持当前滚动位置，
     否则一松手就跳回现在。想手动回去用「回到现在」按钮。 */
  if(dateChanged){
    tlLastScrolledDate = tlDate();
    requestAnimationFrame(function(){
      if(tlIsToday()) tlScrollToNow(false);
      else scroller.scrollTop = Math.max(0, 8*60*TL_PX - 40);
    });
  }

  /* 30s 轮询：只在今天视图推进当前线和计时中的块（拖动中、页面隐藏时跳过） */
  if(!tlTimer){
    tlTimer = setInterval(function(){
      if(tlDrag || !tlIsToday()) return;
      var p = $('pToday');
      if(!p || !p.classList.contains('on')) return;
      renderSchedule();
    }, 30000);
  }
}

/* 卡片内左右滑：› 看明天、‹ 看昨天。
   只接在 #schWrap 容器上（重建 innerHTML 不丢监听）；块/按钮上的手势不参与。 */
function tlBindSwipe(){
  var box = $('schWrap');
  if(!box || box.dataset.tlSwipe) return;
  box.dataset.tlSwipe = '1';
  var sx = 0, sy = 0, downAt = 0, tracking = false;
  box.addEventListener('pointerdown', function(ev){
    tracking = false;
    if(tlPlanViewOn) return;    /* 翻到绿色文字版时不横滑切日期，避免和清单滚动抢手势 */
    if(ev.target.closest('.tl-block, .tl-hd, .tl-e, .tl-planview, .tl-fold, button, input, select')) return;
    tracking = true; sx = ev.clientX; sy = ev.clientY; downAt = Date.now();
  });
  box.addEventListener('pointerup', function(ev){
    if(!tracking) return;
    tracking = false;
    var dx = ev.clientX - sx, dy = ev.clientY - sy;
    /* 阈值：60px 且横向占优，800ms 内完成——避免把纵向滚动/长按误判成翻页 */
    if(Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy)*1.5) return;
    if(Date.now() - downAt > 800) return;
    tlShiftDate(dx < 0 ? 1 : -1);
  });
  box.addEventListener('pointercancel', function(){ tracking = false; });
}

/* 块定位与高度（含 24:00 截断标红：overflow 的块贴着底边并压红框） */
function tlPlace(node, b){
  var top = Math.max(0, b.s * TL_PX);
  var bot = Math.min(1440, b.e) * TL_PX;
  node.style.top = top + 'px';
  node.style.height = Math.max(18, bot - top) + 'px';
  if(b.e > 1440) node.classList.add('is-overflow');
}

function tlBuildBlock(b, C){
  var st = TL.stateOf(b.entry || {});
  var node = el('div','tl-block is-' + b.kind + (b.done ? ' is-done' : '') + (b.running ? ' is-running' : '') +
    (b.tpl ? ' is-tpl' : '') + (C.conflicts[b.id] ? ' is-conflict' : ''));
  /* 用户挑的颜色：计划/实际各存各的，模板块存在日程条目上；空值=主题默认 */
  var col = TL.blockColor(b);
  if(col) node.classList.add('tl-c-' + col);
  tlPlace(node, b);
  /* 主文本：块窄时优先保标题，时间放第二行 */
  var t = el('div','tl-bt', b.title || U('today.tl.noPlan'));
  node.appendChild(t);
  var sub = el('div','tl-bs');
  if(b.kind === 'actual'){
    var planPair = b.entry;
    var txt = TL.toHHMM(b.s) + ' – ' + (b.running ? U('today.tl.running') : TL.toHHMM(b.e));
    sub.textContent = txt;
    /* 与原计划的差异：晚开始/超时都直接说人话 */
    if(planPair && planPair.pStart && planPair.pEnd){
      /* b.s / b.e 在 tlCollect 里已经是分钟数，别再过 toMin（它会把数字当 HH:MM 解析 ×60） */
      var diff = b.e - TL.toMin(planPair.pEnd);
      var late = b.s - TL.toMin(planPair.pStart);
      if(late > 0) sub.textContent += ' · ' + U('today.tl.lateMin', { n: late });
      else if(diff > 0 && !b.running) sub.textContent += ' · ' + U('today.tl.overMin', { n: diff });
      else if(diff <= 0 && !b.running && late <= 0) sub.textContent += ' · ' + U('today.tl.withinPlan');
    } else if(!planPair || !planPair.pStart){
      sub.textContent += ' · ' + U('today.tl.noPlan');
    }
    if(b.running){
      var el6 = el('div','tl-run', U('today.tl.elapsed', { h: Math.floor((C.nowMin - b.s)/60), m: (C.nowMin - b.s)%60 }));
      node.appendChild(el6);
    }
  } else {
    sub.textContent = TL.toHHMM(b.s) + ' – ' + TL.toHHMM(Math.min(1440, b.e)) + (b.tpl ? ' · ' + U('today.tl.tplTag') : '');
    if(b.done) sub.textContent += ' · ' + U('today.tl.doneTag');
  }
  node.appendChild(sub);
  /* 操作钮：计划块 ▶ 开始计时；计时中 ■ 结束（固定右上角，不跟文本挤）。
     计时只属于今天：昨天/未来的块都不出现这两个按钮。 */
  if(tlIsToday() && b.kind === 'plan' && b.entry && !b.done && !b.entry.aStart){
    var go = el('button','tl-go', '▶');
    go.title = '开始计时';
    go.addEventListener('click', function(ev){ ev.stopPropagation(); tlStartTimer(b.entry); });
    node.appendChild(go);
  }
  if(tlIsToday() && b.running){
    var stop = el('button','tl-go is-stop', '■');
    stop.title = '结束计时';
    stop.addEventListener('click', function(ev){ ev.stopPropagation(); tlStopTimer(b.entry); });
    node.appendChild(stop);
  }
  /* 计时中的计划块：▶ 点掉后 aStart 有值，原来的 ▶ 条件不再成立，
     若这里不补一个 ■，用户点的那块就"按钮消失"了（■ 只画在实际栏）。 */
  if(tlIsToday() && b.kind === 'plan' && b.entry && b.entry.status === 'in_progress'){
    var stopPlan = el('button','tl-go is-stop', '■');
    stopPlan.title = '结束计时';
    stopPlan.addEventListener('click', function(ev){ ev.stopPropagation(); tlStopTimer(b.entry); });
    node.appendChild(stopPlan);
  }
  /* 左侧竖条 = 拖动把手（手机上也只有这里是拖动区，其余照常滚动页面）
     类名用 .tl-hd：.tl-h 已被记录页时间轴的日期行占用，撞名会互相污染样式 */
  var hd = el('div','tl-hd');
  node.appendChild(hd);
  /* 上下边缘：上边拖开始时间、下边拖结束时间（各 7px 热区） */
  var et = el('div','tl-et');
  var ed = el('div','tl-e');
  node.appendChild(et);
  node.appendChild(ed);

  var target = b;
  tlAttachDrag(hd, node, target, 'move');
  tlAttachDrag(et, node, target, 'resize-start');
  tlAttachDrag(ed, node, target, 'resize');
  /* 块本体也能整块拖（桌面鼠标）：左右/上下都不变，只挪起止时间。
     手机上仍只能拖三个把手——本体要留给页面上下滚动（touch-action:pan-y）。 */
  tlAttachDrag(node, node, target, 'move');

  /* 单击：直接开块设置（换颜色 + 编辑时间 + 完成/撤销）。
     之前双击不触发，是因为块本体 pointerdown 的 preventDefault 吞掉了兼容鼠标事件；
     现在不用双击，也不再延迟 —— 拖动结束后的 click 仍由 300ms 抑制窗挡掉。 */
  node.addEventListener('click', function(){
    if(Date.now() - tlLastDragEnd < 300) return;
    openTlColorSheet(b);
  });
  return node;
}
var tlLastDragEnd = 0;    /* 拖动刚结束的时间戳：pointerup 后浏览器还会补发一次 click */

/* ---------- 单击块 → 块设置：换颜色 + 编辑时间 + 完成/撤销入口 ----------
 * 三色红黄蓝：同饱和度、同亮度，只有色相不同（见 today.css 的 --tl-hue-*）。
 * 计划块写 pColor、实际块写 aColor、模板块写日程条目的 color，都是可选字段，
 * 旧备份没有这几个字段时回落到主题默认色，不需要数据迁移。 */
function openTlColorSheet(b){
  if(!b) return;
  var isTpl = b.kind === 'tpl', isAct = b.kind === 'actual';
  var item = isTpl ? b.tpl : b.entry;
  if(!item) return;
  var cur = TL.blockColor(b);
  /* 四个色卡分别写死 key：检查器要求 U()/UH() 必须是静态字面量 */
  var swatchDefs = [
    { c: '', cls: 'is-default', label: UH('today.tl.color.default') },
    { c: 'red', cls: 'is-red', label: UH('today.tl.color.red') },
    { c: 'yellow', cls: 'is-yellow', label: UH('today.tl.color.yellow') },
    { c: 'blue', cls: 'is-blue', label: UH('today.tl.color.blue') }
  ];
  var swatchHtml = swatchDefs.map(function(s){
    return '<button type="button" class="tl-sw ' + s.cls + (s.c === cur ? ' is-on' : '') +
      '" data-c="' + s.c + '" title="' + s.label + '"><i></i><span>' + s.label + '</span></button>';
  }).join('');
  /* 单击就进设置，所以编辑时间必须放在这里；模板块走原来的模板编辑器 */
  var editTime = '<div class="field"><button class="btn g" id="tlcTime" style="width:100%">' +
    UH('today.tl.color.edit') + '</button></div>';
  var extra = '';
  if(isTpl){
    extra = '<div class="field"><button class="btn g" id="tlcEdit" style="width:100%">' +
      UH('today.tl.color.editTpl') + '</button></div>';
  } else if(isAct){
    extra = editTime + '<div class="field"><button class="btn g" id="tlcUndo" style="width:100%">' +
      UH('today.tl.color.undoActual') + '</button></div>';
  } else {
    var doneLabel;
    if(item.done) doneLabel = UH('today.tl.color.undone');
    else doneLabel = UH('today.tl.color.done');
    extra = editTime + '<div class="field"><button class="btn g" id="tlcDone" style="width:100%">' +
      doneLabel + '</button></div>';
  }
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + UH('today.tl.color.title') + '</div>' +
    '<div class="shd-s">' + esc(item.title || '') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.tl.color.label') + '</div>' +
      '<div class="tl-swatches">' + swatchHtml + '</div></div>' + extra +
    '<div class="acts"><button class="btn g" id="tlcClose">' + UH('today.tl.color.close') + '</button></div>'
  );
  body.querySelector('#tlcClose').addEventListener('click', closeSheet);
  var swatches = body.querySelectorAll('.tl-sw');
  for(var i = 0; i < swatches.length; i++){
    swatches[i].addEventListener('click', function(){
      var c = this.getAttribute('data-c') || '';
      if(isTpl) item.color = c;
      else if(isAct) item.aColor = c;
      else item.pColor = c;
      save(function(){
        closeSheet(); renderSchedule();
        if(!isTpl){ renderPlan(); renderRemind(); }
      });
    });
  }
  var timeBtn = body.querySelector('#tlcTime');
  if(timeBtn) timeBtn.addEventListener('click', function(){
    closeSheet(); openTlSheet(isAct ? 'actual' : 'plan', item);
  });
  var doneBtn = body.querySelector('#tlcDone');
  if(doneBtn) doneBtn.addEventListener('click', function(){ closeSheet(); togglePlanDone(item); });
  var undoBtn = body.querySelector('#tlcUndo');
  if(undoBtn) undoBtn.addEventListener('click', function(){ closeSheet(); tlUndoActual(item); });
  var editBtn = body.querySelector('#tlcEdit');
  if(editBtn) editBtn.addEventListener('click', function(){ closeSheet(); openSchEdit(item); });
}

/* 三种拖法共用的范围计算：move=整块平移，resize-start=拖上边改开始，resize=拖下边改结束 */
function tlDragRange(b, d, mode){
  if(mode === 'move') return { s: b.s + d, e: b.e + d };
  if(mode === 'resize-start') return { s: Math.min(b.e - 5, b.s + d), e: b.e };
  return { s: b.s, e: Math.max(b.s + 5, b.e + d) };
}

/* ---------- 拖动（借鉴 weekly-planner：吸附 5 分钟、实时冲突变红、顺延只对计划栏） ---------- */
function tlAttachDrag(handle, blockEl, b, mode){
  handle.addEventListener('pointerdown', function(ev){
    if(handle === blockEl){
      /* 本体拖动只给桌面鼠标；触摸时 block 上是 pan-y，硬拖会和页面滚动打架，
         手机上请用左侧竖条 / 上下边缘三个把手。计时按钮有自己的点击，不发起拖动。 */
      if(ev.pointerType !== 'mouse') return;
      if(ev.target !== blockEl && ev.target.closest && ev.target.closest('button')) return;
      /* 这里不能 preventDefault：会吞掉 click/dblclick 等兼容鼠标事件，
         块单击就打不开设置了。禁选中靠 CSS 的 user-select:none，足够防拖拽选字。 */
      ev.stopPropagation();
    } else {
      ev.preventDefault(); ev.stopPropagation();
    }
    if(handle.setPointerCapture) try{ handle.setPointerCapture(ev.pointerId); }catch(e){}
    var C = tlCollect();
    var isTpl = b.kind === 'tpl';
    tlDrag = {
      handle: handle, blockEl: blockEl, target: b, mode: mode,
      startY: ev.clientY, moved: false,
      origS: b.s, origE: b.e,
      /* 拖模板块时现场生成当日副本，之后拖的就是副本（幂等：刷新不复活模板） */
      entry: isTpl ? null : b.entry,
      cascadeList: null, atIdx: -1
    };
    if(!isTpl && b.kind === 'plan' && mode === 'move'){
      /* 顺延基准：把当天全部计划条目按开始时间排好，记下被拖块的下标 */
      var list = C.planBlocks.slice().sort(function(x, y){ return x.s - y.s; });
      tlDrag.cascadeList = list.map(function(x){
        return { id: x.id, start: x.s, end: x.e };
      });
      tlDrag.atIdx = list.map(function(x){ return x.id; }).indexOf(b.id);
    }
    blockEl.classList.add('is-dragging');
  });
  handle.addEventListener('pointermove', function(ev){
    if(!tlDrag || tlDrag.handle !== handle) return;
    var dy = ev.clientY - tlDrag.startY;
    if(Math.abs(dy) > 3) tlDrag.moved = true;
    if(!tlDrag.moved) return;
    var dMin = TL.snap(dy / TL_PX, TL_SNAP);
    tlDrag.delta = dMin;
    var b0 = tlDrag.target;
    var r = tlDragRange(b0, dMin, tlDrag.mode);
    tlPlace(blockEl, { s: r.s, e: r.e, kind: b0.kind });
    /* 拖动过程中实时判冲突：压到别人就变红，松手前就看得见 */
    var s = r.s, e = r.e;
    var hit = false;
    tlCollect().planBlocks.concat(tlCollect().tpl).forEach(function(o){
      if(o.id === b0.id) return;
      if(TL.overlaps(s, e, o.s, o.e)) hit = true;
    });
    blockEl.classList.toggle('is-conflict', hit);
  });
  function finish(ev){
    if(!tlDrag || tlDrag.handle !== handle) return;
    var d = tlDrag;
    tlDrag = null;
    blockEl.classList.remove('is-dragging');
    if(d.moved) tlLastDragEnd = Date.now();
    /* 单击（按下没移动）不要重绘：重建滚动容器会把 scrollTop 清零，看起来像"跳到顶端"。
       拖动状态已经清掉了，直接等 click 事件去开编辑弹层即可。 */
    if(!d.moved || !d.delta) return;
    if(d.target.kind === 'tpl'){ tlCommitTpl(d); return; }
    var p = d.entry;
    var dMin = d.delta;
    if(d.mode === 'move'){
      var ns = TL.clampMin(d.origS + dMin), ne = TL.clampMin(d.origE + dMin);
      /* 拖哪栏只改哪栏：计划块不动实际，实际块也不倒改计划 */
      if(d.target.kind === 'actual'){
        if(p.aStart){
          if(p.aEnd){ p.aStart = TL.toHHMM(ns); p.aEnd = TL.toHHMM(ne); }
          else { p.aStart = TL.toHHMM(ns); }      /* 计时中只挪起点，结束时间还没发生 */
        }
      } else if(p.pStart){
        p.pStart = TL.toHHMM(ns); p.pEnd = TL.toHHMM(ne);
      }
      /* 顺延只对计划栏 move 生效；实际栏是已发生的事实，不级联 */
      var cascaded = 0;
      if(d.target.kind === 'plan' && d.cascadeList && d.atIdx >= 0 && p.pStart){
        TL.cascadeAfter(d.cascadeList, d.atIdx, dMin).forEach(function(sh){
          if(sh.id === p.id) return;
          var q = byId(S.plans, sh.id);
          if(q && q.pStart){ q.pStart = sh.start; q.pEnd = sh.end; cascaded++; }
        });
      }
      save(function(){
        if(cascaded) toast(U('today.tl.toast.cascade', { n: cascaded }));
      });
    } else if(d.mode === 'resize-start'){
      /* 上边缘：只改当前栏的开始时间，结束时间不动；至少保 5 分钟 */
      var ns2 = Math.min(d.origE - 5, TL.clampMin(d.origS + dMin));
      if(d.target.kind === 'actual'){
        if(p.aStart) p.aStart = TL.toHHMM(ns2);
      } else if(p.pStart){
        p.pStart = TL.toHHMM(ns2);
      }
      save();
    } else {
      var ne2 = TL.clampMin(d.origE + dMin);
      if(ne2 - d.origS < 5) ne2 = d.origS + 5;    /* 拖太短：至少保 5 分钟 */
      if(d.target.kind === 'actual'){
        if(p.aEnd) p.aEnd = TL.toHHMM(ne2);
      } else if(p.pStart){
        p.pEnd = TL.toHHMM(ne2);
      }
      save();
    }
    renderSchedule(); renderPlan(); renderRemind();
  }
  handle.addEventListener('pointerup', finish);
  handle.addEventListener('pointercancel', finish);
}

/* 拖模板块 → 生成当日副本（拖完落库，模板本体今天不再出现） */
function tlCommitTpl(d){
  var t = d.target.tpl;
  /* 三种拖法都能把模板落成当日副本：本体拖=起止一起挪；拖上/下边只改一端 */
  var s = d.mode === 'resize-start' ? TL.clampMin(d.origS + d.delta) : TL.clampMin(d.origS);
  var e = d.mode === 'move' ? TL.clampMin(d.origE + d.delta) : TL.clampMin(d.origE);
  s = Math.min(s, e - 5);
  if(e - s < 5) e = s + 5;
  S.plans.push({
    id: uid('pl'), date: tlDate(), title: t.title, note: t.place || '',
    done: false, createdAt: Date.now(), status: '',
    pStart: TL.toHHMM(s), pEnd: TL.toHHMM(e), aStart: '', aEnd: '', srcId: t.id
  });
  save(function(){ toast(U('today.tl.toast.added', { start: TL.toHHMM(s), end: TL.toHHMM(e) })); });
  renderSchedule();
}

/* ---------- 空白处点一下 / 长按新建（借鉴 weekly-planner useEmptyPress） ----------
 * 点一下（<520ms、位移 <8px）或长按满 520ms 都会在那个时间新建；拖动（位移超 8px）不算。 */
function tlEmptyCreate(lane, kind, clientY){
  var rect = lane.getBoundingClientRect();
  /* rect.top 是视口坐标，已含滚动偏移，不能再加 scrollTop（否则滚动后落点整体偏移） */
  var atMin = TL.snap((clientY - rect.top) / TL_PX, 15);
  /* 默认开始时间取这一栏里、点击点之前最后一件的结束时间（比按的位置更常对） */
  var C = tlCollect();
  var pool = kind === 'plan'
    ? C.planBlocks.concat(C.tpl)
    : C.actBlocks;
  var before = pool.filter(function(b){ return b.e <= atMin; });
  var def = before.length ? before[before.length - 1].e : atMin;
  openTlSheet(kind, null, { start: TL.toHHMM(def), date: tlDate() });
}
function tlAttachLongPress(lane, kind){
  var timer = null, sx = 0, sy = 0, fired = false, downAt = 0;
  lane.addEventListener('pointerdown', function(ev){
    if(ev.target !== lane) return;              /* 只认空白处，块上的按住不归这里管 */
    fired = false; downAt = Date.now();
    sx = ev.clientX; sy = ev.clientY;
    timer = setTimeout(function(){
      fired = true; timer = null;
      tlEmptyCreate(lane, kind, ev.clientY);
    }, 520);
  });
  lane.addEventListener('pointermove', function(ev){
    if(timer && (Math.abs(ev.clientX - sx) > 8 || Math.abs(ev.clientY - sy) > 8)){
      clearTimeout(timer); timer = null;
    }
  });
  lane.addEventListener('pointerup', function(ev){
    var hadTimer = !!timer;
    if(timer){ clearTimeout(timer); timer = null; }
    if(fired || !hadTimer) return;              /* 长按已新建，或早被拖动取消 */
    if(Math.abs(ev.clientX - sx) > 8 || Math.abs(ev.clientY - sy) > 8) return;
    if(Date.now() - downAt >= 520) return;
    tlEmptyCreate(lane, kind, ev.clientY);
  });
  lane.addEventListener('pointercancel', function(){
    if(timer){ clearTimeout(timer); timer = null; }
  });
}

/* ---------- 计时（开始/结束只动实际侧字段；计划时间永远不被覆盖） ---------- */
function tlStartTimer(p){
  if(!tlIsToday() || !p || p.aStart) return;   /* 计时只允许今天 */
  p.aStart = nowHHMM(); p.aEnd = ''; p.status = 'in_progress';
  save(function(){ toast(U('today.tl.toast.timerOn', { title: p.title })); });
  renderSchedule(); renderRemind();
}
function tlStopTimer(p){
  if(!tlIsToday() || !p || !p.aStart) return;  /* 计时只允许今天 */
  var dur = TL.toMin(nowHHMM()) - TL.toMin(p.aStart);
  p.aEnd = nowHHMM(); p.status = 'done';
  save(function(){
    /* dur 是分钟数（toMin 之差），以前按"分秒"拼会把 65 分钟显示成 1分5秒 */
    toast(U('today.tl.toast.timerOff', { dur: dur + U('core.fmt.min') }));
  });
  renderSchedule(); renderRemind();
}
function tlUndoActual(p){
  if(tlIsFuture() || !p || p.date > TODAY()) return;   /* 未来不允许动实际；过去的记录可以撤销/补录 */
  p.aStart = ''; p.aEnd = ''; p.status = '';
  save(function(){ toastCfg('planUndone'); });
  renderSchedule(); renderRemind();
}

/* ---------- 计划/实际 编辑弹层（时间三填二自动算；实际侧带「现在」一键填） ---------- */
function openTlSheet(kind, p, opts){
  opts = opts || {};
  if(kind === 'actual' && (tlIsFuture() || (p && p.date > TODAY()))) return;  /* 未来不许记实际 */
  var isNew = !p;
  var item = p || { id: uid('pl'), date: opts.date || tlDate(), title: '', note: '', done: false,
                    createdAt: Date.now(), status: '', pStart: '', pEnd: '', aStart: '', aEnd: '' };
  var isPlan = kind === 'plan';
  var cur = isPlan ? { s: item.pStart, e: item.pEnd } : { s: item.aStart, e: item.aEnd };
  if(opts.start && !cur.s) cur.s = opts.start;
  /* 弹层标题四个分支分开写：检查器要求 UH 的 key 必须是静态字面量 */
  var sheetTitle = isNew
    ? (isPlan ? UH('today.tl.sheet.newPlan') : UH('today.tl.sheet.newActual'))
    : (isPlan ? UH('today.tl.sheet.editPlan') : UH('today.tl.sheet.editActual'));
  /* 快捷时长胶囊：15/30/45/60/90 分钟，点一下填进时长框并同步算出另一端 */
  var quickHtml = '';
  [15, 30, 45, 60, 90].forEach(function(n){
    quickHtml += '<button type="button" class="tl-durbtn" data-min="' + n + '">' + n + '</button>';
  });
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + sheetTitle + '</div>' +
    '<div class="shd-s">' + esc(item.title) + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.whatDo') + '</div><input class="inp" id="tlT" maxlength="30" value="' + esc(item.title) + '"></div>' +
    '<div class="row2"><div class="field"><div class="field-l">' + UH('today.field.start') + '</div>' +
      '<input class="inp" id="tlS" type="time" value="' + esc(cur.s || '') + '">' +
      (isPlan ? '' : '<button class="btn g sm" id="tlNowS" style="margin-top:6px">' + UH('today.tl.btn.now') + '</button>') + '</div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.end') + '</div>' +
      '<input class="inp" id="tlE" type="time" value="' + esc(cur.e || '') + '">' +
      (isPlan ? '' : '<button class="btn g sm" id="tlNowE" style="margin-top:6px">' + UH('today.tl.btn.now') + '</button>') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.tl.sheet.duration') + '</div><input class="inp" id="tlD" type="number" min="5" step="5" inputmode="numeric"></div>' +
    '<div class="tl-durquick"><div class="field-l">' + UH('today.tl.dur.quick') + '</div><div class="tl-durbtns">' + quickHtml + '</div></div>' +
    (item.note !== undefined || isPlan ? '<div class="field"><div class="field-l">' + UH('today.field.note') + '</div><input class="inp" id="tlN" maxlength="30" placeholder="' + UH('today.field.optional') + '" value="' + esc(item.note || '') + '"></div>' : '') +
    /* 换颜色：手机上双击不好触发时，从编辑弹层也能进块设置 */
    (isNew ? '' : '<div class="field"><button class="btn g" id="tlColor" style="width:100%">' + UH('today.tl.color.open') + '</button></div>') +
    /* 计时入口：只有今天、没实际记录的计划可以开始；计时中的可以结束 */
    (tlIsToday() && isPlan && !isNew && !item.aStart && !item.done ? '<div class="field"><button class="btn p" id="tlGo" style="width:100%">' + UH('today.tl.btn.startTimer') + '</button></div>' : '') +
    (tlIsToday() && item.status === 'in_progress' ? '<div class="field"><button class="btn p" id="tlStop" style="width:100%">' + UH('today.tl.btn.stopTimer') + '</button></div>' : '') +
    '<div class="acts">' + (isNew ? '' : '<button class="btn d fx" id="tlDel">' + UH('today.action.delete') + '</button>') +
      '<button class="btn g" id="tlNo">' + UH('today.action.cancel') + '</button><button class="btn p" id="tlOk">' + UH('today.action.save') + '</button></div>'
  );
  if(window.OLTimePicker){
    OLTimePicker.attach(body.querySelector('#tlS'), { allowEmpty: true });
    OLTimePicker.attach(body.querySelector('#tlE'), { allowEmpty: true });
  }
  var sIn = body.querySelector('#tlS'), eIn = body.querySelector('#tlE'), dIn = body.querySelector('#tlD');
  var nowS = body.querySelector('#tlNowS'), nowE = body.querySelector('#tlNowE');
  /* 快捷时长：点一下填时长，按已有起点算终点（只有终点时倒推起点），并高亮当前档位。
     reconcile 的优先级是"起止齐全 > 时长"，所以这里必须同步改另一端，光填时长不生效。 */
  var quickBtns = [];
  if(body.querySelectorAll) quickBtns = Array.prototype.slice.call(body.querySelectorAll('.tl-durbtn'));
  function clearQuick(){ quickBtns.forEach(function(x){ x.classList.remove('is-on'); }); }
  quickBtns.forEach(function(btn){
    btn.addEventListener('click', function(){
      var n = parseInt(btn.dataset.min, 10);
      if(!(n > 0)) return;
      dIn.value = String(n);
      if(sIn.value) eIn.value = TL.toHHMM(Math.min(1440, TL.toMin(sIn.value) + n));
      else if(eIn.value) sIn.value = TL.toHHMM(Math.max(0, TL.toMin(eIn.value) - n));
      clearQuick(); btn.classList.add('is-on');
    });
  });
  dIn.addEventListener('input', clearQuick);
  function fillNow(inp){ inp.value = nowHHMM(); dIn.value = ''; clearQuick(); }
  if(nowS) nowS.addEventListener('click', function(){ fillNow(sIn); });
  if(nowE) nowE.addEventListener('click', function(){ fillNow(eIn); });
  body.querySelector('#tlNo').addEventListener('click', closeSheet);
  if(!isNew){
    body.querySelector('#tlDel').addEventListener('click', function(){
      confirmBox(U('today.tl.confirm.delPlanT'), U('today.tl.confirm.delPlanB'), function(){
        S.plans = S.plans.filter(function(y){ return y.id !== item.id; });
        save(function(){ toastCfg('planDeleted'); }); closeSheet(); renderSchedule(); renderPlan(); renderRemind();
      });
    });
  }
  if(body.querySelector('#tlColor')) body.querySelector('#tlColor').addEventListener('click', function(){
    closeSheet(); openTlColorSheet({ kind: isPlan ? 'plan' : 'actual', entry: item });
  });
  if(body.querySelector('#tlGo')) body.querySelector('#tlGo').addEventListener('click', function(){
    closeSheet(); tlStartTimer(item);
  });
  if(body.querySelector('#tlStop')) body.querySelector('#tlStop').addEventListener('click', function(){
    closeSheet(); tlStopTimer(item);
  });
  body.querySelector('#tlOk').addEventListener('click', function(){
    var title = body.querySelector('#tlT').value.trim();
    if(!title){ toastCfg('planTextRequired'); return; }
    var r = TL.reconcile(sIn.value, eIn.value, parseInt(dIn.value, 10) || 0);
    if(!r.start){ toastCfg('planTextRequired'); return; }
    if(!r.end) r.end = TL.toHHMM(TL.clampMin(TL.toMin(r.start) + 60));
    item.title = title;
    var note = body.querySelector('#tlN');
    if(note) item.note = note.value.trim();
    if(isPlan){
      item.pStart = r.start; item.pEnd = r.end;
    } else {
      item.aStart = r.start; item.aEnd = r.end;
      if(!item.status) item.status = 'done';
    }
    if(isNew) S.plans.push(item);
    save(function(){ toastCfg(isNew ? 'planAdded' : 'planEdited'); });
    closeSheet(); renderSchedule(); renderPlan(); renderTasks(); renderRemind();
  });
}

/* ---------- 待办拖入时间轴（复制，不移动原待办） ----------
 * 桌面（鼠标）：按下后移动 >8px 立即提起，不再要求长按——旧实现要求先静止 520ms，
 *              正常“按下就拖”会在 520ms 前被判为滚动而取消，这是上次失败的主因。
 * 触摸（iPhone）：保留 520ms 长按提起，避免和页面上下滚动抢手势；提起后用非被动
 *              touchmove preventDefault 压住滚动。
 * 落点吸附 5 分钟；时间按「查看日期」落库；拖错地方给轻提示，不产生数据。 */
var tlDnd = null;   /* { task, ghost, lane } */
function tlBindTaskDnd(){
  var box = $('taskWrap');
  if(!box || box.dataset.tlDnd) return;
  box.dataset.tlDnd = '1';
  box.addEventListener('pointerdown', function(ev){
    if(tlDnd || (ev.button && ev.button !== 0)) return;
    var row = ev.target.closest && ev.target.closest('.task[data-tid]');
    if(!row) return;
    /* 勾选框、更多按钮、内联输入上不发起拖拽，那些地方有自己的交互 */
    if(ev.target.closest('.check, button, input, .inline-add, [data-action="add-open"]')) return;
    var task = byId(S.tasks, row.dataset.tid);
    if(!task) return;
    var isTouch = ev.pointerType !== 'mouse';
    var sx = ev.clientX, sy = ev.clientY, timer = null, active = false;

    function stopScroll(e){ if(active) e.preventDefault(); }
    function cleanup(){
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onCancel);
      document.removeEventListener('touchmove', stopScroll);
      if(timer){ clearTimeout(timer); timer = null; }
    }
    function clearGhost(){
      var d = tlDnd;
      tlDnd = null;
      if(d){
        if(d.ghost) d.ghost.remove();
        if(d.lane) d.lane.classList.remove('is-droptarget');
      }
    }
    function activate(){
      if(active) return;
      active = true;
      var g = el('div','tl-dnd-ghost', task.title);
      document.body.appendChild(g);
      tlDnd = { task: task, ghost: g, lane: null };
      tlDndMove(sx, sy);
      if(isTouch) document.addEventListener('touchmove', stopScroll, { passive: false });
    }
    function onMove(e2){
      var dx = e2.clientX - sx, dy = e2.clientY - sy;
      if(!active){
        if(Math.abs(dx) <= 8 && Math.abs(dy) <= 8) return;
        if(isTouch){ cleanup(); return; }      /* 触摸：提起前移动 = 只是想滚页面 */
        activate();                            /* 鼠标：移动即拖 */
      }
      tlDndMove(e2.clientX, e2.clientY);
    }
    function onUp(e2){
      var d = tlDnd;
      cleanup();
      var wasActive = active;
      active = false;
      if(!wasActive || !d) return;
      clearGhost();
      /* 400ms 内吞掉拖完后的合成 click，防止误触发待办勾选 */
      var swallow = function(e3){ e3.stopPropagation(); e3.preventDefault(); };
      document.addEventListener('click', swallow, true);
      setTimeout(function(){ document.removeEventListener('click', swallow, true); }, 400);
      /* 松手点在计划栏上 → 落一条新计划（复制待办，原待办保留） */
      var hit = document.elementFromPoint(e2.clientX, e2.clientY);
      var lane = hit && hit.closest && hit.closest('.tl-lane.is-plan');
      if(!lane){ toast(U('today.tl.toast.dndMiss')); return; }
      var dur = 60;   /* 拖进来的计划统一默认 1 小时；之后可拖底边自己改 */
      var rect = lane.getBoundingClientRect();
      /* rect.top 已是视口坐标（含滚动偏移），不要再 + scrollTop */
      var atMin = TL.snap((e2.clientY - rect.top) / TL_PX, 5);
      var s = Math.min(Math.max(0, atMin), 1440 - dur);
      var e = s + dur;
      S.plans.push({
        id: uid('pl'), date: tlDate(), title: task.title, note: task.note || '',
        done: false, createdAt: Date.now(), status: '',
        pStart: TL.toHHMM(s), pEnd: TL.toHHMM(e), aStart: '', aEnd: '', srcId: task.id
      });
      save(function(){ toast(U('today.tl.toast.added', { start: TL.toHHMM(s), end: TL.toHHMM(e) })); });
      renderSchedule(); renderPlan(); renderRemind();
    }
    function onCancel(){ cleanup(); active = false; clearGhost(); }
    /* 触摸走 520ms 长按；鼠标不设定时器，等第一次 >8px 移动 */
    if(isTouch) timer = setTimeout(activate, 520);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
  });
}
/* 拖动跟随：幽灵卡贴指针；悬停计划栏高亮、靠近容器边缘自动滚轴，
   靠近屏幕上下边缘还会滚页面——否则手机上待办卡和时间轴不同屏时够不着目标。 */
function tlDndMove(x, y){
  var d = tlDnd; if(!d) return;
  d.ghost.style.left = x + 'px';
  d.ghost.style.top = y + 'px';
  if(y < 60) window.scrollBy(0, -12);
  else if(y > (window.innerHeight || 800) - 60) window.scrollBy(0, 12);
  var hit = document.elementFromPoint(x, y);
  var lane = hit && hit.closest && hit.closest('.tl-lane.is-plan');
  if(d.lane && d.lane !== lane) d.lane.classList.remove('is-droptarget');
  d.lane = lane;
  d.ghost.classList.toggle('is-over', !!lane);
  if(!lane) return;
  lane.classList.add('is-droptarget');
  var sc = lane.parentNode.parentNode;
  var r = sc.getBoundingClientRect();
  if(y < r.top + 48) sc.scrollTop -= 9;
  else if(y > r.bottom - 48) sc.scrollTop += 9;
}
/* 备用入口：待办 ⋯ 菜单「排进安排」——用原来的 findSlot 规则找空档，
   移动端不想长按拖拽时也能一键复制（结果和拖拽一样，原待办不动）。 */
function tlAddFromTask(t){
  if(!t) return;
  var C = tlCollect();
  var busy = TL.busyIntervals(C.dayPlans, tlDate(), C.nowMin);
  C.tpl.forEach(function(x){ busy.push([x.s, Math.min(1440, x.e)]); });
  busy.sort(function(a, b){ return a[0] - b[0]; });
  var dur = 60;   /* 与拖拽落库一致：排进来的计划默认 1 小时 */
  var from = tlIsToday() ? Math.max(0, C.nowMin) : 8*60;
  var slot = TL.findSlot(busy, dur, from);
  S.plans.push({
    id: uid('pl'), date: tlDate(), title: t.title, note: t.note || '',
    done: false, createdAt: Date.now(), status: '',
    pStart: slot.start, pEnd: slot.end, aStart: '', aEnd: '', srcId: t.id
  });
  save(function(){ toast(U('today.tl.toast.added', { start: slot.start, end: slot.end })); });
  renderSchedule(); renderPlan(); renderRemind();
}

/* 「回到现在」滚动 */
function tlScrollToNow(smooth){
  var sc = document.querySelector('#schWrap .tl-scroller');
  if(!sc) return;
  var nowMin = new Date().getHours()*60 + new Date().getMinutes();
  var top = Math.max(0, Math.min(1440, nowMin) * TL_PX - sc.clientHeight / 3);
  if(sc.scrollTo) sc.scrollTo({ top: top, behavior: smooth ? 'smooth' : 'auto' });
  else sc.scrollTop = top;
}

function hhmmToMin(s){ return TL.toMin(s); }   /* 兼容旧调用名 */
function openSchEdit(s){
  var isNew = !s;
  var item = s || { id: uid('s'), title:'', weekday:null, date:todayReal(), start:'08:00', end:'', place:'', note:'' };
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + (isNew ? UH('today.sheet.newSch') : UH('today.sheet.editSch')) + '</div>' +
    '<div class="shd-s">' + UH('today.hint.schScope') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.whatDo') + '</div><input class="inp" id="seT" maxlength="24" placeholder="' + UH('today.placeholder.schTitle') + '" value="' + esc(item.title) + '"></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.repeatMode') + '</div><select class="sel" id="seRep">' +
      '<option value="week">' + UH('today.option.repeatWeek') + '</option><option value="date">' + UH('today.option.repeatDate') + '</option></select></div>' +
    '<div class="field" id="seWdWrap"><div class="field-l">' + UH('today.field.weekday') + '</div><select class="sel" id="seWd">' +
      '<option value="1">' + UH('common.weekdayFull.mon') + '</option><option value="2">' + UH('common.weekdayFull.tue') + '</option><option value="3">' + UH('common.weekdayFull.wed') + '</option><option value="4">' + UH('common.weekdayFull.thu') + '</option>' +
      '<option value="5">' + UH('common.weekdayFull.fri') + '</option><option value="6">' + UH('common.weekdayFull.sat') + '</option><option value="0">' + UH('common.weekdayFull.sun') + '</option></select></div>' +
    '<div class="field" id="seDateWrap" style="display:none"><div class="field-l">' + UH('today.field.date') + '</div><input class="inp" id="seDate" type="date" value="' + esc(item.date || todayReal()) + '"></div>' +
    '<div class="row2"><div class="field"><div class="field-l">' + UH('today.field.start') + '</div><input class="inp" id="seStart" type="time" value="' + esc(item.start || '') + '"></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.end') + '</div><input class="inp" id="seEnd" type="time" value="' + esc(item.end || '') + '"></div></div>' +
    '<div class="field"><div class="field-l">' + UH('today.field.place') + '</div><input class="inp" id="sePlace" maxlength="20" placeholder="' + UH('today.field.optional') + '" value="' + esc(item.place || '') + '"></div>' +
    '<div class="acts">' + (isNew ? '' : '<button class="btn d fx" id="seDel">' + UH('today.action.delete') + '</button>') +
    '<button class="btn g" id="seNo">' + UH('today.action.cancel') + '</button><button class="btn p" id="seOk">' + UH('today.action.save') + '</button></div>'
  );
  var rep = body.querySelector('#seRep');
  if(window.OLTimePicker){
    OLTimePicker.attach(body.querySelector('#seStart'), { allowEmpty: true });
    OLTimePicker.attach(body.querySelector('#seEnd'), { allowEmpty: true });
    OLDatePicker.attach(body.querySelector('#seDate'), { allowEmpty: false });
  }
  rep.value = item.weekday != null && !item.date ? 'week' : (isNew ? 'week' : 'date');
  if(item.weekday == null && item.date) rep.value = 'date';
  function syncRep(){
    var v = rep.value;
    body.querySelector('#seWdWrap').style.display = v === 'week' ? 'block' : 'none';
    body.querySelector('#seDateWrap').style.display = v === 'date' ? 'block' : 'none';
  }
  if(item.weekday != null) body.querySelector('#seWd').value = String(item.weekday);
  rep.addEventListener('change', syncRep); syncRep();

  body.querySelector('#seNo').addEventListener('click', closeSheet);
  if(!isNew){
    body.querySelector('#seDel').addEventListener('click', function(){
      confirmBox(U('today.confirm.deleteSchTitle'), U('today.confirm.deleteSchBody'), function(){
        S.schedule = S.schedule.filter(function(x){ return x.id !== item.id; });
        save(function(){ toastCfg('ideaDeleted'); }); closeSheet(); renderToday();
      });
    });
  }
  body.querySelector('#seOk').addEventListener('click', function(){
    var title = body.querySelector('#seT').value.trim();
    if(!title){ toastCfg('ideaTextRequired'); return; }
    item.title = title;
    item.start = body.querySelector('#seStart').value;
    item.end = body.querySelector('#seEnd').value;
    item.place = body.querySelector('#sePlace').value.trim();
    if(rep.value === 'week'){
      item.weekday = parseInt(body.querySelector('#seWd').value, 10);
      item.date = '';
    }else{
      item.date = body.querySelector('#seDate').value || todayReal();
      item.weekday = null;
    }
    if(isNew) S.schedule.push(item);
    save(function(){ toastCfg('ideaSaved'); }); closeSheet(); renderToday();
  });
}
function todayReal(){ return fmt(new Date()); }

/* ==================== 今日汇总渲染 ==================== */
function renderToday(){
  renderHeader();
  renderRemind();
  renderTasks();
  renderGoals();
  renderSchedule();
  renderPlan();      /* 计划模块已从记录页迁入今日页，与上一行的时间轴共用 plans */
  renderFlashes();
}
