# UI 文案中心 · 书写与迁移规范

> 适用：`public/app/**` 下的静态界面文案（`config/` 注册表、`data-i18n`、`U()` / `UH()`）
> 不适用：Toast 配置中心（`config/toast-text.js`，独立体系）、业务数据里的用户输入、日志与调试输出
> 配套门禁：`node scripts/ui-text-check.mjs`（已前置到 `npm test`）

---

## 0. 一句话规则

**界面上的固定文字必须能在一个地方改；key 必须是静态字面量；拼进 HTML 的文案必须转义。**

---

## 1. 生效链路（顺序不能乱）

```
config/index.js        定义注册表（OLText / U / UH），**自己不碰 DOM**
config/<分组>.js ×13   同步 register() 文案
config/apply.js        注册完成后立刻替换一次 DOM（唯一首替换点）
config/toast-text.js   Toast 配置中心（不参与本体系）
…业务脚本…
core.js / boot.js      业务渲染与启动
```

门禁会断言：所有「会 `register()` 的 `config/*.js`」都排在 `apply.js` 之前，
且 `apply.js` 早于 `core.js` 与 `boot.js`。**新增分组文件必须同时改 `index.html`**，
否则检查直接报错（"配置模块未在 index.html 中加载"）。

---

## 2. key 命名

```
模块.业务对象.用途      today.section.tasks / common.a11y.backToTop / settings.space.badge.guest
```

- 小写字母开头，至少两段，段内允许 camelCase。
- 与文件路径无关、与中文原文无关：**改文案不改 key**。
- 分组名与 key 前缀保持一致（`config/decision.js` 的分组名是 `decide`，前缀也是 `decide.`）。
- 旧的中文原文 key（`'取消': '取消'`）仍在 `legacy` 表里保留，供 `OLT()` 使用；新代码一律用英文 key。

---

## 3. JS 调用：`U()` 与 `UH()`

| 函数 | 用途 | 转义 |
|---|---|---|
| `U(key, vars?)` | 纯文本：`textContent`、`toast` 文本、`title` 属性 | 否（原样返回） |
| `UH(key, vars?)` | 拼进 HTML 字符串：`innerHTML`、`insertAdjacentHTML` | 是（整句 + 插值一起转义） |

```js
el.textContent = U('today.section.tasks');
el.innerHTML = '<b>' + UH('today.task.due.overdue', { days: 3 }) + '</b>';
```

### 3.1 key 必须是静态字面量（硬规则）

允许：

```js
U('common.save');
U("common.save");
U(`common.save`);
```

禁止（检查脚本按**错误**处理，`npm test` 直接失败）：

```js
U('common.' + name);      // 拼接
U(prefix + '.save');      // 拼接
U(`common.${name}`);      // 模板插值
U(key);                   // 变量
U(keyMap[action]);        // 映射表下标
```

需要「按条件选文案」时，拆成显式分支：

```js
// ✅ 正确
const label = action === 'save' ? U('common.save') : U('common.cancel');

// ❌ 错误：keyMap 的值仍是动态 key
const keyMap = { save: 'common.save' };
U(keyMap[action] || 'common.unknownAction');
```

> 为什么禁止：动态 key 无法被静态检查覆盖（无效 key、未使用、插值缺失全部失效），
> 出错时只能在界面上看到 `［缺少文案：…］`。第二批要新增数百个调用点，必须靠静态门禁兜住。

### 3.2 插值

```js
// 配置：'today.task.due.overdue': '逾期 {days} 天'
U('today.task.due.overdue', { days: 3 });   // → 逾期 3 天
```

- 只接受 `string` 与有限 `number`；`false` / 数组 / 对象 / 函数 / `undefined` → 显示 `［缺参数：days］`。
- `0` 与负数合法。
- 调用处必须是**对象字面量**（`{ days }` 可以），传变量时检查脚本会告警「插值无法静态判断」。
- 配置里的 `{name}` 在 HTML 静态兜底里不允许出现（`data-i18n` 不做插值）。

---

## 4. DOM 静态文案

```html
<span data-i18n="today.section.tasks">今日待办</span>
```

- HTML 里的中文是**兜底**：JS 没加载、key 写错、配置缺失时显示的都是这段原文，不会白屏或闪 key。
- 兜底文案必须与配置值**逐字一致**（检查脚本逐元素比对，含属性）。
- 元素里有子标签时，只替换第一段纯文本，子元素结构保留：

```html
<button data-i18n="common.example">原始文本<strong>保留</strong></button>
```

- 纯图标元素（例如 `#toTop` 的 `↑`）加 `data-i18n-skip-text`：只换属性，不动可见文本。

---

## 5. 属性文案（placeholder / aria-label / title）

两种写法，**属性名只取后缀，属性值没有语义**：

```html
<!-- A. 单个属性：后缀就是目标属性名；值留空 -->
<input data-i18n="decide.placeholder.librarySearch" data-i18n-attr="placeholder"
       placeholder="找一下，比如 下课">

<button data-i18n="common.a11y.backToTop" data-i18n-aria-label aria-label="回到顶端">↑</button>

<!-- B. 多个属性：逗号分隔 -->
<button data-i18n="common.example" data-i18n-attr="title,aria-label"
        title="原标题" aria-label="原标签">原始文本</button>
```

规则：

1. `data-i18n-<X>` 的目标是属性 `X`，属性值被忽略。
2. 因此 `data-i18n-aria-label="aria-label"` 虽然能用，但那个值是**冗余**的；写别的名字（如 `="title"`）
   会被检查脚本判为错误，因为它会误导读者。
3. 同时改多个属性用 `data-i18n-attr="a,b"`，不要写多个 `data-i18n-*` 后缀。
4. 属性的 HTML 原值必须等于配置值（兜底一致性检查）。

---

## 6. 什么该登记，什么不登记

### 6.1 必须登记

- 用户需要读懂才能操作的文字：按钮、菜单、标题、说明、空状态、错误提示、表单占位符。
- 有信息含义的英文（例如 `Backup now`、`Guest`）：它和其他界面文案同属固定文案，**不能因为它是英文就放过**。
- 无可见文字但承载语义的属性：`aria-label`、`title`、`alt`、`placeholder`。

### 6.2 不登记（明确排除）

- **装饰性品牌/版式文字**：`DECIDE` / `RECORDS` / `SETTINGS` / `EARTH ONLINE`
  这类只用于版面节奏的英文小标（`index.html` 中 `.hd-date`、页脚品牌行）。
- 纯视觉符号：`↑`、`·`、`—`、`＋`。
- 由业务数据拼出来的文本（用户名、条数、日期、自定义标签名）。
- 调试与日志文案、Toast 配置中心里的条目。

### 6.3 判断依据（不看语言，看用途）

依次问三个问题，任一为「是」就必须登记：

1. 用户是否需要**理解这段话**才能完成操作或判断状态？
2. 它是否是**应用的固定文案**（不是用户数据、不是计算结果）？
3. 翻译/改写它是否会改变产品语义？

三条都为「否」，才是装饰元素。**「是英文」不构成排除理由**；
反过来，装饰性英文也不必为了统一而强行迁移（第 6.2 条的四个词就是刻意保留的）。

---

## 7. 提交前检查

```bash
npm test          # 内含 node scripts/ui-text-check.mjs + 运行时测试
```

检查脚本的 10 类检查：

| # | 检查 | 级别 |
|---|---|---|
| 1 | key 命名格式 | 错误 |
| 2 | 重复 key（跨分组文件） | 错误 |
| 3 | 无效引用（`U()` / `data-i18n` 找不到定义） | 错误 |
| 4 | 未使用文案 | 告警（`--strict` 时失败） |
| 5 | 插值参数缺失 | 错误 |
| 6 | HTML 仍用中文当 key | 告警 |
| 7 | HTML 兜底文本/属性与配置不一致 | 错误 |
| 8 | 加载顺序（分组 → `apply.js` → `core.js`/`boot.js`） | 错误 |
| 9 | 裸 `U()` 进入 `innerHTML` / `outerHTML` / `insertAdjacentHTML`（**跨行**分析整条语句，含「拼进变量再写入」一跳） | 错误 |
| 10 | 动态 key（拼接 / 变量 / 模板插值） | 错误 |

