/* records.js — 记录：时间轴/月历/日期详情/健身 */
/* ==================== 记录：时间轴 ==================== */
function hhmmFromTs(ts){
  if(!ts) return '';
  try{ var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }catch(e){ return ''; }
}
function dayRecord(key){
  /* tags 字段保留为空数组：标签功能已删除，但历史备份里的 tagLogs 仍存在数据层 */
  var r = { key:key, groups:[], tags:[], workouts:[], studies:[], decs:[], plans:[], note:'', mark: markItems(key) };
  var t0 = key;
  // 待办
  var done = S.tasks.filter(function(t){ return isDone(t, t0); });
  done.forEach(function(t){ r.groups.push(t.title); });
  r.workouts = S.workouts.filter(function(w){ return w.date === key; });
  r.studies = S.studyLogs.filter(function(x){ return x.date === key; });
  r.decs = S.decisionLog.filter(function(d){ return d.date === key; });
  r.note = (S.notes[key] || '').trim();
  r.plans = S.plans.filter(function(p){ return p.done && p.doneAt === key; }).map(function(p){ return p.title; });
  // 日志流：每条记录带 HH:MM（老数据没有时刻的排在后面，只显示类目）
  var entries = [];
  done.forEach(function(t){ entries.push({ time:(t.doneTime && t.doneTime[t0]) || '', text:t.title, kind:U('records.cat.task') }); });
  S.plans.forEach(function(p){ if(p.done && p.doneAt === key) entries.push({ time:p.doneTime || '', text:p.title, kind:U('records.cat.plan') }); });
  r.workouts.forEach(function(w){
    entries.push({ time:(w.start || '').slice(0,5) || w.time || '', text:U('records.cat.gym') + (w.minutes ? ' ' + U('records.fmt.minutes', { n:w.minutes }) : '') + ((w.parts && w.parts.length) ? U('records.sep') + w.parts.join('/') : ''), kind:U('records.cat.gym') });
  });
  r.studies.forEach(function(x){
    entries.push({ time:x.time || '', text:U('records.cat.study') + ' ' + U('records.fmt.minutes', { n:(x.minutes || 0) }) + (x.what ? U('records.sep') + x.what : ''), kind:U('records.cat.study') });
  });
  r.decs.forEach(function(dd){ entries.push({ time:hhmmFromTs(dd.ts), text:dd.title, kind:U('records.cat.decided') }); });
  S.itemLogs.forEach(function(l){
    if(l.date !== key) return;
    entries.push({ time:l.time || '', kind:U('records.cat.focus'),
      text:focusLogText(l) +
        (itemWhat(l) ? ' · ' + itemWhat(l) : '') + (l.feel ? ' · ' + l.feel : '') });
  });
  S.flashes.forEach(function(f){
    if(f.date !== key || !(f.text || '').trim()) return;
    entries.push({ time:f.time || '', kind:U('records.cat.flash'), text:f.text });
  });
  entries.sort(function(a,b){ return (a.time || '99:99') < (b.time || '99:99') ? -1 : 1; });
  r.entries = entries;
  return r;
}
function allRecordDates(){
  var set = {};
  Object.keys(S.marks).forEach(function(k){ set[k] = 1; });
  Object.keys(S.notes).forEach(function(k){ if((S.notes[k]||'').trim()) set[k] = 1; });
  S.tasks.forEach(function(t){ for(var k in (t.done||{})) if(t.done[k] === 1) set[k] = 1; });
  S.workouts.forEach(function(w){ set[w.date] = 1; });
  S.studyLogs.forEach(function(x){ set[x.date] = 1; });
  S.itemLogs.forEach(function(l){ set[l.date] = 1; });
  S.flashes.forEach(function(f){ if((f.text || '').trim()) set[f.date] = 1; });
  S.decisionLog.forEach(function(d){ set[d.date] = 1; });
  S.plans.forEach(function(p){ if(p.done && p.doneAt) set[p.doneAt] = 1; });
  return Object.keys(set).sort(function(a,b){ return a < b ? 1 : -1; });
}
var tlCount = 7;
var tlMonth = '全部';

