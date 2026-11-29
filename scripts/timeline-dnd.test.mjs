/* timeline-dnd.test.mjs — 待办「拖拽复制到时间轴」状态机回归测试
 * 在 vm 沙箱里加载真实 today.js + timeline.js，用假 DOM 派发 pointerdown/move/up，
 * 验证上次失败的主因（鼠标按下即拖被误判为滚动）已修复，并覆盖触摸、落点计算、
 * 复制语义（原待办不动）、无效落点和查看日期归属。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const APP = path.join(process.cwd(), 'public/app');
const T0 = '2026-11-29';

function makeHarness(state = {}, opts = {}) {
  const els = {};
  const docListeners = {};
  const timers = [];
  const raf = [];
  const toasts = [];
  let pointTarget = null;

  function makeEl(tag = 'DIV', text = '') {
    const e = {
      tagName: tag, children: [], childNodes: [], parent: null,
      dataset: {}, style: {}, attrs: {}, listeners: {},
      _classes: new Set(), _text: String(text),
      get parentNode() { return this.parent; },
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k]; },
      appendChild(c) { for (const p of Object.values(els)) p.children = p.children.filter((x) => x !== c); c.parent = this; this.children.push(c); return c; },
      insertBefore(c) { c.parent = this; this.children.unshift(c); return c; },
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
      removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); },
      dispatch(type, ev) { (this.listeners[type] || []).forEach((f) => f(ev)); },
      closest(sel) {
        let n = this;
        while (n) {
          const parts = sel.split(',').map((s) => s.trim());
          if (parts.some((p) => match(n, p))) return n;
          n = n.parent;
        }
        return null;
      },
      getBoundingClientRect() { return this.rect || { top: 0, left: 0, bottom: 400, right: 300, width: 300, height: 400 }; },
      get textContent() { return this._text; },
      set textContent(v) { this._text = String(v); },
      get innerHTML() { return this._html || ''; },
      set innerHTML(v) { this._html = String(v); this.children = []; },
      get firstChild() { return this.children[0] || null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); },
    };
    e.classList = {
      add: (...cs) => cs.forEach((c) => e._classes.add(c)),
      remove: (...cs) => cs.forEach((c) => e._classes.delete(c)),
      contains: (c) => e._classes.has(c),
      toggle: (c, on) => { if (on) e._classes.add(c); else e._classes.delete(c); },
    };
    return e;
  }
  function match(n, sel) {
    const tag = sel.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
    if (tag && n.tagName.toLowerCase() !== tag[0].toLowerCase()) return false;
    const cls = [...sel.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
    if (cls.some((c) => !n._classes.has(c))) return false;
    const attr = sel.match(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]+)["']?)?\]/);
    if (attr) {
      const key = attr[1].startsWith('data-') ? attr[1].slice(5) : attr[1];
      if (!(key in n.dataset) && !(attr[1] in n.attrs)) return false;
    }
    return true;
  }

  els.taskWrap = makeEl();
  els.schWrap = makeEl();
  const document = {
    body: makeEl('BODY'),
    getElementById: (id) => els[id] || null,
    createElement: (t) => makeEl(t),
    addEventListener: (type, fn) => { (docListeners[type] ||= []).push(fn); },
    removeEventListener: (type, fn) => { docListeners[type] = (docListeners[type] || []).filter((f) => f !== fn); },
    elementFromPoint: () => pointTarget,
  };
  const S = Object.assign({
    tasks: [{ id: 't1', title: '护肤', duration: 30, note: '' }],
    plans: [], schedule: [], settings: {}, doneSugg: {},
  }, state);
  const ctx = {
    console, JSON, Math, Date, String, Number, Array, Object, Boolean, RegExp,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: (fn) => { raf.push(fn); return raf.length; },
    S, document, window: { innerHeight: 900, scrollBy: () => {} },
    TODAY: () => T0,
    addDays: (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); },
    parse: (d) => new Date(d + 'T00:00:00Z'),
    weekdayCN: () => '周日',
    nowHHMM: () => '12:00',
    U: (k) => k, UH: (k) => k,
    el: (tag, cls, txt) => { const e = makeEl(tag, txt || ''); if (cls) String(cls).split(/\s+/).forEach((c) => e._classes.add(c)); return e; },
    $: (id) => els[id] || null,
    byId: (list, id) => (list || []).find((x) => x.id === id) || null,
    uid: (p) => p + '-1',
    save: (cb) => { if (cb) cb(); },
    toast: (m) => toasts.push(m),
    toastCfg: () => {},
    esc: (s) => String(s),
    rvMarkKeep: () => {},
    renderSchedule: () => {}, renderPlan: () => {}, renderRemind: () => {}, renderTasks: () => {},
    openSheet: () => makeEl(), closeSheet: () => {}, confirmBox: () => {},
  };
  ctx.window = Object.assign(ctx.window, ctx);
  vm.createContext(ctx);
  for (const f of ['pages/timeline.js', 'pages/today.js']) {
    vm.runInContext(fs.readFileSync(path.join(APP, f), 'utf8'), ctx, { filename: f });
  }
  /* 渲染函数与本测试无关（真渲染会用 requestAnimationFrame/DOM 查询），统一打桩；
     测自动滚动时需要真 renderSchedule，用 opts.keepRender 保留 */
  if (!opts.keepRender) {
    ctx.renderSchedule = () => {};
    ctx.renderPlan = () => {};
    ctx.renderRemind = () => {};
  }
  /* 真实页面由 renderTasks() 调 tlBindTaskDnd；这里直接调等价入口 */
  ctx.tlBindTaskDnd();
  /* 构造待办行 + 计划栏（含父链与 rect） */
  const row = makeEl(); row.dataset.tid = 't1'; row._classes.add('task');
  const title = makeEl(); title.parent = row;
  els.taskWrap.appendChild(row);
  const lane = makeEl(); lane._classes.add('tl-lane'); lane._classes.add('is-plan');
  lane.rect = { top: 100, left: 0, bottom: 1252, right: 300, width: 300, height: 1152 };
  const grid = makeEl(); grid.appendChild(lane);
  const scroller = makeEl(); scroller.appendChild(grid);
  /* 真 DOM 的 scrollTop 不会小于 0，假 DOM 要模拟这个钳制，否则测试会被假值带偏 */
  let scrollTop = 0;
  Object.defineProperty(scroller, 'scrollTop', { get: () => scrollTop, set: (v) => { scrollTop = Math.max(0, Math.min(10000, v)); } });
  els.schWrap.appendChild(scroller);
  pointTarget = lane;
  const fire = (type, ev) => (docListeners[type] || []).forEach((f) => f(ev));
  const runTimers = (ms) => { for (const t of timers.filter((x) => x.ms <= ms)) t.fn(); };
  return { ctx, S, toasts, els, row, title, lane, fire, runTimers, timers, raf, docListeners,
    setPoint: (e) => { pointTarget = e; },
    down: (type = 'mouse') => els.taskWrap.dispatch('pointerdown', { clientX: 20, clientY: 30, pointerType: type, button: 0, target: title }),
    move: (x, y) => fire('pointermove', { clientX: x, clientY: y }),
    up: (x, y) => fire('pointerup', { clientX: x, clientY: y }),
  };
}