另有「无法静态判断的 HTML 写入」告警：表达式里调用了检查脚本不认识的函数
（如 `goalCardHtml(...)`），会列出文件与行号，需要人工确认它内部没有拼裸 `U()`。

---

## 8. 分批迁移流程

1. **先 HTML，后 JS**：`data-i18n` 有中文兜底，出错也看得见；`U()` 出错会显示可见标记。
2. 每批只动一个模块，改完立刻 `npm test`。
3. 同一批里：加 key → 改调用点 → 改 HTML 兜底 → 跑检查，四步不要跨批混做。
4. 一批的验收：`npm test` 全绿（0 错误）、`ui-text-check` 的「未使用」为 0、
   HTML 兜底与配置值逐字一致。
5. 回滚：这一批的 key 定义与调用点一起撤，不要只撤一半（会留下未使用 key 或无效引用）。

---

## 9. 常见报错对照

| 报错 | 真实原因 | 修法 |
|---|---|---|
| `裸 U() 进入 innerHTML` | 拼 HTML 时用了 `U()` | 改 `UH()`，或改成 `textContent` |
| `裸 U() 拼进 HTML 字符串` | `'<div>' + U('x')` 跨行拼接 | 同上（检查按整条语句分析，跨行也会被抓住） |
| `动态 key（规范禁止…）` | `U('a.' + b)` / `U(k)` / `` U(`a.${b}`) `` | 拆成静态分支 |
| `无效引用：xxx` | key 拼错，或配置没注册 | 对照 `config/*.js` |
| `兜底不一致` | HTML 原文与配置值不同 | 以配置为准改 HTML，或反之 |
| `属性兜底不一致` | 属性原值 ≠ 配置值 | 同上 |
| `配置模块未在 index.html 中加载` | 新加了 `config/xxx.js` 却没加 `<script>` | 补 script 标签，位置在 `apply.js` 之前 |
| `排在 config/apply.js 之后` | 分组脚本位置错了 | 移到 `apply.js` 之前 |
| `无法静态判断的 HTML 写入` | 表达式调用了未知函数 | 人工确认该函数只拼 `UH()` 或已转义内容 |

---

## 10. 后续待办登记：UI 文案中心第二批迁移（BLOCKED）

> 本节只登记任务，**当前不执行任何迁移**。状态由产品所有者确认后生效。

| 字段 | 值 |
|---|---|
| 任务名称 | UI 文案中心第二批迁移 |
| 状态 | 待办 / **BLOCKED**（等待前置业务改造完成） |
| 优先级 | **P3** —— 低于默认游客模式、身份架构修复、设置页重构、云端备份核心闭环 |
| 所属系统 | 现有 `public/app/config/` + `OLText`，沿用第一批；不另建系统、不重构 Toast |

### 10.1 前置依赖（满足或明确排除冲突后才可启动）

1. 默认游客模式落地。
2. `guest` / `user` 两态身份架构的核心 P0 修复。
3. 设置页与云端备份入口调整。
4. 登录、用户空间、游客迁移及云端备份相关代码的主要结构稳定。

空间/云端区域的 19 条未注册 OLT **不得提前迁移**；其中预计被两态改造重写或删除的 11 条，
必须等业务代码稳定后再处理。不得在身份代码尚未稳定时把旧状态名称、旧空间概念固化进文案中心。
与身份系统无关的批次，将来可在确认无冲突后单独安排。

### 10.2 完成条件

- 第二批固定 UI 文案完成迁移，所有 key 正确注册。
- 不存在未解释的固定文案遗漏。
- `npm test`（含 `ui-text-check`）静态检查与运行时测试全部通过。
- Toast 系统保持独立；业务行为与用户数据不受影响。
- 迁移文档与实际代码一致。

### 10.3 基线引用（本轮不重新统计）

- OLT 唯一基线：**94 调用 / 92 静态 / 85 key / 19 条未注册**。
- 19 条未注册 OLT：精确、临时、不登记 legacy 的例外机制，随身份改造完成后删除例外。
- B2-8：静态分支方案，不新增通用映射 API、不改文案引擎。
- B2-9：**14 片段 / 8 key**（问候语与屏幕时长单位；PDF 报告正文排除）。
- 九批合计：**228 片段 / 195 key**；全量对账 **2046** 条。
- 基线来源：本项目的《UI 文案中心第二批最终基线确认》会话记录（**尚未落盘为仓库文档**）；
  本节所在的 `docs/ui-text-migration.md` 是迁移规则的正式依据。

**差异提示（不覆盖旧数字）**：默认游客模式实施后，`public/app/boot.js` 新增了 7 条启动阻断文案
（`身份与数据库绑定失败`、`身份指向的数据库不存在`、`数据库完整性检查失败`、`启动探测模块缺失`、
`旧数据探测结果不确定`、`默认游客身份写入失败`、`旧数据探测失败`）。这些属于 B2-5 的固定 UI 文案，
但本轮**不重新统计**，因此上面的 228/195 仍是「登记时引用的历史基线」。正式启动 B2-5 前必须按
当时代码复核并更新基线；若其他前置改造也改动了文案，同样先更新基线再实施。

### 10.4 正式启动时的约束

沿用 §1–§8 规则；按已确认批次顺序逐批推进，禁止一次性大范围替换；每批跑静态检查与运行时测试；
例外机制保持精确、可追踪，不得用大量豁免掩盖遗漏；不得迁移 Toast、Tooltip、临时弹窗、即时反馈、
用户数据、动态统计与 PDF 正文；不得改变业务行为或数据结构；每批交付修改清单、测试结果、未解决问题与 Git 状态。

---

## 11. 第二批实施记录（B2-a：今日页）2026-11-29

> §10 的历史基线数字（94/92/85/19、228 片段、195 key、2046 条）**保持原样不修改**。
> 本节记录本轮重新扫描得到的**当前实际基线**，以及本批实际完成范围。

### 11.1 前置条件判定（按当前源码复核，不照搬历史结论）

| 前置条件 | 结论 | 证据 |
|---|---|---|
| 默认游客模式落地 | 已满足 | `public/app/guest.js`（239 行）+ `boot.js` 游客探针（969/973/988/991 行阻断分支）+ auth 生命周期测试 |
| guest / user 两态身份架构 | 代码结构已稳定 | `identity` 模块与 `cloud-backup.js` 的 `syncIdentity()` 已定稿；`settings.js` 双态渲染 |
| 设置页与云端备份入口 | 结构已稳定，**文案仍会变** | `settings.js:271` 云端备份区按身份分流；`docs/space-auth/AUTH4_ACCEPTANCE_PLAN.md` 仍为「设计稿，不执行」 |
| 登录 / 空间 / 备份代码稳定 | **未完全满足** | `npm run auth:preflight` 仍为 **3 BLOCKED**（D1 占位符 / Route 未配置 / EMAIL_DRIVER=none），exit 1；v2 pointer 协议未接 |
| `boot.js` 启动阻断文案是否仍在变 | 已稳定 | 15 处 `bootBlocked()` 分支自 Auth.3 后无新增 |
| 未解决的 UI 文案改造 | 无 | 工作区干净，无进行中的文案改造 |

**判定**：身份与云端备份的**文案**仍然 BLOCKED（§10.1 的 19 条未注册 OLT 继续冻结）；
**与身份无关的模块**（今日 / 决策 / 记录 / 饮食 / 设置的非空间部分）不依赖上述部署项，
按 §10.1「与身份系统无关的批次，可单独安排」进入实施。本轮只做**今日页一个模块**（§8「每批只动一个模块」）。

### 11.2 当前实际基线（重新扫描，非历史数字）

