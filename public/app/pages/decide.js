/* decide.js — 决策：情境抽取 + 建议库 */
/* ==================== 决策：按情境分类 + 随机抽取 ==================== */
function timeSlot(){
  var h = new Date().getHours();
  if(h < 11) return 'morning';
  if(h < 15) return 'afternoon';
  if(h < 19) return 'evening';
  return 'night';
}
function suggestionDoneToday(id){
  var d = S.doneSugg[TODAY()] || {};
  return !!d[id];
}
/* 随机池：今天没勾的待办 + 建议库里开着、且今天没做过的 */
function buildCandidates(filterCat){
  var t0 = TODAY();
  var slot = timeSlot();
  var out = [];
  S.tasks.forEach(function(t){
    if(t.cat === CAT_ROUTINE) return;
    if(!taskVisible(t, t0) || isDone(t, t0)) return;
    if(filterCat && filterCat !== '全部'){
      if(filterCat === '待办'){ /* 允许 */ }
      else if(sgCatOfTask(t) !== filterCat) return;
    }
    out.push({
      key:'task:' + t.id, src:'task', ref:t,
      name:t.title, sub:U('decide.task.subUndone'), duration:t.duration || 0,
      catLabel: t.cat === CAT_MUST ? U('decide.task.catMust') : U('decide.task.catWant'),
      why:'', score: t.cat === CAT_MUST ? 6 : 3
    });
  });
  S.suggestions.forEach(function(sg){
    if(!sg.enabled) return;
    if(filterCat && filterCat !== '全部'){
      if(filterCat === '待办') return;
      if(sg.cat !== filterCat) return;
    }
    var tm = sg.times || ['any'];
    var sc = (tm.indexOf('any') >= 0 || tm.indexOf(slot) >= 0) ? 2 : -1;
    sc += (sg.priority || 1);
    if(suggestionDoneToday(sg.id)) sc -= 12;
    out.push({
      key:'sugg:' + sg.id, src:'sugg', ref:sg,
      name:sg.name, sub:sg.note || '', duration:sg.duration || 0, catLabel:sg.cat,
      why:'', score:sc
    });
  });
  return out;
}
function sgCatOfTask(t){ return t.cat === CAT_MUST ? '必须处理' : '今天想完成'; }

