/* scripts/ui-text-runtime.test.mjs — 静态 UI 文案引擎的运行时测试 + 检查脚本门禁测试
 *
 * 分两部分：
 *   A. 运行时：在 vm 沙箱里按 **index.html 的真实脚本顺序** 加载 config/*.js，断言真实实现。
 *      顺序不再硬编码，新增分组文件会自动进入测试（P2-4）。
 *   B. 门禁：在临时夹具目录里跑 scripts/ui-text-check.mjs，断言它**确实会失败**
 *      （跨行 HTML 注入、动态 key、加载顺序），以及不会误报正向写法。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

const APP = path.join(process.cwd(), 'public/app');
const CHECKER = path.join(process.cwd(), 'scripts/ui-text-check.mjs');

/* ---------------- 真实脚本顺序（唯一来源：index.html） ---------------- */

const HTML_SRC = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');

function readConfigOrder() {
  const srcs = [...HTML_SRC.matchAll(/<script\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .map((m) => (m[1] !== undefined ? m[1] : m[2]));
  return srcs
    .filter((s) => s.startsWith('config/'))
    .map((s) => path.basename(s))
    .filter((n) => n !== 'apply.js');
}

const CONFIG_ORDER = readConfigOrder();

/* ---------------- 最小假 DOM ---------------- */

const textNode = (v) => ({ nodeType: 3, nodeValue: v });

function makeEl({ tag = 'SPAN', text = '', attrs = {}, kids = null } = {}) {
  const el = {
    tagName: tag,
    nodeType: 1,
    children: [],
    childNodes: [],
    attrs: Object.assign({}, attrs),
    getAttribute(n) { return (n in this.attrs) ? this.attrs[n] : null; },
    hasAttribute(n) { return n in this.attrs; },
    setAttribute(n, v) { this.attrs[n] = String(v); },
    removeAttribute(n) { delete this.attrs[n]; }
  };
  Object.defineProperty(el, 'attributes', {
    get() { return Object.keys(this.attrs).map((k) => ({ name: k, value: this.attrs[k] })); }
  });
  Object.defineProperty(el, 'textContent', {
    get() { return this.childNodes.map((n) => n.nodeValue).join(''); },
    set(v) { this.childNodes = [textNode(String(v))]; this.children = []; }
  });
  if (kids) {
    el.childNodes = kids;
    el.children = kids.filter((k) => k.nodeType === 1);
  } else if (text) {
    el.textContent = text;
  }
  return el;
}

function makeDoc(els, readyState = 'loading') {
  const listeners = {};
  const doc = {
    readyState,
    addEventListener(ev, cb) { (listeners[ev] = listeners[ev] || []).push(cb); },
    querySelectorAll() { return els; },
    fire(ev) { (listeners[ev] || []).forEach((cb) => cb()); }
  };
  return doc;
}

/* ---------------- 加载器 ---------------- */

function createApp({ els = [], search = '', readyState = 'loading' } = {}) {
  const doc = makeDoc(els, readyState);
  const warns = [];
  const win = {
    document: doc,
    location: { search },
    console: { warn: (...a) => warns.push(a.join(' ')), log() {} },
    WeakSet,
    Promise,
    JSON
  };
  win.window = win;
  const ctx = vm.createContext(win);
  const load = (rel) => vm.runInContext(fs.readFileSync(path.join(APP, rel), 'utf8'), ctx, { filename: rel });
  const loadGroups = () => CONFIG_ORDER.forEach((f) => load('config/' + f));
  return { win, ctx, doc, warns, load, loadGroups };
}

/* ---------------- U() / UH() ---------------- */

test('U 缺 key：返回可见标记，不返回空串', () => {
  const app = createApp();
  app.load('config/index.js');
  assert.equal(app.win.U('no.such.key'), '［缺少文案：no.such.key］');
});

test('U 缺 key：同一个 key 只告警一次，计数仍在累加', () => {
  const app = createApp({ search: '?ui-debug=1' });
  app.load('config/index.js');
  app.win.U('no.such.key');
  app.win.U('no.such.key');
  app.win.U('no.such.key');
  assert.equal(app.warns.length, 1, '三次调用只应告警一次');
  assert.equal(app.win.OLText.missing().counts.keys['no.such.key'], 3);
});

test('U 缺 vars：占位符不外泄，逐项给可见标记', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': '逾期 {days} 天，{who} 该做' });
  assert.equal(app.win.U('t.msg'), '逾期 ［缺参数：days］ 天，［缺参数：who］ 该做');
  assert.equal(app.win.U('t.msg', { days: 3 }), '逾期 3 天，［缺参数：who］ 该做');
});

test('U vars 为 null / 空对象 / 非对象：同样按缺参处理', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': '共 {n} 条' });
  for (const vars of [null, {}, 'oops', 42]) {
    const out = app.win.U('t.msg', vars);
    assert.equal(out, '共 ［缺参数：n］ 条', 'vars=' + JSON.stringify(vars));
  }
});

test('U 参数：0 保留，false / 数组 / 对象 / 函数 走可见标记', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': '值 {v}' });
  assert.equal(app.win.U('t.msg', { v: 0 }), '值 0');
  assert.equal(app.win.U('t.msg', { v: -1 }), '值 -1');
  assert.equal(app.win.U('t.msg', { v: false }), '值 ［缺参数：v］');
  assert.equal(app.win.U('t.msg', { v: [1, 2] }), '值 ［缺参数：v］');
  assert.equal(app.win.U('t.msg', { v: { a: 1 } }), '值 ［缺参数：v］');
  assert.equal(app.win.U('t.msg', { v: () => 1 }), '值 ［缺参数：v］');
});