test('桌面端：按下即拖（不等待 520ms）→ 幽灵卡出现', () => {
  const h = makeHarness();
  h.ctx.renderSchedule = () => {};
  h.down('mouse');
  h.move(40, 60);                       /* >8px：旧实现在这里 disarm，新实现激活 */
  assert.ok(h.ctx.tlDnd && h.ctx.tlDnd.ghost, '拖动应已激活');
  assert.ok(h.ctx.tlDnd.ghost._classes.has('tl-dnd-ghost'));
});

test('桌面端：拖到 09:00 附近松手 → 复制计划，原待办保留', () => {
  const h = makeHarness();
  h.down('mouse');
  h.move(40, 60);
  /* 09:00 = 540 分钟 × 0.8px = 432px，加 lane 顶部 100 */
  h.up(120, 100 + 540 * 0.8);
  assert.equal(h.S.plans.length, 1);
  assert.equal(h.S.plans[0].pStart, '09:00');
  assert.equal(h.S.plans[0].pEnd, '10:00', '拖入默认 1 小时');
  assert.equal(h.S.plans[0].srcId, 't1');
  assert.equal(h.S.plans[0].date, T0);
  assert.equal(h.S.tasks.length, 1, '原待办不能被删除');
  assert.equal(h.S.tasks[0].title, '护肤');
  assert.equal(h.ctx.tlDnd, null);
});