function randomPick(filterCat){
  var pool = buildCandidates(filterCat || '全部').filter(function(c){
    if(c.src === 'sugg' && !c.ref.random) return false;
    if(c.src === 'sugg' && suggestionDoneToday(c.ref.id)) return false;
    if(c.src === 'task' && isDone(c.ref, TODAY())) return false;
    return true;
  });
  if(!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/* ---------- 决策页 UI ---------- */
var decState = { list:[], idx:0, mode:'scene', filter:'全部', scene:'' };
var libOpen = false;
var libFoldOpen = false;   /* 建议库母卡是否展开；折叠时子卡收成一整块，不重置搜索/筛选 */
var libQuery = '';
/* 母卡折叠：子卡默认折成一整块（数量 + 箭头），点整块或标题行展开。
   只用 CSS 的高度 + 淡入过渡，不复用今日卡那套 WAAPI 快照缩放。 */
function foldPanel(panel, open){
  if(!panel) return;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if(open){
    if(reduce){
      panel.style.maxHeight = 'none';
      panel.style.opacity = '1';
    } else {
      panel.style.maxHeight = panel.scrollHeight + 'px';
      panel.style.opacity = '1';
      /* 展开完成后放开高度上限：之后「展开全部」或搜索让内容变高也不会被裁掉 */
      var onEnd = function(){
        panel.removeEventListener('transitionend', onEnd);
        if(panel.dataset.open === '1') panel.style.maxHeight = 'none';
      };
      panel.addEventListener('transitionend', onEnd);
    }
    panel.dataset.open = '1';
  } else {
    if(reduce){
      panel.style.maxHeight = '0px';
      panel.style.opacity = '0';
    } else {
      /* 从 none 收起：先钉住当前真实高度，强制回流后再归零，过渡才有起点 */
      if(!panel.style.maxHeight || panel.style.maxHeight === 'none'){
        panel.style.maxHeight = panel.scrollHeight + 'px';
        void panel.offsetHeight;
      }
      panel.style.maxHeight = '0px';
      panel.style.opacity = '0';
    }
    panel.dataset.open = '0';
  }
}
function toggleLibFold(){
  libFoldOpen = !libFoldOpen;
  var card = $('libCard'), block = $('libFoldBlock');
  if(card) card.dataset.open = libFoldOpen ? '1' : '0';
  if(block) block.setAttribute('aria-expanded', libFoldOpen ? 'true' : 'false');
  foldPanel($('libBody'), libFoldOpen);
}
var menuFoldOpen = false;  /* 我的菜单整块默认折叠；展开后筛选/开关全部保留（不重置 eatFilter） */
function toggleMenuFold(){
  var card = $('menuCard');
  if(!card) return;
  /* menuFoldOpen=true 表示当前展开 → 本次要折叠(toFold=true)，二者同值 */
  applyCardFold(card, menuFoldOpen, function(folded){
    menuFoldOpen = !folded;
    syncFoldBookmark(card, folded, U('common.action.collapse'), U('common.action.expand'));
  });
}
var eatFoldOpen = false;   /* 饭点选择卡默认折叠；与情景选择卡同构，展开后 5 个饭点卡完整显示 */
function toggleEatFold(){
  var card = $('eatCard');
  if(!card) return;
  /* eatFoldOpen=true 表示当前展开 → 本次要折叠(toFold=true)，二者同值 */
  applyCardFold(card, eatFoldOpen, function(folded){
    eatFoldOpen = !folded;
    syncFoldBookmark(card, folded, U('common.action.collapse'), U('common.action.expand'));
  });
}
var sceneFoldOpen = false;      /* 情况母卡是否展开；折叠时 11 个情景收成一整块 */
function toggleSceneFold(){
  sceneFoldOpen = !sceneFoldOpen;
  var card = $('sceneCard'), block = $('sceneFoldBlock');
  if(card) card.dataset.open = sceneFoldOpen ? '1' : '0';
  if(block) block.setAttribute('aria-expanded', sceneFoldOpen ? 'true' : 'false');
  foldPanel($('sceneAsk'), sceneFoldOpen);
}
var sceneEditMode = false;      /* 情景管理：在决策页原地切换，默认关闭 */

function renderScenes(){
  var box = $('sceneChips');
  if(box){
    box.innerHTML = '';
    activeScenes().forEach(function(sc){
      var b = el('button','scene-card' + (decState.scene === sc.id ? ' on' : ''));
      b.innerHTML = '<div class="n">' + esc(sc.name) + '</div><div class="d">' + esc(sc.desc) + '</div>';
      b.dataset.action = 'scene-full';
      b.dataset.k = sc.id;
      box.appendChild(b);
    });
    box.style.display = sceneEditMode ? 'none' : '';
  }
  /* 折叠块上的数量：跟着可用情景数走（增删情景后同步） */
  var foldN = $('sceneFoldN');
  if(foldN) foldN.textContent = U('decide.fold.scenes', { n: activeScenes().length });
  /* 折叠改造后 .ask 落在外层 #sceneCard；editing 换色态要加在外层才能命中 .ask.editing */
  var ask = $('sceneCard') || $('sceneAsk');
  if(ask) ask.classList.toggle('editing', sceneEditMode);
  var askT = $('sceneAskT');
  if(askT) askT.textContent = sceneEditMode ? U('decide.scene.manageTitle') : U('decide.scene.askTitle');
  var customBtn = $('sceneCustomBtn');
  if(customBtn) customBtn.textContent = sceneEditMode ? U('decide.scene.doneBtn') : U('decide.scene.customBtn');
  var mg = $('sceneManage');
  if(mg) mg.style.display = sceneEditMode ? '' : 'none';
  var decBar = document.querySelector('#decPaneDo .dec-bar'), decResult = $('decResult');
  if(decBar) decBar.style.display = sceneEditMode ? 'none' : '';
  if(decResult) decResult.style.display = sceneEditMode ? 'none' : '';
  if(sceneEditMode) renderSceneManage();
  renderDecideShell();          /* 决策页外壳：按插件开关与当前标签，决定显示哪一块 */
}

/* ---------- 情景管理（复用 settings.js 的 openSceneEdit / sceneMove，都走 save()） ---------- */
function renderSceneManage(){
  var box = $('sceneManage');
  if(!box) return;
  var list = allScenes();
  var html = '';
  if(!list.length) html += '<div class="scm-none">' + UH('decide.scene.empty') + '</div>';
  list.forEach(function(sc, i){
    html += '<div class="scm-row" data-i="' + i + '">' +
      '<div class="scm-m"><div class="scm-n">' + esc(sc.name) +
        (sc.sys ? '<span class="scm-tag">' + UH('decide.scene.tagSystem') + '</span>' : '') +
        (sc.enabled ? '' : '<span class="scm-tag">' + UH('decide.scene.tagDisabled') + '</span>') + '</div>' +
      (sc.desc ? '<div class="scm-d">' + esc(sc.desc) + '</div>' : '') + '</div>' +
      '<div class="scm-a">' +
        '<span class="scm-b" data-act="edit">' + UH('decide.scene.actionEdit') + '</span>' +
        (i > 0 ? '<span class="scm-b" data-act="up">↑</span>' : '') +
        (i < list.length - 1 ? '<span class="scm-b" data-act="down">↓</span>' : '') +
      '</div></div>';
  });
  html += '<div class="scm-add" id="scmAdd">＋ ' + UH('decide.scene.addNew') + '</div>';
  box.innerHTML = html;
}

function setSceneEditMode(on){
  sceneEditMode = !!on;
  renderScenes();
  if(sceneEditMode) window.scrollTo(0, Math.max(0, ($('sceneAsk') ? $('sceneAsk').getBoundingClientRect().top + window.scrollY - 12 : 0)));
}

(function bindSceneManage(){
  var btn = $('sceneCustomBtn');
  if(btn) btn.addEventListener('click', function(){ setSceneEditMode(!sceneEditMode); });
  var box = $('sceneManage');
  if(!box) return;
  box.addEventListener('click', function(e){
    if(e.target.closest && e.target.closest('#scmAdd')){
      openSceneEdit(null, function(){ renderScenes(); });
      return;
    }
    var actEl = e.target.closest ? e.target.closest('[data-act]') : null;
    if(!actEl) return;
    var row = actEl.closest('.scm-row');
    if(!row) return;
    var sc = allScenes()[+row.dataset.i];
    if(!sc) return;
    var act = actEl.dataset.act;
    if(act === 'edit') openSceneEdit(sc.id, function(){ renderScenes(); });
    if(act === 'up') sceneMove(sc.id, -1, function(){ renderScenes(); });
    if(act === 'down') sceneMove(sc.id, 1, function(){ renderScenes(); });
  });
})();

/* 选情境：列出绑在这个情境上的建议，并直接落到结果顶部 */
function chooseScene(k){
  decState.scene = k;
  decState.mode = 'scene';
  decState.list = [];
  renderScenes();
  renderSceneResult(k);
  var b = $('decResult');
  if(b){
    var y = b.getBoundingClientRect().top + window.scrollY - 14;
    window.scrollTo(0, Math.max(0, y));
    rvScan();
  }
}

function sceneSuggestions(k){
  var slot = timeSlot();
  var list = S.suggestions.filter(function(sg){
    return sg.enabled && (sg.scenes || []).indexOf(k) >= 0 && !suggestionDoneToday(sg.id);
  });
  list.sort(function(a,b){
    var at = ((a.times||[]).indexOf('any') >= 0 || (a.times||[]).indexOf(slot) >= 0) ? 1 : 0;
    var bt = ((b.times||[]).indexOf('any') >= 0 || (b.times||[]).indexOf(slot) >= 0) ? 1 : 0;
    return (bt - at) || ((b.priority||1) - (a.priority||1));
  });
  return list;
}

function renderSceneResult(k){
  var box = $('decResult');
  box.innerHTML = '';
  var head = el('div','sec');
  head.style.marginTop = '16px';
  head.innerHTML = '<span class="sec-t strong">' + esc(sceneName(k)) + ' · ' + UH('decide.scene.canDoSuffix') + '</span><span class="sec-line"></span>';
  box.appendChild(head);
  box.appendChild(el('div','scene-note', U('decide.scene.note', { scene: sceneName(k) })));

  var list = sceneSuggestions(k);
  if(!list.length){
    box.appendChild(el('div','empty',U('decide.empty.sceneNoSuggestion')));
    return;
  }
  var card = el('div','card');
  card.style.padding = '2px 14px';
  list.slice(0, 6).forEach(function(sg){
    var item = el('div','scene-item');
    item.style.animation = 'decItem .8s var(--ease) both';
    item.style.animationDelay = (card.children.length * 0.04) + 's';
    var main = el('div','scene-main');
    main.appendChild(el('div','scene-t', sg.name));
    var d = el('div','scene-d');
    d.appendChild(el('span', null, sg.cat));
    if(sg.duration) d.appendChild(el('span', null, durText(sg.duration)));
    if(sg.note) d.appendChild(el('span', null, sg.note));
    main.appendChild(d);
    var acts = el('div','scene-acts');
    var go = el('button','btn p sm',U('decide.action.startNow'));
    go.addEventListener('click', function(){ startPomo(suggPick(sg), go); });
    var add = el('button','btn o sm',U('decide.action.addToTodo'));
    add.addEventListener('click', function(){ addAsTask(suggPick(sg), add); });
    acts.appendChild(go); acts.appendChild(add);
    item.appendChild(main); item.appendChild(acts);
    card.appendChild(item);
  });
  box.appendChild(card);
}
function suggPick(sg){
  return { key:'sugg:'+sg.id, src:'sugg', ref:sg, name:sg.name, sub:sg.note||'',
           duration:sg.duration||0, catLabel:sg.cat, why:'' };
}
function addAsTask(c, btnEl){
  S.tasks.push({
    id:uid('t'), title:c.name, cat:CAT_WANT, repeat:'once',
    due:'', duration:c.duration || 0, note:'', done:{}, createdAt:Date.now(),
    suggId: c.ref ? c.ref.id : ''
  });
  save();
  // 飞点：从按钮飞到底部「今日」入框
  var navBtn = document.querySelector('.nav button[data-page="pToday"]');
  if(navBtn && btnEl){
    flyDot(btnEl, navBtn, function(){
      navBtn.classList.add('pulse');
      setTimeout(function(){ navBtn.classList.remove('pulse'); }, 620);
    });
  }
  renderToday();
  if(btnEl){
    btnEl.textContent = '已加入';
    btnEl.disabled = true;
    setTimeout(function(){ if(btnEl){ btnEl.textContent = U('decide.action.addToTodo'); btnEl.disabled = false; } }, 1400);
  }
  toastCfg('taskAddedToday');
}

/* 飞点：一个小点从起点飞到终点（底部任务栏） */
function flyDot(fromEl, toEl, done){
  var a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
  var dot = document.createElement('div');
  dot.className = 'flydot';
  dot.style.left = (a.left + a.width / 2 - 6) + 'px';
  dot.style.top = (a.top + a.height / 2 - 6) + 'px';
  document.body.appendChild(dot);
  var dx = (b.left + b.width / 2) - (a.left + a.width / 2);
  var dy = (b.top + b.height / 2) - (a.top + a.height / 2);
  requestAnimationFrame(function(){
    dot.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.4)';
    dot.style.opacity = '.1';
  });
  setTimeout(function(){
    dot.remove();
    if(done) done();
  }, 640);
}

/* ---------- 番茄钟：抽到之后开一个独立的计时框 ---------- */
var pomo = null;
/* 倒计时：≥1 小时用 HH:MM:SS，否则 MM:SS */
function fmtPomo(sec){
  sec = Math.max(0, Math.round(sec));
  var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? (pad(h) + ':' + pad(m) + ':' + pad(s)) : (pad(m) + ':' + pad(s));
}
/* 一次决策 = 一条记录：duration 是计划秒数，actual 由计时结束时按实际秒数写回 */
function logDecision(c, planned){
  var rec = {
    id: uid('d'), date: TODAY(), ts: Date.now(),
    title: c.name, duration: Math.max(0, Math.round(planned || 0)), actual: 0,
    mode: decState.mode, input: decState.scene || '', src: c.src
  };
  S.decisionLog.push(rec);
  if(c.src === 'sugg' && c.ref){
    S.doneSugg[TODAY()] = S.doneSugg[TODAY()] || {};
    S.doneSugg[TODAY()][c.ref.id] = 1;
  }
  save();
  return rec.id;
}
/* ==================== 番茄钟 ====================
   浮窗：暂停 / 完成 / 取消（取消要先确认）；可进全屏专注；
   完成时原地收缩成小点，飞到今天的对应条目上打钩 —— 全程不换页。 */
var pomoLock = false;

/* 本次专注时长的唯一真源（总秒数）：预设/输入/条目配置都写它，startPomo 只读它 */
var pomoDraft = { duration: 1500 };
/* 预设时长只保留秒数；按钮文案在 pomoPresetChips() 里按静态 key 拼，
   避免「数组里塞已翻译字符串」这种既不能校验又会在加载顺序变化时固化的写法 */
var POMO_PRESETS = [60, 300, 900, 1500, 2700];
function pomoPresetChips(){
  return '<button class="chip" data-s="60">' + UH('decide.pomo.min1') + '</button>' +
    '<button class="chip" data-s="300">' + UH('decide.pomo.min5') + '</button>' +
    '<button class="chip" data-s="900">' + UH('decide.pomo.min15') + '</button>' +
    '<button class="chip" data-s="1500">' + UH('decide.pomo.min25') + '</button>' +
    '<button class="chip" data-s="2700">' + UH('decide.pomo.min45') + '</button>';
}
function setPomoDuration(sec){
  sec = Math.max(1, Math.round(+sec || 0));
  pomoDraft.duration = sec;
  return sec;
}
function pomoDurationOf(c){
  return (c && +c.duration > 0) ? Math.round(+c.duration) : 0;
}

/* ---------- 完成通知：只在计时自然归零时触发 ---------- */
var notifAsked = false;
var titleBase = null, titleTimer = null;
function pomoAskNotification(){
  if(notifAsked) return;                 /* 只在首次点「现在开始」时请求一次 */
  notifAsked = true;
  if(typeof Notification === 'undefined' || !Notification.requestPermission) return;
  try{
    if(Notification.permission === 'default'){
      var r = Notification.requestPermission();
      if(r && r.catch) r.catch(function(){});
    }
  }catch(e){}
}
function pomoTitleStop(){
  if(titleTimer){ clearInterval(titleTimer); titleTimer = null; }
  if(titleBase !== null){ document.title = titleBase; titleBase = null; }
  document.removeEventListener('visibilitychange', pomoTitleOnVisible);
  window.removeEventListener('focus', pomoTitleStop);
  document.removeEventListener('pointerdown', pomoTitleStop);
}
function pomoTitleOnVisible(){ if(!document.hidden) pomoTitleStop(); }
function pomoTitleFlash(){
  pomoTitleStop();
  titleBase = document.title;
  var on = false;
  titleTimer = setInterval(function(){
    on = !on;
    document.title = on ? U('decide.pomo.titleDone', { title: titleBase }) : titleBase;
  }, 900);
  document.addEventListener('visibilitychange', pomoTitleOnVisible);
  window.addEventListener('focus', pomoTitleStop);
  document.addEventListener('pointerdown', pomoTitleStop);
}
function pomoNotifyDone(name){
  var title = U('decide.pomo.notifyTitle', { name: name });
  if(typeof Notification !== 'undefined' && Notification.permission === 'granted'){
    try{
      var n = new Notification(title, { body:U('decide.pomo.notifyBody'), tag:'pomo-done' });
      n.onclick = function(){ try{ window.focus(); }catch(e){} n.close(); };
      return;
    }catch(e){}
  }
  toastCfg('pomoTimeUp', { name: name });
  pomoTitleFlash();                      /* 被拒 / 不支持 API 时的页面内兜底 */
}
/* 专注统计：按实际走过的秒数写回本次决策记录，不用预计值 */
function pomoFocusDone(logId, actual){
  if(!logId) return;
  var rec = byId(S.decisionLog, logId);
  if(!rec) return;
  rec.actual = Math.max(0, Math.round(actual || 0));
  save();
}

function pomoResetBtn(p){
  if(p && p.btnEl && p.btnEl.isConnected){
    p.btnEl.textContent = p.btnText || U('decide.action.startNow');
    p.btnEl.disabled = false;
  }
}
function removePomo(){
  if(pomo && pomo.timer){ clearInterval(pomo.timer); pomo.timer = null; }
  var old = document.getElementById('pomoBox');
  if(old) old.remove();
  if(pomoFsEl()) pomoFsExit();
  document.body.classList.remove('pomo-on');
  pomoResetBtn(pomo);
  pomo = null;
  pomoLock = false;
}

/* ---------- 全屏 ---------- */
function pomoFsEl(){
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}
/* 全屏用不了就退成「大浮窗」：同一个节点、同一段计时，只换尺寸和配色 */
function pomoBigOn(){
  var box = document.getElementById('pomoBox');
  if(!box || box.classList.contains('big')) return;
  box.classList.add('big');
  var ex = document.getElementById('pomoExit');
  if(ex) ex.textContent = U('decide.action.collapse');
  toastCfg('fullscreenFallback');
}
function pomoLeaveBig(){
  if(pomoFsEl()){ pomoFsExit(); return; }
  var box = document.getElementById('pomoBox');
  if(box && box.classList.contains('big')){
    box.classList.remove('big');
    var ex = document.getElementById('pomoExit');
    if(ex) ex.textContent = U('decide.action.exitFullscreen');
  }
}
function pomoFsEnter(){
  var box = document.getElementById('pomoBox');
  if(!box || box.classList.contains('big')) return;
  var req = box.requestFullscreen || box.webkitRequestFullscreen;
  if(!req || document.fullscreenEnabled === false){ pomoBigOn(); return; }
  try{
    var r = req.call(box);
    if(r && r.catch){
      r.catch(function(){ pomoBigOn(); });
    }else{
      /* 不返回 Promise 的老实现：等一下没真进全屏就退成大窗 */
      setTimeout(function(){
        if(!pomoFsEl() && document.getElementById('pomoBox')) pomoBigOn();
      }, 300);
    }
  }catch(e){ pomoBigOn(); }
}
function pomoFsExit(){
  var ex = document.exitFullscreen || document.webkitExitFullscreen;
  if(!ex) return;
  try{
    var r = ex.call(document);
    if(r && r.catch) r.catch(function(){});
  }catch(e){}
}

/* ---------- 动画小工具：只动 transform / opacity ---------- */
function pomoWait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function pomoAnim(node, frames, opts){
  if(!node || !deckCanAnimate()) return Promise.resolve();
  return new Promise(function(res){
    var a = node.animate(frames, opts);
    a.onfinish = function(){ res(); };
    a.oncancel = function(){ res(); };
  });
}

function findTaskForPomo(name, suggId){
  var t0 = TODAY();
  var list = S.tasks.filter(function(t){
    if(isDone(t, t0)) return false;
    if(suggId && t.suggId === suggId) return true;
    return !suggId && t.title === name;
  });
  return list.length ? list[0] : null;
}

/* 落点：今天的条目行（优先落在小圆圈上）；今日页看不到就落到「今日」导航按钮 */
function pomoResolveTarget(p){
  var task = findTaskForPomo(p.name, p.suggId);
  var out = { task:task, row:null, needScroll:false };
  if(task && currentPage === 'pToday'){
    var row = document.querySelector('#taskWrap .task[data-tid="' + task.id + '"]');
    if(row && row.getBoundingClientRect().width > 0){
      out.row = row;
      var r = row.getBoundingClientRect();
      out.needScroll = r.top < 64 || r.bottom > window.innerHeight - 16;
      return out;
    }
  }
  var nb = document.querySelector('.nav button[data-page="pToday"]');
  var nr = nb ? nb.getBoundingClientRect() : null;
  out.x = nr ? nr.left + nr.width / 2 : window.innerWidth / 2;
  out.y = nr ? nr.top + nr.height / 2 : window.innerHeight - 54;
  return out;
}
function pomoDestPoint(target){
  if(target.row && target.row.isConnected){
    var ck = target.row.querySelector('.check');
    var r = ck ? ck.getBoundingClientRect() : target.row.getBoundingClientRect();
    if(r.width) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: target.x, y: target.y };
}

/* 动画收尾才写状态：打钩 + 高亮脉冲 */
function pomoMarkDone(target){
  var task = target && target.task;
  if(!task){ toastCfg('pomoSegmentDone'); return; }
  var t0 = TODAY();
  if(!isDone(task, t0)){
    task.done = task.done || {};
    task.done[t0] = 1;
    task.doneTime = task.doneTime || {};
    task.doneTime[t0] = nowHHMM();
    save();
  }
  if(target.row && target.row.isConnected){
    var row = target.row;
    row.classList.add('done');
    var ck = row.querySelector('.check');
    if(ck) ck.classList.add('on');
    syncGroupHead(row.closest('.tcard'));
    row.classList.add('pomo-hit');
    setTimeout(function(){ if(row.isConnected) row.classList.remove('pomo-hit'); }, 260);
    toastCfg('taskCheckedHere', { name: task.title });
  }else{
    var navBtn = document.querySelector('.nav button[data-page="pToday"]');
    if(navBtn){
      navBtn.classList.add('pulse');
      setTimeout(function(){ navBtn.classList.remove('pulse'); }, 620);
    }
    toastCfg('taskCheckedBack', { name: task.title });
  }
  renderRemind();
}

/* 完成：停表 → 内容淡出 → 收缩成点 → 飞向条目 → 打钩脉冲 → 小点淡出、浮窗收掉
   全屏里完成时先退全屏，等版面回到浮窗再量尺寸，不然起点会算在全屏坐标上 */
function finishPomo(){
  if(!pomo || pomoLock) return;
  pomoLock = true;
  var p = pomo;
  if(p.timer){ clearInterval(p.timer); p.timer = null; }
  p.running = false;
  pomoFocusDone(p.logId, p.total - p.left);   /* 手动完成按已走过的秒数记，自然归零就是整段 */
  var wasFs = !!pomoFsEl();
  if(wasFs) pomoFsExit();
  pomoWait(wasFs ? 240 : 0).then(function(){ pomoFlyOut(p); });
}

function pomoFlyOut(p){
  var box = document.getElementById('pomoBox');
  if(!box){ pomoMarkDone(pomoResolveTarget(p)); removePomo(); return; }
  if(!deckCanAnimate()){ pomoMarkDone(pomoResolveTarget(p)); removePomo(); return; }   /* 关掉动效的人直接结算 */

  var r0 = box.getBoundingClientRect();
  var cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
  var isBig = box.classList.contains('big');
  var shrink = isBig ? .16 : .3, fly = isBig ? .08 : .14;
  var target = pomoResolveTarget(p);
  box.style.animation = 'none';          /* 进场动画的 fill:both 会压住后面的 transform */
  box.style.willChange = 'transform, opacity';
  box.classList.add('finishing');

  /* 中途要是又开了新的计时（pomo 被换掉），这条链自己停下，别去动新浮窗 */
  var alive = function(){ return pomo === p; };

  pomoWait(170)                          /* 内容淡出，只剩色块 */
    .then(function(){
      if(!alive()) return;
      if(target.needScroll && target.row && target.row.scrollIntoView){
        target.row.scrollIntoView({ behavior:'smooth', block:'center' });
        return pomoWait(340);
      }
      return pomoWait(0);
    })
    .then(function(){
      if(!alive()) return;
      box.style.borderRadius = '50%';      /* 收缩的时候顺手变成圆的 */
      return pomoAnim(box, [{ transform:'scale(1)' }, { transform:'scale(' + shrink + ')' }],
        { duration:300, easing:'cubic-bezier(.4,0,.2,1)', fill:'forwards' });
    })
    .then(function(){
      if(!alive()) return;
      var dest = pomoDestPoint(target);
      var dx = dest.x - cx, dy = dest.y - cy;
      return pomoAnim(box, [
        { transform:'translate(0px,0px) scale(' + shrink + ')', opacity:1 },
        { transform:'translate(' + dx + 'px,' + dy + 'px) scale(' + fly + ')', opacity:.9 }
      ], { duration:400, easing:'cubic-bezier(.45,0,.2,1)', fill:'forwards' });
    })
    .then(function(){
      if(!alive()) return;
      pomoMarkDone(target);
      return pomoAnim(box, [{ opacity:.9 }, { opacity:0 }], { duration:160, easing:'linear', fill:'forwards' });
    })
    .then(function(){ if(alive()) removePomo(); });
}

/* 取消：确认后直接丢弃，不写任何记录 */
function cancelPomo(){
  if(!pomo || pomoLock) return;
  pomoLock = true;
  var logId = pomo.logId;
  var wasFs = !!pomoFsEl();
  if(wasFs) pomoFsExit();
  confirmBox(U('decide.confirm.cancelPomoTitle'), U('decide.confirm.cancelPomoBody'), function(){
    var notify = function(){ toastCfg('pomoCancelled'); };
    if(logId){
      S.decisionLog = S.decisionLog.filter(function(x){ return x.id !== logId; });
      save(notify);
    }else notify();
    removePomo();
  }, { okText:U('decide.action.confirmCancel'), focusCancel:true });
  pomoLock = false;   /* 等她在弹窗里做决定，浮窗按钮先别锁死 */
}

function startPomo(c, btnEl){
  /* 条目自带的时长先灌进会话，之后一律只读 pomoDraft.duration，不再回退全局默认 */
  var fromItem = pomoDurationOf(c);
  if(fromItem) setPomoDuration(fromItem);
  var total = pomoDraft.duration;
  console.log('[番茄钟] 启动 ' + total + ' 秒 / ' + fmtPomo(total) + ' · ' + (c.name || ''));

  /* 记下按钮本来的字，取消/完成之后照着还原 */
  if(btnEl && !btnEl.dataset.on) btnEl.dataset.on = btnEl.textContent.trim();
  var btnText = btnEl ? (btnEl.dataset.on || U('decide.action.startNow')) : '';
  removePomo();
  pomo = { total: total, left: total, running: true, name: c.name,
           suggId: c.ref ? c.ref.id : '', btnEl: btnEl, btnText: btnText,
           logId: logDecision(c, total) };
  var box = el('div','pomo');
  box.id = 'pomoBox';
  box.innerHTML =
    '<div class="pomo-h"><span class="pomo-n" id="pomoName"></span>' +
      '<button class="pomo-ico" id="pomoFs" title="全屏专注">⛶</button>' +
      '<button class="pomo-ico wide" id="pomoExit" title="退出全屏">' + UH('decide.action.exitFullscreen') + '</button>' +
    '</div>' +
    '<div class="pomo-t" id="pomoTime"></div>' +
    '<div class="pomo-bar"><i id="pomoBar" style="width:100%"></i></div>' +
    '<div class="pomo-acts">' +
      '<button class="pomo-btn" id="pomoPause">' + UH('decide.pomo.pause') + '</button>' +
      '<button class="pomo-btn p" id="pomoDone">' + UH('decide.pomo.done') + '</button>' +
      '<button class="pomo-btn ghost" id="pomoCancel">' + UH('common.action.cancel') + '</button>' +
    '</div>';
  document.body.appendChild(box);
  document.body.classList.add('pomo-on');
  box.querySelector('#pomoName').textContent = c.name;
  box.querySelector('#pomoTime').textContent = fmtPomo(total);
  box.querySelector('#pomoTime').classList.toggle('long', total >= 3600);

  var tEl = box.querySelector('#pomoTime'), barEl = box.querySelector('#pomoBar');
  box.querySelector('#pomoPause').addEventListener('click', function(){
    if(!pomo || pomoLock) return;
    pomo.running = !pomo.running;
    this.textContent = pomo.running ? U('decide.pomo.pause') : U('decide.pomo.resume');
  });
  box.querySelector('#pomoDone').addEventListener('click', finishPomo);
  box.querySelector('#pomoCancel').addEventListener('click', cancelPomo);
  box.querySelector('#pomoFs').addEventListener('click', pomoFsEnter);
  box.querySelector('#pomoExit').addEventListener('click', pomoLeaveBig);

  pomo.timer = setInterval(function(){
    if(!pomo || !pomo.running) return;
    pomo.left--;
    if(pomo.left <= 0){
      clearInterval(pomo.timer);
      pomo.timer = null;
      pomo.left = 0;
      pomo.running = false;
      tEl.textContent = fmtPomo(0);
      barEl.style.width = '0%';
      pomoNotifyDone(pomo.name);          /* 只在自然归零时通知，不阻塞下面的飞点动画 */
      setTimeout(function(){ if(pomo) finishPomo(); }, 1600);
      return;
    }
    tEl.textContent = fmtPomo(pomo.left);
    tEl.classList.toggle('long', pomo.left >= 3600);
    barEl.style.width = (pomo.left / pomo.total * 100).toFixed(1) + '%';
  }, 1000);

  toastCfg('pomoStarted', { time: fmtPomo(total) });
  pomoAskNotification();                /* 首次点「现在开始」时请求权限，用户手势内 */
  if(btnEl){ btnEl.textContent = U('decide.pomo.running'); }
}

/* ---------- 随机结果单卡 ---------- */
function renderDecisionResult(){
  var box = $('decResult');
  box.innerHTML = '';
  if(!decState.list.length) return;
  var c = decState.list[decState.idx % decState.list.length];
  var card = el('div','res');
  card.appendChild(el('div','res-k',U('decide.result.label')));
  card.appendChild(el('div','res-t', c.name));
  if(c.sub) card.appendChild(el('div','res-d', c.sub));
  var meta = el('div','res-meta');
  if(c.catLabel) meta.appendChild(el('span','mtag', c.catLabel));
  if(c.duration) meta.appendChild(el('span','mtag', U('decide.result.approx', { time: durText(c.duration) })));
  card.appendChild(meta);
  var acts = el('div','res-acts');
  var go = el('button','btn p',U('decide.action.startNow'));
  go.addEventListener('click', function(){ startPomo(c, go); });
  var add = el('button','btn g',U('decide.action.addToTodo'));
  add.addEventListener('click', function(){ addAsTask(c, add); });
  var again = el('button','btn o',U('decide.action.another'));
  again.addEventListener('click', function(){
    card.style.transition = 'opacity .45s var(--ease), transform .45s var(--ease)';
    card.style.opacity = '0';
    card.style.transform = 'translateY(-6px)';
    setTimeout(runRandom, 200);
  });
  acts.appendChild(go); acts.appendChild(add); acts.appendChild(again);
  card.appendChild(acts);
  box.appendChild(card);
}

function runRandom(){
  var p = randomPick(S.settings.randFilter);
  if(!p){ toastCfg('todoPoolEmpty'); return; }
  decState.mode = 'random';
  decState.list = [p]; decState.idx = 0;
  decState.filter = S.settings.randFilter;
  renderDecisionResult();
  setTimeout(function(){
    var b = $('decResult');
    if(b && b.scrollIntoView) b.scrollIntoView({ behavior:'smooth', block:'center' });
  }, 60);
}

/* ---------- 建议库 ---------- */
/* 分类标签配色：常用分类固定映射（同一类永远同色），自定义分类按名称哈希取一色，
   保证「清淡」在菜单里和「身体」在建议库里都稳定不跳色。颜色本身在 decide.css。 */
var CAT_TONE = {
  /* 建议库 */
  '身体':'c0', '健身':'c3', '学习':'c1', '生活':'c2', '心情':'c4',
  /* 菜单 */
  '清淡':'c0', '减脂':'c3', '蛋白质':'c1', '外卖':'c2', '聚餐':'c4',
  '随便吃':'c5', '其它':'c5'
};
function catTone(c){
  var k = String(c || '其它');
  if(CAT_TONE[k]) return CAT_TONE[k];
  var h = 0;
  for(var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 6;
  return 'c' + h;
}
function catTag(c){
  return el('span', 'lib-cat ' + catTone(c), c || '其它');
}
/* 适合时段：静态分支取 key。返回值直接拼进 innerHTML，所以用 UH 先转义 */
function timeLabel(k){
  if(k === 'morning') return UH('decide.times.morning');
  if(k === 'afternoon') return UH('decide.times.afternoon');
  if(k === 'evening') return UH('decide.times.evening');
  if(k === 'night') return UH('decide.times.night');
  return UH('decide.times.any');
}
function libCats(){
  var set = {};
  S.suggestions.forEach(function(sg){ set[sg.cat] = 1; });
  return Object.keys(set);
}
function renderLib(){
  var fbox = $('libFilter');
  fbox.innerHTML = '';
  /* 折叠块上的数量：全部建议条数，与筛选/搜索无关 */
  var foldN = $('libFoldN');
  if(foldN) foldN.textContent = U('decide.fold.library', { n: S.suggestions.length });
  var cats = ['全部'].concat(libCats());
  cats.forEach(function(c){
    var b = el('button','chip' + (S.settings.libFilter === c ? ' on' : ''), c);
    b.addEventListener('click', function(){ S.settings.libFilter = c; save(); renderLib(); });
    fbox.appendChild(b);
  });

  var box = $('libWrap');
  box.innerHTML = '';
  var q = libQuery.trim().toLowerCase();
  var list = S.suggestions.filter(function(sg){
    if(S.settings.libFilter !== '全部' && sg.cat !== S.settings.libFilter) return false;
    if(!q) return true;
    var hay = [sg.name, sg.note || '', sg.cat, (sg.scenes||[]).map(sceneName).join(' ')].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  });
  var total = list.length;
  if(!libOpen) list = list.slice(0, 6);
  if(!list.length){
    box.appendChild(el('div','empty', libQuery ? U('decide.empty.libSearch', { q: libQuery }) : U('decide.empty.libCat')));
    return;
  }
  list.forEach(function(sg){
    var item = el('div','lib-item' + (sg.enabled ? '' : ' off'));
    var h = el('div','lib-h');
    h.appendChild(el('div','lib-t', sg.name));
    var sw = el('button','sw' + (sg.enabled ? ' on' : ''));
    sw.title = sg.enabled ? '关掉' : '打开';
    sw.addEventListener('click', function(ev){
      ev.stopPropagation();
      sg.enabled = !sg.enabled; save(); renderLib();
    });
    h.appendChild(sw);
    item.appendChild(h);

    var d = el('div','lib-d');
    d.appendChild(catTag(sg.cat));
    if(sg.duration) d.appendChild(el('span', null, durText(sg.duration)));
    if(!sg.random) d.appendChild(el('span', null, U('decide.label.notRandom')));
    if((sg.scenes||[]).length){
      d.appendChild(el('span', null, U('decide.label.scenes', { list: sg.scenes.map(sceneName).join('、') })));
    }
    item.appendChild(d);
    item.addEventListener('click', function(){ openSuggEdit(sg); });
    box.appendChild(item);
  });

  if(total > 6){
    var more = el('button','tl-load', libOpen ? U('decide.action.collapse') : U('decide.action.expandAll', { n: total }));
    more.style.margin = '10px 0 4px';
    more.addEventListener('click', function(){ libOpen = !libOpen; renderLib(); });
    box.appendChild(more);
  }
}
function openSuggEdit(sg){
  var isNew = !sg;
  var item = sg || { id: uid('s'), name:'', cat:'生活', duration:900, tags:[], scenes:[], times:['any'], priority:2, random:true, enabled:true, note:'' };
  var cats = ['身体','健身','学习','生活','心情','其它'].concat(libCats()).filter(function(v,i,a){ return a.indexOf(v) === i; });
  var sceneHtml = allScenes().map(function(sc){
    return '<button class="chip' + ((item.scenes||[]).indexOf(sc.id) >= 0 ? ' on' : '') + '" data-k="' + esc(sc.id) + '">' + esc(sc.name) + '</button>';
  }).join('');
  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + (isNew ? UH('decide.sheet.newSuggestion') : UH('decide.sheet.editSuggestion')) + '</div>' +
    '<div class="shd-s">' + UH('decide.hint.suggestionScene') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.what') + '</div><input class="inp" id="sgN" maxlength="24" placeholder="' + UH('decide.placeholder.suggestionName') + '" value="' + esc(item.name) + '"></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.category') + '</div><input class="inp" id="sgC" maxlength="8" list="libCatList" value="' + esc(item.cat) + '">' +
      '<datalist id="libCatList">' + cats.map(function(c){ return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.duration') + '</div>' +
      '<div class="chips" id="sgQuick">' +
        pomoPresetChips() +
      '</div>' +
      '<div class="dur-row">' +
        '<input class="inp" id="sgM" type="number" inputmode="numeric" min="0" max="599" value="' + durParts(item.duration).m + '"><span>' + UH('decide.unit.minute') + '</span>' +
        '<input class="inp" id="sgS" type="number" inputmode="numeric" min="0" max="59" value="' + durParts(item.duration).s + '"><span>' + UH('decide.unit.second') + '</span>' +
      '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.whenFit') + '</div><div class="chips" id="sgT">' +
      ['morning','afternoon','evening','night','any'].map(function(k){
        return '<button class="chip' + ((item.times||[]).indexOf(k) >= 0 ? ' on' : '') + '" data-k="' + k + '">' +
          timeLabel(k) + '</button>';
      }).join('') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.scenesMulti') + '</div><div class="chips" id="sgSc">' + sceneHtml + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.shortNote') + '</div><input class="inp" id="sgX" maxlength="30" placeholder="' + UH('decide.placeholder.suggestionNote') + '" value="' + esc(item.note || '') + '"></div>' +
    '<div class="row" style="border-top:none;padding:4px 0 10px"><div class="row-main"><div class="row-t">' + UH('decide.label.randomToggle') + '</div><div class="row-s">' + UH('decide.hint.randomToggleScene') + '</div></div>' +
      '<div class="row-a"><button class="sw' + (item.random ? ' on' : '') + '" id="sgR"></button></div></div>' +
    '<div class="acts">' + (isNew ? '' : '<button class="btn d fx" id="sgDel">' + UH('decide.action.delete') + '</button>') +
      '<button class="btn g" id="sgNo">' + UH('common.action.cancel') + '</button><button class="btn p" id="sgOk">' + UH('decide.action.save') + '</button></div>'
  );
  var times = (item.times || []).slice();
  var scenes = (item.scenes || []).slice();

  /* 时长：预设和分秒输入都立刻写入会话 pomoDraft.duration，启动只读它 */
  var sgM = body.querySelector('#sgM'), sgS = body.querySelector('#sgS');
  var sgQuick = body.querySelectorAll('#sgQuick .chip');
  function markDur(sec){
    sgQuick.forEach(function(x){ x.classList.toggle('on', +x.dataset.s === sec); });
  }
  function syncDur(sec){
    var parts = durParts(sec);
    sgM.value = parts.m; sgS.value = parts.s;
    markDur(sec);
    setPomoDuration(Math.max(1, sec));
  }
  sgQuick.forEach(function(c){
    c.addEventListener('click', function(){ syncDur(+c.dataset.s); });
  });
  [sgM, sgS].forEach(function(inp){
    inp.addEventListener('input', function(){
      var sec = durFromInputs(sgM, sgS);
      markDur(sec);
      if(sec > 0) setPomoDuration(sec);
    });
  });
  markDur(Math.round(+item.duration || 0));

  body.querySelectorAll('#sgT .chip').forEach(function(c){
    c.addEventListener('click', function(){
      var k = c.dataset.k;
      if(k === 'any') times = times.indexOf('any') >= 0 ? [] : ['any'];
      else{
        var i = times.indexOf(k);
        if(i >= 0) times.splice(i,1); else times.push(k);
        times = times.filter(function(x){ return x !== 'any'; });
      }
      body.querySelectorAll('#sgT .chip').forEach(function(x){
        x.classList.toggle('on', times.indexOf(x.dataset.k) >= 0);
      });
    });
  });
  body.querySelectorAll('#sgSc .chip').forEach(function(c){
    c.addEventListener('click', function(){
      var k = c.dataset.k, i = scenes.indexOf(k);
      if(i >= 0) scenes.splice(i,1); else scenes.push(k);
      c.classList.toggle('on');
    });
  });
  body.querySelector('#sgNo').addEventListener('click', closeSheet);
  if(!isNew){
    body.querySelector('#sgDel').addEventListener('click', function(){
      confirmBox(U('decide.confirm.deleteSuggestionTitle'), U('decide.confirm.deleteSuggestionBody'), function(){
        S.suggestions = S.suggestions.filter(function(x){ return x.id !== item.id; });
        save(function(){ toastCfg('suggestionDeleted'); }); closeSheet(); renderLib();
      });
    });
  }
  body.querySelector('#sgOk').addEventListener('click', function(){
    var n = body.querySelector('#sgN').value.trim();
    if(!n){ toastCfg('suggestionNameRequired'); return; }
    item.name = n;
    item.cat = body.querySelector('#sgC').value.trim() || '其它';
    item.duration = durFromInputs(body.querySelector('#sgM'), body.querySelector('#sgS'));
    if(item.duration) setPomoDuration(item.duration);
    item.note = body.querySelector('#sgX').value.trim();
    item.times = times.length ? times : ['any'];
    item.scenes = scenes;
    item.random = body.querySelector('#sgR').classList.contains('on');
    if(isNew){ item.enabled = true; item.priority = 2; item.tags = []; S.suggestions.push(item); }
    save(function(){ toastCfg('suggestionSaved'); }); closeSheet(); renderLib();
    if(decState.scene && decState.mode === 'scene' && currentPage === 'pDecide') renderSceneResult(decState.scene);
  });
}

/* ==================== 吃什么（插件） ====================
   和「做什么」同一套路：先选饭点，再抽一道，抽到就能直接记下来。
   菜单和吃过记录都放在 S.settings 里（跟着 settings 载荷整体迁移，
   不新增顶层字段，也不动迁移白名单）。插件关掉只是不在首页出现，数据不动。 */
var eatState = { tab:'do', slot:'', cat:'全部', open:false, pick:null };

function foodSlotNow(){
  var h = new Date().getHours();
  if(h >= 5 && h < 10) return 'breakfast';
  if(h >= 10 && h < 14) return 'lunch';
  if(h >= 14 && h < 17) return 'tea';
  if(h >= 17 && h < 21) return 'dinner';
  return 'night';
}
/* 饭点时段描述：静态分支取 key（动态 key 规范禁止） */
function foodSlotDesc(k){
  if(k === 'breakfast') return U('decide.slot.breakfast');
  if(k === 'lunch') return U('decide.slot.lunch');
  if(k === 'tea') return U('decide.slot.tea');
  if(k === 'dinner') return U('decide.slot.dinner');
  if(k === 'night') return U('decide.slot.night');
  return '';
}
function foodList(){
  var list = (S.settings && S.settings.foodItems) || [];
  return list.filter(function(it){ return it && it.name; });
}
function foodLogList(){
  var list = (S.settings && S.settings.foodLog) || [];
  return list.filter(function(l){ return l && l.date && l.name; });
}
function foodTodayLog(){
  var d = TODAY();
  return foodLogList().filter(function(l){ return l.date === d; });
}
function foodEatenToday(name){
  return foodTodayLog().some(function(l){ return l.name === name; });
}
/* 候选：开着、且饭点对得上（any 通吃）；默认排除今天已经吃过的 */
function foodPool(slot, includeEaten){
  return foodList().filter(function(it){
    if(it.enabled === false) return false;
    var slots = (it.slots && it.slots.length) ? it.slots : ['any'];
    if(slots.indexOf('any') < 0 && slots.indexOf(slot) < 0) return false;
    if(!includeEaten && foodEatenToday(it.name)) return false;
    return true;
  });
}
function pickFood(slot){
  var pool = foodPool(slot, false), relaxed = false;
  if(!pool.length){ pool = foodPool(slot, true); relaxed = true; }   /* 今天都吃过了，允许重复 */
  if(!pool.length) return null;
  return { item: pool[Math.floor(Math.random() * pool.length)], relaxed: relaxed };
}

/* ---------- 决策页外壳：做什么 / 吃什么 ---------- */
/* 做什么 / 吃什么：白色滑块位置由"当前选中项"算出，而非点击时的临时样式。
   instant=true 用于首屏/切页/resize：先无过渡到位，避免先闪到错误位置再滑回。 */
function syncSegThumb(instant){
  var seg = $('decSeg'), thumb = $('segThumb');
  if(!seg || !thumb || seg.style.display === 'none') return;
  var on = seg.querySelector('button.on');
  if(!on) return;
  var apply = function(){
    thumb.style.setProperty('--seg-x', on.offsetLeft + 'px');
    thumb.style.setProperty('--seg-w', on.offsetWidth + 'px');
  };
  if(instant){
    var prev = thumb.style.transition;
    thumb.style.transition = 'none';
    apply();
    /* 强制读一次布局让无过渡位置生效，再恢复过渡，之后的点击才有滑动 */
    void thumb.offsetWidth;
    if(window.requestAnimationFrame) window.requestAnimationFrame(function(){ thumb.style.transition = prev; });
    else thumb.style.transition = prev;
  } else {
    apply();
  }
}
function renderDecideShell(){
  var on = pluginOn('food');
  if(!on && eatState.tab === 'eat') eatState.tab = 'do';
  var seg = $('decSeg');
  if(seg){
    seg.style.display = on ? '' : 'none';
    var bs = seg.querySelectorAll('button');
    for(var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].dataset.tab === eatState.tab);
    if(on) syncSegThumb(seg.dataset.segInit !== '1');
    seg.dataset.segInit = '1';
  }
  var eating = on && eatState.tab === 'eat';
  var doPane = $('decPaneDo'), eatPane = $('decPaneEat');
  var title = $('decTitle'), sub = $('decSub');
  if(title) title.textContent = eating ? U('decide.page.titleEat') : U('decide.page.title');
  if(sub) sub.textContent = eating ? U('decide.page.subtitleEat') : U('decide.page.subtitle');
  if(doPane) doPane.style.display = eating ? 'none' : '';
  if(eatPane) eatPane.style.display = eating ? '' : 'none';
  if(eating) renderEat();
}
function switchDecideTab(k){
  if(k === 'eat' && !pluginOn('food')){ toastCfg('foodPluginDisabled'); return; }
  eatState.tab = k === 'eat' ? 'eat' : 'do';
  renderDecideShell();
  if(eatState.tab === 'eat') window.scrollTo(0, 0);
}
function renderEat(){
  if(!pluginOn('food')) return;
  if(!eatState.slot) eatState.slot = foodSlotNow();
  renderEatSlots();
  renderEatToday();
  renderEatResult();
  renderEatLib();
}