test('U 参数：同一占位符重复出现全部替换', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': '{n} 天，还有 {n} 天' });
  assert.equal(app.win.U('t.msg', { n: 2 }), '2 天，还有 2 天');
});

test('U 参数值含 $ 与反斜杠：按字面量输出，不触发替换语义', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': 'X{v}Y' });
  assert.equal(app.win.U('t.msg', { v: '$&\\1' }), 'X$&\\1Y');
});

test('UH：五个特殊字符全转义，配置值与参数都覆盖', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': 'A&B "<b>" {v}' });
  assert.equal(app.win.UH('t.msg', { v: `'x'` }),
    'A&amp;B &quot;&lt;b&gt;&quot; &#39;x&#39;');
});

test('UH：参数注入标签被转义，不产生可执行标记', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': 'hi {v}' });
  assert.equal(app.win.UH('t.msg', { v: '<img src=x onerror=alert(1)>' }),
    'hi &lt;img src=x onerror=alert(1)&gt;');
});

test('U 不走转义：配置值原样返回（供 textContent 使用）', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('t', { 't.msg': 'A&B<b>' });
  assert.equal(app.win.U('t.msg'), 'A&B<b>');
});

/* ---------------- 第二批（今日页）新增文案 ---------------- */

test('第二批：今日页插值文案按真实配置渲染', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('today.label.overdueDays', { n: 3 }), '逾期 3 天');
  assert.equal(U('today.label.dueDate', { m: 12, d: 5 }), '12 月 5 日到期');
  assert.equal(U('today.log.countSub', { unit: '杯' }), '一次算 1 杯，数字改大就是这次记好几个。');
  assert.equal(U('today.field.countLabel', { unit: '杯' }), '几杯');
  /* 时间轴改版后 scheduleLeft 三条已删；改用时间轴仍在用的插值 key 锁定 */
  assert.equal(U('today.tl.elapsed', { h: 0, m: 36 }), '已 0:36');
  assert.equal(U('today.tl.lateMin', { n: 25 }), '比计划晚 25 分钟');
  assert.equal(U('today.label.routineResetSuffix', { h: 4 }), '，4 点清零');
});

test('第二批：星期简称与全称各自独立，互不影响', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('common.weekday.mon'), '一');
  assert.equal(U('common.weekdayFull.mon'), '周一');
  assert.equal(U('common.weekday.sun'), '日');
  assert.equal(U('common.weekdayFull.sun'), '周日');
});

test('第二批：UH 把插值参数一起转义（自定义标题注入不生效）', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const UH = app.win.UH;
  assert.equal(UH('today.confirm.deleteTaskTitle', { name: '<b>x</b>' }), '删掉「&lt;b&gt;x&lt;/b&gt;」？');
  assert.equal(UH('today.label.planAt', { date: '2026-12-05', when: '还有 3 天' }), '定在 2026-12-05 · 还有 3 天');
});

test('第二批：同名不同义的文案不共用 key（任务延期 ≠ 计划推到明天）', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('today.menu.postpone'), '延期到明天');
  assert.equal(U('today.menu.postponePlan'), '推到明天');
});

/* ---------------- 第二批（决策页）新增文案 ---------------- */

test('第二批：决策页插值文案按真实配置渲染', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('decide.scene.note', { scene: '刚下课' }), '你选了「刚下课」。下面这些绑在这个情境上，可以在建议库里改。');
  assert.equal(U('decide.result.approx', { time: '25 分钟' }), '大约 25 分钟');
  assert.equal(U('decide.label.scenes', { list: '宿舍、教室' }), '情境：宿舍、教室');
  assert.equal(U('decide.empty.libSearch', { q: '跑' }), '没找到「跑」相关的建议。');
  assert.equal(U('decide.action.expandAll', { n: 12 }), '展开全部 12 条');
  assert.equal(U('decide.action.expandAllDish', { n: 9 }), '展开全部 9 道');
});

/* ---------------- 第二批（记录页）新增文案 ---------------- */

test('第二批：记录页插值文案按真实配置渲染', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('records.sum.done', { n: 3 }), '完成 3 件');
  assert.equal(U('records.fmt.twoWeekSum', { n: 2, t: 5, unit: '分钟' }), '近两周 2 次 · 合计 5 分钟');
  assert.equal(U('records.fmt.sheetTitle', { m: 11, d: 29, wd: '周日' }), '11 月 29 日 · 周日');
  assert.equal(U('records.action.loadMoreN', { n: 4 }), '加载更早的记录（还有 4 天）');
  assert.equal(U('records.fmt.calTitle', { y: 2026, m: 11 }), '2026 年 11 月');
});

test('第二批：记录页「健身」筛选与「训练」类目同名异义，各自独立', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('records.filter.gym'), '健身');
  assert.equal(U('records.cat.gym'), '训练');
  assert.equal(U('records.filter.all'), '全部');
  assert.equal(U('records.cat.plan'), '计划');
  assert.notEqual(U('records.filter.gym'), U('records.cat.gym'));
});

test('第二批：记录页 UH 转义星期与单位等插值变量', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const UH = app.win.UH;
  assert.equal(UH('records.fmt.sheetTitle', { m: 1, d: 2, wd: '<b>x</b>' }), '1 月 2 日 · &lt;b&gt;x&lt;/b&gt;');
  assert.equal(UH('records.fmt.twoWeekSum', { n: 1, t: 2, unit: '<i>' }), '近两周 1 次 · 合计 2 &lt;i&gt;');
});

test('第二批：决策页长句与短词各自独立，不复用同义 key', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('decide.pomo.done'), '完成');
  assert.equal(U('decide.scene.doneBtn'), '完成');
  assert.equal(U('decide.field.what'), '做什么');
  assert.equal(U('decide.tab.do'), '做什么');
  assert.equal(U('decide.hint.randomToggleScene'), '关掉就只在情境里看得到');
  assert.equal(U('decide.hint.randomToggleFood'), '关掉就只在菜单里看得到');
});