test('滚动后落点不偏移：rect.top 已含滚动量，不能再加 scrollTop', () => {
  const h = makeHarness();
  const sc = h.lane.parentNode.parentNode;
  sc.scrollTop = 80;                          /* 轴向下滚了 80px = 100 分钟 */
  h.lane.rect.top = 100 - 80;                 /* 真实浏览器里 rect.top 会随之上移 80px */
  h.down('mouse');
  h.move(40, 60);
  const viewY = h.lane.rect.top + 540 * 0.8;  /* 视口里 09:00 那一格 */
  h.up(120, viewY);
  assert.equal(h.S.plans.length, 1);
  assert.equal(h.S.plans[0].pStart, '09:00', '滚动后点在 09:00 仍应落 09:00，不是 10:40');
});

test('滚动后空白处点一下也落在正确时间', () => {
  const h = makeHarness({}, { keepRender: true });
  const sc = h.lane.parentNode.parentNode;
  sc.scrollTop = 80;
  h.lane.rect.top = 100 - 80;
  let opened = null;
  h.ctx.openTlSheet = (kind, p, opts) => { opened = { kind, opts }; };
  h.ctx.tlEmptyCreate(h.lane, 'plan', h.lane.rect.top + 555 * 0.8);  /* 09:15 */
  assert.ok(opened, '应打开新建弹层');
  assert.equal(opened.opts.start, '09:15', '滚动后点 09:15 不应偏移到 10:45');
});

test('触摸端：提起前移动 = 滚页面，不产生幽灵卡和数据', () => {
  const h = makeHarness();
  h.down('touch');
  h.move(40, 60);
  assert.equal(h.ctx.tlDnd, null);
  h.up(40, 60);
  assert.equal(h.S.plans.length, 0);
});

test('触摸端：长按 520ms 提起后可拖入', () => {
  const h = makeHarness();
  h.down('touch');
  h.runTimers(520);
  assert.ok(h.ctx.tlDnd && h.ctx.tlDnd.ghost, '长按后应激活');
  h.move(100, 100 + 60 * 0.8);
  h.up(100, 100 + 60 * 0.8);
  assert.equal(h.S.plans.length, 1);
  assert.equal(h.S.plans[0].pStart, '01:00');
});

test('无效落点：不产生数据，给出轻提示', () => {
  const h = makeHarness();
  h.setPoint(null);
  h.down('mouse');
  h.move(40, 60);
  h.up(200, 200);
  assert.equal(h.S.plans.length, 0);
  assert.ok(h.toasts.some((t) => t.includes('dndMiss')));
});

test('日期归属：查看未来日期时拖入，计划落在该日期而不是今天', () => {
  const h = makeHarness();
  h.ctx.tlViewDate = '2026-12-01';
  h.down('mouse');
  h.move(40, 60);
  h.up(120, 100 + 540 * 0.8);
  assert.equal(h.S.plans.length, 1);
  assert.equal(h.S.plans[0].date, '2026-12-01');
});

/* ---- 时间轴块本身拖动：鼠标拖块本体平移，上/下边缘分别改起止 ---- */
function blockHarness() {
  const h = makeHarness();
  const p = { id: 'pl-1', date: T0, title: '写作', pStart: '09:00', pEnd: '10:00', aStart: '', aEnd: '', status: '' };
  h.S.plans.push(p);
  const b = { entry: p, kind: 'plan', id: p.id, s: 540, e: 600 };
  const block = h.ctx.el('div', 'tl-block');
  return { h, p, b, block };
}
function dragHandle(h, handle, block, b, mode, dyPx, pointerType = 'mouse') {
  h.ctx.tlAttachDrag(handle, block, b, mode);
  const ev = (y) => ({ clientY: y, clientX: 30, pointerType, pointerId: 1, target: handle,
    preventDefault() {}, stopPropagation() {} });
  handle.dispatch('pointerdown', ev(100));
  handle.dispatch('pointermove', ev(100 + dyPx));
  handle.dispatch('pointerup', ev(100 + dyPx));
}

test('块本体（鼠标）：拖动后开始/结束时间一起挪，时长不变', () => {
  const { h, p, b, block } = blockHarness();
  dragHandle(h, block, block, b, 'move', 15 * 0.8);
  assert.equal(p.pStart, '09:15');
  assert.equal(p.pEnd, '10:15');
});