function recordSummary(r){
  var bits = [];
  if(r.groups.length) bits.push(U('records.sum.done', { n:r.groups.length }));
  if(r.plans && r.plans.length) bits.push(U('records.cat.plan') + ' ' + r.plans.join('、'));
  var wm = sum(r.workouts.map(function(w){ return w.minutes || 0; }));
  if(r.workouts.length) bits.push(U('records.cat.gym') + ' ' + (wm ? U('records.fmt.minutes', { n:wm }) : r.workouts.map(function(w){ return (w.parts||[]).join('/'); }).join('，')));
  var sm = sum(r.studies.map(function(x){ return x.minutes || 0; }));
  if(sm) bits.push(U('records.cat.study') + ' ' + U('records.fmt.minutes', { n:sm }));
  var dayItems = S.itemLogs.filter(function(l){ return l.date === r.key; });
  if(dayItems.length){
    var allTime = dayItems.every(function(l){
      var owner = byId(S.settings.focusItems, l.itemId);
      return !owner || focusIsTime(owner);
    });
    bits.push(allTime ? U('records.sum.focusMin', { n:sum(dayItems.map(function(l){ return l.minutes || 0; })) }) : U('records.sum.focusN', { n:dayItems.length }));
  }
  var fn = S.flashes.filter(function(f){ return f.date === r.key && (f.text || '').trim(); }).length;
  if(fn) bits.push(U('records.sum.flash', { n:fn }));
  if(r.note) bits.push(U('records.label.note'));
  if(r.mark && r.mark.length) bits.push(U('records.sum.mark', { list:r.mark.map(function(it){ return penOf(it.penId).name; }).join('/') }));
  return bits;
}
function renderTimeline(){
  var box = $('tlWrap');
  box.innerHTML = '';
  var all = allRecordDates();

  // 月份筛选
  var fbox = $('tlFilter');
  fbox.innerHTML = '';
  var months = [];
  all.forEach(function(k){
    var m = k.slice(0,7);
    if(months.indexOf(m) < 0) months.push(m);
  });
  months = months.slice(0, 6);
  var opts = [{ v:'全部', t:U('records.filter.all') }];
  months.forEach(function(m){
    var y = m.slice(0,4), mm = +m.slice(5,7);
    opts.push({ v:m, t: (y === String(new Date().getFullYear()) ? '' : U('records.fmt.optYear', { y:y.slice(2) })) + U('records.fmt.optMonth', { m:mm }) });
  });
  if(opts.length > 2){
    opts.forEach(function(o){
      var b = el('button','chip' + (tlMonth === o.v ? ' on' : ''), o.t);
      b.addEventListener('click', function(){ tlMonth = o.v; tlCount = 7; renderTimeline(); });
      fbox.appendChild(b);
    });
  }

  var dates = tlMonth === '全部' ? all : all.filter(function(k){ return k.slice(0,7) === tlMonth; });
  if(!dates.length){
    box.appendChild(el('div','empty',U('records.empty.main')));
    $('tlMore').style.display = 'none';
    return;
  }
  var t0 = TODAY();
  dates.slice(0, tlCount).forEach(function(key, i){
    var r = dayRecord(key);
    var d = parse(key);
    var item = el('div','tl-item' + (key === t0 ? ' today' : ''));
    item.style.animation = 'page-entry .5s var(--ease) both';
    item.style.animationDelay = (i * 0.03) + 's';

    var head = el('div','tl-h');
    head.appendChild(el('div','tl-date', (d.getMonth()+1) + '.' + pad(d.getDate())));
    head.appendChild(el('div','tl-wd', weekdayCN(d)));
    var bits = recordSummary(r);
    head.appendChild(el('div','tl-n', U('records.fmt.items', { n:bits.length })));
    head.addEventListener('click', function(){ openDayDetail(key); });
    item.appendChild(head);

    var card = el('div','tl-card');
    var rows = [];
    if(r.mark && r.mark.length){
      rows.push([U('records.label.thatDay'), r.mark.map(function(it){ var p = penOf(it.penId); return (p.emoji ? p.emoji + ' ' : '') + p.name; }).join('、')]);
    }
    if(r.groups.length){
      rows.push([U('records.label.did'), r.groups.slice(0, 6).join('、') + (r.groups.length > 6 ? U('records.fmt.andMore', { n:r.groups.length }) : '')]);
    }
    if(r.plans && r.plans.length){
      rows.push([U('records.cat.plan'), r.plans.join('、')]);
    }
    if(r.workouts.length){
      var wm = sum(r.workouts.map(function(w){ return w.minutes || 0; }));
      rows.push([U('records.cat.gym'), (wm ? U('records.fmt.minutesDot', { n:wm }) : '') + r.workouts.map(function(w){ return (w.parts||[]).join('/') || U('records.label.noParts'); }).join('，')]);
    }
    if(sum(r.studies.map(function(x){ return x.minutes; }))){
      rows.push([U('records.cat.study'), U('records.fmt.minutes', { n:sum(r.studies.map(function(x){ return x.minutes; })) }) +
        (r.studies.filter(function(x){ return x.what; }).length ? U('records.sep') + r.studies.filter(function(x){ return x.what; }).map(function(x){ return x.what; }).join('、') : '')]);
    }
    if(r.decs.length){
      rows.push([U('records.cat.decided'), r.decs[r.decs.length-1].title]);
    }
    if(r.note){
      rows.push([U('records.label.note'), r.note]);
    }
    if(!rows.length) rows.push([U('records.label.thatDay'), U('records.empty.thatDay')]);
    if(r.entries && r.entries.length){
      // 日志流：每条记录带 HH:MM；老数据没时刻的用类目名代替
      r.entries.forEach(function(en){
        var row = el('div','tl-row');
        row.appendChild(el('div','tl-k', en.time || en.kind));
        var v = el('div','tl-v');
        if(!en.time){
          var k = document.createElement('b');
          k.textContent = en.kind + U('records.sep');
          v.appendChild(k);
        }
        v.appendChild(document.createTextNode(en.text));
        row.appendChild(v);
        card.appendChild(row);
      });
      if(r.mark && r.mark.length){
        var mrow = el('div','tl-row');
        mrow.appendChild(el('div','tl-k',U('records.label.thatDay')));
        mrow.appendChild(el('div','tl-v', r.mark.map(function(it){ var p = penOf(it.penId); return (p.emoji ? p.emoji + ' ' : '') + p.name; }).join('、')));
        card.appendChild(mrow);
      }
      if(r.note){
        var nrow = el('div','tl-row');
        nrow.appendChild(el('div','tl-k',U('records.label.note')));
        nrow.appendChild(el('div','tl-v', r.note));
        card.appendChild(nrow);
      }
    } else {
      rows.forEach(function(rw){
        var row = el('div','tl-row');
        row.appendChild(el('div','tl-k', rw[0]));
        var v = el('div','tl-v');
        v.textContent = rw[1];
        row.appendChild(v);
        card.appendChild(row);
      });
    }
    item.appendChild(card);
    box.appendChild(item);
  });

  $('tlMore').style.display = dates.length > tlCount ? 'block' : 'none';
  $('tlMore').textContent = U('records.action.loadMoreN', { n:dates.length - tlCount });
}