test('第二批：决策页 UH 转义自定义菜名', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const UH = app.win.UH;
  assert.equal(UH('decide.confirm.deleteFoodTitle', { name: '<img>' }), '删掉「&lt;img&gt;」？');
});

/* ---------------- 第四批（饮食页）新增文案 ---------------- */

test('第四批：饮食页时长与统计插值按真实配置渲染', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('diet.dur.min', { n: 7 }), '7分钟');
  assert.equal(U('diet.dur.hourMin', { h: 2, m: '05' }), '2小时05分');
  assert.equal(U('diet.chip.meals', { n: 3 }), '3餐');
  assert.equal(U('diet.sum.line', { a: '08:30', b: '19:00', c: '10小时30分' }),
    '第一顿 08:30 · 最后一顿 19:00 · 进食窗口 10小时30分');
});

test('第四批：餐次默认值是数据不是文案，显示与数据分离', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  /* 默认餐次数组（早餐/午餐/晚餐/加餐）是存进 mealSlots 的数据值，故意不注册成文案 key；
     弹层说明句里提到同样四个词，则是固定 UI 文案，有独立 key。 */
  assert.equal(app.win.OLText.has('早餐'), false);
  assert.equal(U('diet.slots.hint'), '早餐、午餐、晚餐、加餐都能改');
  assert.equal(U('diet.slot.unassigned'), '未分餐次');
});

test('第四批：饮食页 UH 转义间隔列表等插值变量', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const UH = app.win.UH;
  assert.equal(UH('diet.sum.gaps', { list: '2小时<i>' }), '间隔 2小时&lt;i&gt;');
  assert.equal(UH('diet.warn.invalidCount', { n: 2 }), '2 条记录时间无效，未计入时间统计');
});

/* ---------------- 第五批（设置页）新增文案 ---------------- */

test('第五批：设置页插值文案按真实配置渲染', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U('settings.daycut.value', { h: 3 }), '凌晨 3:00');
  assert.equal(U('settings.modal.rangeSub', { a: 0, b: 6 }), '0 到 6 之间');
  assert.equal(U('settings.focus.confirmSwitchBody', { what: U('settings.focus.wordOption') }), '会清掉已填的选项。');
  assert.equal(U('settings.focus.confirmDeleteBody', { name: '喝水' }), '删除「喝水」？此操作不可撤销。');
  assert.equal(U('settings.confirm.deleteSceneTitle', { name: '等项目' }), '删除「等项目」？');
});

test('第五批：身份与云备份冻结区未被误迁移', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  /* 冻结区文案没有对应的新 key——登录弹层、云备份状态标签、游客重置确认都保持原样 */
  assert.equal(app.win.OLText.has('settings.login.title'), false);
  assert.equal(app.win.OLText.has('settings.cloud.status.uploading'), false);
  assert.equal(app.win.OLText.has('settings.guest.resetConfirm'), false);
  /* 冻结区已有的 auth/space/cloud key 仍在（早前身份批次注册，未被破坏） */
  assert.equal(app.win.OLText.has('settings.auth.error.badEmail'), true);
  assert.equal(app.win.OLText.has('settings.cloud.guest.title'), true);
  /* 数据值不注册：单位「分钟」「自定义」是存进 goal.unit 并参与比较的值 */
  assert.equal(app.win.OLText.has('分钟'), false);
  assert.equal(app.win.OLText.has('自定义'), false);
});

test('第五批：common 复用正确且同名异义不混淆', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  const U = app.win.U;
  /* 复用 common 的取消/加上 */
  assert.equal(U('common.action.cancel'), '取消');
  assert.equal(U('common.action.add'), '加上');
  /* 「名字」标签在标记编辑与重点编辑共用同一 key；「名称」（情况编辑）是另一个词 */
  assert.equal(U('settings.label.name'), '名字');
  assert.equal(U('settings.scene.nameLabel'), '名称');
  /* 每模块的保存/删除各自命名，互不共用 */
  assert.equal(U('settings.action.save'), '保存');
  assert.equal(U('diet.action.save'), '保存');
});

/* ---------------- B2-f 第一小批（core.js 工具区）新增文案 ---------------- */

test("B2-f 工具区：时长与计数文案按真实配置渲染", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.fmt.min"), " 分钟");
  assert.equal(U("core.fmt.minPart"), " 分 ");
  assert.equal(U("core.fmt.sec"), " 秒");
  assert.equal(U("core.fmt.times"), " 次");
});

test("B2-f 工具区：目标行插值（数字与单位都来自数据，保持拼接语义）", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.focus.goal", { n: "3", u: "杯" }), "目标 3 杯");
  assert.equal(U("core.focus.goal", { n: "1.5", u: "小时" }), "目标 1.5 小时");
  /* 单位「小时」本身是比较值，不是 key：作为参数传入才合法 */
  assert.equal(app.win.OLText.has("小时"), false);
});

test("B2-f 工具区：头部问候五档齐全，与首页问候 key 各自独立", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.greet.morning"), "早上好");
  assert.equal(U("core.greet.noon"), "中午好");
  assert.equal(U("core.greet.afternoon"), "下午好");
  assert.equal(U("core.greet.evening"), "晚上好");
  assert.equal(U("core.greet.lateNight"), "还没睡");
  /* 首页问候 today.greeting.morning 是另一处宿主，两 key 并存互不影响 */
  assert.equal(U("today.greeting.morning"), "早上好");
});

test("B2-f 工具区：头部日期行与月历标题按真实插值渲染", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.header.date", { m: 11, d: 29, w: "周日" }), "11月29日 · 周日");
  assert.equal(U("core.picker.monthTitle", { y: 2026, m: 1 }), "2026 年 1 月");
});