function renderEatSlots(){
  var box = $('eatChips');
  if(!box) return;
  box.innerHTML = '';
  var now = foodSlotNow();
  FOOD_SLOTS.forEach(function(k){
    var b = el('button','scene-card' + (eatState.slot === k ? ' on' : ''));
    b.innerHTML = '<div class="n">' + esc(foodSlotName(k)) +
      (k === now ? '<span class="eat-now">' + UH('decide.eat.labelNow') + '</span>' : '') +
      '</div><div class="d">' + esc(foodSlotDesc(k)) + '</div>';
    b.addEventListener('click', function(){
      if(eatState.slot === k) return;
      eatState.slot = k;
      eatState.pick = null;
      renderEat();
    });
    box.appendChild(b);
  });
}

function renderEatToday(){
  var box = $('eatToday');
  if(!box) return;
  box.innerHTML = '';
  var list = foodTodayLog();
  if(!list.length) return;
  var line = el('div','eat-log');
  line.appendChild(el('span','eat-log-k',U('decide.eat.loggedLabel')));
  list.slice(-6).forEach(function(l){
    line.appendChild(el('span','eat-log-i', (l.slot ? foodSlotName(l.slot) + ' · ' : '') + l.name));
  });
  box.appendChild(line);
}

function renderEatResult(){
  var box = $('eatResult');
  if(!box) return;
  box.innerHTML = '';
  var c = eatState.pick;
  if(!c) return;
  var card = el('div','res');
  card.appendChild(el('div','res-k', c.relaxed ? U('decide.eat.relaxed') : U('decide.eat.picked')));
  card.appendChild(el('div','res-t', c.item.name));
  if(c.item.note) card.appendChild(el('div','res-d', c.item.note));
  var meta = el('div','res-meta');
  meta.appendChild(el('span','mtag', c.item.cat || '其它'));
  meta.appendChild(el('span','mtag', foodSlotName(eatState.slot)));
  card.appendChild(meta);
  var acts = el('div','res-acts');
  var ok = el('button','btn p',U('decide.eat.chooseThis'));
  ok.addEventListener('click', function(){ logEat(c.item, ok); });
  var again = el('button','btn o',U('decide.action.another'));
  again.addEventListener('click', function(){
    card.style.transition = 'opacity .4s var(--ease), transform .4s var(--ease)';
    card.style.opacity = '0';
    card.style.transform = 'translateY(-6px)';
    setTimeout(runEatPick, 180);
  });
  acts.appendChild(ok); acts.appendChild(again);
  card.appendChild(acts);
  box.appendChild(card);
}