| 指标 | 迁移前 | 迁移后 |
|---|---:|---:|
| 新 key 定义（`ui-text-check`） | 194 | 296 |
| 引用点 | 223 | 358 |
| HTML 带 key 元素 | 75 | 75 |
| 今日页未迁移中文字符串 | 141 | 7 |
| 全仓未迁移中文字符串（7 个 UI 文件） | 864 | 730 |
| 测试用例 | 236 | 240 |
| `ui-text-check` 错误 / 告警 | 0 / 1 | 0 / 1 |

> 说明：历史登记「228 片段 / 195 key」是**片段口径**（一段含多处中文的 HTML 记 1 条），
> 与本次「字符串字面量口径」不同，故数字不可直接相减。两种口径都保留，不做归一化改写。

### 11.3 本批实际范围与结果

改动文件：

- `public/app/today.js`：86 处替换为 `U()` / `UH()`；`WEEK_CN` 数组改为 `weekShort()` 静态分支函数。
- `public/app/config/today.js`：新增 95 个 `today.*` key（分 8 组注释：清单 / 菜单 / 确认 / 任务表单 / 记录表单 / 计划 / 到期分组 / 日程）。
- `public/app/config/common.js`：新增 7 个 `common.weekdayFull.*`（周一…周日），复用已有 `common.weekday.*` 作简称。
- `scripts/ui-text-runtime.test.mjs`：新增 4 条用例（插值、星期双轨、UH 转义、同名异义 key）。

B2-5 / B2-8 / B2-9 处理：

- **B2-5**：`boot.js` 启动阻断文案**本批未动**（属身份/数据库域，随身份改造冻结）。
- **B2-8**：`weekLabel()` / `weekShort()` 采用**静态分支**，未新增映射 API，未改文案引擎。
- **B2-9**：星期枚举 14 片段 → 简称复用 7 个已有 key，全称新增 7 个 key；`WEEK_CN` 数据数组删除，`weekLabel` 拼接改为 `weekShort(n)`。

### 11.4 本批排除项（逐条结论）

| 位置 | 原文 | 排除理由 |
|---|---|---|
| `today.js:28` | 今天不再提醒 | `title` 悬浮提示（§4.2 排除 Tooltip） |
| `today.js:137` | 这一组全勾上 | 同上 |
| `today.js:240` / `1057` | 更多 | 同上 |
| `today.js:769` | 撤销 | Toast 按钮文案，走 `toastCfg` |
| `today.js:786` | 小时 | `focusUnit()` 返回值的**业务比较值**，迁移会改变判断逻辑 |
| `today.js:803` | 分钟 | `OLToastText.text('分钟')`，Toast 体系 |

### 11.5 剩余清单（未迁移，按模块登记）

| 模块 | 剩余中文字符串 | 阻塞/理由 |
|---|---:|---|
| `decide.js` | 142 | 待下一批（场景、菜单、建议库表单） |
| `core.js` | 242 | 待下一批（跨模块通用，含导出/合并冲突 UI） |
| `records.js` | 108 | 待下一批 |
| `settings.js` | 85 | 其中空间/云端备份区随身份改造冻结，其余待下一批 |
| `diet.js` | 73 | 待下一批 |
| `boot.js` | 73 | 启动阻断文案随身份改造冻结（B2-5） |

### 11.6 测试结果（真实命令）

| 命令 | 结果 |
|---|---|
| `npm test` | **240 / 240 pass**（原 236 + 新增 4） |
| `node scripts/ui-text-check.mjs` | 0 错误 / 1 告警（历史遗留的「无法静态判断的 HTML 写入」12 处） |
| `node scripts/ui-text-check.mjs --strict` | 通过（无未使用 key） |
| `npm run build` | 69 页构建成功 |
| `git diff --check` | 无空白错误 |

### 11.7 未解决 / 风险

1. `settings.js` 备份区注释（211 行）仍写着「当前版本尚未接入账号系统」，与实际登录入口不符——属身份域，本批未改。
2. `core.js` / `boot.js` 的 242 / 73 处中文里混有日志、错误码、合并冲突面板，需逐条分类，不能批量替换。
3. 本轮未提交、未推送（按 §11 要求）。

---

## 12. 第二批实施记录（B2-b：决策页）2026-11-29

> §11 与更早的历史记录**保持原样不改写**。§11.5 的「`decide.js` 142」是当时的剩余量，
> 本节记录该模块完成后的最新状态；两节并存，不代表矛盾。

### 12.1 起点状态

| 项 | 值 |
|---|---|
| HEAD | `2f5d0fb`（本地提交，领先 `origin/main` 1 个提交） |
| B2-a（今日页）改动 | 5 个文件，**未提交**，本批完整保留 |
| 新 key 定义 | 296 |
| 引用点 | 360 |
| 决策页未迁移中文字符串 | 142 |

### 12.2 范围与判定

只处理 `public/app/decide.js`。身份 / 空间 / 云端备份相关文案继续冻结（`settings.js` 备份区不在本批）。

逐条判断后：**88 条属于固定 UI 文案（迁移）**，54 条排除。排除分类：

| 类别 | 数量 | 例子 | 理由 |
|---|---:|---|---|
| 过滤值 / 业务比较值 | 14 | `'全部'`、`'待办'`、`'必须处理'`、`'今天想完成'` | 存进 `decState.filter` / `sg.cat`，改了就破坏筛选与归类 |
| 分类名（数据键） | 20 | `'身体'`、`'学习'`、`'清淡'`、`'其它'`、`'家常'` | 用户可编辑的分类值，`CAT_TONE` 以它为键取色 |
| Tooltip（`title`） | 4 | `'关掉'`/`'打开'`、`'全屏专注'`、`'退出全屏'`（title 部分） | §4.2 排除 |
| 临时反馈 | 3 | `'已加入'`、`'已记过'`、`'已记下'` | 1.4 秒后自动还原的瞬时状态 |
| 调试日志 | 1 | `'[番茄钟] 启动 …'` | `console.log` |
| 其它 | 12 | 分类兜底的 `'其它'`、默认 `cat:'生活'` | 数据默认值 |

### 12.3 实施方式

- **静态分支**（B2-8）：`foodSlotDesc()`、`timeLabel()` 由「对象映射 + 变量索引」改为 **if 链静态 key**，
  避免动态 key（检查项 10 会直接失败）；返回 `UH()` 后拼 HTML。
- **预设时长**：`POMO_PRESETS` 从 `{s,n}` 对象数组改为**纯秒数数组** + `pomoPresetChips()` 静态展开五个按钮，
  文案在按钮处用 `UH('decide.pomo.minN')` 取；不再把已翻译字符串塞进数据数组。
- **U / UH 分工**：纯文本节点（`el(..., text)`、`textContent`、`confirmBox` 参数）用 `U()`；
  拼进 `openSheet` / `innerHTML` 的一律 `UH()`（整句含插值一起转义）。
- **复用**：`'现在开始'`→`decide.action.startNow`、`'加入待办'`→`decide.action.addToTodo`、
  `'就吃这个'`→`decide.eat.chooseThis`、`'取消'`→`common.action.cancel`，与既有调用点共用。
- **同名异义拆开**：`'完成'`（番茄钟按钮）与 `'完成'`（情景管理）→ `decide.pomo.done` / `decide.scene.doneBtn`；
  `'做什么'`（表单字段）与 `'做什么'`（Tab）→ `decide.field.what` / `decide.tab.do`；
  `'参与随机抽取'` 的副标题分建议库 / 菜单两条。

### 12.4 对账

| 指标 | 迁移前 | 迁移后 |
|---|---:|---:|
| 决策页未迁移中文字符串 | 142 | **54**（全部为排除项） |
| 新 key 定义 | 296 | **370**（+74） |
| 引用点 | 360 | **453**（+93） |
| 未注册 key / 重复 key | 0 / 0 | 0 / 0 |
| `ui-text-check` 告警 | 12 处 | **10 处**（决策页两处未知函数拼接已消除） |
| 测试用例 | 240 | **243** |