test("B2-f 工具区：星期复用 common key；落库兜底值未注册", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("common.weekdayFull.sun"), "周日");
  assert.equal(U("common.weekdayFull.sat"), "周六");
  assert.equal(U("common.weekday.mon"), "一");
  assert.equal(U("common.weekday.sat"), "六");
  /* 审计 D 类：写入存档的兜底值不注册为文案 */
  assert.equal(app.win.OLText.has("未命名情况"), false);
  assert.equal(app.win.OLText.has("从旧版迁移，时长未记"), false);
  assert.equal(app.win.OLText.has("旧建议"), false);
});

test("B2-f 工具区：UH 与 U 输出一致，插值参数一并转义", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const UH = app.win.UH;
  assert.equal(UH("common.weekday.mon"), "一");
  assert.equal(
    UH("core.header.date", { m: 1, d: 2, w: "<i>x</i>" }),
    "1月2日 · &lt;i&gt;x&lt;/i&gt;"
  );
});

/* ---------------- B2-f-2（core.js 记录弹层 + 通用弹窗）新增文案 ---------------- */

test("B2-f-2：记录弹层兜底文案按真实配置渲染", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  const UH = app.win.UH;
  assert.equal(U("core.logsheet.date"), "日期");
  assert.equal(U("core.logsheet.time"), "时间");
  assert.equal(U("core.logsheet.quickLabel"), "快捷时长");
  assert.equal(U("core.logsheet.oneHour"), "1 小时");
  assert.equal(U("core.logsheet.minutesLabel"), "时长（分钟）");
  assert.equal(U("core.logsheet.tagLabel"), "标签");
  assert.equal(U("core.logsheet.note"), "备注");
  assert.equal(U("core.logsheet.notePh"), "可留空");
  /* 裸拼进 HTML 的固定词走 UH：输出与原文字一致（不含特殊字符时 UH(U(x))===x） */
  assert.equal(UH("core.logsheet.date"), "日期");
  assert.equal(UH("core.logsheet.oneHour"), "1 小时");
});

test("B2-f-2：保存/删除提升到 common，且各页面原有 key 不受影响", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("common.action.save"), "保存");
  assert.equal(U("common.action.delete"), "删除");
  /* 各页面带作用域的保存/删除 key 原样保留，未合并、未改义 */
  assert.equal(U("records.action.save"), "保存");
  assert.equal(U("settings.action.save"), "保存");
  assert.equal(U("settings.action.delete"), "删除");
  assert.equal(U("common.action.cancel"), "取消");
  assert.equal(U("common.action.confirm"), "确定");
});

test("B2-f-2：lsTxt 惰性缓存查得全部弹层兜底文案且幂等", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  /* core.js 顶层绑定 window scroll/resize（rv），桩里补最小事件面 */
  app.win.addEventListener = () => {};
  app.load("core/core.js");
  const t1 = app.win.lsTxt();
  const t2 = app.win.lsTxt();
  assert.equal(t1, t2, "二次调用应返回同一缓存对象");
  assert.equal(t1.quickLabel, "快捷时长");
  assert.equal(t1.minutesLabel, "时长（分钟）");
  assert.equal(t1.tagLabel, "标签");
  assert.equal(t1.note, "备注");
  assert.equal(t1.notePh, "可留空");
  assert.equal(t1.ok, "保存");
});

test("B2-f-2：core.js 无 config 独立加载契约不被破坏", () => {
  const app = createApp();
  app.win.addEventListener = () => {};
  assert.doesNotThrow(() => app.load("core/core.js"), "只加载 core.js（不加载 config）不得抛错");
  assert.equal(typeof app.win.openLogSheet, "function");
  assert.equal(typeof app.win.lsTxt, "function");
  assert.equal(typeof app.win.weekdayCN, "function");
});

test("B2-f-2：身份与云备份冻结区依然零迁移", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  assert.equal(app.win.OLText.has("settings.login.title"), false);
  assert.equal(app.win.OLText.has("settings.cloud.status.uploading"), false);
  assert.equal(app.win.OLText.has("settings.guest.resetConfirm"), false);
});

test("B2-f-3：导入面板统计行插值与原拼接逐字符一致", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.import.statAdd", { n: 3 }), "新增 3 条");
  assert.equal(U("core.import.statConflict", { n: 2 }), "冲突 2 条");
  assert.equal(U("core.import.statSame", { n: 0 }), "相同跳过 0 条");
  assert.equal(U("core.import.statKeepLocal", { n: 5 }), "保留本机 5 条");
  assert.equal(U("core.import.pluginUpdates", { n: 1 }), "插件开关更新 1 个");
  assert.equal(U("core.import.pluginAdds", { n: 2 }), "补上缺失插件 2 个");
});

test("B2-f-3：fileLabel 前缀与导出日期插值（文件名/日期是数据不是 key）", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.import.fromPrefix", { name: "my.cfg" }), "来自 my.cfg");
  assert.equal(U("core.import.fromPrefix", { name: U("core.import.noFileName") }), "来自 配置文件");
  assert.equal(U("core.import.exportedAt", { d: "2026-01-01" }), " · 导出于 2026-01-01");
  assert.equal(app.win.OLText.has("2026-01-01"), false);
});

test("B2-f-3：onoff 状态值与逐项行前缀（开/关是展示值不是业务枚举）", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.import.on"), "开");
  assert.equal(U("core.import.off"), "关");
  assert.equal(U("core.import.pluginUpdateItem") + "专注", "插件开关更新：专注");
  assert.equal(U("core.import.localLabel") + "开" + U("core.import.afterImport") + "关", "本机：开 → 导入后：关");
  assert.equal(U("core.import.pluginAddSub") + "开", "本机没有这个插件 → 导入后状态：开");
});

