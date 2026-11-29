# B2-f 审计报告：core.js 文案专项审计（第一阶段 · 只扫描，不修改）

> 审计对象：`public/app/core/core.js`
> 审计方式：全文通读（2183 行）+ 词法器 `scripts/ui-text-lex.mjs` 提取字符串 token 交叉核对
> 本报告只是审计结论，**未修改任何源码、未注册任何 key**。

---

## 一、基线（2026-11-29 实测）

| 项目 | 值 |
|---|---|
| 分支 / HEAD | `main` / `2f5d0fb`（能工智人） |
| 工作区状态 | 57 个文件未提交（前五批迁移 + 目录重构 + 新增 `public/app/README.md`），全部保护 |
| core.js 路径 | `public/app/core/core.js` |
| core.js 行数 | **2183 行** |
| 检查器统计 | 新 key 531 个；旧中文 key 148 条；引用点 684 处；HTML 元素 75 个；0 错误 1 历史告警 |
| 中文字符串 token | **242 条**（词法器实测，非沿用历史数字；历史统计 242 恰好一致） |
| 去重后唯一文本 | **169 条** |

### 分类统计（口径：按字符串 token 计，同一行多个字符串各计一条）

| 分类 | 数量 | 去重文本 | 说明 |
|---|---:|---:|---|
| A 固定 UI 文案（迁移候选） | **167** | 131 | 长期展示的固定界面文字 |
| B 日志与调试 | **0** | — | core.js 无任何 `console.*` |
| C 错误信息/异常 | **0** | — | 无 `throw new Error` / Error 构造；「读取本地库 ××」系列是回调字符串、最终进 Toast，归 F |
| D 数据值与业务标识 | **54** | 38 | 写入存档 / CSV 文件内容 / `===` 比较值 / 文件名 |
| E 动态内容 | 0（并入 A 的插值标注） | — | 动态数字/日期均与固定文案拼接，固定部分计入 A 并标注「含插值」 |
| F 临时反馈（Toast 内容/按钮） | **21** | 14 | `toast()`/`toastCfg()` 呈现的文字，沿用 Toast 独立体系规则 |
| G 注释 | 约 **120 行** | — | 单独统计，不计入 242，不进迁移候选 |

---

## 二、逐条分类清单（242 条，按行号顺序，ID 沿用扫描顺序）

### A 类 · 固定 UI 文案候选（167 条）