> 迁移 88 条 vs 替换 57 行：一个 HTML 片段行内常含 2–3 段中文，按「片段」计 57，按「文案条」计 88。

### 12.5 剩余（全局）

| 模块 | 剩余 | 状态 |
|---|---:|---|
| `core.js` | 242 | 待下一批（含日志、错误码、合并冲突面板，需逐条分类） |
| `records.js` | 108 | 待下一批 |
| `settings.js` | 85 | 空间/备份区冻结，其余待下一批 |
| `diet.js` | 73 | 待下一批 |
| `boot.js` | 73 | B2-5，随身份改造冻结 |
| `today.js` | 7 | 全部为排除项 |
| `decide.js` | 54 | 全部为排除项 |

### 12.6 测试（真实命令）

| 命令 | 结果 |
|---|---|
| `npm test` | **243 / 243 pass**（+3：插值、同义独立、UH 转义） |
| `node scripts/ui-text-check.mjs` | 0 错误 / 1 告警（10 处无法静态判断的 HTML 写入） |
| `node scripts/ui-text-check.mjs --strict` | 通过 |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

### 12.7 未解决

1. `settings.js` 备份区注释过期（§11.7 已记录，未动）。
2. `core.js` 的 242 条必须逐条人工分类，不能脚本批量替换。
3. 本批未提交、未推送。

## 13. 第二批实施记录（B2-c：记录页）2026-11-29

只处理 `public/app/records.js`。基线与保护、范围判定沿用 §11/§12 标准，此处只记本批差异。

### 13.1 基线（以当前代码重扫为准）

| 项 | 值 |
|---|---|
| HEAD | `2f5d0fb`（分支 `main`，领先 `origin/main` 1 个提交） |
| 已有未提交修改 | 7 个文件（§11 今日页 5 + §12 决策页新增部分） |
| `records.js` 未迁移中文串 | **108**（与 §10 历史登记一致，但为当前代码重扫结果） |
| key 总数 / 引用点 | 370 / 453 |

### 13.2 实施范围

| 文件 | 改动 |
|---|---|
| `public/app/records.js` | 63 处精确替换；拼 innerHTML 的 17 处按检查器要求用 `UH()`，其余 `textContent`/`el()` 场景用 `U()` |
| `public/app/config/records.js` | 新增第三注册块：**57 个 `records.*` key**（复用已有 4 个：`records.label.thatDay` / `records.label.note` / `records.section.recent` / `records.filter.recent2w`，另复用 `common.action.close`、`common.time.today`） |
| `scripts/ui-text-runtime.test.mjs` | 新增 3 条用例（插值渲染 / 健身-训练同名异义 / UH 转义） |
| 本文档 | 新增 §13 |

### 13.3 判定：103 条迁移，5 条排除

| 排除项 | 行号 | 理由 |
|---|---|---|
| `var tlMonth = '全部'` | 58 | 筛选业务比较值（与 `o.v` / `k.slice(0,7)` 比较） |
| `{ v:'全部', ... }` 的 v | 96 | 同上，option 的业务值；显示名 t 已迁移 |
| `tlMonth === '全部'` | 109 | 同上 |
| 热力图格子 `title` 的「月」「日 · 」 | 355 | Tooltip（title 属性），按 §4.2 排除 |

数据层确认：日志流 `kind` 字段（任务/计划/训练/学习/定了/重点/灵光）只由 `dayRecord()` 每次渲染时重建、不落库、无比较逻辑 → 属展示文案，迁移。月历筛选 `MFILS` 的第一列（all/task/study/gym/item/note/mark）为业务值保留，第二列显示名迁移。

### 13.4 特殊处理

1. **月统计的 `split(' ')` 逻辑**：`renderMonth` 里 `pair[1].split(' ')[0/1]` 依赖「数字 单位」格式 → 插值 key 值必须保持 `{n} 天` 形态（数字与单位间一个空格），已验证拆分结果不变。
2. **同名异义拆分**：`records.filter.gym`（健身，筛选豆）vs `records.cat.gym`（训练，类目名）；`records.empty.noItemsHint`（项目视图空态长句）vs `records.empty.noItemsPicker`（选择器空态短句）；`records.action.close`（复用 common 的「关闭」）vs `records.action.dismiss`（「关掉」，选择器底部按钮）。测试锁住。
3. **`U()` → `UH()`**：`ui-text-check` 报出 9 处「裸 U() 拼进 HTML」错误后，把全部拼 innerHTML 的调用点改为 `UH()`（含 sheet 标题/提示、字段标签、placeholder 属性值、按钮文字、`esc(p.name || UH(...))` 兜底），检查转 0 错误。这是检查器按设计拦截，不是规则放宽。
4. **未迁移的 Tooltip**：柱状图 `bar.title`（L589）无中文片段，热力图 `title`（L355）按排除处理，均未动。

### 13.5 对账

| 指标 | 迁移前 | 迁移后 |
|---|---:|---:|
| `records.js` 未迁移中文串 | 108 | **5**（全部为 §13.3 排除项） |
| key 总数 | 370 | **427**（+57） |
| 引用点 | 453 | **535**（+82） |
| 未注册 / 重复 key | 0 / 0 | **0 / 0** |
| 新增 error | — | **0**（中途 9 处 U/UH 错误已当场修复） |
| 新增 warning | — | **0**（历史遗留 9 处不变，较 §12 的 10 处少 1：决策页两处合并口径） |

### 13.6 测试

| 命令 | 结果 |
|---|---|
| `npm test` | **246 / 246 pass**（+3：记录页插值、健身-训练同名异义、UH 转义） |
| `node scripts/ui-text-check.mjs` | 0 错误 / 1 告警（9 处无法静态判断的 HTML 写入，历史遗留） |
| `node scripts/ui-text-check.mjs --strict` | 通过（无未使用 key） |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

### 13.7 全局剩余与未解决

`core.js` 242（最难：日志/错误码/合并面板混杂）· `settings.js` 85（备份区冻结）· `diet.js` 73 · `boot.js` 73（冻结）· `today.js` 7（排除）· `decide.js` 54（排除）· `records.js` 5（排除）。

1. `settings.js` 备份区注释过期问题继续保留（身份域冻结）。
2. 本批未提交、未推送（工作区现为 9 个文件：§11 的 5 + §12 新增 4 中的 3 个代码文件 + 文档 + 本批 records 两个文件，均未提交）。

> **路径变更备注（2026-11-29 目录重构）**：§11–§13 记录时的文件路径为当时真实位置。
> 目录重构后：`public/app/{today,decide,records,diet,settings}.js` → `public/app/pages/`；
> `core.js`、`guest.js`、`config-io.js`、`cloud-backup.js`、`auth.js` → `public/app/core/`；
> `presets/identity/startup/db/backup-v2-core/legacy/migrate.js` → `public/app/data/`；
> `write.js`、`commit-queue.js` → `public/app/persistence/`；`boot.js` → `public/app/startup/`；
> 各 `.css` → `public/app/styles/`。上文历史章节中的旧路径保留原样，作为当时状态的记录。

## 14. 第二批实施记录（B2-d：饮食页）2026-11-29

只处理 `public/app/pages/diet.js`（目录重构后的新路径）。基线、范围判定、U/UH 区分沿用 §11–§13 标准。

### 14.1 基线（以当前代码 + 对照实验重扫为准）

| 项 | 值 |
|---|---|
| HEAD | `2f5d0fb`（分支 `main`，领先 `origin/main` 1 个提交） |
| 已有未提交修改 | 前三批迁移 + 目录重构共 54 个文件，原样保留 |
| `pages/diet.js` 未迁移中文串 | **73**（当前代码重扫） |
| key 总数 / 引用点 | **428 / 554**（对照实验实测：临时副本恢复 HEAD 版 diet 两个文件后复跑检查器；§13.5 记录的 427/535 系记录偏差，与 §13 备注的引用点口径问题同源） |

### 14.2 实施范围