/* ==================== 记录：月历 ==================== */
var vy = new Date().getFullYear(), vm = new Date().getMonth();
function penOf(id){
  for(var i=0;i<S.pens.length;i++) if(S.pens[i].id === id) return S.pens[i];
  return { color:'#B6CBA8', emoji:'', name:U('records.pen.unnamed') };
}
/* 月历筛选：全部 / 待办 / 学习 / 健身 / 重点 / 手账 / 标记（标签已随插件删除） */
var MFILS = [
  ['all', U('records.filter.all')], ['task', U('records.filter.todo')], ['study', U('records.cat.study')], ['gym', U('records.filter.gym')],
  ['item', U('records.cat.focus')], ['note', U('records.label.note')], ['mark', U('records.label.mark')]
];
var mFil = 'all';
/* 某天在当前筛选下的记录条数（决定那天的深浅；0 = 不算记录过） */
function monthDayCount(key){
  var n = 0;
  if(mFil === 'all' || mFil === 'task') n += doneCountOn({ done: dayDoneMap(key) });
  if(mFil === 'all' || mFil === 'study') S.studyLogs.forEach(function(x){ if(x.date === key) n++; });
  if(mFil === 'all' || mFil === 'gym')   S.workouts.forEach(function(w){ if(w.date === key) n++; });
  if(mFil === 'all' || mFil === 'item')  S.itemLogs.forEach(function(l){ if(l.date === key) n++; });
  if((mFil === 'all' || mFil === 'note') && (S.notes[key] || '').trim()) n++;
  if(mFil === 'all' || mFil === 'mark')  n += markItems(key).length;
  return n;
}
function renderMonth(animate){
  var first = new Date(vy, vm, 1), startW = first.getDay();
  var days = new Date(vy, vm+1, 0).getDate();
  var cells = [];
  for(var i=0;i<startW;i++) cells.push(null);
  for(var d=1;d<=days;d++) cells.push(new Date(vy, vm, d));
  while(cells.length % 7) cells.push(null);

  /* 筛选豆 */
  var fbox = $('mFil');
  fbox.innerHTML = '';
  MFILS.forEach(function(f){
    var c = el('button', 'chip' + (mFil === f[0] ? ' on' : ''), f[1]);
    c.addEventListener('click', function(){
      if(mFil === f[0]) return;
      mFil = f[0];
      renderMonth(false);
    });
    fbox.appendChild(c);
  });

  /* 标记天数（只看荧光笔）与记录天数（跟筛选走） */
  var mkey0 = vy + '-' + pad(vm+1);
  var marked = 0, recorded = 0;
  for(var dk = 1; dk <= days; dk++){
    var k0 = mkey0 + '-' + pad(dk);
    if(markItems(k0).length) marked++;
    if(monthDayCount(k0) > 0) recorded++;
  }
  $('calTitle').textContent = U('records.fmt.calTitle', { y:vy, m:vm+1 });
  $('calMeta').textContent = recorded ? U('records.fmt.recordedDays', { n:recorded }) : U('records.empty.monthBlank');

  var g = $('grid');
  g.innerHTML = '';
  var t0 = TODAY();
  cells.forEach(function(dt){
    var e = el('div','day');
    if(!dt){ e.classList.add('blank'); g.appendChild(e); return; }
    var key = fmt(dt), items = markItems(key);
    var n = monthDayCount(key);
    var showMarks = items.length && (mFil === 'all' || mFil === 'mark');
    if(showMarks){
      /* 荧光笔道压在数字后面，多支笔粗细交替 */
      e.appendChild(el('span','dnum', String(dt.getDate())));
      if(items.length === 1){
        var p0 = penOf(items[0].penId);
        if(p0.emoji) e.appendChild(el('span','emo', p0.emoji));
      }
      var sw = el('span','swipes');
      items.slice(0, 3).forEach(function(it, idx){
        var p = penOf(it.penId);
        var st = el('span','swipe');
        var size = items.length > 1 ? (idx % 2 === 0 ? 3 : 1) : (it.size || 2);
        st.classList.add('s' + size);
        st.style.background = p.color;
        st.style.transform = 'rotate(' + (idx % 2 ? 1.6 : -1.8) + 'deg)';
        sw.appendChild(st);
      });
      e.appendChild(sw);
    }else if(n > 0){
      /* 没贴荧光笔的日子：按记录条数淡淡上色，越多越深 */
      e.textContent = dt.getDate();
      e.style.background = 'rgba(' + themeRGB() + ',' + Math.min(.07 + n * .04, .18) + ')';
    }else{
      e.textContent = dt.getDate();
    }
    if(mFil !== 'all' && n === 0 && !showMarks) e.classList.add('dim');
    if(key === t0) e.classList.add('today');
    e.addEventListener('click', function(){
      e.style.transform = 'scale(.9)';
      setTimeout(function(){ e.style.transform = ''; }, 150);
      openDayDetail(key);
    });
    g.appendChild(e);
  });
  if(animate){ g.classList.remove('anim'); void g.offsetWidth; g.classList.add('anim'); }

  // 本月小结
  var mkey = vy + '-' + pad(vm+1);
  var doneTasks = 0, trainMin = 0;
  S.tasks.forEach(function(t){
    for(var dk in (t.done || {})) if(t.done[dk] === 1 && dk.slice(0,7) === mkey) doneTasks++;
  });
  S.workouts.forEach(function(w){ if(w.date.slice(0,7) === mkey) trainMin += (w.minutes || 0); });

  var mb = $('monthStats');
  mb.innerHTML = '';
  [[U('records.label.mark'), U('records.fmt.days', { n:marked })], [U('records.label.done'), U('records.fmt.times', { n:doneTasks })], [U('records.cat.gym'), U('records.fmt.minutes', { n:trainMin })]].forEach(function(pair){
    var c = el('div','gym-stat');
    c.appendChild(el('div','l', pair[0]));
    var v = el('div','v', pair[1].split(' ')[0]);
    v.appendChild(el('em', null, ' ' + pair[1].split(' ')[1]));
    c.appendChild(v);
    mb.appendChild(c);
  });

  renderHeat(mkey);
}
function heatScale(v, max){
  if(!v) return 0;
  if(!max) return 1;
  return clamp(Math.ceil(v / max * 4), 1, 4);
}
function renderHeat(mkey){
  var box = $('heatWrap');
  if(!box) return;
  box.innerHTML = '';
  var y = +mkey.slice(0,4), m = +mkey.slice(5,7) - 1;
  var startW = new Date(y, m, 1).getDay();
  var days = new Date(y, m + 1, 0).getDate();
  var wrap = el('div','heat-grid');

  heatCats().forEach(function(cat){
    var vals = [], max = 0, total = 0, filled = 0;
    for(var d = 1; d <= days; d++){
      var v = cat.get(mkey + '-' + pad(d)) || 0;
      vals[d] = v;
      if(v > 0){ filled++; total += v; }
      if(v > max) max = v;
    }
    var card = el('div','heat-card');
    var hd = el('div','heat-h');
    hd.appendChild(el('b','heat-n', cat.name));
    hd.appendChild(el('span','heat-v', filled ? (total + ' ' + cat.unit + U('records.sep') + U('records.fmt.days', { n:filled })) : U('records.empty.none')));
    card.appendChild(hd);

    var grid = el('div','heat');
    for(var b = 0; b < startW; b++) grid.appendChild(el('div','hc blank'));
    for(var d2 = 1; d2 <= days; d2++){
      var c = el('div', 'hc lv' + heatScale(vals[d2] || 0, max), String(d2));
      c.title = (m + 1) + '月' + d2 + '日 · ' + (vals[d2] || 0) + ' ' + cat.unit;
      grid.appendChild(c);
    }
    card.appendChild(grid);
    wrap.appendChild(card);
  });

  box.appendChild(wrap);
  var lg = el('div','heat-legend');
  lg.appendChild(el('span','hl-t',U('records.legend.less')));
  [0,1,2,3,4].forEach(function(lv){ lg.appendChild(el('span','hl-sw lv' + lv)); });
  lg.appendChild(el('span','hl-t',U('records.legend.more')));
  box.appendChild(lg);
}