test('上边缘：只改开始时间，结束时间不动', () => {
  const { h, p, b, block } = blockHarness();
  const handle = h.ctx.el('div', 'tl-et');
  dragHandle(h, handle, block, b, 'resize-start', 30 * 0.8);
  assert.equal(p.pStart, '09:30');
  assert.equal(p.pEnd, '10:00');
});

test('下边缘：只改结束时间，开始时间不动', () => {
  const { h, p, b, block } = blockHarness();
  const handle = h.ctx.el('div', 'tl-e');
  dragHandle(h, handle, block, b, 'resize', -15 * 0.8);
  assert.equal(p.pStart, '09:00');
  assert.equal(p.pEnd, '09:45');
});

test('触摸：块本体不发起拖动（留给页面滚动），时间不变', () => {
  const { h, p, b, block } = blockHarness();
  h.ctx.tlAttachDrag(block, block, b, 'move');
  block.dispatch('pointerdown', { clientY: 100, clientX: 30, pointerType: 'touch', pointerId: 1, target: block });
  block.dispatch('pointermove', { clientY: 118, clientX: 30, pointerType: 'touch', pointerId: 1, target: block });
  block.dispatch('pointerup', { clientY: 118, clientX: 30, pointerType: 'touch', pointerId: 1, target: block });
  assert.equal(p.pStart, '09:00');
  assert.equal(p.pEnd, '10:00');
});

test('计划块拖动：只改计划，已有实际记录不跟着挪', () => {
  const { h, p, b, block } = blockHarness();
  p.aStart = '09:05'; p.aEnd = '09:55';
  dragHandle(h, block, block, b, 'move', 15 * 0.8);
  assert.equal(p.pStart, '09:15');
  assert.equal(p.pEnd, '10:15');
  assert.equal(p.aStart, '09:05', '实际开始不能被计划拖动带跑');
  assert.equal(p.aEnd, '09:55', '实际结束不能被计划拖动带跑');
});

test('实际块拖动：只改实际，原计划不倒着改', () => {
  const { h, p, block } = blockHarness();
  p.aStart = '09:05'; p.aEnd = '09:55';
  const ab = { entry: p, kind: 'actual', id: 'a_' + p.id, s: 545, e: 595 };
  dragHandle(h, block, block, ab, 'move', 15 * 0.8);
  assert.equal(p.aStart, '09:20');
  assert.equal(p.aEnd, '10:10');
  assert.equal(p.pStart, '09:00', '计划开始不能被实际拖动带跑');
  assert.equal(p.pEnd, '10:00', '计划结束不能被实际拖动带跑');
});

test('单击块直接打开块设置（不再依赖双击）', () => {
  const h = makeHarness({}, { keepRender: true });
  let opened = 0;
  h.ctx.openTlColorSheet = (b) => { opened += 1; assert.equal(b.id, 'pl-1'); };
  const p = { id: 'pl-1', date: T0, title: '写作', pStart: '09:00', pEnd: '10:00', status: '' };
  h.S.plans.push(p);
  const b = { entry: p, kind: 'plan', id: p.id, s: 540, e: 600 };
  const block = h.ctx.tlBuildBlock(b, { conflicts: {} });
  block.dispatch('click', { target: block });
  assert.equal(opened, 1, '单击就应打开设置');
});

test('单击块不重绘时间轴：避免重建滚动容器导致跳到顶端', () => {
  const h = makeHarness({}, { keepRender: true });
  let renders = 0;
  h.ctx.renderSchedule = () => { renders += 1; };
  const p = { id: 'pl-1', date: T0, title: '写作', pStart: '09:00', pEnd: '10:00', status: '' };
  h.S.plans.push(p);
  const b = { entry: p, kind: 'plan', id: p.id, s: 540, e: 600 };
  const block = h.ctx.el('div', 'tl-block');
  h.ctx.tlAttachDrag(block, block, b, 'move');
  const ev = (y) => ({ clientY: y, clientX: 30, pointerType: 'mouse', pointerId: 1, target: block,
    preventDefault() {}, stopPropagation() {} });
  block.dispatch('pointerdown', ev(100));
  block.dispatch('pointerup', ev(100));
  assert.equal(renders, 0, '单纯点击不应触发 renderSchedule');
  assert.equal(p.pStart, '09:00');
  assert.equal(h.ctx.tlDrag, null);
});