test("B2-f-3：弹层骨架复用 key 与确认按钮三态", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  /* 弹层标题复用 settings 页同名同义 key；取消复用 common；确认导入为本批新 key */
  assert.equal(U("settings.data.importConfig.title"), "导入配置文件");
  assert.equal(U("common.action.cancel"), "取消");
  assert.equal(U("core.import.confirmBtn"), "确认导入");
  assert.equal(U("core.import.okDisabled"), "没有要导入的变更");
  assert.equal(U("core.import.okDisabledKeep"), "没有要导入的变更（冲突均保留本机）");
  /* 提示条与冲突区固定词（UH 输出与 U 一致，转义边界由调用方负责） */
  assert.equal(U("core.import.noEffectHint"), "所有冲突都保留本机，且没有其他变化——确认不会改任何数据。");
  assert.equal(U("core.import.conflictSection"), "冲突（逐条选择）");
  assert.equal(U("core.import.keepLocal"), "保留本机");
  assert.equal(U("core.import.useIncoming"), "用导入版");
  assert.equal(U("core.import.conflictFoot"), "每一条冲突都必须选过才提交；默认保留本机。");
  assert.equal(U("core.import.nothingToDoHint"), "导入文件和本机配置一致，没有什么要导入的。直接关闭就行。");
});

test("B2-f-3：UH 转义导入面板动态参数；统计说明固定文案齐全", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const UH = app.win.UH;
  assert.equal(
    UH("core.import.fromPrefix", { name: "<b>x</b>" }),
    "来自 &lt;b&gt;x&lt;/b&gt;"
  );
  assert.equal(UH("core.import.localLabel"), "本机：");
  assert.equal(UH("core.import.incomingLabel"), "导入：");
  const U = app.win.U;
  assert.equal(U("core.import.statAddSub"), "导入文件里有、本机没有的定义与重点/菜单项，追加到末尾");
  assert.equal(U("core.import.statConflictSub"), "两边都有但内容不同，逐条选择：用导入版还是保留本机");
  assert.equal(U("core.import.statSameSub"), "两边完全一样，不用动");
  assert.equal(U("core.import.statKeepLocalSub"), "本机有、导入文件里没有，不会被删");
  assert.equal(U("core.import.noSettingsChange"), "设置与插件：无变更");
  assert.equal(U("core.import.noSettingsChangeSub"), "文件没提供的设置保持本机原样");
  assert.equal(U("core.import.mealSlotsReplaced"), "餐次清单按导入文件整体替换");
  assert.equal(U("core.import.settingsChanged"), "设置变更：");
  assert.equal(U("core.import.pluginAddItem"), "补上缺失插件：");
});

test("B2-f-4：恢复弹窗 six key 与插值（\\n 保留在尾段）", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.restore.title"), "确认恢复");
  assert.equal(U("core.restore.msgPrefix", { n: 42 }), "这份备份有 42");
  assert.equal(U("core.restore.msgMid"), " 条数据，导出于 ");
  assert.equal(U("core.restore.unknownDate"), "未知日期");
  assert.equal(
    U("core.restore.msgPrefix", { n: 0 }) + U("core.restore.msgMid") + U("core.restore.unknownDate") + U("core.restore.msgTail"),
    "这份备份有 0 条数据，导出于 未知日期。\n恢复会覆盖这台设备上的现有数据；当前数据会先自动存一份到本地，误操作还有退路。"
  );
  assert.equal(U("core.restore.okBtn"), "恢复");
});

test("B2-f-5：heatCats 两张概览分类经文案中心渲染（records 页与 PDF 双宿主一致）", () => {
  const app = createApp();
  app.win.addEventListener = () => {};
  app.load("config/index.js");
  app.loadGroups();
  app.load("core/core.js");
  const cats = app.win.heatCats();
  const last2 = cats.slice(-2);
  assert.deepEqual(
    last2.map((c) => c.name),
    ["完成", "记录"]
  );
  assert.deepEqual(
    last2.map((c) => c.unit),
    ["件", "条"]
  );
});

test("B2-f-5：PDF 统计六格与复用 key（fmt.times/legend/pen.unnamed/noDuration）", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.pdf.statMark") + 3 + U("core.pdf.unitDays"), "标记3 天");
  assert.equal(U("core.pdf.statDone") + 7 + U("core.fmt.times"), "勾完7 次");
  assert.equal(U("core.pdf.statTrain") + 30 + U("core.pdf.unitMinutes"), "训练30 分");
  assert.equal(U("core.pdf.statNote") + 2 + U("core.pdf.unitNotes"), "手账2 篇");
  assert.equal(U("core.pdf.statPlan") + 1 + U("core.pdf.unitPlans"), "计划1 件");
  /* 复用 key：图例少/多、笔名兜底、未记时长、统计「次」与分钟「 分钟」 */
  assert.equal(U("records.legend.less"), "少");
  assert.equal(U("records.legend.more"), "多");
  assert.equal(U("records.pen.unnamed"), "未命名");
  assert.equal(U("records.label.noDuration"), "未记时长");
  assert.equal(U("core.fmt.times"), " 次");
  assert.equal(30 + U("core.fmt.min"), "30 分钟");
});