function dayDoneMap(key){
  var m = {};
  S.tasks.forEach(function(t){ if(isDone(t, key)) m[t.id] = 1; });
  return m;
}

/* itemWhat(l)：多选记录显示选中的标签，自填记录显示输入的文字 */
function itemWhat(l){
  return l.what || (l.tags || []).join(' / ');
}

/* ==================== 日期详情 ==================== */
/* opts.sel / opts.note：从「标记编辑」返回时把还没保存的选择带回来（openSheet 是单例，会被替换掉） */
function openDayDetail(key, opts){
  var d = parse(key);
  var isToday = key === TODAY();
  var r = dayRecord(key);
  var sel = (opts && opts.sel)
    ? opts.sel.slice()
    : markItems(key).map(function(it){ return { penId: it.penId, size: it.size || 2 }; });
  var noteVal = (opts && opts.note != null) ? opts.note : (S.notes[key] || '');

  var html = '<div class="shd"><div class="shd-t">' + UH('records.fmt.sheetTitle', { m:d.getMonth()+1, d:d.getDate(), wd:weekdayCN(d) }) + '</div>' +
    '<div class="shd-s">' + (isToday ? UH('records.hint.today') : UH('records.hint.dayDetail')) + '</div></div>' +
    '<div class="field"><div class="field-l">' + UH('records.field.marks') + '</div><div class="marklist chips" id="ddPens" style="overflow-x:auto;flex-wrap:nowrap;padding-bottom:4px"></div></div>' +
    '<div class="field"><div class="field-l">' + UH('records.field.oneLine') + '</div><textarea class="ta" id="ddNote" style="min-height:74px" placeholder="' + UH('records.placeholder.note') + '">' + esc(noteVal) + '</textarea></div>';

  var rows = [];
  if(r.groups.length) rows.push([U('records.label.done'), r.groups.join('、')]);
  if(r.workouts.length){
    var wm = sum(r.workouts.map(function(w){ return w.minutes||0; }));
    rows.push([U('records.cat.gym'), (wm ? U('records.fmt.minutes', { n:wm }) : U('records.label.noDuration')) + (r.workouts.map(function(w){ return (w.parts||[]).join('/'); }).filter(Boolean).length ? U('records.sep') + r.workouts.map(function(w){ return (w.parts||[]).join('/'); }).filter(Boolean).join('，') : '')]);
  }
  if(sum(r.studies.map(function(x){ return x.minutes; }))) rows.push([U('records.cat.study'), U('records.fmt.minutes', { n:sum(r.studies.map(function(x){ return x.minutes; })) })]);
  var dayItems = S.itemLogs.filter(function(l){ return l.date === key; });
  if(dayItems.length){
    rows.push([U('records.cat.focus'), dayItems.map(function(l){
      return focusLogText(l) + (itemWhat(l) ? ' · ' + itemWhat(l) : '');
    }).join('；')]);
  }
  var dayFl = S.flashes.filter(function(f){ return f.date === key && (f.text || '').trim(); });
  if(dayFl.length) rows.push([U('records.cat.flash'), dayFl.map(function(f){ return f.text; }).join('；')]);
  if(r.decs.length) rows.push([U('records.label.decidedThen'), r.decs.map(function(x){ return x.title; }).join('；')]);

  if(rows.length){
    html += '<div class="field"><div class="field-l">' + UH('records.field.dayWhat') + '</div><div class="card plain" style="padding:2px 13px" id="ddRows"></div></div>';
  }
  html += '<div class="acts">' + (sel.length ? '<button class="btn d fx" id="ddClear">' + UH('records.action.clearMarks') + '</button>' : '') +
    '<button class="btn g" id="ddNo">' + UH('common.action.close') + '</button><button class="btn p" id="ddOk">' + UH('records.action.save') + '</button></div>';

  var body = openSheet(html);
  if(rows.length){
    var rb = body.querySelector('#ddRows');
    rows.forEach(function(rw){
      var row = el('div','tl-row');
      row.appendChild(el('div','tl-k', rw[0]));
      row.appendChild(el('div','tl-v', rw[1]));
      rb.appendChild(row);
    });
  }

  // 标记选择：点一下加入 / 取消；长按（或桌面右键）改这支标记；末尾的虚线按钮新建
  var pbox = body.querySelector('#ddPens');
  function has(penId){
    for(var i = 0; i < sel.length; i++) if(sel[i].penId === penId) return true;
    return false;
  }
  /* 打开标记编辑前先记下当前选择和还没保存的一句话，改完回来再还原 */
  function editPen(p){
    var snap = { sel: sel.slice(), note: body.querySelector('#ddNote').value };
    openPenEdit(p, function(){ openDayDetail(key, snap); });
  }
  function drawPens(){
    pbox.innerHTML = '';
    S.pens.forEach(function(p){
      var b = el('button','chip' + (has(p.id) ? ' on' : ''));
      b.style.display = 'inline-flex';
      b.style.alignItems = 'center';
      b.style.gap = '6px';
      b.innerHTML = '<span style="width:14px;height:14px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:8px;background:' +
        rgba(p.color,.6) + '">' + esc(p.emoji || '') + '</span>' + esc(p.name || UH('records.pen.unnamed'));

      /* 长按 550ms 进入编辑；长按触发后松开不再触发「加入/取消」 */
      var pressTimer = null, longFired = false;
      function stopPress(){ clearTimeout(pressTimer); }
      b.addEventListener('pointerdown', function(){
        longFired = false;
        pressTimer = setTimeout(function(){ longFired = true; editPen(p); }, 550);
      });
      b.addEventListener('pointerup', stopPress);
      b.addEventListener('pointerleave', stopPress);
      b.addEventListener('pointercancel', stopPress);
      b.addEventListener('contextmenu', function(ev){
        ev.preventDefault();
        if(longFired) return;
        stopPress(); longFired = true; editPen(p);
      });

      b.addEventListener('click', function(){
        if(longFired){ longFired = false; return; }
        if(has(p.id)){
          sel = sel.filter(function(it){ return it.penId !== p.id; });
        }else{
          if(sel.length >= 3){ toastCfg('markLimitReached'); return; }
          sel.push({ penId: p.id, size: 2 });
        }
        drawPens();
      });
      pbox.appendChild(b);
    });

    /* 末尾的虚线胶囊：新建一支标记（文案本身已带「+」，样式复用 .chip.ghost） */
    var add = el('button','chip ghost', U('common.action.newMarker'));
    add.addEventListener('click', function(){ editPen(null); });
    pbox.appendChild(add);
  }
  drawPens();

  body.querySelector('#ddNo').addEventListener('click', closeSheet);
  body.querySelector('#ddOk').addEventListener('click', function(){
    var note = body.querySelector('#ddNote').value.trim();
    if(sel.length) S.marks[key] = { items: sel.slice(), updatedAt: Date.now() };
    else delete S.marks[key];
    if(note) S.notes[key] = note; else delete S.notes[key];
    save(function(){ toastCfg('markerSaved'); }); closeSheet();
    if(currentPage === 'pRecords') renderRecords();
    renderToday();
  });
  if(sel.length){
    body.querySelector('#ddClear').addEventListener('click', function(){
      delete S.marks[key];
      var note = body.querySelector('#ddNote').value.trim();
      if(note) S.notes[key] = note; else delete S.notes[key];
      save(function(){ toastCfg('markerCleared'); }); closeSheet();
      if(currentPage === 'pRecords') renderRecords();
      renderToday();
    });
  }
}

