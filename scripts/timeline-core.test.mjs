/* timeline-core.test.mjs — 「今天的安排」时间轴纯逻辑（TL 命名空间）单测
   覆盖：时间换算、三填二规整、状态判定、占用区间、排入找空档、
   计划顺延（只对计划栏）、冲突标记、模板合并幂等规则。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import vm from 'vm';

/* 把 pages/timeline.js 装进一个干净沙箱，取出 TL */
const src = readFileSync(new URL('../public/app/pages/timeline.js', import.meta.url), 'utf8');
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(src + '\n;this.TL = TL;', sandbox, { filename: 'timeline.js' });
const TL = sandbox.TL;
/* vm 沙箱里的对象来自另一个 realm，原型不同会让 deepEqual 误报；
   统一 JSON 往返一次，变回本 realm 的普通对象再比较 */
const j = (o) => JSON.parse(JSON.stringify(o));

test('时间换算：HH:MM ↔ 分钟往返一致，24:00 截断', () => {
  assert.equal(TL.toMin('09:30'), 570);
  assert.equal(TL.toHHMM(570), '09:30');
  assert.equal(TL.toHHMM(0), '00:00');
  assert.equal(TL.toHHMM(1440), '24:00');
  /* 超过 24:00 的时间（溢出块）截到 24:00，不出现 25:90 这种怪值 */
  assert.equal(TL.toHHMM(1560), '24:00');
  assert.equal(TL.clampMin(-5), 0);
  assert.equal(TL.clampMin(1500), 1440);
  assert.equal(TL.snap(103, 5), 105);
});

test('reconcile 三填二：两头齐全保两头；颠倒区间补 30 分钟而非存不可能值', () => {
  assert.deepEqual(j(TL.reconcile('09:00', '10:00', 0)), { start: '09:00', end: '10:00', duration: 60 });
  /* 只填开始 + 时长 → 算结束 */
  assert.deepEqual(j(TL.reconcile('22:00', '', 90)), { start: '22:00', end: '23:30', duration: 90 });
  /* 只填结束 + 时长 → 倒推开始 */
  assert.deepEqual(j(TL.reconcile('', '08:00', 45)), { start: '07:15', end: '08:00', duration: 45 });
  /* 颠倒：09:00–08:00 不可能，自动补 30 分钟 */
  const r = j(TL.reconcile('09:00', '08:00', 0));
  assert.equal(r.duration, 30);
  assert.equal(TL.toMin(r.end), TL.toMin(r.start) + 30);
  /* 跨 24:00 的时长：22:00 + 300 分 → 截到 24:00，时长按剩余算 */
  assert.deepEqual(j(TL.reconcile('22:00', '', 300)), { start: '22:00', end: '24:00', duration: 120 });
});

test('stateOf：做完/计时中/标记完成/纯计划四态', () => {
  assert.equal(TL.stateOf({ aStart: '09:25', aEnd: '10:40' }), 'actual');
  assert.equal(TL.stateOf({ aStart: '10:55', aEnd: '', status: 'in_progress' }), 'running');
  assert.equal(TL.stateOf({ done: true, doneAt: '2026-11-29' }), 'planDone');
  assert.equal(TL.stateOf({ pStart: '09:00', pEnd: '10:00' }), 'plan');
});

test('busyIntervals：做完按实际、计时中按 实际开始→max(now,计划结束)、没做按计划；按日期过滤', () => {
  const plans = [
    { id: '1', date: '2026-11-29', pStart: '09:00', pEnd: '10:00', aStart: '09:25', aEnd: '10:40', status: 'done' },
    { id: '2', date: '2026-11-29', pStart: '11:00', pEnd: '12:00', aStart: '10:55', aEnd: '', status: 'in_progress' },
    { id: '3', date: '2026-11-29', pStart: '14:00', pEnd: '15:00' },
    { id: '4', date: '2026-11-28', pStart: '09:00', pEnd: '20:00' },   /* 别的日子不占 */
  ];
  const busy = j(TL.busyIntervals(plans, '2026-11-29', 11 * 60 + 36));
  assert.deepEqual(busy, [[565, 640], [655, 720], [840, 900]]);
  /* 计时中跑过了计划结束点：按已经拖到的时间算（10:55 开始、now 13:00 → 占到 13:00） */
  const over = j(TL.busyIntervals([plans[1]], '2026-11-29', 13 * 60));
  assert.deepEqual(over, [[655, 780]]);
});