| 文件 | 改动 |
|---|---|
| `public/app/pages/diet.js` | 44 条替换规则、47 处替换；拼 innerHTML / 属性一律 `UH()`，`placeholder` 属性赋值等纯文本场景用 `U()` |
| `public/app/config/diet.js` | 新增第三注册块：**50 个 `diet.*` key**（复用 `common.action.cancel`「取消」、`common.action.add`「加上」） |
| `scripts/ui-text-runtime.test.mjs` | 新增 3 条用例（时长/统计插值、餐次数据值不注册、UH 转义） |
| 本文档 | 新增 §14 |

### 14.3 判定：68 条迁移，5 条排除

| 排除项 | 行号 | 理由 |
|---|---|---|
| `['早餐', '午餐', '晚餐', '加餐']` 默认餐次数组 | 19 | `dietSlots()` 的数据兜底：存进 `S.settings.mealSlots`，写进 `rec.slot`，参与 `dietForm.slot === s` 比较 |
| `pick()` 兜底 `'加餐'` | 65 | 同上，返回值作为 slot 数据值存储 |

关键区分：弹层说明句「早餐、午餐、晚餐、加餐都能改」虽含同样四个词，但它是纯展示文案 → 独立 key `diet.slots.hint`；测试锁住「四个词不是 key、说明句是 key」。`confirmBox` 标题/正文沿用 §12 先例迁移（`diet.confirm.*`，与 `decide.confirm.*` 同型）。`dietDur` 的「分钟/小时/分」已核实全部 6 个调用点均为展示拼接，无解析/比较逻辑 → 迁移为插值 key，值保持原「数字+单位无空格」形态。

### 14.4 特殊处理

1. **`esc()` 与 `UH()` 不叠加**：记录行兜底 `esc(m.slot || '未分餐次')` 改为 `(m.slot ? esc(m.slot) : UH(...))`——用户数据走 `esc`，文案走已转义的 `UH`，避免双重转义。
2. **同名文案合并有据**：「餐次」4 处（区块链接/两处表单标签/弹层标题）语义完全相同 → 共用 `diet.label.slots`；「编辑/删除」在记录行与餐次弹层间共用。符合 §6.1「语义相同才复用」。
3. **插值不破坏显示形态**：`{n}分钟`、`{h}小时{m}分`、`{n}餐` 均保持无空格原样；`diet.sum.line` 三个变量（时间/时间/时长）为纯文本，UH 转义无副作用。

### 14.5 对账

| 指标 | 迁移前（实测） | 迁移后（实测） |
|---|---:|---:|
| `pages/diet.js` 未迁移中文串 | 73 | **5**（全为 §14.3 排除项） |
| key 总数 | 428 | **478**（+50） |
| 引用点 | 554 | **622**（+68） |
| 未注册 / 重复 key | 0 / 0 | **0 / 0** |
| 新增 error / warning | — | **0 / 0**（历史遗留 1 项告警不变） |

### 14.6 测试

| 命令 | 结果 |
|---|---|
| `npm test` | **249 / 249 pass**（+3：插值渲染、数据值排除、UH 转义） |
| `node scripts/ui-text-check.mjs` | 0 错误 / 1 告警（历史遗留） |
| `node scripts/ui-text-check.mjs --strict` | 通过 |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

### 14.7 全局剩余与未解决

`core.js` 242（最难）· `settings.js` 85（备份区冻结）· `boot.js` 73（冻结）· `decide.js` 54（排除）· `today.js` 7（排除）· `records.js` 5（排除）· `diet.js` 5（排除）。

下一批建议 `settings.js`（85，除冻结的备份/身份区外约 60 条可迁）。本批未提交、未推送。

## 15. 第二批实施记录（B2-e：设置页）2026-11-29

只处理 `public/app/pages/settings.js`。**身份与云备份冻结区未迁移任何一条**（§核心边界）。

### 15.1 基线

| 项 | 值 |
|---|---|
| HEAD | `2f5d0fb`；工作区 55 个文件为前四批 + 目录重构成果，原样保留 |
| `pages/settings.js` 未迁移中文串 | **85**（当前代码重扫，与历史登记一致） |
| key 总数 / 引用点 | 478 / 622（第四批后实测值） |

### 15.2 实施范围

| 文件 | 改动 |
|---|---|
| `public/app/pages/settings.js` | 37 条替换规则、37 处替换；openSheet HTML 一律 `UH()`，confirmBox/openModal/el() 文本参数用 `U()` |
| `public/app/config/settings.js` | 新增第五注册块：**53 个 `settings.*` key**（复用 `common.action.cancel`「取消」×3、`common.action.add`「加上」×1） |
| `scripts/ui-text-runtime.test.mjs` | 新增 3 条用例（插值渲染、冻结区未被误迁移、common 复用与同名区分） |
| 本文档 | 新增 §15 |

### 15.3 判定：55 条字面量迁移，30 条保留（19 冻结 + 11 排除）

**冻结区 19 条（逐条列出，全部未动）**：

| 区域 | 行号 | 条数 |
|---|---|---:|
| `openLoginSheet` 登录弹层（登录/开启云端备份、邮箱、验证码、发送验证码、登录、取消等） | 131–142 | 8 |
| `renderGuestSet` 重置游客数据确认框 | 248–249 | 2 |
| `renderCloudSet` 云备份状态标签（正在上传/待备份/已同步备份/云端已有备份（本机未确认）/未备份/未启用） | 306–307 | 6 |
| 同上（最近成功时间两条兜底、失败追加句） | 325、334 | 3 |

**排除 11 条（非冻结但不符合迁移标准）**：

| 排除项 | 行号 | 条数 | 理由 |
|---|---|---:|---|
| `sw.title` 的「关掉/打开」 | 17 | 2 | Tooltip（title 属性），沿用决策页先例 |
| `: '分钟'` 兜底 | 446、534、562、606、608 | 5 | 数据值：写进 `goal.unit`/`it.unit`，参与 `FOCUS_UNITS.indexOf` 比较 |
| `'自定义'` 哨兵 | 463、534、544 | 3 | 数据值：option value 与 `unitSel.value === '自定义'` 比较 |
| toastCfg 第三参「撤销」 | 621 | 1 | Toast 撤销按钮文字，属 Toast 配置中心范畴 |

迁移的 55 条字面量（部分字面量含标签+placeholder 两段文案，对应 53 个新 key + 4 处 common 复用）覆盖：凌晨起点（2）、清空全部数据确认（2）、askNumber 弹层骨架（3，已核实仅此一处调用）、标记编辑（11）、重点编辑（28）、决策情况编辑（17）。

### 15.4 特殊处理

1. **`askNumber` 骨架迁移的前提**：grep 确认全仓仅设置页一处调用，`{a} 到 {b} 之间` 与「保存」按钮是该弹层的固定文案，不属动态数据。
2. **`'名字'` 合并、`'名称'` 独立**：标记编辑与重点编辑的字段标签均为「名字」（语义全同）→ 共用 `settings.label.name`；情况编辑用「名称」→ 独立 key。测试锁住。
3. **`confirmBox` 主语插值**：`删除「{name}」？` 的 `{name}` 是用户数据（`it.text`/`sc.name`），走 `U()`（confirmBox 为 textContent 场景），与决策页 `decide.confirm.deleteFoodTitle` 同型。
4. **冻结区已有的 `settings.auth.*` / `settings.space.*` / `settings.cloud.*` key 原样保留**（早前身份批次注册），测试断言其仍然存在。

### 15.5 对账

| 指标 | 迁移前（实测） | 迁移后（实测） |
|---|---:|---:|
| `pages/settings.js` 未迁移中文串 | 85 | **30**（19 冻结 + 11 排除，逐条见 §15.3） |
| key 总数 | 478 | **531**（+53） |
| 引用点 | 622 | **684**（+62） |
| 未注册 / 重复 key | 0 / 0 | **0 / 0** |
| 新增 error / warning | — | **0 / 0**（历史遗留 1 项告警不变） |

### 15.6 测试