| ID | 行号 | 原始文本 | 所在函数 | 使用场景 | 建议处理 |
|---|---:|---|---|---|---|
| C-001 | 119 | ` 分钟` | durText | 时长显示（整分钟） | U，新 key `core.fmt.min`（含插值） |
| C-002 | 121 | ` 分 ` | durText | 时长显示（有零头） | U，新 key `core.fmt.minPart` |
| C-003 | 121 | ` 秒` | durText | 时长显示（有零头） | U，新 key `core.fmt.sec` |
| C-004 | 135 | `目标 ` | focusGoalText | 重点卡目标行前缀 | U，新 key `core.focus.goalPrefix`（含插值） |
| C-007 | 160 | ` 次` | focusLogText | 记录一句话（计数） | U，新 key `core.fmt.times` |
| C-008 | 160 | ` 分钟` | focusLogText | 记录一句话（计时） | U，复用 `core.fmt.min` |
| C-009~015 | 197 | `周日`…`周六` ×7 | weekdayCN | 头部日期星期 | **复用 `common.weekdayFull.sun…sat`** |
| C-035 | 912 | `早上好` | renderHeader | 头部问候（初始值） | U，新 key `core.greet.morning` |
| C-036 | 913 | `早上好` | renderHeader | 头部问候 | 复用 `core.greet.morning` |
| C-037 | 914 | `中午好` | renderHeader | 头部问候 | U，`core.greet.noon` |
| C-038 | 915 | `下午好` | renderHeader | 头部问候 | U，`core.greet.afternoon` |
| C-039 | 916 | `晚上好` | renderHeader | 头部问候 | U，`core.greet.evening` |
| C-040 | 917 | `还没睡` | renderHeader | 头部问候（深夜） | U，`core.greet.lateNight` |
| C-041 | 919 | `月` | renderHeader | 头部日期 | U，`core.fmt.month` |
| C-042 | 919 | `日 · ` | renderHeader | 头部日期分隔 | U，`core.fmt.dayDot` |
| C-043~049 | 1098 | `日`…`六` ×7 | OLDatePicker（WD） | 月历选择器表头 | **复用 `common.weekday.sun…sat`** |
| C-050 | 1159 | ` 年 ` | OLDatePicker.paint | 月历标题 | U，`core.fmt.year` |
| C-051 | 1159 | ` 月` | OLDatePicker.paint | 月历标题 | U，`core.fmt.month2`（与 C-041 语境不同，勿合并） |
| C-052 | 1233 | `…field-l">日期…` | openLogSheet | 记录弹层日期标签 | UH（HTML 串需先拆出文案） |
| C-053 | 1234 | `…field-l">时间…` | openLogSheet | 记录弹层时间标签 | UH（同上） |
| C-054 | 1240 | `快捷时长` | openLogSheet | 快捷时长兜底标签 | UH，`core.logsheet.quickLabel` |
| C-055 | 1242 | `1 小时` | openLogSheet | 快捷 chip（60 分钟特例） | UH，`core.logsheet.oneHour` |
| C-056 | 1242 | ` 分钟` | openLogSheet | 快捷 chip 后缀 | UH，复用 `core.fmt.min` |
| C-057 | 1248 | `时长（分钟）` | openLogSheet | 时长兜底标签 | UH，`core.logsheet.minutesLabel` |
| C-058 | 1256 | `标签` | openLogSheet | 标签兜底标签 | UH，**复用 `common.js '标签'`** |
| C-059 | 1261 | `标签` | openLogSheet | 自由标签兜底 | UH，同上复用 |
| C-060 | 1265 | `备注` | openLogSheet | 备注兜底标签 | UH，`core.logsheet.note` |
| C-061 | 1268 | `可留空` | openLogSheet | 备注输入框兜底 placeholder | UH，`core.logsheet.notePh` |
| C-062 | 1271 | `…>删除</button>` | openLogSheet | 删除按钮 | UH，**复用候选 `settings.action.delete`**（建议提升 common，不改现有 key） |
| C-063 | 1272 | `…>取消</button>…` | openLogSheet | 取消按钮 | UH，**复用 `common.action.cancel`** |
| C-064 | 1272 | `保存` | openLogSheet | 确定按钮兜底文案 | UH，复用候选 `records.action.save`（建议提升 common） |
| C-065 | 1345 | `确定` | openModal | 弹窗确认兜底 | U，**复用 `common.action.confirm`** |
| C-066 | 1357 | `确定` | confirmBox | 确认框兜底 | U，同上复用 |
| C-075 | 1541 | `来自 ` | importConfigPreview | 导入弹层副标题前缀 | U，`core.import.fromPrefix`（含插值） |
| C-076 | 1541 | `配置文件` | importConfigPreview | 副标题兜底文件名 | U，`core.import.noFileName` |
| C-077 | 1542 | ` · 导出于 ` | importConfigPreview | 副标题导出日期 | U，`core.import.exportedAt` |
| C-078 | 1581 | `新增 ` | ciStatsLines | 导入统计行标题 | U，`core.import.statAdd`（含插值） |
| C-079 | 1581 | ` 条` | ciStatsLines | 统计行量词 | U，`core.import.unitTiao` |
| C-080 | 1581 | `导入文件里有…追加到末尾` | ciStatsLines | 统计行说明 | U，`core.import.statAddSub` |
| C-081~083 | 1582 | `冲突 `/` 条`/说明 | ciStatsLines | 统计行 | U，`core.import.statConflict*` |
| C-084~086 | 1583 | `相同跳过 `/` 条`/说明 | ciStatsLines | 统计行 | U，`core.import.statSame*` |
| C-087~089 | 1584 | `保留本机 `/` 条`/说明 | ciStatsLines | 统计行 | U，`core.import.statKeepLocal*` |
| C-090 | 1586 | `设置变更：` | ciStatsLines | 设置变更前缀 | U，`core.import.settingsChanged` |
| C-091~092 | 1587 | `插件开关更新 `/` 个` | ciStatsLines | 插件变更摘要 | U，`core.import.pluginUpdates`（含插值） |
| C-093~094 | 1588 | `补上缺失插件 `/` 个` | ciStatsLines | 插件变更摘要 | U，`core.import.pluginAdds`（含插值） |
| C-095 | 1589 | `餐次清单按导入文件整体替换` | ciStatsLines | 餐次替换说明 | U，`core.import.mealSlotsReplaced` |
| C-096~097 | 1590 | `设置与插件：无变更`/`文件没提供的…原样` | ciStatsLines | 无变更行 | U，`core.import.noSettingsChange`/`…Sub` |
| C-098~099 | 1592 | `开`/`关` | ciStatsLines(onoff) | 插件状态值显示 | U，`core.import.on`/`core.import.off` |
| C-100 | 1595 | `插件开关更新：` | ciStatsLines | 逐项行标题 | U，`core.import.pluginUpdateItem` |
| C-101~102 | 1596 | `本机：`/` → 导入后：` | ciStatsLines | 逐项行说明 | U，`core.import.localLabel`/`afterImport` |
| C-103 | 1601 | `补上缺失插件：` | ciStatsLines | 逐项行标题 | U，`core.import.pluginAddItem` |
| C-104 | 1602 | `本机没有这个插件 → 导入后状态：` | ciStatsLines | 逐项行说明 | U，`core.import.pluginAddSub` |
| C-105 | 1610 | `…>导入配置文件</div>` | openImportSheet | 弹层标题 | UH，**复用候选 `settings.js '导入配置文件'`**（同名同义） |
| C-106 | 1613 | `…>取消</button>` | openImportSheet | 取消按钮 | UH，复用 `common.action.cancel` |
| C-107 | 1614 | `…>确认导入</button>` | openImportSheet | 确认按钮 | UH，`core.import.confirmBtn` |
| C-108 | 1645 | `所有冲突都保留本机…不会改任何数据。` | renderImportSheetBody | 无实效变化提示条 | UH，`core.import.noEffectHint` |
| C-109 | 1648 | `…>冲突（逐条选择）…` | renderImportSheetBody | 冲突区标题 | UH，`core.import.conflictSection` |
| C-110~111 | 1652 | `…row-s">本机：`/`<br>导入：` | renderImportSheetBody | 冲突对比行 | UH，`core.import.localPrefix`/`incomingPrefix` |
| C-112 | 1654 | `…>保留本机</button>` | renderImportSheetBody | 裁决按钮 | UH，`core.import.keepLocal` |
| C-113 | 1655 | `…>用导入版</button>` | renderImportSheetBody | 裁决按钮 | UH，`core.import.useIncoming` |
| C-114 | 1658 | `每一条冲突都必须选过才提交；默认保留本机。` | renderImportSheetBody | 冲突区脚注 | UH，`core.import.conflictFoot` |
| C-115 | 1660 | `导入文件和本机配置一致…直接关闭就行。` | renderImportSheetBody | nothingToDo 提示 | UH，`core.import.nothingToDoHint` |
| C-116 | 1671 | `没有要导入的变更` | renderImportSheetBody | 确认按钮禁用文案 | U，`core.import.okDisabled` |
| C-117 | 1672 | `没有要导入的变更（冲突均保留本机）` | renderImportSheetBody | 确认按钮禁用文案 | U，`core.import.okDisabledKeep` |
| C-118 | 1672 | `确认导入` | renderImportSheetBody | 确认按钮可用文案 | U，复用 `core.import.confirmBtn` |
| C-165 | 1916 | `确认恢复` | importJSON | 恢复弹窗标题 | U，`core.restore.title` |
| C-166 | 1917 | `这份备份有 ` | importJSON | 弹窗消息前缀 | U，`core.restore.msgPrefix`（含插值） |
| C-167 | 1917 | ` 条数据，导出于 ` | importJSON | 弹窗消息中段 | U，`core.restore.msgMid` |
| C-168 | 1917 | `未知日期` | importJSON | 日期兜底 | U，`core.restore.unknownDate` |
| C-169 | 1917 | `。\n恢复会覆盖…还有退路。` | importJSON | 弹窗消息尾段（含换行） | U，`core.restore.msgTail`（textContent 渲染，\n 保留） |
| C-170 | 1918 | `恢复` | importJSON | 确认按钮文案 | U，`core.restore.okBtn` |
| C-171~172 | 1963 | ` 年 `/` 月</div>…` | pdfMonthHtml | PDF 月历标题 | UH，`core.pdf.calTitle*`（含插值） |
| C-173~179 | 1964 | `日`…`六` ×7 | pdfMonthHtml | PDF 月历表头 | UH，复用 `common.weekday.*` |
| C-180~181 | 1987 | `完成`/`件` | heatCats | 热力图分类名/单位 | U，`core.heat.done`/`unitDone`（records 页共用） |
| C-182~183 | 1993 | `记录`/`条` | heatCats | 热力图分类名/单位 | U，`core.heat.records`/`unitRecords` |
| C-184~190 | 2040 | `日`…`六` ×7 | pdfHeatMapHtml | 热力图表头 | UH，复用 `common.weekday.*` |
| C-191 | 2043 | `…pv-hm-s">共 ` | pdfHeatMapHtml | 热力图小结前缀 | UH，`core.heat.totalPrefix`（含插值） |
| C-192 | 2043 | ` 天有记录</span></div>` | pdfHeatMapHtml | 热力图小结后缀 | UH，`core.heat.daysSuffix` |
| C-193 | 2052 | `…<span>少</span>…<span>多</span>…` | pdfHeatSectionHtml | 图例两端 | UH，**复用 `records.legend.less`/`records.legend.more`** |
| C-194 | 2068 | `…pv-h2">这段时间</div>…` | pdfStatsHtml | 统计小结标题 | UH，`core.pdf.statsTitle` |
| C-195~206 | 2069-2070 | `标记`/` 天`/`勾完`/` 次`/`训练`/` 分`/`学习`/` 分`/`手账`/` 篇`/`计划`/` 件` | pdfStatsHtml | 六格统计 | UH，`core.pdf.stat*` 系列（含插值） |
| C-207 | 2079 | `未命名` | pdfStatsHtml | 笔名兜底 | U，**复用 `records.pen.unnamed`**（同为笔名兜底，同名同义） |
| C-208 | 2083 | ` 天` | pdfStatsHtml | 笔统计量词 | U，`core.pdf.unitDays` |
| C-209 | 2084 | `…pv-line">潮汐：` | pdfStatsHtml | 潮汐行前缀 | UH，`core.pdf.tidePrefix` |
| C-210 | 2084 | `这段时间没有标记` | pdfStatsHtml | 潮汐行空态 | U，`core.pdf.noMarks` |
| C-211~212 | 2089 | ` 月 `/` 日` | pdfDayHtml | 日期行标题 | UH，`core.pdf.dayTitle*` |
| C-213 | 2094 | `标记` | pdfDayHtml | 行标签 | UH，`core.pdf.rowMark` |
| C-214 | 2096 | `完成` | pdfDayHtml | 行标签 | UH，`core.pdf.rowDone` |
| C-215 | 2097 | `计划` | pdfDayHtml | 行标签 | UH，`core.pdf.rowPlan` |
| C-216 | 2101 | `训练` | pdfDayHtml | 行标签 | UH，`core.pdf.rowTrain` |
| C-217 | 2101 | ` 分钟` | pdfDayHtml | 训练分钟 | UH，复用 `core.fmt.min` |
| C-218 | 2101 | `未记时长` | pdfDayHtml | 时长空态 | UH，**复用 `records.label.noDuration`**（同名同义） |
| C-219 | 2106 | `学习` | pdfDayHtml | 行标签 | UH，`core.pdf.rowStudy` |
| C-220 | 2106 | ` 分钟` | pdfDayHtml | 学习分钟 | UH，复用 `core.fmt.min` |
| C-221 | 2108 | `定了` | pdfDayHtml | 决策行标签 | UH，`core.pdf.rowDecide` |
| C-222 | 2109 | `手账` | pdfDayHtml | 行标签 | UH，`core.pdf.rowNote` |
| C-223 | 2110 | `…这天没有记录。</div>…` | pdfDayHtml | 日空态 | UH，`core.pdf.dayEmpty` |
| C-224 | 2120 | `…pv-h1">地球online · 生活记录</div>` | buildPdfReport | 报告主标题 | UH，`core.pdf.reportTitle` |
| C-225 | 2121 | ` · 有记录 ` | buildPdfReport | 报告副标题 | UH，`core.pdf.subRecDays`（含插值） |
| C-226 | 2121 | ` 天 · 导出于 ` | buildPdfReport | 报告副标题 | UH，`core.pdf.subExportedAt` |
| C-227~228 | 2122 | ` 月 `/` 日</div>` | buildPdfReport | 报告副标题日期 | UH，`core.pdf.subDate*` |
| C-229 | 2125 | `…pv-h2">潮汐月历</div>` | buildPdfReport | 章节标题 | UH，`core.pdf.sectionCalendar` |
| C-230 | 2127 | `…pv-h2">热力图</div>` | buildPdfReport | 章节标题 | UH，复用候选 `records.section.heatmap`（同名同义，建议独立 key 防耦合） |
| C-231 | 2130 | `…pv-h2">每天记了什么</div>` | buildPdfReport | 章节标题 | UH，`core.pdf.sectionDays` |
| C-232 | 2131 | `…这段时间没有记录，空白也算一种记录。</div>` | buildPdfReport | 报告空态 | UH，`core.pdf.emptyText` |
| C-233 | 2134 | `…数据只在你这台设备上 · 全部内容本地生成</div>` | buildPdfReport | 报告页脚 | UH，`core.pdf.foot` |
| C-234 | 2152 | `…>导出 PDF 记录</div>` | openPdfPanel | 面板标题 | UH，**复用候选 `settings.data.exportPdf.title`**（同名同义） |
| C-235 | 2153 | `把月历、时间轴和小结打成一份。…「打印」。` | openPdfPanel | 面板说明 | UH，`core.pdf.panelDesc` |
| C-236 | 2154 | `…field-l">从</div>…` | openPdfPanel | 起始日期标签 | UH，`core.pdf.fromLabel` |
| C-237 | 2155 | `…field-l">到</div>…` | openPdfPanel | 结束日期标签 | UH，`core.pdf.toLabel` |
| C-238 | 2156 | `…field-l">里面放什么</div>` | openPdfPanel | 内容选择组标签 | UH，`core.pdf.includeLabel` |
| C-239 | 2157 | `…> 潮汐月历</label>` | openPdfPanel | 复选项 | UH，`core.pdf.optCalendar` |
| C-240 | 2158 | `…> 每天的时间轴记录</label>` | openPdfPanel | 复选项 | UH，`core.pdf.optDays` |
| C-241 | 2159 | `…> 统计小结</label>` | openPdfPanel | 复选项 | UH，`core.pdf.optStats` |
| C-242 | 2161 | `…>取消</…>生成预览</button>` | openPdfPanel | 取消 + 生成按钮 | UH，复用 `common.action.cancel` + 新 `core.pdf.makeBtn` |