test("B2-f-5：PDF 报告骨架与导出面板 key 齐全", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const U = app.win.U;
  assert.equal(U("core.pdf.dateMD", { m: 11, d: 29 }), "11 月 29 日");
  assert.equal(U("core.pdf.subRecDays", { n: 5 }), " · 有记录 5 天 · 导出于 ");
  assert.equal(U("core.pdf.reportTitle"), "地球online · 生活记录");
  assert.equal(U("core.pdf.sectionCalendar"), "潮汐月历");
  assert.equal(U("core.pdf.sectionHeatmap"), "热力图");
  assert.equal(U("core.pdf.sectionDays"), "每天记了什么");
  assert.equal(U("core.pdf.emptyText"), "这段时间没有记录，空白也算一种记录。");
  assert.equal(U("core.pdf.foot"), "地球online · 数据只在你这台设备上 · 全部内容本地生成");
  /* 弹层标题复用 settings 页同名同义 key；月历标题复用 B2-f-1 的 monthTitle */
  assert.equal(U("settings.data.exportPdf.title"), "导出 PDF 记录");
  assert.equal(U("core.picker.monthTitle", { y: 2026, m: 11 }), "2026 年 11 月");
  assert.equal(U("core.pdf.fromLabel"), "从");
  assert.equal(U("core.pdf.toLabel"), "到");
  assert.equal(U("core.pdf.includeLabel"), "里面放什么");
  assert.equal(U("core.pdf.optCalendar"), "潮汐月历");
  assert.equal(U("core.pdf.optDays"), "每天的时间轴记录");
  assert.equal(U("core.pdf.optStats"), "统计小结");
  assert.equal(U("common.action.cancel"), "取消");
  assert.equal(U("core.pdf.makeBtn"), "生成预览");
});

test("B2-f-4/5：D 类数据值守卫——CSV、单位比较值、落库兜底仍未注册", () => {
  const app = createApp();
  app.load("config/index.js");
  app.loadGroups();
  const has = app.win.OLText.has;
  /* CSV 表头与文件名前缀（文件兼容） */
  assert.equal(has("earthonline-表格-"), false);
  /* presets 单位比较值 */
  assert.equal(has("小时"), false);
  /* 落库兜底值 */
  assert.equal(has("未命名情况"), false);
  assert.equal(has("从旧版迁移，时长未记"), false);
  assert.equal(has("旧建议"), false);
});

/* ---------------- register ---------------- */

test('register 重复注册同一 key：先注册的生效', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('g', { 'g.k': '第一次' });
  app.win.OLText.register('g', { 'g.k': '第二次' });
  assert.equal(app.win.U('g.k'), '第一次');
  assert.equal(app.win.OLText.data.g['g.k'], '第一次', 'OLText.data 与取值语义保持一致');
});

test('register 同组两次调用：合并而不是覆盖', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('g', { 'g.a': 'A' });
  app.win.OLText.register('g', { 'g.b': 'B' });
  assert.equal(app.win.U('g.a'), 'A');
  assert.equal(app.win.U('g.b'), 'B');
});

test('register 中文 key 进 legacy，text() 与 OLT 语义不变', () => {
  const app = createApp();
  app.load('config/index.js');
  app.win.OLText.register('g', { '取消': '取消' });
  assert.equal(app.win.OLText.text('取消'), '取消');
  assert.equal(app.win.OLText.text('没有这条'), '没有这条');
});

/* ---------------- applyDom ---------------- */

test('注册完成前不替换：只加载 index.js 时 DOM 不动', () => {
  const el = makeEl({ text: '今天的安排', attrs: { 'data-i18n': 'today.section.schedule' } });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  assert.equal(el.textContent, '今天的安排', 'index.js 不应自己触发替换');
});

test('注册完成后替换：apply.js 执行即完成首轮，无需等 DOMContentLoaded', () => {
  const el = makeEl({ text: '今天的安排', attrs: { 'data-i18n': 'today.section.schedule' } });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  app.load('config/apply.js');
  assert.equal(el.textContent, '今天的安排', '值相同，内容不变');
  assert.equal(app.win.OLText.missing().keys.length, 0, '不应有误报缺失');
});

test('缺 key 的节点保留 HTML 中文兜底，且不进 WeakSet（补配置后能再处理）', () => {
  const el = makeEl({ text: '原中文', attrs: { 'data-i18n': 'later.key' } });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  app.win.OLText.applyDom(app.doc);
  assert.equal(el.textContent, '原中文', '找不到 key 时必须保留原文');

  app.win.OLText.register('late', { 'later.key': '补上的文案' });
  app.win.OLText.applyDom(app.doc);
  assert.equal(el.textContent, '补上的文案', '缺 key 的节点不能被 WeakSet 永久跳过');
});

test('data-i18n-skip-text：只换属性，不动可见文本（#toTop 箭头）', () => {
  const el = makeEl({
    tag: 'BUTTON',
    text: '↑',
    attrs: {
      'data-i18n': 'common.a11y.backToTop',
      'data-i18n-skip-text': '',
      'data-i18n-aria-label': '',
      'aria-label': '回到顶端'
    }
  });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  app.win.OLText.applyDom(app.doc);
  assert.equal(el.textContent, '↑', '箭头不能被文案替换');
  assert.equal(el.attrs['aria-label'], '回到顶端');
  assert.equal(el.attrs['skip-text'], undefined, 'skip-text 不能被当成属性目标');
});

test('data-i18n-aria-label 不写值（裸属性）时确实替换 aria-label', () => {
  /* 与 index.html 的 #toTop 同形：裸属性 + skip-text + 原值与配置值不同。
     这条用例证明「属性值留空」不是靠 HTML 原值恰好相等蒙过去的。 */
  const el = makeEl({
    tag: 'BUTTON',
    text: '↑',
    attrs: {
      'data-i18n': 'common.a11y.backToTop',
      'data-i18n-skip-text': '',
      'data-i18n-aria-label': '',
      'aria-label': '旧标签·必须被替换'
    }
  });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  const configured = app.win.OLText.messages['common.a11y.backToTop'];
  assert.notEqual(el.attrs['aria-label'], configured, '前置条件：原值必须与配置值不同');

  app.win.OLText.applyDom(app.doc);

  assert.equal(el.textContent, '↑', '裸属性下箭头同样不能被替换');
  assert.equal(el.attrs['aria-label'], configured, '裸 data-i18n-aria-label 必须写入配置值');
  assert.equal(el.attrs['aria-label'].startsWith('［缺少文案'), false);
});