/* ==================== 记录：项目（跟今日重点联动） ==================== */
var itemSel = null;

function focusItemKind(it){
  return { key:'item', unit: focusUnit(it) };
}
function focusItemCur(){
  var items = S.settings.focusItems || [];
  if(!items.length) return null;
  for(var i = 0; i < items.length; i++) if(items[i].id === itemSel) return items[i];
  itemSel = items[0].id;
  return items[0];
}
/* 把这个项目的记录统一成同一种形状，健身 / 学习 / 手账 / 手动计数共用一套展示 */
function focusItemLogs(it){
  var out = [];
  if(!it) return out;
  S.itemLogs.forEach(function(l){
    if(l.itemId !== it.id) return;
    out.push({ date: l.date, time: l.time || '', value: focusLogAmount(l, it),
      title: itemWhat(l) || U('records.item.defaultTitle'), sub: l.feel || '', ref: l, kind: 'item' });
  });
  return out.sort(function(a, b){ return (a.date + a.time) < (b.date + b.time) ? 1 : -1; });
}

function renderProject(){
  var it = focusItemCur();
  var cur = $('itemCur');
  if(cur){
    cur.innerHTML = '';
    cur.appendChild(el('span','ic-n', it ? it.text : U('records.empty.noItems')));
    cur.appendChild(el('span','ic-a',U('records.action.toggle')));
  }
  var hint = $('itemHint');
  var st = $('itemStats');
  var card = $('itemChartCard');
  var listEl = $('itemList');
  var listT = $('itemListT');
  if(!st) return;
  st.innerHTML = '';
  card.innerHTML = '';
  listEl.innerHTML = '';
  if(listT) listT.textContent = U('records.section.recent');

  if(!it){
    if(hint) hint.textContent = U('records.empty.noItemsHint');
    return;
  }
  var kind = focusItemKind(it);
  var logs = focusItemLogs(it);
  var unit = kind.unit;
  var d0 = TODAY(), w0 = addDays(TODAY(), -6), l0 = addDays(TODAY(), -13);
  var todayV = 0, weekV = 0, twoV = 0, twoN = 0;
  logs.forEach(function(r){
    if(r.date === d0) todayV += r.value;
    if(r.date >= w0) weekV += r.value;
    if(r.date >= l0){ twoV += r.value; twoN++; }
  });
  [[U('common.time.today'), todayV], [U('records.stat.last7'), weekV], [U('records.filter.recent2w'), twoV]].forEach(function(p){
    var c = el('div','gym-stat');
    c.appendChild(el('div','l', p[0]));
    var v = el('div','v', String(p[1]));
    v.appendChild(el('em', null, ' ' + unit));
    c.appendChild(v);
    st.appendChild(c);
  });

  // 近两周柱状图
  var days = [], max = 1;
  for(var i = 13; i >= 0; i--){
    var k = addDays(d0, -i), n = 0;
    logs.forEach(function(r){ if(r.date === k) n += r.value; });
    days.push({ k: k, n: n });
    if(n > max) max = n;
  }
  var chartEl = el('div','chart'), xEl = el('div','chart-x');
  days.forEach(function(d){
    var b = el('div','bar' + (d.n ? ' has' : '') + (d.k === d0 ? ' today' : ''));
    b.style.height = clamp(Math.round(d.n / max * 66) + 4, 3, 74) + 'px';
    b.title = (parse(d.k).getMonth() + 1) + '/' + parse(d.k).getDate() + ' · ' + d.n + ' ' + unit;
    chartEl.appendChild(b);
    xEl.appendChild(el('span', null, String(parse(d.k).getDate())));
  });
  card.appendChild(chartEl);
  card.appendChild(xEl);
  var cs = el('div', null, U('records.fmt.twoWeekSum', { n:twoN, t:twoV, unit:unit }));
  cs.style.cssText = 'font-size:11px;color:var(--ink3);margin-top:9px';
  card.appendChild(cs);

  // 记录列表
  if(listT) listT.textContent = U('records.section.recent') + it.text;
  var recent = logs.filter(function(r){ return r.date >= l0; });
  if(!recent.length){
    listEl.appendChild(el('div','empty',U('records.empty.recent')));
  }else{
    var cardEl = el('div','card plain');
    recent.slice(0, 24).forEach(function(r){
      var row = el('div','wk-item');
      var d = parse(r.date);
      row.appendChild(el('div','wk-d', (d.getMonth() + 1) + '/' + d.getDate()));
      var main = el('div','wk-main');
      main.appendChild(el('div','wk-t', r.title));
      var bits = [r.time, r.sub].filter(Boolean);
      if(bits.length) main.appendChild(el('div','wk-s', bits.join(' · ')));
      row.appendChild(main);
      var shown = '—';
      if(r.value){
        shown = focusIsTime(it) ? (fmtNum(r.value) + '′') : (fmtNum(r.value) + ' ' + focusUnit(it));
      }
      row.appendChild(el('div','wk-v', shown));
      row.addEventListener('click', function(){ openFocusLog(it, r.ref); });
      cardEl.appendChild(row);
    });
    listEl.appendChild(cardEl);
  }
  if(hint) hint.textContent = U('records.hint.itemEdit');
}