function runEatPick(){
  if(!pluginOn('food')){ toastCfg('foodPluginDisabled'); return; }
  if(!eatState.slot) eatState.slot = foodSlotNow();
  if(!foodList().length){ toastCfg('foodMenuEmpty'); return; }
  var r = pickFood(eatState.slot);
  if(!r){ toastCfg('foodSlotNoItem'); return; }
  eatState.pick = r;
  renderEatResult();
  var b = $('eatResult');
  if(b && b.scrollIntoView) b.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

/* 记一笔：同一天同一道菜只记一次，重复点不叠加 */
function logEat(item, btnEl){
  var d = TODAY();
  var dup = foodEatenToday(item.name);
  if(!dup){
    if(!Array.isArray(S.settings.foodLog)) S.settings.foodLog = [];
    S.settings.foodLog.push({ id:uid('fl'), date:d, ts:Date.now(), name:item.name, slot:eatState.slot });
    /* 不截断：历史记录是用户数据，不得因条数上限静默丢失 */
    save(function(){ toastCfg('foodEaten', { name: item.name }); });
  }
  renderEatToday();
  if(dup) toastCfg('foodDuplicate', { name: item.name });
  if(btnEl){
    btnEl.textContent = dup ? '已记过' : '已记下';
    btnEl.disabled = true;
    setTimeout(function(){
      if(btnEl.isConnected){ btnEl.textContent = U('decide.eat.chooseThis'); btnEl.disabled = false; }
    }, 1400);
  }
}

/* ---------- 我的菜单 ---------- */
function renderEatLib(){
  var fbox = $('eatFilter');
  if(fbox){
    fbox.innerHTML = '';
    var cats = ['全部'];
    foodList().forEach(function(it){
      var c = it.cat || '其它';
      if(cats.indexOf(c) < 0) cats.push(c);
    });
    if(cats.indexOf(eatState.cat) < 0) eatState.cat = '全部';
    cats.forEach(function(c){
      var b = el('button','chip' + (eatState.cat === c ? ' on' : ''), c);
      b.addEventListener('click', function(){ eatState.cat = c; renderEatLib(); });
      fbox.appendChild(b);
    });
  }
  var box = $('eatWrap');
  if(!box) return;
  box.innerHTML = '';
  var list = foodList().filter(function(it){
    return eatState.cat === '全部' || (it.cat || '其它') === eatState.cat;
  });
  if(!list.length){
    box.appendChild(el('div','empty', foodList().length ? U('decide.empty.foodCat') : U('decide.empty.foodMenu')));
    return;
  }
  var shown = eatState.open ? list : list.slice(0, 8);
  shown.forEach(function(it){
    var item = el('div','lib-item' + (it.enabled === false ? ' off' : ''));
    var h = el('div','lib-h');
    h.appendChild(el('div','lib-t', it.name));
    var sw = el('button','sw' + (it.enabled === false ? '' : ' on'));
    sw.title = it.enabled === false ? '打开' : '关掉';
    sw.addEventListener('click', function(ev){
      ev.stopPropagation();
      it.enabled = it.enabled === false;
      save(function(){ toastCfg(it.enabled ? 'foodRandomOn' : 'foodRandomOff', { name: it.name }); });
      renderEatLib();
      if(eatState.pick && eatState.pick.item.id === it.id) eatState.pick = null;
      renderEatResult();
    });
    h.appendChild(sw);
    item.appendChild(h);
    var d = el('div','lib-d');
    d.appendChild(catTag(it.cat));
    d.appendChild(el('span', null, (it.slots || ['any']).map(foodSlotName).join('、')));
    if(it.note) d.appendChild(el('span', null, it.note));
    item.appendChild(d);
    item.addEventListener('click', function(){ openFoodEdit(it); });
    box.appendChild(item);
  });
  if(list.length > 8){
    var more = el('button','tl-load', eatState.open ? U('decide.action.collapse') : U('decide.action.expandAllDish', { n: list.length }));
    more.style.margin = '10px 0 4px';
    more.addEventListener('click', function(){ eatState.open = !eatState.open; renderEatLib(); });
    box.appendChild(more);
  }
}

function openFoodEdit(it){
  var isNew = !it;
  var item = it || { id:'', name:'', cat:'家常', note:'', slots:['any'], enabled:true };
  var cats = FOOD_CATS.concat(foodList().map(function(x){ return x.cat || '其它'; })).filter(function(v, i, a){
    return a.indexOf(v) === i;
  });
  var slotHtml = FOOD_SLOTS.map(function(k){
    return '<button class="chip' + ((item.slots || []).indexOf(k) >= 0 ? ' on' : '') + '" data-k="' + k + '">' + foodSlotName(k) + '</button>';
  }).join('') + '<button class="chip' + ((item.slots || []).indexOf('any') >= 0 ? ' on' : '') + '" data-k="any">' + UH('decide.times.any') + '</button>';

  var body = openSheet(
    '<div class="shd"><div class="shd-t">' + (isNew ? UH('decide.sheet.newFood') : UH('decide.sheet.editFood')) + '</div>' +
    '<div class="shd-s">' + UH('decide.hint.foodSlots') + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.foodName') + '</div><input class="inp" id="fdN" maxlength="20" placeholder="' + UH('decide.placeholder.foodName') + '" value="' + esc(item.name) + '"></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.category') + '</div><input class="inp" id="fdC" maxlength="6" list="fdCatList" value="' + esc(item.cat || '其它') + '">' +
      '<datalist id="fdCatList">' + cats.map(function(c){ return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.slotsMulti') + '</div><div class="chips" id="fdS">' + slotHtml + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('decide.field.shortNote') + '</div><input class="inp" id="fdX" maxlength="30" placeholder="' + UH('decide.placeholder.foodNote') + '" value="' + esc(item.note || '') + '"></div>' +
    '<div class="row" style="border-top:none;padding:4px 0 10px"><div class="row-main"><div class="row-t">' + UH('decide.label.randomToggle') + '</div><div class="row-s">' + UH('decide.hint.randomToggleFood') + '</div></div>' +
      '<div class="row-a"><button class="sw' + (item.enabled === false ? '' : ' on') + '" id="fdR"></button></div></div>' +
    '<div class="acts">' + (isNew ? '' : '<button class="btn d fx" id="fdDel">' + UH('decide.action.delete') + '</button>') +
      '<button class="btn g" id="fdNo">' + UH('common.action.cancel') + '</button><button class="btn p" id="fdOk">' + UH('decide.action.save') + '</button></div>'
  );

  var slots = (item.slots || ['any']).slice();
  body.querySelectorAll('#fdS .chip').forEach(function(c){
    c.addEventListener('click', function(){
      var k = c.dataset.k;
      if(k === 'any'){
        slots = slots.indexOf('any') >= 0 ? [] : ['any'];
      }else{
        var i = slots.indexOf(k);
        if(i >= 0) slots.splice(i, 1); else slots.push(k);
        slots = slots.filter(function(x){ return x !== 'any'; });
      }
      body.querySelectorAll('#fdS .chip').forEach(function(x){
        x.classList.toggle('on', slots.indexOf(x.dataset.k) >= 0);
      });
    });
  });
  body.querySelector('#fdNo').addEventListener('click', closeSheet);
  if(!isNew){
    body.querySelector('#fdDel').addEventListener('click', function(){
      confirmBox(U('decide.confirm.deleteFoodTitle', { name: item.name }), U('decide.confirm.deleteFoodBody'), function(){
        S.settings.foodItems = foodList().filter(function(x){ return x.id !== item.id; });
        if(eatState.pick && eatState.pick.item.id === item.id) eatState.pick = null;
        save(function(){ toastCfg('foodItemDeleted'); }); closeSheet(); renderEat();
      });
    });
  }
  body.querySelector('#fdOk').addEventListener('click', function(){
    var n = body.querySelector('#fdN').value.trim();
    if(!n){ toastCfg('foodNameRequired'); return; }
    var data = {
      id: item.id || uid('fd'),
      name: n.slice(0, 20),
      cat: body.querySelector('#fdC').value.trim().slice(0, 6) || '其它',
      note: body.querySelector('#fdX').value.trim().slice(0, 30),
      slots: slots.length ? slots : ['any'],
      enabled: body.querySelector('#fdR').classList.contains('on')
    };
    if(isNew) S.settings.foodItems = foodList().concat([data]);
    else S.settings.foodItems = foodList().map(function(x){ return x.id === item.id ? data : x; });
    if(eatState.pick && eatState.pick.item.id === data.id) eatState.pick = null;
    save(function(){ toastCfg('foodItemSaved'); }); closeSheet(); renderEat();
  });
}

/* ---------- 情景卡片悬停：浮起 + 放大 + 轻微跟手 ----------
   覆盖所有 .scene-card —— 「做什么」的情境卡和「吃什么」的饭点卡共用这一个类，所以一起生效。
   鼠标进入时卡片放大到 1.04、整体上浮 2.5px，并按指针在卡片内的相对位置做 ±3px 的位移
   （外加不超过 1° 的轻微倾斜），跟随由 rAF 节流，离开即还原。
   触屏（无 hover）和系统「减少动态效果」下一个都不启用，只保留原有底色变化。 */
(function(){
  var noHover = window.matchMedia && window.matchMedia('(hover:none)').matches;
  var reduce  = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  if(noHover || reduce) return;

  var cur = null, raf = 0, px = 0, py = 0, pressed = false;

  function leave(){
    if(!cur) return;
    cur.classList.remove('lift');
    cur.style.transform = '';
    cur = null;
  }

  function apply(){
    raf = 0;
    if(!cur) return;
    if(!cur.isConnected){ leave(); return; }   /* 重绘后旧节点已脱离，别往孤儿上写样式 */
    if(pressed) return;
    var r = cur.getBoundingClientRect();
    if(!r.width || !r.height) return;
    var mx = clamp((px - (r.left + r.width / 2)) / (r.width / 2), -1, 1);
    var my = clamp((py - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
    /* 位移取整、用 2D translate：小数位移 + 3D 变换都会让合成器插值，10px 小字跟着发虚 */
    var tx = Math.round(mx * 5);
    var ty = Math.round(my * 3.4 - 3);
    cur.style.transform = 'translate(' + tx + 'px,' + ty + 'px) rotate(' + (mx * 1.4).toFixed(2) + 'deg) scale(1.05)';
  }

  function schedule(){ if(!raf) raf = requestAnimationFrame(apply); }

  document.addEventListener('pointermove', function(e){
    if(e.pointerType === 'touch') return;
    var card = (e.target && e.target.closest) ? e.target.closest('.scene-card') : null;
    if(card !== cur){
      leave();
      if(card){ cur = card; card.classList.add('lift'); }
    }
    if(!cur) return;
    px = e.clientX; py = e.clientY;
    schedule();
  }, { passive: true });

  /* 按下时保留缩放反馈：JS 写了 inline transform，:active 会被盖掉，这里手动顶一下 */
  document.addEventListener('pointerdown', function(e){
    if(!cur || !cur.contains(e.target)) return;
    pressed = true;
    cur.style.transform = 'scale(.972)';
  }, { passive: true });

  document.addEventListener('pointerup', function(){
    if(!pressed) return;
    pressed = false;
    schedule();
  }, { passive: true });

  /* 滚轮/触摸板滚动时卡片坐标变了，重算一次免得跟手偏移错位 */
  window.addEventListener('scroll', function(){ if(cur) schedule(); }, { passive: true });
})();