test('属性替换确实发生：HTML 原值与配置值不同，最终等于配置值', () => {
  const el = makeEl({
    tag: 'INPUT',
    attrs: {
      'data-i18n': 'decide.placeholder.librarySearch',
      'data-i18n-attr': 'placeholder',
      placeholder: '旧占位符·必须被替换'
    }
  });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  const configured = app.win.OLText.messages['decide.placeholder.librarySearch'];
  assert.notEqual(el.attrs.placeholder, configured, '前置条件：原值必须与配置值不同');

  app.win.OLText.applyDom(app.doc);

  assert.equal(el.attrs.placeholder, configured, '属性必须被替换成配置值');
  assert.equal(el.textContent, '', 'INPUT 不写文本');
});

test('嵌套子标签：只替换首段文本，子元素与结构保留', () => {
  const strong = makeEl({ tag: 'STRONG', text: '保留的强调文字' });
  const el = makeEl({
    tag: 'BUTTON',
    attrs: { 'data-i18n': 'today.section.schedule' },
    kids: [textNode('原始文本'), strong]
  });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  const configured = app.win.OLText.messages['today.section.schedule'];
  assert.notEqual(configured, '原始文本');

  app.win.OLText.applyDom(app.doc);

  assert.equal(el.childNodes[0].nodeValue, configured, '首个文本节点被替换');
  assert.equal(el.children.length, 1, '子元素仍在');
  assert.equal(el.children[0].tagName, 'STRONG');
  assert.equal(strong.textContent, '保留的强调文字', '子元素内部文字不变');
});

test('多属性替换：data-i18n-attr="title,aria-label" 两个属性都写入', () => {
  const el = makeEl({
    tag: 'BUTTON',
    attrs: {
      'data-i18n': 'common.a11y.backToTop',
      'data-i18n-attr': 'title,aria-label',
      title: '旧标题',
      'aria-label': '旧无障碍标签'
    }
  });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  const configured = app.win.OLText.messages['common.a11y.backToTop'];
  assert.notEqual(el.attrs.title, configured);
  assert.notEqual(el.attrs['aria-label'], configured);

  app.win.OLText.applyDom(app.doc);

  assert.equal(el.attrs.title, configured);
  assert.equal(el.attrs['aria-label'], configured);
});

test('幂等：JS 改过文案后，再次 applyDom 不覆盖', () => {
  const el = makeEl({ text: '今天的安排', attrs: { 'data-i18n': 'today.section.schedule' } });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  app.win.OLText.applyDom(app.doc);

  el.textContent = 'JS 写入的动态值';
  app.win.OLText.applyDom(app.doc);
  app.doc.fire('DOMContentLoaded');
  assert.equal(el.textContent, 'JS 写入的动态值');
});

test('apply.js 的 DOMContentLoaded 补跑是幂等的', () => {
  const el = makeEl({ text: '今天的安排', attrs: { 'data-i18n': 'today.section.schedule' } });
  const app = createApp({ els: [el] });
  app.load('config/index.js');
  app.loadGroups();
  app.load('config/apply.js');
  el.textContent = '动态值';
  app.doc.fire('DOMContentLoaded');
  assert.equal(el.textContent, '动态值');
});

/* UI 精简后旧中文 key 由 150 降至 145：主题色/首页提醒及其说明共 4 条、
   休息日开关 1 条随功能删除；OLT 兼容接口本身与中文兜底机制保持不变。 */
test('旧接口 OLT 仍能命中现有中文 key', () => {
  const app = createApp();
  app.load('config/index.js');
  app.loadGroups();
  assert.equal(app.win.OLText.text('取消'), '取消');
  assert.equal(app.win.OLText.text('今天的安排'), '今天的安排');
  assert.equal(Object.keys(app.win.OLText.flat).length, 145, '旧中文 key 去重后 145 条（UI 精简删除主题色/首页提醒 4 条 + 休息日 1 条）');
});

/* ============================================================================
 * 加载顺序：必须来自真实 HTML，而不是第二份硬编码清单
 * ========================================================================== */

test('配置顺序来自 index.html，且覆盖磁盘上所有会注册的模块', () => {
  const configDir = path.join(APP, 'config');
  const onDisk = fs.readdirSync(configDir)
    .filter((n) => n.endsWith('.js'))
    .filter((n) => n !== 'index.js' && n !== 'apply.js' && n !== 'toast-text.js')
    .filter((n) => /(^|[^\w$.])register\s*\(/.test(fs.readFileSync(path.join(configDir, n), 'utf8')));

  for (const name of onDisk) {
    assert.ok(CONFIG_ORDER.includes(name), 'index.html 未加载会注册文案的 config/' + name);
  }
  assert.ok(CONFIG_ORDER.indexOf('index.js') === 0, 'index.js 必须是第一个配置脚本');
});

/* ============================================================================
 * 门禁夹具：在临时目录里跑检查脚本，验证「该失败的会失败、不该报的不报」
 * ========================================================================== */

const BASE_FIXTURE = {
  'public/app/index.html': [
    '<!doctype html><html><body>',
    '<span data-i18n="one.a">甲</span>',
    '<script src="config/index.js"></script>',
    '<script src="config/one.js"></script>',
    '<script src="config/apply.js"></script>',
    '<script src="core/core.js"></script>',
    '<script src="startup/boot.js"></script>',
    '<script src="app.js"></script>',
    '</body></html>'
  ].join('\n'),
  'public/app/config/index.js':
    '(function(g){var m=Object.create(null);' +
    'g.OLText={messages:m,register:function(c,o){Object.keys(o).forEach(function(k){if(!(k in m))m[k]=o[k];});}};' +
    '})(window);',
  'public/app/config/one.js': 'window.OLText.register(\'one\', { \'one.a\': \'甲\', \'one.b\': \'乙\' });',
  'public/app/config/apply.js': '/* 夹具：空 apply，用于满足顺序断言 */',
  'public/app/core/core.js': '',
  'public/app/startup/boot.js': '',
  'public/app/app.js': ''
};

function runChecker(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-text-fixture-'));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const p = path.join(dir, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, content);
    }
    const r = spawnSync(process.execPath, [CHECKER, '--root', dir], { encoding: 'utf8' });
    return { code: r.status, out: String(r.stdout || '') + String(r.stderr || '') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const withApp = (appJs, extra = {}) => Object.assign({}, BASE_FIXTURE, { 'public/app/app.js': appJs }, extra);

test('夹具基线：干净代码应通过（0 错误）', () => {
  const r = runChecker(withApp('el.textContent = U(\'one.a\');'));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /错误 0/);
});

test('门禁：跨行 HTML 拼接 + 变量写入 innerHTML 必须失败', () => {
  const r = runChecker(withApp([
    'var html = \'\';',
    'html += \'<div>\' +',
    '  U(\'one.a\') +',
    '  \'</div>\';',
    'el.innerHTML = html;'
  ].join('\n')));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /裸 U\(\)/);
});