function openItemPicker(){
  var items = S.settings.focusItems || [];
  var html = '<div class="shd"><div class="shd-t">' + UH('records.title.itemPicker') + '</div>' +
    '<div class="shd-s">' + UH('records.hint.itemPicker') + '</div></div>';
  if(!items.length){
    html += '<div class="empty">' + UH('records.empty.noItemsPicker') + '</div>';
  }else{
    html += '<div class="card" style="margin-bottom:14px">';
    items.forEach(function(it){
      html += '<div class="row" data-id="' + it.id + '">' +
        '<div class="row-main"><div class="row-t">' + esc(it.text) + '</div>' +
        '<div class="row-s">' + (focusHasGoal(it) ? focusGoalText(it) : UH('records.item.noGoal')) + '</div></div>' +
        '<div class="row-a">' + (it.id === itemSel ? UH('records.item.viewing') : '') + '</div></div>';
    });
    html += '</div>';
  }
  html += '<div class="acts"><button class="btn g" id="ipNo">' + UH('records.action.dismiss') + '</button></div>';
  var body = openSheet(html);
  body.querySelector('#ipNo').addEventListener('click', closeSheet);
  body.querySelectorAll('.row[data-id]').forEach(function(r){
    r.addEventListener('click', function(){
      itemSel = r.dataset.id;
      recordView = 'item';
      closeSheet();
      renderRecords();
    });
  });
}

