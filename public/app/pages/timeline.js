/* timeline.js — 「今天的安排」双栏时间轴：纯逻辑层
   不碰 DOM、不碰文案（U/UH）、不碰持久化（save）；today.js 负责渲染与写库。
   所有时间一律用「当天分钟数」（0–1440），进出才转 HH:MM。
   设计参考 weekly-planner（计划/实际独立、busyIntervals 同源、顺延只对计划栏）。 */
var TL = (function(){

  /* ---------- 时间换算 ---------- */
  function toMin(s){
    var p = String(s || '').split(':');
    return (+p[0] || 0) * 60 + (+p[1] || 0);
  }
  function toHHMM(m){
    m = Math.round(m);
    var h = Math.floor(m / 60), n = m % 60;
    if(h > 24) h = 24; if(h === 24 && n > 0) n = 0;   /* 超出 24:00 截断到 24:00 */
    return (h < 10 ? '0' : '') + h + ':' + (n < 10 ? '0' : '') + n;
  }
  function clampMin(m){ return Math.max(0, Math.min(1440, m)); }
  function snap(m, step){ return Math.round(m / step) * step; }

  /* ---------- 时间输入规整（借鉴 weekly-planner reconcile：三填二自动算） ----------
     start/end 为 'HH:MM' 或空串，duration 为分钟数或 0。
     优先级：start+end 齐全 → 保两头算时长；start+duration → 算 end；end+duration → 算 start。 */
  function reconcile(start, end, duration){
    var s = start ? toMin(start) : null;
    var e = end ? toMin(end) : null;
    var d = duration > 0 ? duration : null;
    var out = { start: start || '', end: end || '', duration: 0 };
    if(s !== null && e !== null){
      if(e <= s) e = Math.min(s + 30, 1440);          /* 颠倒：至少补 30 分钟，不存不可能区间 */
      out.start = toHHMM(s); out.end = toHHMM(e);
      out.duration = e - s;
    } else if(s !== null && d){
      out.start = toHHMM(s); out.end = toHHMM(clampMin(s + d)); out.duration = Math.min(d, 1440 - s);
    } else if(e !== null && d){
      out.end = toHHMM(e); out.start = toHHMM(clampMin(e - d)); out.duration = Math.min(d, e);
    }
    return out;
  }

  /* ---------- 条目状态（借鉴 blockToShow：一条规则管渲染和占用计算） ----------
     做完（有实际起止）→ actual；计时中 → running；只有实际开始没结束 ≠ 计时中（补录中）→ actual；
     标记完成（done=true，无实际）→ planDone；其余 → plan。 */
  function stateOf(p){
    if(p.aStart) return p.status === 'in_progress' ? 'running' : 'actual';
    if(p.done) return 'planDone';
    return 'plan';
  }

  /* ---------- 占用区间（借鉴 busyIntervals：排入找空档与空档统计同源） ----------
     做完的按实际、计时中的按 实际开始→max(现在,计划结束)、没做的按计划——
     只算 date 当天的条目；模板日程由调用方折算成同结构列表后传入。 */
  function busyIntervals(plans, date, nowMin){
    var out = [];
    (plans || []).forEach(function(p){
      if(p.date !== date) return;
      var st = stateOf(p), s, e;
      if(st === 'actual'){
        if(!p.aEnd) return;                            /* 只开始没结束（非计时）不占 */
        s = toMin(p.aStart); e = toMin(p.aEnd);
      } else if(st === 'running'){
        s = toMin(p.aStart);
        e = Math.max(nowMin, p.pEnd ? toMin(p.pEnd) : nowMin);
      } else {
        if(!p.pStart || !p.pEnd) return;
        s = toMin(p.pStart); e = toMin(p.pEnd);
      }
      if(e > s) out.push([clampMin(s), clampMin(e)]);
    });
    out.sort(function(a, b){ return a[0] - b[0]; });
    return out;
  }

  /* ---------- 排入找空档（借鉴 findSlot：按时长上限找第一个装得下的空档） ----------
     busy 为 busyIntervals 结果；fromMin 起扫；返回 {start,end,overflow}：
     找得到 → 空档；找不到 → 接在最后一件后面（overflow=true），调用方提示差额。 */
  function findSlot(busy, duration, fromMin){
    var d = duration > 0 ? duration : 30;
    var cursor = clampMin(fromMin);
    for(var i = 0; i < busy.length; i++){
      var b = busy[i];
      if(b[1] <= cursor) continue;                     /* 这段已经过去了 */
      if(b[0] - cursor >= d) return { start: toHHMM(cursor), end: toHHMM(cursor + d), overflow: false };
      if(b[0] > cursor) cursor = b[1]; else if(b[1] > cursor) cursor = b[1];
    }
    /* 全天空档都不够：接在最后占用之后（可能溢出到 24:00 之外，渲染时截断并标红） */
    return { start: toHHMM(cursor), end: toHHMM(cursor + d), overflow: cursor + d > 1440 };
  }

  /* ---------- 计划顺延（借鉴 weekly-planner：顺延只对 Plan 生效） ----------
     list 为按开始时间升序的计划块 [{id,start,end}]（分钟数）；改动了 atIdx；
     把它之后的块整体平移同样 delta，消除与被拖块的重叠；返回 {id,start,end} 平移表。
     实际栏不调用本函数（已发生的事实不级联改）。 */
  function cascadeAfter(list, atIdx, delta){
    var out = [];
    var refS = list[atIdx].start + delta, refE = list[atIdx].end + delta;
    var prevE = refE;
    for(var i = 0; i < list.length; i++){
      if(i <= atIdx) continue;
      var it = list[i];
      var s = it.start + delta, e = it.end + delta;
      if(s < prevE){                                   /* 还压着前一块：整体推到前一块结束之后 */
        var shift = prevE - s;
        s += shift; e += shift;
      }
      prevE = e;
      out.push({ id: it.id, start: toHHMM(s), end: toHHMM(e) });
    }
    return out;
  }

  /* ---------- 重叠判定（渲染标红用：计划块互压才算错，实际与计划重叠不是错） ---------- */
  function overlaps(aS, aE, bS, bE){
    return aS < bE && bS < aE;
  }
  /* 给定一列计划块，标出相互重叠的 id 集合（渲染时加红框） */
  function conflictIds(list){
    var bad = {};
    for(var i = 0; i < list.length; i++){
      for(var j = i + 1; j < list.length; j++){
        if(overlaps(list[i].start, list[i].end, list[j].start, list[j].end)){
          bad[list[i].id] = bad[list[j].id] = true;
        }
      }
    }
    return bad;
  }

  /* ---------- 模板日程折算 ----------
     tplList = 当天匹配的 S.schedule 条目；dayPlans = 当天 plan 条目。
     规则：模板块只在「今天还没有同 srcId 的副本」时出现——
     用户一旦拖动/编辑模板块，就生成当日副本，之后以副本为准（幂等，刷新不复活）。 */
  function tplTaken(dayPlans, tplId){
    for(var i = 0; i < (dayPlans || []).length; i++){
      if(dayPlans[i].srcId === tplId) return true;
    }
    return false;
  }
  function activeTemplates(tplList, dayPlans){
    return (tplList || []).filter(function(t){ return !tplTaken(dayPlans, t.id); });
  }

  /* 时间块颜色：计划块/实际块各存各的（pColor/aColor），模板块存在日程条目上。
     只认三个枚举值，空串或未知值 = 主题默认色；纯函数，方便单测。 */
  function blockColor(b){
    if(!b) return '';
    var c = '';
    if(b.kind === 'tpl') c = b.tpl && b.tpl.color;
    else if(b.kind === 'actual') c = b.entry && b.entry.aColor;
    else c = b.entry && b.entry.pColor;
    return c === 'red' || c === 'yellow' || c === 'blue' ? c : '';
  }

  return {
    toMin: toMin, toHHMM: toHHMM, clampMin: clampMin, snap: snap,
    reconcile: reconcile, stateOf: stateOf,
    busyIntervals: busyIntervals, findSlot: findSlot,
    cascadeAfter: cascadeAfter, overlaps: overlaps, conflictIds: conflictIds,
    tplTaken: tplTaken, activeTemplates: activeTemplates, blockColor: blockColor
  };
})();
/* 浏览器里顶层 var 本身就是全局；显式挂 window 仅为可读性。
   非 DOM 环境（单测沙箱）跳过，var TL 已随沙箱全局可见。 */
if (typeof window !== 'undefined') window.TL = TL;
