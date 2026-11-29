# /app 目录说明文档

「地球online」前端应用的完整源码目录。纯原生 JS（无框架、无构建步骤），
Astro 只负责把 `public/` 原样拷贝进构建产物，浏览器直接按 `index.html` 里的
顺序加载脚本。

---

## 一、整体架构一览

```
加载顺序（index.html 固定，不可调换）：

  ① config/*.js      UI 文案注册表（最先加载，后面的代码查它要文案）
  ② data/*.js        数据层：预设种子 → Dexie → 身份 → 迁移
  ③ core/*.js        共享引擎 + 业务子系统（认证 / 云备份 / 配置导入导出）
  ④ pages/*.js       五个页面的渲染与交互
  ⑤ persistence/*.js 保存管道
  ⑥ startup/boot.js  启动：renderAll + 事件绑定
```

一次典型交互的数据流：

```
用户点击 → pages/xxx.js（事件处理）
         → persistence/write.js（组装写入）
         → persistence/commit-queue.js（排队串行提交）
         → data/db.js（Dexie / IndexedDB 落盘）
```

---

## 二、根目录

| 文件 | 作用 |
|---|---|
| `index.html` | 唯一页面骨架。声明 CSS 加载顺序、37 个 `<script>` 的加载顺序、全部静态 DOM 结构。**新增脚本必须在这里按依赖顺序登记** |

## 三、config/ — UI 文案中心（16 个文件）

页面上的**每一句界面文字**都由这里统一管理（OLText 体系）。想改文案只改
各分组文件里「右边」的值，左边是定位用的原文 key，不要动。

| 文件 | 作用 |
|---|---|
| `index.js` | OLText 核心：`text()` 注册表与查询入口（约 531 个 key）。查不到的 key 原样透传，不会报错 |
| `apply.js` | 启动时对静态 DOM 做一轮文案替换（配合 HTML 里的 `data-i18n` 属性） |
| `common.js` | 通用词（保存 / 取消 / 删除等）、导航、页脚 |
| `nav.js` | 底部四个导航入口的名称 |
| `home.js` | 首页（待办 / 重点 / 日程 / 随手记） |
| `today.js` | 今日页：分区标题、入口按钮、激励文案 |
| `decision.js` | 决策页 |
| `records.js` | 记录页与 PDF 报告 |
| `settings.js` | 设置页（**身份 / 云备份区约 19 条是冻结区，不要动**，见 §六） |
| `diet.js` | 饮食记录 |
| `backup.js` | 备份与配置文件相关文案 |
| `pdf.js` | PDF 报告预览条（`#printView` 顶部） |
| `plugins.js` | 插件名称与说明 |
| `writer.js` | 本地库连接 / 只读横幅 |
| `toast-text.js` | Toast 提示独立文案中心（456 行，自成一体的系统，不与上面共用 key） |
| `messages.js` | 已废弃，内容迁到 `toast-text.js`，仅为兼容保留 |

JS 里查文案的三个入口（定义在 `core/core.js` 顶部）：
- `OLT(原文)` — 兼容层，按原文查显示文字，查不到原样返回；
- `U(原文)` / `UH(原文)` — 纯文本 / 会做 HTML 转义的版本（拼进 innerHTML 必须用 UH）。

## 四、data/ — 数据层（8 个文件 + vendor）

| 文件 | 作用 |
|---|---|
| `presets.js` | 默认预设种子数据（独立单文件，必须在 `core.js` 之前加载） |
| `db.js` | IndexedDB 数据层基础模块（Dexie 封装）：建库、读写、安全打开边界 |
| `identity.js` | 本地空间身份的唯一权威来源（两态：guest / user） |
| `startup.js` | 首次启动时的旧数据探测（只判断，不写库不建库） |
| `legacy.js` | 旧版本数据（earthonline-v3 等）的读取、结构校验与迁移预览，严格只读 |
| `migrate.js` | 一次性迁移机制：先干跑（dry-run）再受保护写入 |
| `backup-v2-core.js` | 云端备份 v2 的纯核心原语（无 DOM 依赖，可单测） |
| `vendor/dexie.min.js` | 第三方库 Dexie（IndexedDB 封装）+ 许可证文件，不要手改 |