（ID 连续段为同类相邻项，行号即可精确定位；`…` 表示 HTML 标记部分不参与迁移，仅引号内文案。）

### D 类 · 数据值与业务标识（54 条，全部排除）

| ID | 行号 | 原始文本 | 所在函数 | 排除理由 |
|---|---:|---|---|---|
| C-005 | 141 | `小时` | focusLogAmount | `focusUnit(it) === '小时'` 等值比较，值来自 presets 数据 |
| C-006 | 154 | `小时` | focusSum | 同上 |
| C-016 | 387 | `未命名` | migrate | v3 迁移兜底标题，**写入存档** |
| C-017 | 431 | `从旧版迁移，时长未记` | migrate | 写入 workout.note |
| C-018 | 438 | `旧建议` | migrate | 写入 suggestion.name |
| C-019 | 438 | `旧规则` | migrate | 写入 suggestion.cat |
| C-033 | 617 | `其它` | normalize | 写入 foodItems.cat 的兜底分类（落库数据） |
| C-034 | 783 | `未命名情况` | normalize | 写入 scenes[].name 兜底 |
| C-119~125 | 1793 | `日`…`六` ×7 | buildTableRows（WEEK） | 拼进 CSV 单元格 `每周X`，属文件内容 |
| C-126 | 1797 | `计划` | buildTableRows | CSV 类别列内容 |
| C-127 | 1798 | `已完成` | buildTableRows | CSV 补充列内容 |
| C-128 | 1803 | `每日笔记` | buildTableRows | CSV 类别列 |
| C-129 | 1812 | `标记` | buildTableRows | CSV 类别列 |
| C-130~131 | 1817-1818 | `训练`/` 分钟`/` 千卡` | buildTableRows | CSV 内容 |
| C-132~134 | 1822-1823 | `学习`/` 分钟` | buildTableRows | CSV 内容 |
| C-135~139 | 1827-1829 | `决定`/`计划 `/` 分钟`/`实际 `/` 分钟` | buildTableRows | CSV 内容 |
| C-140~141 | 1832 | `休息日`/`休息` | buildTableRows | CSV 内容 |
| C-142 | 1836 | `灵光一闪` | buildTableRows | CSV 类别列 |
| C-143~145 | 1840-1841 | `重点记录`/` 分钟`/` 次` | buildTableRows | CSV 内容 |
| C-146 | 1845 | `待办` | buildTableRows | CSV 类别列 |
| C-147 | 1851 | `每周` | buildTableRows | CSV 内容 |
| C-148 | 1853 | `日程` | buildTableRows | CSV 类别列 |
| C-149~159 | 1857-1858 | `计划`…`日程` ×11 | buildTableRows（order） | 排序数组，`indexOf(a[1])` **逻辑比较**，与上面类别字符串强耦合 |
| C-160~163 | 1872 | `日期`/`类别`/`内容`/`补充` | writeTableFile | CSV 表头，文件内容 |
| C-164 | 1880 | `earthonline-表格-` | writeTableFile | 下载文件名（导入/归档兼容） |