| 命令 | 结果 |
|---|---|
| `npm test` | **252 / 252 pass**（+3） |
| `node scripts/ui-text-check.mjs` | 0 错误 / 1 告警（历史遗留） |
| `node scripts/ui-text-check.mjs --strict` | 通过 |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

### 15.7 全局剩余与未解决

`core.js` 242（最后一块非冻结大模块）· `boot.js` 73（冻结）。设置页冻结区 19 条与数据值 11 条在可预见的将来保持原样（前者待身份域解冻后随身份批次处理）。

本批未提交、未推送。

## 16. 第二批实施记录（B2-f-1：core.js 工具区）2026-11-29

### 16.1 范围与依据

依据 `docs/core-b2f-audit.md`（第一阶段审计报告）的 A 类「工具区」30 处候选执行：
C-001~004、C-007~008（时长/目标/计数）、C-009~015（weekdayCN 全称星期 ×7）、
C-035~042（头部问候 ×6 + 日期行 ×2）、C-043~049（月历表头简称 ×7）、C-050~051（月历标题 ×2）。
审计中的其余批次（记录弹层 / 导入面板 / 恢复弹窗 / PDF）与全部 D、F 类排除项本批一律未动。

### 16.2 新增 key（config/core.js，新分组，12 个）

| key | 值 | 覆盖审计 ID |
|---|---|---|
| `core.fmt.min` | ` 分钟` | C-001（C-008 复用） |
| `core.fmt.minPart` | ` 分 ` | C-002 |
| `core.fmt.sec` | ` 秒` | C-003 |
| `core.focus.goal` | `目标 {n} {u}` | C-004（合并前缀+单位为插值模板） |
| `core.fmt.times` | ` 次` | C-007 |
| `core.greet.morning` / `noon` / `afternoon` / `evening` / `lateNight` | 早上好 等 5 条 | C-035~040 |
| `core.header.date` | `{m}月{d}日 · {w}` | C-041 + C-042（合并为日期行模板） |
| `core.picker.monthTitle` | `{y} 年 {m} 月` | C-050 + C-051（合并为标题模板） |

`index.html` 在 `config/writer.js` 之后新增 `<script src="config/core.js">`（apply.js 之前）。

### 16.3 复用 key（14 个 key，覆盖 16 处引用）

- `common.weekdayFull.sun…sat`（7 处，C-009~015）
- `common.weekday.sun…sat`（7 处，C-043~049）

### 16.4 关键实现决策

1. **三个「两 token 合并成一个插值 key」**：`core.focus.goal`、`core.header.date`、
   `core.picker.monthTitle` 把「固定文案 + 动态数字/星期」合成单条模板，
   输出与原拼接逐字符一致，插值语义（`{n}` 占位、string/number 校验）由 OLText.fmt 保证。
   替代审计报告里「前缀 key」的建议，key 数更少、转义边界更清晰。
2. **星期查询为惰性静态值数组**：`weekdayCN` / `olWeekdayShort` 首次调用时把 7 个
   字面量 key 各查一次并缓存。三个原因：(a) 检查器规范禁止动态 key（`U(变量)`）；
   (b) core.js 必须保持「无 config 也可加载」契约（guest-space 契约测试只加载本文件，
   顶层求值 U() 会 ReferenceError，曾实际触发）；(c) values 数组拼进 HTML 时值来自
   配置中心固定词，无需二次转义。
3. **`dpMonthTitle` / `olWeekdayShort` 放在 `OLDatePicker` IIFE 外**：检查器把整个
   IIFE 赋值语句视为一个语句段，段内「HTML 字面量 + 裸 U()」同现即判错；
   textContent 赋值（`paint()` 内）改为调用 IIFE 外的辅助函数。
4. **未注册即未动的数据值**（审计 D 类）：`小时`（`===` 比较值）、`未命名情况`、
   `从旧版迁移，时长未记`、`旧建议`、`旧规则`、`其它`（落库兜底）、CSV 全区——
   测试断言 `OLText.has()` 均为 false。

### 16.5 对账

| 指标 | 迁移前（实测） | 迁移后（实测） |
|---|---:|---:|
| core.js 工具区未迁移中文串 | 30 | **0** |
| core.js 剩余中文串总数 | 242 | **212**（记录弹层 15 + 导入面板 44 + 恢复弹窗 6 + PDF 78 + D 类 54 + F 类 21 − 与上述合计核对无误） |
| key 总数 | 531 | **543**（+12） |
| 引用点 | 684 | **712**（+28） |
| 未注册 / 重复 key | 0 / 0 | **0 / 0** |
| 新增 error / warning | — | **0 / 0**（历史遗留 1 项告警不变） |

（core.js 剩余明细：记录弹层与通用弹窗 C-052~066 共 15、导入面板 C-075~118 共 44、
恢复弹窗 C-165~170 共 6、PDF C-171~242 共 72、D 类 54、F 类 21；合计 212。）

### 16.6 测试

| 命令 | 结果 |
|---|---|
| `npm test` | **258 / 258 pass**（+6，新增 ui-text-runtime B2-f 用例 6 个：时长计数、目标插值、问候五档、日期/月历标题插值、星期复用与数据值未注册、UH 转义） |
| `node scripts/ui-text-check.mjs` | 0 错误 / 1 告警（历史遗留） |
| `node scripts/ui-text-check.mjs --strict` | 通过 |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

### 16.7 全局剩余

`core.js` 212（记录弹层 15 · 导入面板 44 · 恢复弹窗 6 · PDF 72 · D 类 54 · F 类 21）· `boot.js` 73（冻结）。
本批未提交、未推送。

## 17. 第二批实施记录（B2-f-2：core.js 记录弹层 + 通用弹窗）2026-11-29

### 17.1 范围与依据

依据 `docs/core-b2f-audit.md` 的 C-052~066 共 15 处候选（openLogSheet 弹层 13 处、
openModal / confirmBox 通用弹窗各 1 处）。基线注意：本批开始前 HEAD 已由用户推进至
`f8ae88d readme说明`（含纯重命名提交 `11f2d77 架构整理`，0 增删行）；五批迁移与
B2-f-1 的改动仍在工作区未提交，全部保护。

### 17.2 处理方式与偏离说明

1. **输出路径决定 U/UH**（不像审计建议那样按函数判断）：
   - 裸拼进 HTML 的固定词（日期、时间、1 小时、时长 chip、删除、取消）→ 内联 `UH()`，共 6 处；
   - `esc(cfg.x || 兜底)` 结构的兜底值（快捷时长、时长（分钟）、标签×2、备注、可留空、保存）
     → 兜底值经 `U()` 取文本、由原有 `esc()` 统一转义，**不重复转义**；因这些语句含
     HTML 字面量、检查器禁止其中出现裸 `U()`，故集中在惰性缓存 `lsTxt()` 里查询（7 个
     token 用 6 个缓存字段：`tagLabel` 同时服务 C-058/C-059），拼接处只取缓存值；
   - `textContent` 路径（openModal / confirmBox 的「确定」兜底）→ 直接 `U()`。
2. **审计复用建议的两处偏离（有据）**：
   - C-058/059 审计建议复用 `common.js 标签`——但旧式中文 key 只进 `legacy` 表，
     `U()` 只查 `messages`（`OLT` 才查 legacy），经 U() 访问会得到缺 key 标记；
     故新建英文语义 key `core.logsheet.tagLabel`（文字仍为「标签」，语义不变）。
   - C-062/C-064 按审计主建议新建 `common.action.delete` / `common.action.save`
     （记录弹层是跨页共用组件，不宜挂 records/settings 作用域 key）；各页面原有的
     `records.action.save`、`settings.action.save`、`settings.action.delete` 原样保留，
     测试锁定未合并未改义。
3. **独立加载契约**：`lsTxt()` 与 B2-f-1 的 `olWeekdayShort()` 同构——惰性查询 + 缓存，
   core.js 顶层无任何 U() 求值；测试覆盖「只加载 core.js 不抛错」。