function itemAddLog(){
  var it = focusItemCur();
  if(!it) return;
  openFocusLog(it);
}

/* ==================== 记录页视图切换 ==================== */
function renderRecords(){
  var v = recordView;
  /* 饮食记录（插件）：开关只控制入口显隐，数据不动；关掉时若正停在饮食视图则回落 */
  var dietBtn = document.getElementById('dietSegBtn');
  if(dietBtn) dietBtn.style.display = pluginOn('diet') ? '' : 'none';
  if(v === 'diet' && !pluginOn('diet')) v = recordView = 'timeline';
  $('vPlan').style.display = v === 'plan' ? 'block' : 'none';
  $('vTimeline').style.display = v === 'timeline' ? 'block' : 'none';
  $('vMonth').style.display = v === 'month' ? 'block' : 'none';
  $('vItem').style.display = v === 'item' ? 'block' : 'none';
  $('vDiet').style.display = v === 'diet' ? 'block' : 'none';
  var bs = $('recSeg').querySelectorAll('button');
  for(var i=0;i<bs.length;i++) bs[i].classList.toggle('on', bs[i].dataset.v === v);
  if(v === 'plan') renderPlan();
  if(v === 'timeline') renderTimeline();
  if(v === 'month') renderMonth(true);
  if(v === 'item') renderProject();
  if(v === 'diet') renderDiet();
}
var recordView = 'timeline';