> 特别警示：CSV 区的类别词「一处写文件、一处做排序比较」，迁移任何一侧都会同时破坏**导出文件兼容性**和**排序逻辑**，必须整区排除。

### F 类 · 临时反馈 Toast（21 条，全部排除）

| ID | 行号 | 原始文本 | 所在函数 | 排除理由 |
|---|---:|---|---|---|
| C-020~028 | 468-476 | `内容已变化，请重新操作一次` 等 9 条错误原因映射 | saveFailText | 拼进 `toastCfg('saveFailed', {message})` 的文案，Toast 独立体系 |
| C-029/031 | 499/513 | `重试` ×2 | saveRecoveryActions | Toast 动作按钮 label |
| C-030/032 | 505/518 | `放弃` ×2 | saveRecoveryActions | Toast 动作按钮 label |
| C-067~070 | 1387/1390/1393/1409 | `读取本地库不可用`/`出错`/`未完成…` | readExportSource | onFail 回调 → `toastCfg('backupExportFailed',{message})` |
| C-071~074 | 1449/1452/1455/1471 | 同上 4 条 | readConfigSource | onFail 回调 → `toastCfg('importFailed',{message})` |

> 易误判说明：`读取本地库 ××` 系列虽是"错误描述"，但它们不是 Error 构造参数，而是**最终以 Toast 呈现的固定文字**。按既定规则（Toast 独立体系、settings 批次同样排除撤销类），归 F 不迁。若未来要迁，应走 toast-text.js 新增条目，而非 OLText。