test('拖动保存后重绘保持原滚动位置：重建容器不弹回顶端', () => {
  const h = makeHarness({}, { keepRender: true });
  h.ctx.tlScrollToNow = () => {};
  const flush = () => { h.raf.splice(0).forEach((fn) => fn()); };
  h.ctx.renderSchedule(); flush();          /* 首次定位 */
  const old = h.ctx.tlScrollerEl;
  old.scrollTop = 320;                      /* 用户滚到 09:00 附近 */
  h.ctx.renderSchedule(); flush();          /* 拖动保存后的重绘 */
  const fresh = h.ctx.tlScrollerEl;
  assert.notEqual(fresh, old, '应重建了滚动容器');
  assert.equal(fresh.scrollTop, 320, '视口高度应原样保留，不能跳到顶端');
});

test('重绘不抢滚动位置：仅首次/换日期时自动滚到对应时间', () => {
  const h = makeHarness({}, { keepRender: true });
  let scrolls = 0;
  h.ctx.tlScrollToNow = () => { scrolls += 1; };
  const flush = () => { h.raf.splice(0).forEach((fn) => fn()); };
  h.ctx.renderSchedule(); flush();
  assert.equal(scrolls, 1, '首次打开应滚到「现在」');
  h.ctx.renderSchedule(); flush();
  assert.equal(scrolls, 1, '重绘（如拖动保存后）不应跳回现在');
  h.ctx.tlViewDate = '2026-12-01';
  h.ctx.renderSchedule();
  assert.equal(h.raf.length, 1, '切换日期后应重新排一次自动定位');
  flush();
  const sc = h.els.schWrap.children[h.els.schWrap.children.length - 1];
  assert.ok(sc.scrollTop > 0, '未来日期从早上 8 点看起');
});

test('实际块与计划的差异分钟数正确：不再把分钟数当 HH:MM 再乘 60', () => {
  const { h, p } = blockHarness();
  p.aStart = '09:10'; p.aEnd = '09:40'; p.status = 'done';
  h.ctx.U = (k, vars) => (vars && vars.n !== undefined ? k + ':' + vars.n : k);
  const b = { entry: p, kind: 'actual', id: 'a_' + p.id, s: 550, e: 580, running: false };
  const C = { nowMin: 600, conflicts: {}, planBlocks: [], tpl: [] };
  const node = h.ctx.tlBuildBlock(b, C);
  const text = node.children.map((x) => x.textContent || '').join(' ');
  assert.ok(text.includes('today.tl.lateMin:10'), '09:10 比计划 09:00 晚 10 分钟，而不是 610 分钟');
});

test('计时结束提示：分钟数按分钟显示，不再当成秒', () => {
  const { h, p } = blockHarness();
  p.aStart = '11:00'; p.aEnd = ''; p.status = 'in_progress';
  h.ctx.nowHHMM = () => '12:05';
  h.ctx.U = (k, vars) => (k === 'core.fmt.min' ? ' 分钟' : (vars && vars.dur !== undefined ? k + ':' + vars.dur : k));
  h.ctx.tlStopTimer(p);
  const msg = h.toasts[h.toasts.length - 1] || '';
  assert.ok(msg.includes('65 分钟'), '65 分钟应显示 65 分钟，不是 1分5秒：' + msg);
  assert.ok(!msg.includes('秒'), '不应出现秒单位');
});

test('计时中的计划块也保留 ■：点 ▶ 后按钮不会"消失"', () => {
  const { h, p, b } = blockHarness();
  p.aStart = '12:00'; p.aEnd = ''; p.status = 'in_progress';
  h.ctx.tlStopTimer = () => { p.status = 'done'; };
  const C = { nowMin: 720, conflicts: {}, planBlocks: [], tpl: [] };
  const node = h.ctx.tlBuildBlock(b, C);
  const stops = node.children.filter((x) => x._classes.has('is-stop'));
  assert.equal(stops.length, 1, '计划栏的计时块应有一个 ■ 结束按钮');
  stops[0].listeners.click[0]({ stopPropagation() {} });
  assert.equal(p.status, 'done', '点 ■ 应调结束计时');
});