### 17.3 新增 key（10 个）

| key | 值 | 覆盖审计 ID |
|---|---|---|
| `core.logsheet.date` / `.time` | 日期 / 时间 | C-052 / C-053 |
| `core.logsheet.quickLabel` | 快捷时长 | C-054 |
| `core.logsheet.oneHour` | 1 小时 | C-055 |
| `core.logsheet.minutesLabel` | 时长（分钟） | C-057 |
| `core.logsheet.tagLabel` | 标签 | C-058 + C-059 |
| `core.logsheet.note` / `.notePh` | 备注 / 可留空 | C-060 / C-061 |
| `common.action.delete` | 删除 | C-062 |
| `common.action.cancel`（复用） | 取消 | C-063 |
| `common.action.save` | 保存 | C-064 |
| `common.action.confirm`（复用） | 确定 | C-065 + C-066 |

复用已有 key 另有 `core.fmt.min`（C-056 时长 chip 后缀）。合计复用 3 个 key
（core.fmt.min / common.action.cancel / common.action.confirm）覆盖 4 个 token。

### 17.4 对账

| 指标 | 迁移前（实测） | 迁移后（实测） |
|---|---:|---:|
| 记录弹层 + 通用弹窗未迁移中文串 | 15 | **0** |
| core.js 剩余中文串总数 | 212 | **197**（导入面板 44 + 恢复弹窗 6 + PDF 72 + D 类 54 + F 类 21） |
| key 总数 | 543 | **553**（+10） |
| 引用点 | 712 | **726**（+14：15 token 中 C-058/C-059 共用一个缓存字段，差 1） |
| 未注册 / 重复 key | 0 / 0 | **0 / 0** |
| 新增 error / warning | — | **0 / 0**（历史遗留 1 项告警不变） |

### 17.5 测试

| 命令 | 结果 |
|---|---|
| `npm test` | **263 / 263 pass**（+5：弹层 key 渲染、common save/delete 与页面作用域 key 并存、lsTxt 缓存幂等、core.js 独立加载契约、冻结区复检） |
| `ui-text-check` / `--strict` | 0 错误 / 1 历史告警，均通过 |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

范围外说明：`scripts/ui-text-lex.test.mjs` 场景 12 硬编码断言「core.js 实际 UH 调用数」，
本批合法新增 6 个 UH 后 11→17，按新事实更新断言并放宽前缀白名单（`common.` 或 `core.`），
非降低标准；该文件不在任务书允许清单内，特此说明原因。

### 17.6 全局剩余

`core.js` 197（导入面板 44 · 恢复弹窗 6 · PDF 72 · D 类 54 · F 类 21）· `boot.js` 73（冻结）。
本批未提交、未推送。

## 18. 第二批实施记录（B2-f-3：core.js 配置导入预览面板）2026-11-29

### 18.1 范围与依据

依据 `docs/core-b2f-audit.md` 的 C-075~118 共 44 处候选，涉及 4 个函数：
importConfigPreview（fileLabel 副标题 3）、ciStatsLines（统计/摘要/逐项行 24）、
openImportSheet（弹层骨架 3）、renderImportSheetBody（冲突区/提示条/按钮三态 14）。
上一批审核意见（lex 场景 12 白名单放宽）在本批一并落实：断言升级为 key 集合精确匹配。

### 18.2 新增 key（config/core.js 新增 core.import.* 区块，34 个）

- 副标题：fromPrefix（`来自 {name}`）/ noFileName / exportedAt（` · 导出于 {d}`）
- 统计四行：statAdd / statConflict / statSame / statKeepLocal（各 `…{n} 条`）
  + statAddSub / statConflictSub / statSameSub / statKeepLocalSub
- 摘要：settingsChanged / pluginUpdates（`…{n} 个`）/ pluginAdds / mealSlotsReplaced /
  noSettingsChange / noSettingsChangeSub
- 逐项：on / off / pluginUpdateItem / localLabel / afterImport / pluginAddItem / pluginAddSub
- 弹层与冲突区：confirmBtn / noEffectHint / conflictSection / incomingLabel / keepLocal /
  useIncoming / conflictFoot / nothingToDoHint
- 按钮三态：okDisabled / okDisabledKeep（confirmBtn 同时服务 C-107/C-118）

### 18.3 复用 key（2 个）与合并说明

- `settings.data.importConfig.title`（C-105）：审计复用候选核实成立——settings.js:64 已有
  英文 key（非 legacy 中文 key），`U()` 可达，同名同义，直接复用，弹层标题零新 key。
- `common.action.cancel`（C-106）。
- 合并：C-101 与 C-110 的「本机：」同为「标签 + 本机值」语义，共用 `core.import.localLabel`
  （ciStatsLines 走 U()、冲突区走 UH()，一 key 两语境）；C-091+092、C-093+094、
  四组统计行 t 合并为插值模板。

### 18.4 对账

| 指标 | 迁移前（实测） | 迁移后（实测） |
|---|---:|---:|
| 导入面板未迁移中文串 | 44 | **0** |
| core.js 剩余中文串总数 | 197 | **153**（恢复弹窗 6 + PDF 72 + D 类 54 + F 类 21） |
| key 总数 | 553 | **587**（+34） |
| 引用点 | 726 | **764**（+38：44 token 经 6 组模板合并 − 6） |
| 未注册 / 重复 key | 0 / 0 | **0 / 0** |
| 新增 error / warning | — | **0 / 0**（历史遗留 1 项告警不变） |

### 18.5 测试与审核意见落实

| 命令 | 结果 |
|---|---|
| `npm test` | **268 / 268 pass**（+5：统计行插值、fileLabel、onoff 逐项行、骨架复用与按钮三态、UH 转义与说明文案） |
| `ui-text-check` / `--strict` | 0 错误 / 1 历史告警，均通过 |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

`ui-text-lex.test.mjs` 场景 12 由「计数 + 前缀白名单」升级为 **key 集合精确断言**
（`deepEqual` 28 个 key 的字面量清单）：任何新增/删除 UH、或换成前缀合法但不存在的 key
都会失败——直接回应 B2-f-2 审核提出的「白名单放宽可能放行错误 key」问题，强度高于原断言。

### 18.6 全局剩余

`core.js` 153（恢复弹窗 6 · PDF 72 · D 类 54 · F 类 21）· `boot.js` 73（冻结）。
本批未提交、未推送。

## 19. 第二批实施记录（B2-f-4：core.js 恢复备份弹窗）2026-11-29

依据审计 C-165~170 共 6 处（importJSON → openModal，title/message/okText 全部
textContent 渲染，6 处全部 U()）。新增 key 6 个：`core.restore.title` /
`msgPrefix`（`这份备份有 {n}`）/ `msgMid` / `unknownDate` / `msgTail`（含 `\n` 原样保留）/
`okBtn`。备份条数与导出日期为数据（插值参数/原样拼接），未变成 key。该弹窗是本地备份
文件的恢复确认框，不涉及云备份与身份流程，不在冻结区。测试 +2（six key 与插值拼接、
D 类守卫前半）。本批与 B2-f-5 同一验证轮次交付。

## 20. 第二批实施记录（B2-f-5：core.js PDF 报告与面板）2026-11-29

### 20.1 范围

依据审计 C-171~242 共 72 个 ID（pdfMonthHtml / heatCats / pdfHeatMapHtml /
pdfHeatSectionHtml / pdfStatsHtml / pdfDayHtml / buildPdfReport / openPdfPanel）。
词法器实测本批消除 77 个中文 token（含 C-193 图例两端、C-242 双按钮等多串 ID）。

### 20.2 新增 key（49 个：restore 6 + heat 6 + pdf 37）