---

## 三、固定 UI 文案迁移候选汇总（A 类）

- **建议调用形态**：拼进 HTML 字符串的一律 `UH()`（openLogSheet / openImportSheet / renderImportSheetBody / PDF 全系）；`textContent` / `el()` 第三参 / `toast` 文本用 `U()`。
- **含动态插值的条目**：C-001~004、007~008、055~056、075~077、078~104 部分、165~169、171~172、191~192、195~206、207~212、225~228 —— 固定部分拆 key，数字/日期保持拼接（记录批次的 `{n}` 占位符风格也可，两种均可，实施时统一选一种）。
- **可复用已有 key（26 个 key，覆盖约 43 处引用）**：
  `common.weekday.sun…sat`（21 处）、`common.weekdayFull.sun…sat`（7 处）、`common.action.cancel`（3 处）、`common.action.confirm`（2 处）、`common.js '标签'`（2 处）、`records.legend.less/more`、`records.pen.unnamed`、`records.label.noDuration`、`records.action.save` 或 `settings.action.save`、`settings.action.delete`、`records.section.heatmap`、`settings.data.exportPdf.title`、`settings.js '导入配置文件'`。
  - 其中「保存」「删除」现有 key 分别叫 `records.action.save` / `settings.action.delete`，带页面作用域；core.js 是跨页共用，**建议实施时新建 `common.action.save` / `common.action.delete`，不改现有 key**（同名同义、非同名异义，复用旧 key 也可接受，二选一由用户裁决）。
  - `records.section.heatmap` / `settings.data.exportPdf.title` / `'导入配置文件'`：同名同义但宿主是别的页面作用域，建议**复用**（低风险）或独立 `core.pdf.*` key（防耦合），同样留待裁决。