test('回到现在：按钮移除后，今天点刻度列触发，非今天不绑定', () => {
  const h = makeHarness({}, { keepRender: true });
  let called = 0;
  h.ctx.tlScrollToNow = () => { called += 1; };
  h.ctx.renderSchedule();
  const hours = h.els.schWrap.children[h.els.schWrap.children.length - 1].children[0].children[0];
  assert.ok(hours.classList.contains('is-now'), '今天刻度列可点');
  hours.dispatch('click', {});
  assert.equal(called, 1, '点刻度列应回到现在');
  h.ctx.tlViewDate = '2026-12-01';
  h.ctx.renderSchedule();
  const future = h.els.schWrap.children[h.els.schWrap.children.length - 1].children[0].children[0];
  assert.ok(!future.classList.contains('is-now'), '非今天没有"现在"');
  future.dispatch('click', {});
  assert.equal(called, 1, '非今天点击不应回现在');
});

/* 编辑弹层的快捷时长：reconcile 优先级是"起止齐全 > 时长"，
   所以点档位必须同步改另一端，否则光填时长框保存时会被忽略。 */
function fakeField() {
  const o = { value: '', dataset: {}, listeners: {}, _classes: new Set() };
  o.classList = {
    add: (c) => o._classes.add(c),
    remove: (c) => o._classes.delete(c),
    contains: (c) => o._classes.has(c),
  };
  o.addEventListener = (t, fn) => { (o.listeners[t] ||= []).push(fn); };
  return o;
}
test('快捷时长：点 60 分钟按起点算终点并高亮当前档位', () => {
  const h = makeHarness();
  const fields = {};
  ['tlT', 'tlS', 'tlE', 'tlD', 'tlN', 'tlNo', 'tlOk', 'tlDel', 'tlColor', 'tlGo', 'tlStop']
    .forEach((id) => { fields[id] = fakeField(); });
  fields.tlS.value = '02:40';
  const btns = [15, 60].map((n) => { const b = fakeField(); b.dataset.min = String(n); return b; });
  const body = fakeField();
  body.querySelector = (sel) => fields[sel.replace('#', '')] || fakeField();
  body.querySelectorAll = (sel) => (sel === '.tl-durbtn' ? btns : []);
  h.ctx.openSheet = () => body;
  h.ctx.closeSheet = () => {};
  h.ctx.openTlSheet('plan', {
    id: 'p1', date: T0, title: 'X', pStart: '02:40', pEnd: '04:20',
    note: '', done: false, status: '',
  });
  assert.equal(fields.tlD.value, '', '初始时长框为空');
  btns[1].listeners.click[0]();                 /* 点「60」 */
  assert.equal(fields.tlD.value, '60');
  assert.equal(fields.tlE.value, '03:40', '按起点 02:40 + 60 分钟算终点');
  assert.ok(btns[1].classList.contains('is-on'), '选中档位高亮');
  assert.ok(!btns[0].classList.contains('is-on'), '其他档位取消高亮');
});
test('快捷时长：只有终点时倒推起点', () => {
  const h = makeHarness();
  const fields = {};
  ['tlT', 'tlS', 'tlE', 'tlD', 'tlN', 'tlNo', 'tlOk', 'tlDel', 'tlColor', 'tlGo', 'tlStop']
    .forEach((id) => { fields[id] = fakeField(); });
  fields.tlE.value = '04:20';
  const btns = [30].map((n) => { const b = fakeField(); b.dataset.min = String(n); return b; });
  const body = fakeField();
  body.querySelector = (sel) => fields[sel.replace('#', '')] || fakeField();
  body.querySelectorAll = (sel) => (sel === '.tl-durbtn' ? btns : []);
  h.ctx.openSheet = () => body;
  h.ctx.closeSheet = () => {};
  h.ctx.openTlSheet('plan', {
    id: 'p2', date: T0, title: 'Y', pStart: '', pEnd: '04:20',
    note: '', done: false, status: '',
  });
  btns[0].listeners.click[0]();                 /* 点「30」 */
  assert.equal(fields.tlD.value, '30');
  assert.equal(fields.tlS.value, '03:50', '按终点 04:20 - 30 分钟倒推起点');
});