- `core.heat.*`（6）：done/unitDone/records/unitRecords/totalPrefix（`共 {n} `）/daysSuffix
- `core.pdf.statsTitle`、statMark/statDone/statTrain/statStudy/statNote/statPlan、
  unitDays/unitMinutes/unitNotes/unitPlans、tidePrefix/noMarks、dateMD（`{m} 月 {d} 日`，
  日页标题与报告副标题同文同义共用）、rowMark/rowDone/rowPlan/rowTrain/rowStudy/
  rowDecide/rowNote、dayEmpty、reportTitle、subRecDays、sectionCalendar/sectionHeatmap/
  sectionDays、emptyText、foot、panelDesc、fromLabel/toLabel/includeLabel、
  optCalendar/optDays/optStats、makeBtn

### 20.3 复用 key（8 个）

`common.weekday.sun…sat`（月历+热力图表头 ×2 处，经 B2-f-1 的 `olWeekdayShort()`）、
`core.picker.monthTitle`（PDF 月历标题，与日期选择器标题同为「{y} 年 {m} 月」）、
`records.legend.less/more`、`records.pen.unnamed`、`records.label.noDuration`、
`core.fmt.min`（训练/学习分钟 ×2）、`core.fmt.times`（勾完次）、
`settings.data.exportPdf.title`（面板标题）、`common.action.cancel`。
偏离审计命名两处（有据）：C-171~172 复用 picker.monthTitle 而非新建 calTitle、
C-211~212 与 C-227~228 合并为 dateMD——均为同文同义合并，遵守「优先复用」规则。

### 20.4 关键决策

1. **heatCats 分类名/单位迁移**（C-180~183）：核实消费方仅 records.js:337-355 与
   PDF 渲染两处纯展示，无 === 比较、不落库，双宿主经同一函数取值天然一致。
2. **检查器语句规则**：stats 六格数组与 forEach 渲染回调拆为两条语句
   （数组语句只含 U、渲染语句只含 HTML），避免「U+HTML 同语句」判错。
3. **D 类零触碰复核**：完成后词法器实测 core.js 剩余中文串，A 类清零。
   **验收复审纠正（同日）**：首轮复核发现 C-208（pdfStatsHtml 笔统计量词 ` 天`，
   pens 列表拼接）在交付报告中误标为「REUSED unitDays」但实际未编辑——已补改
   `return n + ... + U('core.pdf.unitDays')`（纯文本行，U 合法），并修正本节数字。
   该行是 B2-f-5 报告唯一的失实项；其余 75 条剩余全部核实为 D/F 类。

### 20.5 对账（B2-f-4 + B2-f-5 合并）

| 指标 | 迁移前（实测） | 迁移后（实测） |
|---|---:|---:|
| 恢复弹窗 + PDF 未迁移中文串 | 83（6 + 77 实测 token，含 C-208 补改） | **0** |
| core.js 剩余中文串总数 | 153 | **75**（= 审计 D54 + F21，口径闭合） |
| key 总数 | 587 | **636**（+49） |
| 引用点 | 764 | **826**（+62，含 C-208 补改的 1 处） |
| 未注册 / 重复 key | 0 / 0 | **0 / 0** |

### 20.6 测试

| 命令 | 结果 |
|---|---|
| `npm test` | **273 / 273 pass**（+5：恢复弹窗插值、heatCats 双宿主、统计六格与复用、报告骨架与面板、D 类守卫） |
| `ui-text-check` / `--strict` | 0 错误 / 1 历史告警，均通过 |
| `ui-text-lex` 场景 12 | 同步升级为 56 个 UH key 的集合精确断言（lex.test EXPECTED_UH_KEYS） |
| `npm run build` | 69 页成功 |
| `git diff --check` | 干净 |

### 20.7 全局剩余

`core.js` 75（CSV 导出区 + `小时` 比较值 + 落库兜底 + Toast，全部按审计排除，逐项见复审归类的最终审计表）·
`boot.js` 73（冻结）。**core.js 的 A 类固定 UI 文案已全部迁移完毕。**
本批未提交、未推送。

## 21. 附记（B3 时间轴功能的文案增删）2026-11-29

「今天的安排」升级为双栏时间轴（功能开发，非迁移批次），文案账目变动：
新增 `today.tl.*` 28 个 key（config/today.js）；删除 9 个不再被引用的 key
（`today.label.scheduleLeft/scheduleLeftMin/now` 3 个旧日程列表遗留 +
`today.tl.planCol/actualCol/cascadeOn/sheet.asPlan/sheet.asActual/toast.conflict/sheet.startAt/sheet.kind`
8 个设计稿未落地的 key）。全局 key 636 → 655，引用点 826 → 870+。
Tooltip 类 title 属性沿用既有惯例（「开始计时/结束计时」保留原文，不迁移）。
检查器 0 错误 / 1 历史告警，strict 通过。

## 22. 附记（B3 时间轴后续：日期切换 / 计划迁移 / 拖拽修复）2026-11-29

按任务书五个阶段实施，文案账目变动（功能开发，非迁移批次）：

- 新增 `today.tl.*` 7 个 key：`prevDay/nextDay/backToday/empty.actualFuture/
  menu.toSchedule/menu.toScheduleSub/toast.dndMiss`。
- 删除 6 个随功能移除而闲置的 key：`today.tl.queueBtn/sheet.queueTitle/
  sheet.pickTask/toast.overflow`、`common.action.addOne`、`records.tab.plan`。
- 改写 2 个提示 key：`hint.drag`（补充「待办长按拖进来」）、
  `empty.plan`（补充「把上面的待办长按拖进来」）。
- 当前检查器口径：key 678 个、引用点 883 处、0 错误 / 1 历史告警（strict 通过）。
- 新增 `scripts/timeline-dnd.test.mjs`（24 项状态机测试：6 项待办拖入 + 2 项滚动落点 + 10 项块点击/拖动/滚动 + 3 项计时/分钟数 + 2 项快捷时长 + 1 项回到现在），
  npm test 清单 282 → 307（另含 `timeline-core.test.mjs` 新增 1 项颜色取值测试）。
  所有新增 U() key 均为静态字面量，检查器无新增告警。
- 后续微调：待办拖入/备用入口的计划时长固定 1 小时（原为 `task.duration || 30`）；
  时间块桌面鼠标可拖本体平移、上边改开始、下边改结束；`hint.drag` 文案同步改写。
- 双击块 → 块设置：新增 12 个 `today.tl.color.*` key；红/黄/蓝三色同饱和度同亮度，
  计划块存 `pColor`、实际块存 `aColor`、模板块存日程 `color`（legacy 可选白名单同步扩展，旧数据零迁移）。
  原双击的完成/撤销入口移入该弹层；单击延后 220ms 以区分双击。
- 交互再调整：双击不触发（pointerdown preventDefault 吞掉兼容鼠标事件），改为单击直接开块设置，弹层内新增「编辑时间」；块本体 pointerdown 不再 preventDefault，只 stopPropagation。计时 ▶/■ 去掉圆形底色，改为纯字形。
- Bug 修复：重绘不再无条件滚到「现在」（仅首次/换日期定位），拖完保持原滚动位置；计划块拖动/缩放不再连带改动实际记录，实际块拖动也不倒改计划。单击块（按下未移动）不再触发无意义重绘，避免重建滚动容器后跳到顶端；拖动保存后的重绘则先记住旧 .tl-scroller 的 scrollTop 再原样恢复（tlScrollerEl），只有首次/换日期才重新定位。
- 快捷时长：编辑弹层「预计时长」下方加 15/30/45/60/90 分钟胶囊快捷档（+1 key today.tl.dur.quick），点一下同步填时长并按已有起点算终点（只有终点则倒推起点），避免 reconcile「起止齐全优先」把时长输入忽略。
- 「回到现在」胶囊按钮移除：改为今天视图点击小时刻度列（.tl-hours.is-now）触发 tlScrollToNow；非今天不绑定。两栏空白处新建与事件块单击设置不受影响。
- Bug 修复：实际块「比计划晚 N 分钟」算出 6830 之类的荒唐值——b.s/b.e 在 tlCollect 里已是分钟数，却又过了一遍 TL.toMin（把数字当 HH:MM 解析 ×60）；改为直接用分钟数。