- **同名异义警戒**：`未命名`（C-016 数据值 vs C-207 显示）不能互相牵连；`小时`（数据比较）与 `1 小时`（chip 文案）无关；`其它`（落库分类）与 `common.js '其它'`（设置页分区标题）同名异义，C-033 不迁。
- **预计新增 key**：约 **105 个**（131 唯一文本 − 26 复用）。

---

## 四、风险清单

1. **CSV 导出区（C-119~164）是最高危区**：类别词同时是文件内容与 `order.indexOf` 比较键，且导出文件需与历史导入兼容——整区冻结排除。
2. **`小时` 比较值（C-005/006）**：与 presets `FOCUS_TIME_UNITS` 数据耦合，迁移会破坏单位判定。
3. **落库兜底值（C-016/017/018/019/033/034）**：迁移会改变新写入存档的数据内容，影响历史备份 diff 与未来迁移逻辑。
4. **HTML 模板与文案交织**：openLogSheet（L1233/1234 等整段 HTML 含文案）、importSheet（L1610/1645/1648 等）、PDF 全系——迁移时必须把文案从 HTML 串里拆出来，且 `esc()` 与 `UH()` 不得叠加转义。
5. **heatCats 双宿主**（PDF + 记录页热力图共用，C-180~183）：改 key 需同步验证记录页热力图显示，不止 PDF。
6. **`core.fmt.min` 语境差异**：` 分钟` 出现在 4 个不同函数（durText/focusLogText/openLogSheet/pdfDay），语义同为"分钟单位后缀"，可合并为一个 key，但若未来某处需要独立措辞则拆分——实施时按「先合并、出问题再拆」处理。
7. **不确定项**：无。所有 242 条均已归类，不存在无法判断的候选。