## 五、core/ — 共享引擎与业务子系统（5 个文件）

| 文件 | 作用 |
|---|---|
| `core.js` | **全站共享引擎**（2183 行，最大文件）：常量、工具函数、头部、通用面板与弹窗、导航、导入导出、PDF 渲染、OLT 文案函数。所有页面都依赖它 |
| `guest.js` | 游客数据空间：演示数据初始化 + 清空（只碰 `earthonline-guest` 库） |
| `config-io.js` | 配置文件（JSON）导入 / 导出完整流程 |
| `cloud-backup.js` | 云端备份最小闭环（只上传，不恢复、不同步） |
| `auth.js` | 应用自有认证客户端：只负责网络请求与错误归一化，不保存 token。生产走同源 `/api/*`，`file://` 打开时回退到开发 Worker |

## 六、pages/ — 五个页面（5 个文件）

每个文件对应底部导航的一个入口，负责该页全部渲染与事件绑定。
文件内用 `/* ===== 分区 ===== */` 注释导航。

| 文件 | 作用 |
|---|---|
| `timeline.js` | 「今天的安排」双栏时间轴纯逻辑（TL 命名空间）：时间换算、三填二规整、占用区间、排入找空档、计划顺延、冲突标记、模板合并幂等、块颜色取值（pColor/aColor/模板 color）。不碰 DOM 和文案，可独立单测 |
| `today.js` | 今日页：提醒 / 待办 / 重点 / 计划（快速添加 + 定好的事，从记录页迁入）/ 双栏时间轴（卡片内左右滑切日期）/ 汇总 / 标签速记 |
| `decide.js` | 决策页（1298 行）：情境抽取 + 建议库 |
| `records.js` | 记录页：时间轴 / 月历 / 日期详情 / 健身 / 标记管理（原「计划」标签已迁入今日页） |
| `diet.js` | 饮食记录（530 行，插件形态） |
| `settings.js` | 设置页（710 行）：身份、云备份、外观、数据管理 |

## 七、persistence/ — 保存管道（2 个文件）

| 文件 | 作用 |
|---|---|
| `write.js` | 写入层：把页面提交的业务变更组装成对数据层的操作 |
| `commit-queue.js` | 串行业务保存队列：所有保存动作排队逐个提交，避免并发写坏数据 |

## 八、startup/ — 启动（1 个文件）

| 文件 | 作用 |
|---|---|
| `boot.js` | 启动入口（1111 行）：`renderAll` 调各页面的渲染函数 + 全局事件绑定 + 启动流程编排。`ui-text-check` 的加载顺序断言要求 `core.js` → `boot.js` 这对组合保持完整 |

## 九、styles/ — 样式（7 个文件）

| 文件 | 作用 |
|---|---|
| `base.css` | 全站公共骨架：地基变量、通用零件（按钮 / 卡片 / 弹窗等），所有页面加载 |
| `today.css` / `decide.css` / `records.css` / `diet.css` / `settings.css` | 各页面专属样式 |
| `pdf.css` | PDF 报告打印视图专用 |

所有 CSS 文件内都有中文注释导航，按注释分区找代码。

---

## 十、重要约定

1. **加载顺序是硬约束**：`index.html` 中 config 先于一切、`presets.js` 先于
   `core.js`、`core.js` 先于 `boot.js`。调整顺序会直接白屏或测试失败。
2. **改界面文字** → 去 `config/` 对应分组文件，只改右边的值；
   Toast 文字去 `config/toast-text.js`。
3. **冻结区**：`settings.js` 页面的身份 / 云备份文案（`openLoginSheet`、
   游客重置确认、`renderCloudSet` 三处约 19 条）属于云备份闭环的锚点文字，
   迁移与修改均被冻结，动之前先看 `docs/ui-text-migration.md`。
4. **迁移进度与规则**见仓库根目录 `docs/ui-text-migration.md`；
   文案检查跑 `node scripts/ui-text-check.mjs`，运行时测试跑
   `node --test scripts/`。
5. **`dist/` 下的 app 副本是构建产物**，不要手改；改源码后重新 build。