test('findSlot：找当天第一个装得下的空档；全满则接在最后一件后并标 overflow', () => {
  const busy = [[540, 600], [660, 700], [720, 780]];   /* 9–10、11–11:40、12–13 */
  /* 10:00 起找 45 分钟 → 10:00–10:45 正好填空档 */
  assert.deepEqual(j(TL.findSlot(busy, 45, 540)), { start: '10:00', end: '10:45', overflow: false });
  /* 从 11:30 起：11–11:40 占着 → 顺延到 11:40，但 11:40–12:00 只剩 20 分 → 接到 13:00 后 */
  assert.deepEqual(j(TL.findSlot(busy, 60, 690)), { start: '13:00', end: '14:00', overflow: false });
  /* 剩余不足：从 23:00 起排 120 分钟 → 溢出 */
  const r = j(TL.findSlot([], 120, 23 * 60));
  assert.equal(r.overflow, true);
  assert.equal(r.start, '23:00');
});

test('cascadeAfter：被拖块之后的块整体平移；压住前一块时推到前一块结束之后', () => {
  const list = [
    { id: 'a', start: 540, end: 600 },   /* 9–10（被拖块） */
    { id: 'b', start: 600, end: 660 },   /* 10–11 */
    { id: 'c', start: 660, end: 720 },   /* 11–12 */
  ];
  /* a 往后拖 25 分钟：b、c 跟着平移 25 分（相邻不重叠 → 只平移，不额外推） */
  const out = j(TL.cascadeAfter(list, 0, 25));
  assert.deepEqual(out, [
    { id: 'b', start: '10:25', end: '11:25' },
    { id: 'c', start: '11:25', end: '12:25' },
  ]);
  /* 拖 60 分（越过了 b 原来的位置）：b、c 仍只平移同量，照样相邻不重叠 */
  const out3 = j(TL.cascadeAfter(list, 0, 60));
  assert.deepEqual(out3, [
    { id: 'b', start: '11:00', end: '12:00' },
    { id: 'c', start: '12:00', end: '13:00' },
  ]);
  /* 手动拖过后不重叠的场景（b 挪到 10:30）：c 只平移 delta，不被重复推 */
  const list2 = [
    { id: 'a', start: 540, end: 600 },
    { id: 'b', start: 630, end: 690 },   /* 10:30–11:30，和拖后的 a 不撞 */
    { id: 'c', start: 700, end: 760 },
  ];
  const out2 = j(TL.cascadeAfter(list2, 0, 30));
  assert.deepEqual(out2, [
    { id: 'b', start: '11:00', end: '12:00' },   /* 10:30+30 = 11:00，与 a(9:25–10:30) 不撞 */
    { id: 'c', start: '12:10', end: '13:10' },   /* 700+30 = 730 = 12:10，未压到 b → 只平移 */
  ]);
});

test('conflictIds：互相压住的两个块都被标红', () => {
  const bad = j(TL.conflictIds([
    { id: 'a', start: 540, end: 600 },
    { id: 'b', start: 580, end: 640 },
    { id: 'c', start: 700, end: 760 },
  ]));
  assert.deepEqual(bad, { a: true, b: true });
});

test('模板合并：同 srcId 副本存在时模板今天不再出现（幂等，刷新不复活）', () => {
  const tpls = [{ id: 's1', title: '晨读', start: '07:00', end: '07:40' }];
  assert.equal(TL.activeTemplates(tpls, []).length, 1);
  const dayPlans = [{ id: 'p1', date: '2026-11-29', srcId: 's1', pStart: '07:10', pEnd: '07:50' }];
  assert.equal(TL.activeTemplates(tpls, dayPlans).length, 0);   /* 拖过 → 用副本 */
  /* 日期过滤是调用方职责（today.js 只传当天条目）；本函数只认 srcId */
  const other = [{ id: 'p2', date: '2026-11-28', srcId: 's1' }];
  assert.equal(TL.activeTemplates(tpls, other).length, 0);   /* srcId 相同 → 视为已生成副本 */
});

test('blockColor：计划/实际各取各的颜色，模板取日程条目，未知值回落默认', () => {
  const entry = { pColor: 'red', aColor: 'blue' };
  assert.equal(TL.blockColor({ kind: 'plan', entry }), 'red');
  assert.equal(TL.blockColor({ kind: 'actual', entry }), 'blue');
  assert.equal(TL.blockColor({ kind: 'tpl', tpl: { color: 'yellow' } }), 'yellow');
  assert.equal(TL.blockColor({ kind: 'plan', entry: {} }), '');
  assert.equal(TL.blockColor({ kind: 'plan', entry: { pColor: 'purple' } }), '');
  assert.equal(TL.blockColor(null), '');
});

test('独立加载契约：timeline.js 不依赖 S/U/config，纯逻辑可单装', () => {
  /* 上面整个文件已在无任何桩的空沙箱里成功求值（沙箱只有 this.TL 赋值），即为本断言 */
  assert.equal(typeof TL.findSlot, 'function');
});