test('翻页卡片：时间轴渲染进纸的正面，翻页三角和背面清单都留在原处', () => {
  const h = makeHarness({}, { keepRender: true });
  /* 真页面结构：#schWrap > .sch-flip > (#schFront 含 #tlFold | #schBack 含 #tlFoldBack、
     #tlPlanView)；两个三角都长在各自那面纸上，随纸一起翻 */
  const front = h.ctx.document.createElement('div');
  h.els.schFront = front;
  const fold = h.ctx.document.createElement('button');
  fold.classList.add('tl-persist');
  h.els.tlFold = fold;
  front.appendChild(fold);          /* 正面三角是正面的子节点 */
  const pv = h.ctx.document.createElement('div');
  pv.classList.add('tl-persist');
  h.els.tlPlanView = pv;
  h.els.schWrap.appendChild(pv);

  h.ctx.renderSchedule();

  assert.ok(front.children.some((n) => n._classes.has('tl-head')), '卡片头生成在纸的正面');
  assert.ok(front.children.some((n) => n._classes.has('tl-scroller')), '时间轴生成在纸的正面');
  assert.equal(front.children.filter((n) => n === fold).length, 1,
    '正面三角带 .tl-persist，重绘时间轴时不会被清掉');
  assert.equal(h.els.schWrap.children.filter((n) => n === pv).length, 1, '背面清单没被重绘掉');
});

test('卷起页脚：切到绿色文字版再回来，日期与滚动位置都保持', () => {
  const h = makeHarness({}, { keepRender: true });
  /* 真页面里这两个节点是 HTML 常驻节点；测试里手动补上同样带 .tl-persist 的副本 */
  const fold = h.ctx.document.createElement('button');
  fold.classList.add('tl-persist');
  h.els.tlFold = fold;
  h.els.schWrap.appendChild(fold);
  const pv = h.ctx.document.createElement('div');
  pv.classList.add('tl-persist');
  h.els.tlPlanView = pv;
  h.els.schWrap.appendChild(pv);
  let planRenders = 0;
  h.ctx.renderPlan = () => { planRenders += 1; };
  /* 假 document 没有 querySelector，滚到现在的真实现跳过；这里只关心状态保持 */
  h.ctx.tlScrollToNow = () => { h.ctx.tlScrollerEl.scrollTop = 8 * 60 * 0.8 - 40; };
  const flush = () => { h.raf.splice(0).forEach((fn) => fn()); };

  h.ctx.renderSchedule(); flush();
  h.ctx.tlViewDate = '2026-12-01';
  h.ctx.renderSchedule(); flush();
  const beforeDate = h.ctx.tlViewDate;
  const beforeScroll = h.ctx.tlScrollerEl.scrollTop;
  assert.ok(beforeScroll > 0, '换到未来日期后从早上 8 点看起');

  h.ctx.tlTogglePlanView();
  assert.ok(h.ctx.tlPlanViewOn, '第一次点进入文字版');
  assert.ok(h.els.schWrap._classes.has('is-text'), '卡片切到绿色文字态');
  assert.ok(planRenders >= 1, '进入文字版时刷新一次清单');
  assert.equal(h.els.schWrap.children.filter((n) => n === fold).length, 1, '翻页钮没被重绘掉');

  h.ctx.tlTogglePlanView();
  assert.ok(!h.ctx.tlPlanViewOn, '再点一次回到时间轴');
  assert.ok(!h.els.schWrap._classes.has('is-text'), '绿色态撤销');
  assert.equal(h.ctx.tlViewDate, beforeDate, '选中的日期没有被重置');
  assert.equal(h.ctx.tlScrollerEl.scrollTop, beforeScroll, '滚动位置保持原样');
});

test('定好的事加号：点标题旁加号展开快速添加，再点收起', () => {
  const h = makeHarness();
  const pv = h.ctx.document.createElement('div');
  h.els.tlPlanView = pv;
  const btn = h.ctx.document.createElement('button');
  btn.dataset.action = 'plan-add-open';
  h.els.planAddOpen = btn;
  let focused = 0;
  const inp = fakeField();
  inp.focus = () => { focused += 1; };
  h.els.planInput = inp;
  const target = { closest: (sel) => (sel.indexOf('data-action') >= 0 ? btn : null) };

  h.ctx.onAppClick({ target });
  assert.ok(pv._classes.has('is-adding'), '第一次点加号展开快速添加卡');
  assert.equal(btn.attrs['aria-expanded'], 'true', '无障碍状态同步为展开');
  h.runTimers(0);
  assert.equal(focused, 1, '展开后自动聚焦输入框');

  h.ctx.onAppClick({ target });
  assert.ok(!pv._classes.has('is-adding'), '再点一次收起');
  assert.equal(btn.attrs['aria-expanded'], 'false');
});