---

## 五、迁移建议（供第二阶段参考）

| 项 | 值 |
|---|---|
| 预计迁移 | 167 处引用（131 唯一文本） |
| 新增 key | 约 105 个 |
| 复用 key | 26 个（覆盖约 43 处） |
| 排除合计 | 75 条（D 54 + F 21），另有 0 条日志/错误 |

建议按功能区域拆 **5 个实施小批**（每批独立跑全套测试 + 更新迁移文档）：

| 小批 | 范围 | 引用数 | 风险 |
|---|---|---:|---|
| B2-f-1 | 通用工具 + 头部 + 选择器（L115~197、912~919、1098、1159） | 30 | 低（多为复用星期 key） |
| B2-f-2 | 统一记录弹层 + 通用弹窗（L1233~1357） | 15 | 中（HTML 拆分多） |
| B2-f-3 | 配置导入预览面板（L1541~1672） | 44 | 中（文案最密集，逻辑联动多） |
| B2-f-4 | 恢复备份确认弹窗（L1916~1918） | 6 | 低 |
| B2-f-5 | PDF 报告 + 面板（L1957~2181） | 72 | 中高（量大，建议内部再分「报告正文 / 面板」两步提交） |

（CSV 区、saveFailText 映射、读取失败回调文案不迁，见 D/F 类清单。）

---

## 六、完成声明

- 已通读 core.js 全部 2183 行，242 条中文字符串全部归类，无遗漏、无未知项。
- 本阶段未修改 core.js、config、测试、迁移文档及任何其他模块；未提交、未推送。
- 等待审核后进入实施阶段。