test('门禁：同一表达式里 UH 不能豁免裸 U', () => {
  const r = runChecker(withApp('el.innerHTML = UH(\'one.a\') + U(\'one.b\');'));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /裸 U\(\) 进入 innerHTML/);
});

test('门禁：insertAdjacentHTML 的跨行参数必须被检查', () => {
  const r = runChecker(withApp([
    'el.insertAdjacentHTML(\'beforeend\',',
    '  \'<div>\' + U(\'one.a\') + \'</div>\');'
  ].join('\n')));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /裸 U\(\) 进入 insertAdjacentHTML/);
});

test('门禁：outerHTML 赋值同样受限', () => {
  const r = runChecker(withApp('el.outerHTML = \'<b>\' + U(\'one.a\') + \'</b>\';'));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /裸 U\(\) 进入 outerHTML/);
});

test('正向：只用 UH 写 innerHTML 不报错', () => {
  const r = runChecker(withApp('el.innerHTML = UH(\'one.a\');'));
  assert.equal(r.code, 0, r.out);
});

test('正向：U() 结果经变量交给 textContent 不报错', () => {
  const r = runChecker(withApp([
    'var label = U(\'one.a\');',
    'el.textContent = label;'
  ].join('\n')));
  assert.equal(r.code, 0, r.out);
});

test('门禁：动态 key（拼接）必须失败，且不能误报为无效 key', () => {
  const r = runChecker(withApp('var n = 1; U(\'one.\' + n);'));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /动态 key/);
  assert.doesNotMatch(r.out, /无效引用：one\./, '不得把拼接片段当成普通 key');
});

test('门禁：动态 key（变量）必须失败', () => {
  const r = runChecker(withApp('var k = \'one.a\'; U(k);'));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /动态 key/);
});

test('门禁：动态 key（模板插值）必须失败', () => {
  const r = runChecker(withApp('var n = 1; U(`one.${n}`);'));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /动态 key/);
});

test('正向：双引号与无插值模板的静态 key 都能识别', () => {
  const r = runChecker(withApp('el.textContent = U("one.a") + U(`one.b`);'));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /引用点 3 处/, 'HTML 1 处 + JS 2 处');
});

test('解析：配置用双引号定义也能被识别（不再是漏检）', () => {
  const r = runChecker(withApp('el.textContent = U("one.a") + U("one.b");', {
    'public/app/config/one.js': 'window.OLText.register("one", { "one.a": "甲", "one.b": "乙" });'
  }));
  assert.equal(r.code, 0, r.out);
  assert.doesNotMatch(r.out, /未使用/);
});

test('门禁：boot.js 早于 apply.js 必须失败', () => {
  const html = BASE_FIXTURE['public/app/index.html']
    .replace('<script src="config/apply.js"></script>\n<script src="core/core.js"></script>\n<script src="startup/boot.js"></script>',
      '<script src="startup/boot.js"></script>\n<script src="config/apply.js"></script>\n<script src="core/core.js"></script>');
  const r = runChecker(withApp('', { 'public/app/index.html': html }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /startup\/boot\.js 早于 config\/apply\.js/);
});

test('门禁：配置脚本排在 apply.js 之后必须失败', () => {
  const html = BASE_FIXTURE['public/app/index.html']
    .replace('<script src="config/one.js"></script>', '')
    .replace('<script src="core/core.js"></script>',
      '<script src="core/core.js"></script>\n<script src="config/one.js"></script>');
  const r = runChecker(withApp('', { 'public/app/index.html': html }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /config\/one\.js 排在 config\/apply\.js 之后/);
});

test('门禁：新增注册文件但未在 HTML 加载必须失败', () => {
  const r = runChecker(withApp('', {
    'public/app/config/two.js': 'window.OLText.register(\'two\', { \'two.a\': \'丙\' });'
  }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /配置模块未在 index\.html 中加载：config\/two\.js/);
});

test('门禁：属性目标值写错（后缀与值不一致）必须失败', () => {
  const html = BASE_FIXTURE['public/app/index.html']
    .replace('<span data-i18n="one.a">甲</span>',
      '<span data-i18n="one.a" data-i18n-aria-label="title" aria-label="甲">甲</span>');
  const r = runChecker(withApp('', { 'public/app/index.html': html }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /属性目标值应留空或与后缀一致/);
});
