# Changelog

TbAi — the AI assistant add-in for twinBASIC. **新在上**：一次改动一条，写明改了什么、为什么改、怎么验证的。

版本是项目的（`Settings` 里 `project.versionMajor` / `Minor` / `Revision`，按 SemVer 写作 `Major.Minor.Revision`）。
改完 `.twin` 源码后，必须经 `sync-build.ps1` 走完整流水线（`impexp import` → tbbuild → 拷进
`%APPDATA%\twinBASIC\addins\win32|win64`），并重启 IDE 才会加载。

## 0.4.60 (2026-12-30)

### 对话输出区右键菜单仅保留「复制」和「全选」

- **改了什么**（`TbAiAddin.twin` `BridgeScript`）：
  - `sep(menu)` 返回分隔线节点，新增 `markEdit(node)` 为编辑专属项（撤销、重做、剪切、粘贴及两条分隔线）添加 `data-ctx-edit="1"` 标记。
  - 在 `contextmenu` 监听中兼容文本节点目标（`nodeType === 3` 时取 `parentNode`），并按 `inLog` 动态切换 `[data-ctx-edit]` 节点显示：对话输出区（`#tbaiChatLog`）仅显示「复制」「全选」，输入框（`#tbaiQuestion`）保留完整 6 项与两条分隔线。
- **为什么改**：对话输出区为只读内容，右键出现撤销、重做、剪切、粘贴及分隔线属于多余项。
- **怎么验证**：待填入实测结果。

## 0.4.59 (2026-12-30)

### 固定面板时保持原生标题栏高度不变

- **改了什么**：
  - `PanePin.js`（及重新生成的镜像 `mPanePinScript.twin`）：固定面板隐藏原生 `.codicon-close` 关闭按钮时，将 `display: none` 改为 `visibility: hidden !important` + `pointer-events: none !important`，不再改变 `display`，并新增 `restoreOne` 在取消固定、标题栏替换、实例注销、清理或空占位时准确恢复原来的 `visibility` / `pointer-events`（含优先级）；保留 `guard` 事件拦截作为双保险。
  - `test-pane-pin-041.mjs`：更新 mock `style` 为按属性保存 `{ value, priority }`，断言固定期间 `display` 始终不变且 `visibility`/`pointer-events` 按预期隐藏与恢复。
- **为什么改**：twinBASIC IDE 的 `.sectionHeader` 标题栏是 flex 行，其高度由右侧 `.codicon-close`（`height: 16px` + `margin: 2px 4px`）撑起；此前用 `display: none` 移出文档流后，标题栏会垂直塌陷变窄。
- **怎么验证**：已通过 `node --check PanePin.js`、`implement-pane-pin-041.mjs --generate`（内嵌镜像 `83` 行完全一致）与 `test-pane-pin-041.mjs`（`8/8` 通过，覆盖固定不改 `display`、`visibility`/`pointer-events` 隐藏与优先级还原、标题栏替换、临时拖拽、注销与空占位）；已使用 `D:\Desktop\twinBASIC_IDE_BETA_1062\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.59` 全量同步、`win32`/`win64` 串行编译（0 errors / 0 warnings）并安装至 `%APPDATA%\twinBASIC\addins`（`win32`: `4B91B262C8F6`，`win64`: `BBC053130CE9`）；待实机重启 twinBASIC IDE 复测。

## 0.4.58 (2026-12-30)

### 修复 `read_form` 偶发 30 秒超时：精准诊断、顺序打开、兼容不可见控件标准化尺寸与非致命回退

- **改了什么**：
  - `FormBridge.js`（及重新生成的镜像 `mFormBridgeScript.twin`）：
    - 新增 `invisibleControlNames`、`isNativeSizedControl`、`firstRetainsDiff`，在 `retainsExplicit` 中（同时用于 `tick()` 和 `capture()`）允许非 `Form` 的不可见控件与 `nativeSize` / `ComboBox` 控件接受设计器实时标准化后的正数 `Width`/`Height`（如 VB6 导入的 `Timer` 强制为 `27x27`），`Form` 根、普通控件与媒体字段仍保持严格校验，且差异时记录精确字段路径。
    - 新增 `availabilityReason` 与 `idleReason`，记录并透传精确阻塞原因至超时错误及 `verify*` 等待状态（保留 `timeout: form operation was not verified within 30 seconds` 前缀）。
    - `read_form` 改为先打开 `.twin` 并在其 Monaco 模型就绪后再打开 `.tbform`，消除异步 `gotFileData` 抢焦点导致设计器被隐藏的竞态。
    - 检测到 `resyncOverlay` 可见时每个 `read_form` 任务最多自动触发一次 `resyncButton.onclick()`；检测到 `progressBarInnerText` 为 `error 804` 时立即失败返回，不再空等 30 秒。
  - `TbAiAddin.twin`（`FormTimer_Timer` / `IsFatalReadFormFailure`）：仅对只读 `read_form` 且 `Not finished.Wrote`、动作未变且非致命错误（排除安全模式、工程切换、崩溃、桥处置/重启、取消）改为回传错误交由模型继续处理（受 `MAX_REPEAT_CALL_STREAK` 兜底）；写操作行为不变。
  - `test-form-bridge-030.mjs`：新增 4 组离线单元测试覆盖不可见控件尺寸与差异路径、精准超时诊断、顺序打开以及 `resyncOverlay`/`error 804`。
- **为什么改**：`FormBridge.js` 此前将所有等待条件静默 `return` 直至 30 秒超时，且 VB6 导入窗体（如含 `Timer` 的 `Form1.frm.twin`）首次打开易触发 `retainsExplicit` 死循环或 `.twin`/`.tbform` 异步抢焦点竞态，同时 `FormTimer_Timer` 将只读 `read_form` 超时按致命错误硬停整个会话。
- **怎么验证**：已通过 `node --check FormBridge.js`、`TbAiAddin.twin` 行尾/BOM 校验（CRLF 无 BOM、`bareLF=0`）、`implement-form-030.mjs --generate`、`audit-mirror-sync-0415.mjs`（`1314` 行一致、差异 `0`）、`check-embedded-044.mjs`（`165/165`）及离线测试全部通过：`test-form-bridge-030.mjs`（`115/115`，含 4 组新增 `read_form` 测试）、`test-compile-bridge-0450.mjs`（`5/5`）、`test-send-button-0452.mjs`（`6/6`）、`test-queue-card-0453.mjs`（`6/6`）、`test-i18n-0455.mjs`（`5/5`）；已使用 `D:\Desktop\twinBASIC_IDE_BETA_1062\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.58` 全量同步、`win32`/`win64` 串行编译（0 errors / 0 warnings）并安装至 `%APPDATA%\twinBASIC\addins`（`win32`: `175DFE2AA9EF`，`win64`: `2A2BB488B95C`）；待实机重启 twinBASIC IDE 复测。

## 0.4.57 (2026-12-30)

### 对话区支持文字光标与划选复制

- **改了什么**：
  - `sync-build.ps1`：改为从 `TbAiAddin\Sources` 拷贝 `*.twin`（并加非空校验），同步修正退役模块路径检查，防止构建脚本空拷贝并静默编入旧的 `TbAi.twinproj`。
  - `TbAiAddin.twin`：在 `BridgeScript` 注入 `#tbaiSelStyle`（强制 `#tbaiChatLog` 及其子元素 `user-select: text !important`、`cursor: text !important`，排除 `button`/`summary`/`tbaiCopy_` 并为 `tbaiCopy_` 设 `user-select: none`、`cursor: pointer`）；`BuildChatLogInto` 与 `BridgeScript` / `MutationObserver` 为 `#tbaiChatLog` 设置 `tabIndex = -1`、`outline: none`；`AddCopyButton` 补 `userSelect = "none"`；新增 Shadow DOM 选区读取 `getShadowSelection` / `getSelectedText` 与 `selectChatTarget`，在 `keydown` 捕获 `Ctrl+C`/`Ctrl+Insert`（输入框除外），右键菜单「复制」「全选」支持对话区；`copyText` 在 `navigator.clipboard.writeText` 异步失败时回退到 `copyFallback`（隐藏 `textarea` + `execCommand('copy')`）。
- **为什么改**：一方面 `sync-build.ps1` 原先扫描 `TbAiAddin\*.twin` 匹配为 0，导致 0.4.57 及后续对话区修改从未进入 `TbAi.twinproj` 和 `TbAi.dll`；另一方面 twinBASIC IDE 将带 `-webkit-user-select: none; cursor: default` 的 `styles.css` 链入面板 Shadow DOM，且 `#tbaiChatLog` 不可聚焦时 `Ctrl+C` 会被 IDE 全局按键抢占，原右键「复制/全选」与剪贴板回退在 Shadow DOM 下也不可靠。
- **怎么验证**：已验证 `TbAiAddin.twin` 为 CRLF 无 BOM、`BridgeScript` JS 语法通过（54,362 字节 / 921 行），离线 Node 测试全部通过（`test-send-button-0452` 6/6、`test-markdown-render-0449` 2 suites、`test-queue-card-0453` 6/6、`test-i18n-0455` 5/5）；已通过 `sync-build.ps1` 完成 `win32` 与 `win64` 串行编译（0 errors / 0 warnings）并安装至 `%APPDATA%\twinBASIC\addins`（`win32`: `75A32D3358C6`，`win64`: `7505B987355C`）；待实机重启 twinBASIC IDE 复测。

### 编译检查：IDE 自动改写缓冲区不再导致自动修复硬停

- **改了什么**（`TbAiAddin.twin` `IsFatalCompileFailure`）：`source changed after the tool write` 与 `document changed during compile check` 不再按致命错误处理，改走 `TryRecoverCompileCheckFailure` 软恢复（`SaveOnly` + 实时诊断回注 + 强制重新读取，最多 3 次）。Safe Mode、只读、换工程、崩溃、取消、`form changed after`/`form version or instance changed` 仍立即硬停。
- **为什么改**：BETA 1062 的 `main.js` 中 LSP `request_custom_applyEdit` 会在写入后通过 `pushEditOperations` 自动改大小写、补 `End` 块、整理空格，编译桥仅容忍 `)` 前空格，其余差异被判为源码被篡改而终止。
- **怎么验证**：仅静态核对（锚点唯一、CRLF 保持）；未在实机 IDE 复现或回放。窗体操作 `timeout: form operation was not verified within 30 seconds` 本版未改动，原因尚未取证。

## 0.4.56 (2026-12-08)

### API 密钥解密/加密警告去重与多语言本地化

- **警告去重（仅保留 1 条）**（`mConfig.twin`）：
  - 将原先逐个端点循环追加的 `mLastKeyWarning & message`（导致有 N 个旧端点解密失败就重复出现 N 段相同中文）改为按错误类型去重的状态槽（`mKeyDecryptFailed` / `mKeyEncryptFailed`），同类错误无论多少个端点触发都仅保留第 1 条提示。
- **动态多语言渲染与缺键平滑升级**（`mConfig.twin` / `mI18n.twin` / `TbAiAddin.twin`）：
  - `LastKeyWarning()` 改为运行时实时通过 `mI18n.T("config.keyDecryptFailed" / "config.keyEncryptFailed" / "config.keyInvalidHex" / "config.keyInvalidLength")` 按当前语言动态渲染；同步本地化 `SetPanePinned` / `SetLanguage` 写入失败提示；`Host_OnProjectLoaded` 先调用 `mI18n.Init` 再打印 `LastKeyWarning`。
  - 4 套语言包补充 `config.keyDecryptFailed`、`config.keyEncryptFailed` 等 6 个配置提示键（共 121 键），且 `mI18n.EnsureDefaultLanguageFiles()` 与 `LoadLanguage()` 会保留用户自定义修改的同时自动补全旧版语言文件中缺失的新内置键。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.56` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 error(s), 0 warning(s), 0 hint(s), 0 info`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `3602EF82DE4D276818C6397597D5953B11A52E47114D8E1D61635500549B4512`，`win64`: `E689BD49AE04B4520F3BEDCBE50CC05FFEA1237AB10621C836FBEE8C7D24C784`）；`impexp.mjs export` 归一化比对 22 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；`C:\Users\Administrator\AppData\Roaming\twinBASIC\language` 下 4 份语言包已增量合并至 121 键；10 项离线测试套件全部通过：`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）、`test-markdown-render-0449.mjs`（2 组）、`test-compile-bridge-0450.mjs`（`5/5`）、`test-send-button-0452.mjs`（`6/6`）、`test-queue-card-0453.mjs`（`6/6`）及更新后的 `test-i18n-0455.mjs`（`5/5 + 1b`，校验配置提示去重、非中文提示无汉字与多语言包完整性；未在实机 twinBASIC IDE GUI 中携带跨账户 DPAPI 密文重启验证实机显示）。

## 0.4.55 (2026-12-08)

### 顶栏增加界面语言切换与 `language` 外置多语言配置文件

- **顶栏语言按钮与实时切换**（`TbAiAddin.twin` `BuildPane` / `BridgeScript` / `RunBridgeAction`）：
  - 在顶部工具栏 `tbaiHistory`（历史会话）之后、`tbaiSettingsBtn`（设置）之前新增语言切换按钮 `tbaiLangBtn`（地球图标）及下拉选择面板 `#tbaiLangPanel`。
  - 选择语言后派发 `setlang|<code>`（运行中亦可切换，不中断当前任务），即时刷新 VB 端与前端脚本的界面文本、提示词、占位符、工作模式、思考强度、队列卡片、右键菜单与设置页。
- **外置 UTF-8 语言包目录与配置持久化**（`mI18n.twin` / `mConfig.twin`）：
  - 在 `TbAi.ini` 同级目录下自动创建 `language` 文件夹（`C:\Users\Administrator\AppData\Roaming\twinBASIC\language`），首次启动时若缺失则自动生成内置 UTF-8 JSON 语言包 `zh-CN.json`（简体中文）、`en-US.json`（English）、`zh-TW.json`（繁體中文）与 `ja-JP.json`（日本語），并保留用户手工修改或新增的自定义 `*.json` 语言文件；当前选中语言保存至 `TbAi.ini` `[General] Language`。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.55` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 error(s), 0 warning(s), 0 hint(s), 0 info`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `806C391F1C857E41B79AE92986A8B0AAF7F527E95E01BADB93E56CA95FC754FD`，`win64`: `8D4D7CBF74DDA2F99E9570371445B2901468F95D80460D38D51ECBA407110BD2`）；`impexp.mjs export` 归一化比对 22 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；`C:\Users\Administrator\AppData\Roaming\twinBASIC\language` 已生成 `zh-CN.json`、`en-US.json`、`zh-TW.json`、`ja-JP.json`（每份 `115` 键）；10 项离线测试套件全部通过：`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）、`test-markdown-render-0449.mjs`（2 组）、`test-compile-bridge-0450.mjs`（`5/5`）、`test-send-button-0452.mjs`（`6/6`）、`test-queue-card-0453.mjs`（`6/6`）及 `test-i18n-0455.mjs`（`5/5`，校验目录语言文件、顶栏按钮位置、`zh-CN`/`en-US` 实时切换、面板渲染及 XSS 防护；未在实机 twinBASIC IDE GUI 面板中点击语言按钮做端到端交互验证）。

## 0.4.54 (2026-12-08)

### 队列卡片「撤回」按钮改为「立即发送（→）」，点击直接插入对话执行

- **队列操作按钮升级**（`TbAiAddin.twin` `BridgeScript` / `RunBridgeAction` / `QueueSendNowItem`）：
  - `renderQueue()` 将队列项首个图标替换为右箭头（`Q_SEND_SVG` / `tbaiQSend_<id>`，提示 `"立即发送到对话"`），点击后派发 `queuesend` 至 `QueueSendNowItem`（保留行内「修改」与「删除」按钮及折叠开关，并抽取 `RecordUserMessageToTurn` 复用记录合并逻辑）。
  - **协议安全立即插入机制**：若当前正处于 `HttpWaiting` 或 `CompileWaiting`（非工具批次中间），`QueueSendNowItem` 立即移出队列项并更新气泡与 `mActiveTurn`、中断当前 HTTP 响应（已有流式半句时保留为气泡）或取消当前编译等待并采集实时诊断作为前置数据，随即以最新消息重新发起下一轮 `RunToolLoop`；若当前正处于 `FormWaiting`、`SourceReadSession` 或 `BatchCalls` 工具批次执行期间，则先把用户气泡插入对话视图并将 `user` 消息压入 `DeferredFeedback` 队列最前序列，严格等待正在运行的工具批次产出完整 `tool_result` 后立刻送入模型，绝不破坏 API 协议配对。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.54` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `52FAE5835FE2408B6653C3144A59FB6B9636F634E52A7CAF581483023420E837`，`win64`: `FDE11FAE80C1A114ECA56319D052386BA784FC36173479BF021F5BF93B80DA75`）；`impexp.mjs export` 归一化比对 21 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；9 项离线测试套件全部通过：`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）、`test-markdown-render-0449.mjs`（2 组）、`test-compile-bridge-0450.mjs`（`5/5`）、`test-send-button-0452.mjs`（`6/6`）及更新后的 `test-queue-card-0453.mjs`（`6/6`，验证 `tbaiQSend_` 右箭头按钮、`queuesend` 动作、行内编辑、删除与 XSS 防护；未在实机 twinBASIC IDE GUI 面板中点击 `→` 按钮做端到端交互验证）。

## 0.4.53 (2026-12-08)

### 队列消息面板：支持对未发送的插入消息进行修改、撤回与删除

- **队列卡片 UI（`#tbaiQueueCard`）与纯 DOM 交互**（`TbAiAddin.twin` `BuildPane` / `BridgeScript`）：
  - 在输入框（`#tbaiComposer`）上方新增 `#tbaiQueueCard`（数据由 `#tbaiQueueData` / `#tbaiQueueEditPayload` 驱动），仅在当前任务有排队消息时自动显示，并在顶部显示「队列消息 + 数量徽章 + 待智能体完成当前工作后发送」及折叠/展开切换（`tbaiQToggle`）。
  - 每条队列消息右侧提供 **撤回**（`queuerecall`：移出队列并把文本及附件恢复回输入框）、**修改**（行内展开编辑框并支持 `Enter` 保存 / `Esc` 取消，经 `queueedit` 更新内容）与 **删除**（`queuedel`：从队列移除）；全程使用 `createElement` + `textContent`，防止文本注入。
- **延后落库与安全送达（`QueuedUserEntry` / `FlushQueuedUserMessages`）**（`ToolLoopState.twin` / `TbAiAddin.twin`）：
  - `InsertMessageIntoRunningTask` 改为暂存包含文本与附件快照的 `QueuedUserEntry`（配自增 `NextQueueId`），不再提前写入 `ChatLog` 或 `mActiveTurn` 对话记录，确保送达前可随时修改、撤回或删除；当前轮的实时流式推理/正文展示亦不再被阻塞。
  - 在 `RunToolLoop` 的批边界及 `noToolCalls` 收尾前统一调用 `FlushQueuedUserMessages`，确认送入模型后才隐去队列卡片、写入正式用户气泡与 `mActiveTurn`、并清空队列。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.53` 全量同步、编译与安装（`win32` 首次构建启动超时后由脚本自动重试成功），`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `6B87BE63FC8F943527CE846D7DEDD1CE7378F609C221313F4CC5D8CFDE621073`，`win64`: `CE72934D959680EAAC8B831330E5A0ECC7640CB164044BAE8ACCC95241FA2903`）；`impexp.mjs export` 归一化比对 21 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；9 项离线测试套件全部通过：`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）、`test-markdown-render-0449.mjs`（2 组）、`test-compile-bridge-0450.mjs`（`5/5`）、`test-send-button-0452.mjs`（`6/6`）及 `test-queue-card-0453.mjs`（`6/6`，覆盖空队列隐藏、标题/徽章/三按钮渲染、行内修改保存与取消、撤回/删除动作、折叠展开及 XSS 文本防注入；未在实机 twinBASIC IDE GUI 面板中实际运行任务并操作队列卡片做端到端验证）。

## 0.4.52 (2026-12-08)

### 任务执行中支持输入文字动态切回发送模式，并支持中途插入新消息

- **即时页面端二态切换**（`TbAiAddin.twin` `BridgeScript` + `SetSendButtonStopMode`）：
  - `SetSendButtonStopMode` 通过 `SendButton.Properties.value = "running" | "idle"` 标记任务状态；前端页面脚本 `syncSendButton()`（绑定 `input`、`change`、`compositionend`、右键粘贴 `pasteInto` 及 `paneRefresh` 轮询）监听 `#tbaiQuestion` 文本与 `#tbaiAttachRow` 附件，当任务进行中且输入非空文字或存在附件时，毫秒级切回蓝色纸飞机发送样式（提示 `"插入消息到当前任务"`）；当草稿清空后立即恢复红色停止样式（提示 `"停止任务"`）。
  - VB 侧新增 `HasComposerDraft()` / `RefreshSendButtonUi()`，并在点击推荐问题（`SuggestClicked`）及增删/清空附件时保持同步。
- **运行中任务消息插入（`QueuedUserMessages`）**（`ToolLoopState.twin` / `TbAiAddin.twin`）：
  - `ToolLoopState` 新增 `QueuedUserMessages` 队列；任务执行期间点击发送或按 Enter 且存在草稿时，调用 `InsertMessageIntoRunningTask` 清空输入框并把用户补充文本与图片封装为 `AiMessage` 入队、即时插入聊天日志与新的等待回复气泡，并保留进 `mCurrentQuestion` / `mActiveTurn` 对话记录。
  - `RunToolLoop` 在工具批次结束后、新模型轮次前及纯文本结束前统一清空并注入 `QueuedUserMessages`（同步重置停滞/重复计数器）；`UpdateLiveStreamUi` 在队列非空时避免旧轮流式状态覆盖新等待气泡；无草稿点击按钮则维持直接终止任务（`CancelToolSession True`）。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.52` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `B01E67F15DEE4FC88DE825506E5D2FD8A36110D3C569978B18C30208F96FCF9C`，`win64`: `CD06E0EE10DF2B1009D3BDB737C068481856DDFBFA1469E66A9482EA6AED6C24`）；`impexp.mjs export` 归一化比对 21 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；8 项离线测试套件全部通过：`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）、`test-markdown-render-0449.mjs`（2 组）、`test-compile-bridge-0450.mjs`（`5/5`）及 `test-send-button-0452.mjs`（`6/6`，覆盖任务执行中按钮随草稿与附件在红停止/蓝发送间切换，以及任务结束后的状态恢复；未在实机 twinBASIC IDE GUI 面板中实际运行一轮长对话做端到端交互插入验证）。

## 0.4.51 (2026-12-08)

### 任务执行期间发送按钮切换为停止样式并支持直接终止任务

- **发送/停止按钮二态联动**（`TbAiAddin.twin`）：
  - `BuildPane` 将 `#tbaiSend` 引用保存至 `SendButton`，通过 `SetSendButtonStopMode` 统一维护按钮状态：空闲时显示蓝色纸飞机发送图标与提示 `"发送"`；任务执行期间（`SendClicked` 启动后及 `ShowCancelButton True`）切换为红色背景 + 圆角方形停止图标与提示 `"停止任务"`，并在任务结束、失败或取消时切回发送样式。
  - 新增 `IsTaskRunning()` 统一判定任务活跃状态；在 `RunBridgeAction` 中，任务执行期间点击 `#tbaiSend`（`action = "send"`）或 `cancelauto` 会直接调用 `CancelToolSession True` 终止任务并返回，不再触发 `SendClicked` 发送草稿或叠加提示；按 Enter 触发 `SendClicked` 时同样受 `IsTaskRunning()` 拦截，避免误发送。
  - `CancelAutoButton` 保持隐藏（保留 DOM 节点与 `cancelauto` 动作兼容），统一由主按钮承担停止交互；`CancelToolSession` 仅在确实写入过代码或修改过窗体时附加 `[编译检查]` 提醒。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.51` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `93F71EA2B40AA4642584DA237B05064EB18936C36B2EBD1C4EC8E213A9A4AAFE`，`win64`: `984EDE2D9CF36CD426AC76B9B0FB17FF4319AB0BB5151A12E31EA733D1781FD6`）；`impexp.mjs export` 归一化比对 21 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；7 项现有离线测试套件全部通过（`audit-mirror-sync-0415.mjs` `1167` 行一致、`check-embedded-044.mjs` `165/165`、`test-form-bridge-030.mjs` `111/111`、`test-bmp-decode-044.mjs` `11/11`、`test-pane-pin-041.mjs` `8/8`、`test-markdown-render-0449.mjs` 2 组、`test-compile-bridge-0450.mjs` `5/5`；未在实机 twinBASIC IDE GUI 面板中点击发送/停止按钮做端到端交互验证）。

## 0.4.50 (2026-12-08)

### 修复编译检查 30 秒超时与自动修复过早停止，增强全流程自动容错续跑

- **修复编译诊断桥接超时死锁**（`mCompile.twin` `BridgeScript`）：
  - 对齐 IDE `event_textDocument_publishDiagnostics` 协议，接受 `docVersion === 0` 或 `n.ideVersionId === 0` 的诊断推送并绑定 `nodeVersion`，消除全量编辑后版本号为 `0` 时 `records` 永远漏记的问题。
  - 在 `s.saved && servicesOK && progressIdle && !pending && sources > 0` 且无未决文件系统事务（`g_SessionFilesystemTransactions`）的空闲窗口下，于 Fast-Path（`directFresh`）之外增加连续 `>= 900ms` 稳定判定 `settledFresh`，彻底解决多文件工程增量编译仅推送改动文件或纯窗体修改不重推 `.twin` 诊断导致的 `"timeout: the current saved document did not receive complete diagnostics within 30 seconds"`。
- **自动修复全链路防误停与软恢复**（`TbAiAddin.twin` / `ToolLoopState.twin` / `mHttpStream.twin`）：
  - 在 `BeginCompileForSession` 与 `CompileTimer_Timer` 接入 `IsFatalCompileFailure` 与 `TryRecoverCompileCheckFailure`：对安全模式、只读模式、切换工程、崩溃记录、用户取消继续严格即停；对瞬态保存/诊断超时先执行 `SaveOnly` 与 `ReadLiveDiagnostics` 并将恢复摘要回注模型，最多连续软恢复 `3` 次（`MAX_COMPILE_SOFT_RECOVERIES`）。
  - 同一错误签名不再首次重复即暂停，改为累计 `SameDiagnosticStreak` 并注入纠偏升级提示，连续 `4` 次（`MAX_SAME_DIAG_STREAK`）完全无进展再暂停；批量并行工具调用每批最多计 `1` 次 `repeatStreak`（`BumpRepeatStreakOncePerBatch`，阈值提升至 `5` 轮），放宽上限（`MAX_TOOL_ROUNDS = 80`、`MAX_STALL_ROUNDS = 15`、`MAX_COMPILE_ATTEMPTS = 40`、`MAX_FAILED_REPAIR_CHECKS = 12`）。
  - `RunBridgeAction` 处理无害 UI 桥操作时同步刷新 `ActionBaseline`，避免用户点击复制/置顶/切换视图误触发 `FormActionChanged` 中断；`mHttpStream.StartAsync` 保底 `mMaxAttempts >= 2`，自动兜底单次网络/流式抖动。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.50` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `0E6078AE3CE6DF9980DC2B620003B0F054E41AE9DE838A690C71D70B824722D3`，`win64`: `625F0B824D3EDCF45CEB140A2CAB251C3DD9A95AD5BD4F7373F1B99589762502`）；`impexp.mjs export` 归一化比对 21 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；7 项离线测试套件全部通过：`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）、`test-markdown-render-0449.mjs`（2 组）及 `test-compile-bridge-0450.mjs`（5 组情景通过，覆盖 `docVersion === 0`、部分文件/空闲态 `settledFresh`、`statusProgressBar`/`servicesOK`/`projectIsDirty`/`g_SessionFilesystemTransactions` 失效拦截及跨请求 `idleKey` 隔离；未在实机 twinBASIC IDE GUI 面板中做真机端到端自动修复长对话回放）。

## 0.4.49 (2026-12-08)

### 流式推理摘要默认折叠 + 助手消息 Markdown 富文本渲染（保留原始 Markdown 复制）

- **流式推理摘要默认折叠**（`TbAiAddin.twin`）：
  - `EnsureLiveReasoningElements` 移除 `details.Properties.open = True` 并调整摘要提示为 `"推理摘要（推理中…）"`，流式推理期间默认仅展示折叠栏，点击左侧箭头即可随时展开/收起实时思考内容。
  - `UpdateLiveStreamUi` 仅在首次建立推理块时触发滚动，避免折叠状态下文本持续到达导致滚动抖动。
- **助手消息 Markdown 展示与原样复制分离**（`mMarkdownScript.twin` / `TbAiAddin.twin`）：
  - 新增纯 DOM 安全渲染脚本 `mMarkdownScript.twin`（零 `innerHTML` 拼接），支持流式增量及历史回放消息中的标题、粗体、行内代码、代码块（含未闭合流式围栏）、无序/有序列表、表格、引用及安全文本链接，自动适配亮/暗 IDE 主题，不再直接显示 `**` / `` ` `` / `#` / ```` ``` ```` 等原始语法符号，并保护 `Form_Load` / `HsbVolume.*` 等 VB 标识符不被误转为斜体。
  - 助手气泡采用双层子节点结构：隐藏的 `tbaiRaw_<seq>` 保存模型原始 Markdown 文本（`mLastBubbleText` 写入目标），可见的 `tbaiText_<seq>` 展示渲染后的排版 DOM；复制按钮（`bubbleText`）优先通过 `__tbaiReadRawText` 读取 `tbaiRaw_`，保证点复制时仍获得完整的原始 Markdown 文本。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.49` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `DB7F9BFA02FDB988AC7BBA5C5B24596E72AA8380A2B81A293C84C259C710A9A5`，`win64`: `474FCFB036858D87DC10822860088B6DA482A9E6D7C91D99F07C4A2FC04E605A`）；`impexp.mjs export` 归一化比对 21 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）及 `test-markdown-render-0449.mjs`（2 组 Markdown 排版与原样复制/XSS 测试）全部通过（未在实机 IDE GUI 面板中做真机交互截图回放）。

## 0.4.48 (2026-12-08)

### `add_form_control` 支持 Common Controls（`ProgressBar`/`Slider` 等）与项目实时工具箱控件

- **扩展内置控件与动态工具箱解析**（`FormBridge.js` / `mFormTools.twin` / `TbAiAddin.twin` / `mContext.twin`）：
  - 在 `FormBridge.js` 中补全 twinBASIC BETA 1052 `WinNativeCommonCtls` / `VB` / `WebView2Package` 包内 11 种常用设计期控件的真实 CLSID：`ProgressBar`、`Slider`、`DTPicker`、`ImageList`、`ListView`、`MonthView`、`TreeView`、`UpDown`、`CheckMark`、`QRCode`、`WebView2`（总计 31 种内置控件，同时支持作为顶层控件或 `Frame` 子控件放置）。
  - 新增 `resolveControlType(type, designer, isChild)`：在保持 `Form`/`MDIForm`/`Report`/`UserControl`/`PropertyPage`/`Menu`/`MultiFrame` 严格禁止的前提下，优先从设计器实时 `designer.customControlsArray` 解析当前工程工具箱已启用的所有非窗体 Windows 控件及其真实 CLSID；若项目尚未在引用中开启 `[COMPILER PACKAGE] twinBASIC - Common Controls Compatibility Package`，返回清晰提示。
  - `read_form` 的返回摘要追加当前工程实时可用工具箱控件列表（`Available toolbox controls in this project:`），便于设计器由工具按需首次打开时也能同步看到工具箱列表；`mFormTools.twin` 放开顶层与子控件 `type` 的硬编码 20 项 `enum` 限制并列出完整内置控件说明。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.48` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `CC403E2EA74AF60C9E094C1930185EAF71CED78A8DFC6AEE15E8EFF48B1EDF9A`，`win64`: `7393785E514EC32E7054C594701EA5A3AFFE9C6198254A4830143881883413F2`）；`impexp.mjs export` 归一化比对 20 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；`audit-mirror-sync-0415.mjs`（`1167` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`111/111`，含 31 种内置控件、`ProgressBar`/`Slider` 顶层与 `Frame` 子控件、未启用包引用报错引导、`customControlsArray` 动态工具箱解析）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）全部通过（未在实机 BETA 1052 GUI 窗体设计器中运行端到端操作回放）。

## 0.4.47 (2026-12-08)

### 兼容 twinBASIC BETA 1045+（修复 BETA 1052 窗体桥版本拦截）

- **窗体设计器桥版本号兼容**（`FormBridge.js` / `mFormBridgeScript.twin` / `sync-build.ps1`）：
  - `FormBridge.js` 的 `readiness()` 原先用精确正则 `/(?:^|[^0-9])1045(?:[^0-9]|$)/` 校验 `tbVersionInfo`，导致升级至 `twinBASIC IDE BETA 1052` 后报错 `form bridge requires twinBASIC BETA1045`。已改为提取 BETA 版本号并校验 `>= 1045`，同时展示实际版本字符串；在 `applyEdit` / `applyRemove` 补充前置校验 `prepareForMultipleChangeProperties` 与 `handleMultipleChangeProperties`。
  - `sync-build.ps1` 不再硬编码 BETA 1045 路径，改为默认自动探测最高版本 `D:\Desktop\twinBASIC_IDE_BETA_*\twinBASIC.exe`（并支持 `-Ide` 参数覆盖）；`test-form-bridge-030.mjs` 新增 BETA 1052 / 1045 / 1044 版本校验离线测试。
- **怎么验证**：使用 `D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe` 通过 `sync-build.ps1` 完成 `0.4.47` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `FCAF5B4CBA324A229B01A1487982545293C0BB272575F522099F3FCE833D82E8`，`win64`: `B078EE046B1A8F04EE695F4B95563B17A0E40A69B718A039AAE32F0D654FAE75`）；`impexp.mjs export` 归一化比对 20 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；`audit-mirror-sync-0415.mjs`（`1099` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`97/97`，含 `BETA 1052` / `BETA 1045` / `BETA 1044` 版本门控测试）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）全部通过（未在实机 BETA 1052 GUI 窗体设计器内运行端到端操作回放）。

## 0.4.46 (2026-12-07)

### 数据文件目录迁移至 `%APPDATA%\twinBASIC\`

- **统一配置与历史目录**（`mConfig.twin` / `mHistoryStore.twin`）：
  - `mConfig.IniPath()` 改为优先解析至 `%APPDATA%\twinBASIC\TbAi.ini`（仅在 `%APPDATA%` 环境变量为空时回退 `<IDE>\addins\TbAi.ini`），并将旧目录迁移判断抽出为 `MigrateLegacyIniIfNeeded`；`EnsureIniFolder` 改为递归创建父目录。
  - `mHistoryStore.HistoryPath()` 与 `AttachmentDirectory()` 自动随 `IniPath()` 落至 `%APPDATA%\twinBASIC\TbAiHistory.json` 与 `%APPDATA%\twinBASIC\TbAiHistory.attachments\`；新增 `MigrateLegacyHistoryIfNeeded`（从 `<IDE>\addins\` 或 `%APPDATA%\twinBASIC\addins\` 自动无损迁移历史记录及 `.dataurl` 附件到新路径）。
  - 磁盘存量文件（`TbAi.ini`、`TbAiHistory.json`、`TbAiHistory.attachments` 及 `0.4.30` 起已退役的 `TbAiLayout.json`）已从 `D:\Desktop\twinBASIC_IDE_BETA_1045\addins\` 完整移动至 `C:\Users\Administrator\AppData\Roaming\twinBASIC\`。
- **怎么验证**：通过 `sync-build.ps1` 完成 `0.4.46` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `919F24B9674219D25B204540FD947DBF024EDFC34D43A30C8232470DB215239A`，`win64`: `6540DE24765B39CEEFB5333C42F996E23AD1365DDE52CD2EC52C00487ABD905E`）；`impexp.mjs export` 归一化比对 20 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；核对 `C:\Users\Administrator\AppData\Roaming\twinBASIC\` 已包含 4 个迁移项目且 `D:\Desktop\twinBASIC_IDE_BETA_1045\addins\` 仅保留 `win32` / `win64`（未在实机 IDE GUI 中开启界面测试启动读取）。

## 0.4.45 (2026-12-07)

### P2-A + P2-B 异步非阻塞传输与四协议实时流式输出

- **P2-A 异步非阻塞 HTTP 与秒级即时取消**（`mHttpStream.twin` / `mAiClient.twin` / `ToolLoopState.twin` / `TbAiAddin.twin`）：
  - `RunToolLoop` 不再阻塞调用同步 `StartRequest`，改为通过 `BeginSessionHttpRequest` + `HttpTimer`（`80ms` STA 轮询）异步推进每轮请求与无工具降级重发，等待模型期间 IDE 界面、工具栏与编辑器保持流畅响应。
  - 退避重试（`429` / `5xx` 指数退避）改为 `STATE_BACKOFF` 定时器状态机，彻底移除 IDE 主线程上的阻塞 `Sleep`。
  - 取消按钮、新建会话、切换模式/工程、或关闭面板触发 `CancelHttpRequest`，立即 `TerminateProcess`（流式通道）或 `Abort`（WinHTTP 异步通道）。
- **P2-B 四协议真流式 SSE 与内置安全退路**（`mConfig.twin` / `mAiClient.twin` / `mHttpStream.twin` / `TbAiAddin.twin`）：
  - 主流式通道在配置不超过 `512 KB` 时通过 `CreateProcessW`（`CREATE_NO_WINDOW`）调用系统内置 `curl.exe --config -` 与匿名管道实时读取增量响应；配置与请求体完全经标准输入管道写入，命令行参数不暴露密钥，不落盘任何临时文件；超出 `512 KB`、缺少 `curl.exe`、启动失败或服务端返回非 SSE 响应时自动回退至 P2-A 异步 `WinHTTP`（`WaitForResponse(0)`）。
  - `AiEndpoint` 新增 `StreamRequestUrl`（Gemini 使用 `:streamGenerateContent?alt=sse`）与密钥脱敏支持；`BuildBody` 新增 `enableStream` 支持 `openai`、`openai-responses`、`anthropic`/`claude`、`gemini` 四协议流式增量解析、分段 UTF-8 跨块还原、`thinking` / `signature` / `redacted_thinking` / `thoughtSignature` 保留，以及统一的 `FinalizeParsedAnswer` 后处理。
  - `TbAiAddin` 新增节流实时 UI 更新（`UpdateLiveStreamUi`），实时渲染流式推理块（`<details open>`）、正文文本增量与已等待秒数，并在轮次结束时平滑切换为最终汇总结果。
- **怎么验证**：通过 `sync-build.ps1` 完成 `0.4.45` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `8A4D913DF14FB1D656FB77B4716713DFFEDC19BF7A1A81ED17B2F142D7A52CF0`，`win64`: `035A143929239B4C0CF75324593ED2047139A93173F88F4C8E5F2E766194790C`）；`impexp.mjs export` 归一化比对 20 份 `.twin` 文件差异为 `0`、`LOOP_AS_NEW_HITS = 0`；`audit-mirror-sync-0415.mjs`（`1096` 行一致）、`check-embedded-044.mjs`（`165/165`）、`test-form-bridge-030.mjs`（`96/96`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）及 5 组本地回环 `curl.exe --config -` 管道流式实测（OpenAI 分块汉字 UTF-8/工具调用、Anthropic `thinking_delta`/`signature_delta`/`redacted_thinking`/`input_json_delta`、Responses、Gemini `thoughtSignature`、HTTP `429`）全部通过（未在实机 IDE GUI 会话中录制端到端回放）。

## 0.4.44 (2026-12-07)

### P1 功能与质量提升：工程探索、实时诊断、唯一锚点与历史瘦身

- **实时编译诊断工具 `get_diagnostics`**（`mCompile.twin` / `mTools.twin` / `TbAiAddin.twin`）：
  - `mCompile.BridgeScript` 在诊断计数或编译代次变化时将最新诊断摘要同步至 `#tbaiCompileState.title`，新增 `mCompile.ReadLiveDiagnostics`（带 3 处出错行 `±5` 行源码上下文切片，上限 3000 字符），模型无需先试探性改代码即可主动检查当前工程错误与警告。
- **跨文件工程搜索 `search_project` 与分段带行号 `read_file`**（`mContext.twin` / `mTools.twin` / `TbAiAddin.twin`）：
  - 新增 `mContext.ReadProjectSourceText`（优先读取未保存的活编辑器缓冲，未打开时回退虚拟文件系统 `File.Text`）与 `mContext.ListWritableSourcePaths`。
  - 新增只读工具 `search_project(query, case_sensitive, path_prefix)`（最多返回 40 条 `<path>:<line>: <text>` 匹配）。
  - `read_file` 新增可选参数 `start_line` / `end_line` 并在 `FormatReadForModel` 输出展示行号（`N: `，上限 36000 字符，超长附带续读提示）；编辑器精确写状态 `session.ReadText` 仍保留原始无行号源码，互不污染。
- **多处锚点唯一性保护与历史读取瘦身**（`mTools.twin` / `mAiClient.twin` / `TbAiAddin.twin`）：
  - `FindAnchor` 新增 `PopulateMatchMultiplicity`，当 `find_text` / `after_text` 在文件中出现多于 1 次时原子拒绝写入并回传匹配次数与前 6 处行号，防止误改第一处命中；`AnchorHint` 对误把展示行号 `N: ` 抄进锚点的情况给出明确纠正提示。
  - `AiMessage` 新增本地元数据字段，`CompleteSourceRead` 通过 `CompactSupersededReads` 将同一文件已被新写入或完整重读取代的历史长 `read_file` 结果压缩为简短占位摘要，控制长对话上下文膨胀。
- **怎么验证**：通过 `sync-build.ps1` 完成 `0.4.44` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `D233905B549B...`，`win64`: `1D12D8C73AD0...`）；`impexp.mjs export` 归一化比对差异为 `0`；全仓库 `.twin` 循环内 `Dim ... As New` 扫描命中为 `0`；`audit-mirror-sync-0415.mjs`（`1096` 行一致，差异 `0`）与 `check-embedded-044.mjs`（`165/165`）通过；离线测试 `test-form-bridge-030.mjs`（`96/96`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）全部通过（无实机 IDE 运行期端到端回放）。

## 0.4.43 (2026-12-07)

### P0 性能优化：提速与首轮编译通过率提升

- **首轮免重复 `read_file` 与编译后保留读写态**（`AiContext.twin` / `mContext.twin` / `TbAiAddin.twin`）：
  - 当整份活跃源码未截断附带给模型时，`mContext.Build` 填充 `PreReadPath`，`SeedPreReadState` 在工具会话首轮直接授权 `replace_text` / `insert_text` / `delete_text`，省去首轮多余的 `read_file` 往返。
  - `CompileTimer_Timer` 收到新鲜源码快照后将校验通过的 `checked.SourcePath` / `checked.SourceText` 同步回 `ActiveToolSession.HasRead`、`ReadPath` 与 `ReadText`，后续修复报错无需先绕一轮 `read_file`。
- **固定工具清单与 Anthropic Prompt Caching**（`mTools.twin` / `mAiClient.twin` / `TbAiAddin.twin`）：
  - 新增 `mTools.AllToolsJson`，`MODE_ALLOW` 全程发送固定顺序的 8 工具清单，不再在读写阶段间切换 schema；移除已退场的 `ReadToolsJsonWithForm` 与 `WriteToolsJson`。
  - Anthropic 协议请求为 `system` 块、最后一个工具定义以及最后一轮非空 `user` 消息块自动附加 `cache_control: {"type": "ephemeral"}`；若遇到严格/旧版代理返回带 `cache_control` 或 `system` string 错误的 HTTP 400/422，则自动降级无缓存结构重试一次。
- **默认工程全局视图、报错代码切片与冲突提示清理**（`mContext.twin` / `mCompile.twin` / `TbAiAddin.twin`）：
  - `mContext.Build` 默认附带受上限保护的项目源码/窗体清单（最多 120 个文件 / 6000 字符），并从虚拟工程 `Settings` 读取 `BuildType`、`OptionExplicit` 与引用列表摘要写入 `ProjectMeta`；移除未再使用的 `WantsProjectScope`。
  - `mCompile.ResultForModel` 为编译报错文件自动抽取最多 3 处 `>>` 标记的出错行前后 6 行源码上下文切片。
  - `BuildSystemPrompt` 补齐 `PtrSafe` / `LongPtr` / `ByRef` 默认语义 / `AscW` 无符号归一化提示，并在 `MODE_ALLOW` 下移除与工具直改相冲突的“ready to paste”指令，且将 `ModeInstruction` 统一收拢进 `SystemPrompt`。
- **怎么验证**：通过 `sync-build.ps1` 完成 `0.4.43` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `7EB76E747454...`，`win64`: `BF03D38EF7B0...`）；`impexp.mjs export` 归一化比对差异为 `0`；全仓库 `.twin` 循环内 `Dim ... As New` 扫描命中为 `0`；`audit-mirror-sync-0415.mjs`（`1096` 行一致，差异 `0`）与 `check-embedded-044.mjs`（`165/165`）通过；离线测试 `test-form-bridge-030.mjs`（`96/96`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）全部通过（无实机 IDE 运行期端到端回放）。

## 0.4.42 (2026-12-07)

### 第二轮全量缺陷修复（#1–#14）

- **历史回放与循环 `As New` 变量提升修复**（`TbAiAddin.twin`）：
  - `ReplayHistory` 将 `Dim replayTurn As New ConversationTurn` 移出循环改为每轮 `Set replayTurn = New ConversationTurn`，避免 twinBASIC 隐式提升导致每条回放轮次覆写同一对象；并在回放结束后设置 `mHasConversation = True` 与 `LastAnswer`。
  - 消除 `RunToolLoop` 内 `Dim closingNote As New AiMessage` 与 `AppendConversationHistory` 内 `Dim sendHistoryImages As New Collection` 的循环内 `As New` 提升隐患。
- **端点配置弹窗原子保存与状态提示**（`TbAiAddin.twin`）：
  - `LoadSettingsIntoView` 在新建端点模式下将隐藏字段 `ModelId` 置空，避免刷新模型列表或空模型时残留默认 `auto/glm-5.3-flash`。
  - `SaveSettingsFields` 先完成所有数值解析、必填项与重名校验再写入 `endpoint`，且在 `mConfig.Save` 失败时完整回滚字段；`ReportSettingsStatus` 在编辑弹窗打开时同步写入 `TestStatusBox`；`TestClicked` 保留 `mFormIsNew` 状态以免测试后取消仍残留条目。
- **多协议工具协议与零参数调用兼容性**（`mAiClient.twin` / `mTools.twin`）：
  - `AiResult` / `ParseAnswer` 保存 Anthropic `thinking` 与 `redacted_thinking` 原始块并在多轮回传时置于 `assistant.content` 首位；`AiToolCall` 保存 Gemini `thoughtSignature`（及 `thought_signature` 别名）并在 `functionCall` part 原样回传。
  - 新增 `NativeMessagesJson` / `NativeRawParts`，为 Anthropic 与 Gemini 合并连续同角色消息（多条 `tool_result`/`functionResponse` 与相邻 `user` 消息合并为单轮）；为 OpenAI 聊天协议通过 `CleanOpenAiRawTurn` 过滤内部 `_` 元数据字段。
  - `ReadToolCalls`、`ResolveReadTarget` 与 `Run` 对省略/`null`/空字符串的零参数工具调用（如 `read_file{}`、`read_form{}`）统一按 `"{}"` 处理。
  - `ParseAnswer` 仅在不存在 `choices`/`candidates`/`output`/`content[]` 响应体时将顶层 `"message"` 视为错误。
- **同轮多写入工具批处理与撤销链**（`TbAiAddin.twin` / `ToolLoopState.twin`）：
  - `ToolLoopState` 新增 `BatchWrote`，`RunToolLoop` 在整批 `BatchCalls` 全部调度完成后再失效 `hasRead` 并触发 `BeginCompileForSession`，使同批多次源码写入顺序执行并正确串联同文件批量 `Undo`。
- **JSON / INI / UTF-8 编解码与键密脱敏加固**（`mJson.twin` / `mConfig.twin` / `mAiClient.twin` / `mHistoryStore.twin`）：
  - `mJson.Parse` 校验根值后尾随非空白字符，`ParseValue` 字符串分支校验 `mParseFailed`，`mJson.Quote` 将负值 `AscW` 归一化至 `0..65535`，`mJson.Number` 修正 Windows `iLZero=0` 下 `.5`/`-.5` 缺失前导零问题。
  - `mConfig.IniEscape` 转义 `< 32` 控制字符；`IniUnescape` 改用 `TryParseHex4` 校验 4 位十六进制并按无符号码点经 `ChrW$` 解码，修复 `U+8000..U+FFFF` 中文解码失败。
  - `Utf8DecodeBytes`（`mAiClient.twin`、`mHistoryStore.twin`）严格校验多字节延续位 `(b And &HC0&) = &H80&` 与过长编码，遇非法/截断字节仅步进 1 字节，防止吞掉后续 JSON/ASCII 定界符。
  - `RedactEndpointSecrets` 先脱敏完整 `RequestUrl()` / `ModelsUrl()` / `BaseUrl`（含去尾斜杠与首尾空白）再脱敏 `ApiKey`，避免 Gemini 查询串 `?key=` 仅部分替换导致 URL 泄露。
- **前端生命周期、附件/上下文与窗体辅助工具修复**（`TbAiAddin.twin` / `mFilePicker.twin` / `mAttachments.twin` / `mContext.twin` / `mFormTools.twin` / `FormBridge.js`）：
  - `BridgeScript` 通过 `window.__tbaiCleanup` 与 `!root.isConnected || (root.host && !root.host.isConnected)` 清理旧 `#tbaiCtxMenu`、全局 `mousedown` 监听及 `paneRefresh` 定时器。
  - `mFilePicker` 图像过滤器补充 `*.webp`，`mAttachments.IsTextExtension` 补充 `.tbform`，`RawImageDataUrl` 先取文件名再检查扩展名。
  - `mContext.Build` 在选区为空回退全文时将 `result.Scope` 更新为 `SCOPE_FILE`。
  - `mFormTools.CompanionTwinOfOpenDesigner` 跳过 `CodeEditor` 继续扫描打开的 `.tbform`；`Poll` 补充 `remove_form_control` 失败提示；`WriteToolDef` 为 Frame `children` 对齐 `CHILD_TYPES` 全部 19 种控件及 `align`/`margin`/`row`/`rows`/`x1..y2` 参数；`FormBridge.js` 对 Frame 子控件按父 Frame `one` 而非外层窗体计算语义布局。
  - 移除 `TbAiAddin.twin` 中未调用的死代码 `HasAttachment`。
- **复查加固与构建流水线稳健性**（`TbAiAddin.twin` / `mAiClient.twin` / `sync-build.ps1`）：
  - `RunToolLoop` 抽取 `AppendAssistantToolTurn`（无工具拒答分支同步保留 `NativeThinkingBlocksJson`）与 `StartDeferredBatchCompile`，缩短主过程体量；`BridgeScript` 的 `paneRefresh` 补齐 `!root` 防护；`CleanOpenAiRawTurn` 补齐 `calls.Kind = "array"` 校验。
  - `sync-build.ps1` 为 `tbbuild.mjs --build` 增加启动超时（`timeout: the build did not start`）最多 3 次有限重试。
- **怎么验证**：通过 `sync-build.ps1` 完成 `0.4.42` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `926845518A54...`，`win64`: `4C99FDF5FC1E...`）；`impexp.mjs export` 归一化比对差异为 `0`；`audit-mirror-sync-0415.mjs`（`1096` 行一致，差异 `0`）与 `check-embedded-044.mjs`（`165/165`）通过；离线测试 `test-form-bridge-030.mjs`（`96/96`）、`test-bmp-decode-044.mjs`（`11/11`）、`test-pane-pin-041.mjs`（`8/8`）全部通过（无实机 IDE 运行期端到端回放）。

## 0.4.41 (2026-12-07)

### 低优先级问题修复与未使用代码清理（#12–#15）

- **4 字节 UTF-8 解码与首轮历史写盘**（`mAiClient.twin` / `mHistoryStore.twin`）：
  - `Utf8DecodeBytes` 新增 `Utf16UnitChar` 辅助函数，将 `&H10000..&H10FFFF`（如 Emoji）正确解码为 UTF-16 高低代理对，不再损坏为 `"?"`；同时对孤立代理项码点与越界码点输出 `"?"`。
  - `mHistoryStore.Append` 调用 `EnsureHistoryFolder` / `EnsureDirectory` 先确保历史文件所在目录存在，避免全新环境尚未保存配置前首次聊天记录历史失败。
- **工具循环停滞与重复计数修正**（`TbAiAddin.twin`）：
  - `RunToolLoop` 不再在调用 `mFormTools.BeginOperation` 之前提前清零 `RoundsSinceProgress`，改为在 `FormTimer_Timer` 确认 `finished.Wrote` 成功后再清零。
  - `BatchOfferedCall` 拒绝未提供工具时同步记录活动、递增 `repeatStreak` / `session.RepeatStreak`，并在连续 3 次时终止循环。
- **残留未使用代码清理**（`TbAiAddin.twin` / `mTools.twin`）：
  - 清理 `mTools.FormToolsJson`、`mTools.ToolsJson`，以及 `TbAiAddin.twin` 中未使用的 `ShowResult`、`ShowFailure`、`WriteAnswerIntoEditor`、`ParseEditOps`、`ApplyEditOps`、`AddOption`、`AddImageThumb`、`DataUrlOf`、`MimeOf`、`Base64Of` 与仅为其服务的 `mAllowAutoWrite`/`LastWrittenTo`。
- **怎么验证**：通过 `sync-build.ps1` 完成 `0.4.41` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `352105CEBAC8...`，`win64`: `EBBB704DD795...`）；`impexp.mjs export` 归一化比对差异为 `0`；`audit-mirror-sync-0415.mjs` 与 `check-embedded-044.mjs` 通过；离线测试 `test-form-bridge-030.mjs`（96/96）、`test-bmp-decode-044.mjs`（11/11）、`test-pane-pin-041.mjs`（8/8）全部通过（无实机 IDE 运行期端到端回放）。

## 0.4.40 (2026-12-07)

### 高/中优先级缺陷批量修复（共 11 项）

- **工具调用与协议解析**（`mAiClient.twin`）：
  - `ReadToolCalls` 支持 `"tool_calls"` / `"output"` / `"content"` 显式为 `null`（不再抛出 `structured call container must be an array`）。
  - `BuildGeminiBody` 在启用高思考预算时保证 `maxOutputTokens`（默认 8192，必要时自动抬升为 `thinkingBudget + 8192`）严格大于 `thinkingBudget`。
  - `ParseAnswer` 在无工具调用且响应体无可识别文本答案时填充 `result.Body` 与 `result.Failure`；`StartRequest` 区分未发起 HTTP 请求的前置异常（如 `BuildBody` 失败），保留脱敏错误而非误报响应格式无效。
  - `ParseModelIds` 对 `Nothing` 或非对象根节点（如数组/标量 JSON）安全返回空集合，避免对象变量未设置错误。
  - `IsTextToolCall` 通过 `HasTextToolCallSuffix` 收紧散文末尾代码块判定（仅带标签协议豁免散文前缀），并为 `IsBareCallExpression`、`BalancedJsonBrackets`、`IsPythonicCallList` 补齐引号/括号成对校验，避免代码片段中的普通调用误判。
- **JSON 解析器收紧**（`mJson.twin`）：
  - 为 `ParseValue`、`ParseObject`、`ParseArray`、`ParseString`、`ParseNumber` 补齐严格语法校验与失败标志（`mParseFailed`），拒绝非 JSON 输入回退成数字 `0` 或死循环，改用区域无关 `Val()` 与严格数字文法解析，`At()` 先校验非负整数下标。
- **配置读写与密钥保护**（`mConfig.twin` / `TbAiAddin.twin`）：
  - `DecryptApiKey` 校验 `cbData` 并通过 `hasOutBlob` 确保异常路径释放 DPAPI 内存；加载阶段若旧密钥解密失败，`mConfig.Save` 在用户尚未输入新密钥前保留原 `UnrecoveredKeyBlob`，并通过 `Host_OnProjectLoaded`、`BuildPane`、`LoadSettingsIntoView`、`SaveClicked`、`RenameTo`、`SetThinking` 显式暴露 `LastKeyWarning()` 与 `SaveSucceeded`。
  - `LoadIni` 新增 `SetIniValue` 覆盖重复键，避免 Key 457 中止配置载入；`Retries` 解析改为带范围校验（`0..100`）的 `TryRetries`。
- **工具参数、历史索引与界面状态一致性**（`mTools.twin` / `mHistoryStore.twin` / `TbAiAddin.twin` / `sync-build.ps1`）：
  - `replace_text` / `insert_text` / `delete_text` 校验元素类型为对象且必填字段为字符串；批量 `insert_text` 在 `text` 为空时仍校验 `after_text` 锚点。
  - `mHistoryStore.LoadIndex` 将标题 `q` 中的换行归一为空格并裁剪空白，防止多行提问拆行污染历史列表。
  - `BridgeScript` 端点列表 `renderList` 用 `data-cur` 属性替代循环 `var cur` 闭包；`Pane_OnClose` 补齐 28 个 UI 元素/集合引用释放；端点增删改切同步 `UpdateModelChip`、`UpdateThinkingChip` 与清空 `ModelData`；`SendClicked` 先验证端点、上下文与附件后再清空输入框并新建对话；`sync-build.ps1` 在 `D:\tb\doc\scripts` 缺失时回退至本地 `.scratch\tbdoc-harness-af163e\scripts`。
- **怎么验证**：通过 `sync-build.ps1` 完成 `0.4.40` 全量同步、编译与安装，`tbbuild.mjs` 复测 `win32`/`win64` 均为 `0 errors / 0 warnings / 0 hints / 0 infos`；发布包与 `%APPDATA%\twinBASIC\addins` 的 SHA-256 哈希一致（`win32`: `1ABE4D312EE5...`，`win64`: `8CAD941C6646...`）；`impexp.mjs export` 归一化比对差异为 `0`；`audit-mirror-sync-0415.mjs` 与 `check-embedded-044.mjs` 通过；离线测试 `test-form-bridge-030.mjs`（96/96）、`test-bmp-decode-044.mjs`（11/11）、`test-pane-pin-041.mjs`（8/8）全部通过（无实机 IDE 运行期端到端回放）。

## 0.4.39 (2026-12-02)

### API 密钥落盘加密 + 上游错误原文脱敏

- 问题现象：`TbAi.ini` 里 `ApiKey` 一直只经 `IniEscape`（只转义非ASCII字符）保存，是纯文本，任何能读到该文件的人/备份/支持包都能直接看到密钥。另外，`DescribeFailure`/`DescribeError`/`ParseAnswer` 把上游响应体原文（`parts.Upstream`/`result.Body`/`errorText`）原样显示并写进历史记录；只有连接阶段失败的 `TransportFailure` 做过密钥/地址脱敏，HTTP 错误响应体和"200但答案不可用"这两类路径都没有脱敏，服务端如果在错误文本里回显了请求（代理配置错误、网关把 Authorization 头打进错误信息等）就会把密钥原样写进聊天气泡和 `TbAiHistory.json`。
- 根因：`Save()`/`Load()`/`WriteIniFromValues()` 从一开始就没有加密这一层；`DescribeFailure`/`DescribeError`/`ParseAnswer` 从未接收 `endpoint` 参数，无法引用密钥做替换，`TransportFailure` 的脱敏逻辑完全是它自己局部的，没有被其它路径复用。
- 改了什么：
  - `mConfig.twin` 新增 `ProtectApiKey`/`DecryptApiKey`（基于 Windows DPAPI `CryptProtectData`/`CryptUnprotectData`，密钥绑定当前 Windows 用户账户，不额外引入自管密码/熵——自管的额外密码本身解决不了"同一账户下任何代码都能调用DPAPI解密"这个问题，只会多一个同样难存放的新秘密）。加密后的值带 `dpapi1$` 前缀存入 INI；没有该前缀的值被当作旧版本遗留的纯文本原样读取，完全向后兼容，不需要用户手动迁移——下次保存设置时自动变成加密存储。加解密失败（DPAPI 调用失败、换了 Windows 账户导致解不开）都不会导致密钥丢失或吞掉异常：加密失败退回明文保存（行为不变），解密失败返回空字符串（而不是乱码密文）并通过新的 `LastKeyWarning()` 暴露给界面，提示用户需要重新输入。
  - `Save()`/`WriteIniFromValues()` 写 `ApiKey` 前都先过 `ProtectApiKey`；`Load()` 读 `ApiKey` 后都先过 `DecryptApiKey`。
  - `mAiClient.twin` 把 `TransportFailure` 原来内联的脱敏逻辑拆成公用的 `RedactEndpointSecrets(text, endpoint)`（替换密钥原文、`RequestUrl()`/`ModelsUrl()`/`BaseUrl`，并归一化换行），`TransportFailure` 改为调用它。`DescribeFailure`/`DescribeError`/`ParseAnswer` 都新增可选 `endpoint` 形参，三者所有写入 `Upstream`/`Body`/`errorText` 的地方都先过 `RedactEndpointSecrets`；`StartRequest`/`ListModels` 两处调用点都补上 `endpoint` 实参。`StatusFailureText` 本来就只用 `parts.Own`/`parts.Status`，不碰 `Upstream`，未改动。
  - 没有改动：登录框 UI（已有 `type="password"` 遮罩）、密钥通过网络发送的方式（Authorization 头不变）、历史记录清理机制（仍是独立的中优先级事项，未处理）。
- 怎么验证：对 `mConfig.twin`/`mAiClient.twin` 做了静态核验（函数级 `Dim` 重名扫描、`Function`/`Sub`/`Type` 配对计数、奇数引号行扫描，均正常），确认 `ApiKey`/`DescribeFailure`/`DescribeError`/`ParseAnswer`/`ListModels` 的每一处调用点都已经传入新参数、`.bak` 历史备份文件未被误改。**本次改动仅做过静态核验，未经真机编译和实际 DPAPI 加解密往返测试**，需要用户跑一次 `sync-build.ps1` 构建安装、重启 IDE 后手动验证：①保存一个端点后直接打开 `TbAi.ini` 确认 `ApiKey` 字段是 `dpapi1$` 开头的十六进制而不是原密钥；②重启 IDE 后该端点的密钥能正常载入使用（往返不丢失、不报警告）；③故意把端点地址配错触发一次连接/HTTP错误，确认聊天气泡和 `TbAiHistory.json` 里的错误原文不包含真实密钥。

## 0.4.38 (2026-12-02)

- 分离编译检查总量和失败修复额度；首次错误建立基线，成功检查不扣失败额度。同一错误集合只移动行列时仍视为停滞。
- 到限暂停；点击「继续修复」会建立新执行回合，从当前工程重新读取，不重放旧调用。编译通过仍以本次新鲜零错误诊断为准。

## 0.4.37 (2026-12-02)

- 聊天活动与回复增高时，在底部附近自动跟随；手动上滚后保留位置，回到底部附近恢复跟随。显式回放历史仍定位到底部。
- 双架构构建安装；在真实 WebView 中注入活动和回复增量，核验贴底跟随、手动上滚保持、回底恢复以及新建聊天替换日志后继续跟随。`verify-protocol-0434.mjs scroll` 通过，测试配置及布局恢复核验通过。

## 0.4.36 (2026-12-02)

- 窗体工具 `children` 和 `controls` 的 `minItems` 改为 JSON 整数，避免严格校验工具定义的接口拒绝请求。
- 工具请求降级前保留首个 HTTP 状态及固定原因分类（思考内容回传、工具参数结构、工具选择、未知）；不回显上游原文。不改变工具权限或协议配置。

- 验证：win32/win64 已链接并安装。本机模拟端点实收请求验证三个数组位置的 `minItems` 均为数字；真实 IDE 的只读源码调用及工具结果回传通过。模拟 HTTP 400 验证固定原因先于无工具重发显示、活动区不出现上游测试标记；配置、历史、布局及注册表恢复核验通过。实际 DeepSeek 端点需用户复测。

## 0.4.35 (2026-12-02)

- 在活动区显示每次模型请求实际序列化的工具数量、是否包含两种读取工具、HTTP 状态、解析调用数和结束类别；区分同一轮的无工具降级及预算收尾。仅显示固定诊断，不执行文本调用、不更改授权或工具集合。
- 取证事实来自**实际序列化后的请求体**：工具计数与 read_file/read_form 是否存在取自真正写入 body 的那份工具定义（此前只数内部数组，非Chat协议下与body不一致）。降级请求单独标注为「无工具降级」，降级前先提示「首轮工具请求被拒：将重发一次不带工具的请求」。
- 验证：双架构构建0 errors/0 warnings，最终安装哈希win32 `C1C1D6EBD9B8`、win64 `DF3A82B1D469`。新增plain（带5工具但零调用）与fallback（首轮400→无工具重发）两场：面板活动逐字等于mock实际收到的请求事实与顺序。既有协议13场、源码读取与只读拒写回归通过；每场INI/history/layout/pending原字节与注册表恢复核验通过。
- 本版只提供可核对的事实，**不判断真实端点为何不调用工具**；下次复现时，活动区第一行即可区分「插件没给工具」与「给了工具但模型没调用」。

## 0.4.34 (2026-12-01)

### 工具协议适配与最小诊断

- 用户收到文本工具调用纠正失败提示；该提示不足以判定上游不支持工具。Chat请求tools/tool_choice:auto形状已核，真实端点原响应尚未取证，不将mock结果当作现场根因证明。
- 代码确定缺口：三种非Chat协议未转换工具定义及RawJson工具往返；Responses未读取output function_call。修复目标为按协议序列化并以call_id/id匹配真实结构化调用，不执行DSML文本。
- 诊断只记录实际工具计数、解析调用数量、白名单结束原因与纠正次数，不存源码/密钥/图片或原始响应。截断响应必须在工具分发前拒绝执行，不盲目重试。
- 完成：最终0.4.34双架构构建0 errors/0 warnings，安装/发布哈希win32 `30FC594B53EF`、win64 `B79892D45DAE`一致。NativeToolsJson及NativeRawTurn转换三非Chat协议，Responses纯function_call可识别；Gemini真实native id回传，本地合成id不发上游；mJson实际布尔Kind=bool，动态发现并修复boolean错配。Anthropic输出上限调整为严格大于thinking budget。
- 最终DLL上verify-protocol-0434.mjs十三场均pass：Chat/Anthropic/Gemini有id及无id/Responses真实read_file完整往返各HTTP2；Chat finish null/未知正常；Chat length、Anthropic max_tokens、Responses incomplete分别HTTP1停止无执行；文本调用HTTP2后明确纠正耗尽；缺名称/重复id整批拒绝HTTP1。每场live源码和packed所有文件不变，INI/history/layout/pending原字节及注册表恢复核验均0清理失败。
- 独立审查抓到缺name静默skip/重复id/Geminiid丢失/Anthropicbudget矛盾并修正复核；固定错误映射不回显原响应。上一整组中断遗留锁和mock配置，已按持久清单哈希验证后恢复、确认PID退出再清锁，随后最终13场重跑通过。
- 限制：真实用户Chat端点仍未捕获响应结构，不能由非Chat修复推断其现场根因；提供的新固定诊断可供下次报告。本机mock仅确定性响应，测试关闭扩展思考；Anthropic/Gemini现代推理工具轮opaque signature块尚未完整保留，不能宣称所有推理路由兼容。旧版权限及队列不放宽，未执行文本调用。

---

## 0.4.33 (2026-12-01)

### 可靠源码读取：精确文件绑定与有界异步等待

- 用户现场仍出现模型声称未读到源码并要求手工提供；截图不能证明本轮实际调用，不能仅据回答归因为读工具故障。
- 本轮目标：read_file在宿主线程发起打开后让出控制权，以Timer等待精确目标编辑器可读，读取实时buffer而非磁盘旧版；明确缺路径/打开中/超时/空值状态，不授予盲写权限。
- 保留已有批次队列、只读模式及读后写全文校验；异步完成只回原call id一次，不新增模型请求；取消/切工程/切模式后不能恢复旧读取。
- 当前工作区已含独立0.4.32变更，本次备份保存现场原状，不覆盖或假称其已验证。
- 完成：最终分别构建 win32/win64（0 errors / 0 warnings、LINKER SUCCESS），版本0.04.0033，安装哈希 `3E2789B6ABA2` / `A2BEDC1C7FD6`。sync-build导入已完成，但自动Build多次未启动；采用同一已同步容器的显式 --keep --show 构建，保存每架构DLL后安装并核hash。
- verify-source-0433.mjs强制TBAI_EXPECT_VERSION=0.04.0033，designer/opened/multi/dirty/invalid/empty/cancel七场均pass：仅设计器、未开源码、双编辑器精确目标、脏buffer而非磁盘、非法路径、空读无写权限、等待时取消后10秒无晚到请求。每场所有packed文件字节不变、INI/history/layout/pending原字节与注册表恢复核验通过。原测试代理提前运行旧32的结果仅为基线，不计新版证据。
- 计划模式只读8项拒写回归、批次tail写后读取与compiler反馈消息顺序回归通过。独立静态审查通过；完成处理异常已补独立OnError明确收尾，避免claim回执后悬挂。
- 实际边界：计时依赖宿主Timer调度，非硬实时8.1秒保证；稳定空文本仍无法证明空文件与SDK未就绪，返回明确error且不授权写。未实现模型无calls时自动纠正一轮/强制读取，仅记录offered/call阶段和未请求工具事实；因此不保证每种真实端点模型会主动调用。切工程/切模式由guard静态复核，真机仅覆盖取消，未单独触发切工程/模式。
- 既有写工具仍按活动编辑器路径+全文校验，可能安全拒绝某些精确读后的写入，本轮未扩大写选择目标。

---

## 0.4.32 (2026-12-01)

### 代码/窗体多处修改场景容易撞上 16 轮硬顶；代码编辑工具无批量模式；主流模型文本工具调用未被识别（已扩展到 9 种格式，含第三张截图的 XML 子标签变体）；带推理摘要的回答复制按钮永久隐形；每轮对话各占一条历史记录

- 问题现象（用户实测）：改一个窗体控件要逐个"读表单→加控件→编译检查"，一批控件没加完预算先用尽；改播放器项目多处代码（统一控件名、新增状态变量、音量联动、列表操作等）时，模型在编译失败后仍硬调已被收回的 `replace_text`，连续 3 次被拒后停止；另一次任务本身在正常推进，仍被 16 轮硬顶直接打断，模型报告"本轮请求里没有暴露任何工具"。另有用户截图：模型把 `read_form` 写成 `<tool_call>read_form({"path": "Form1.twin"})</tool_call>` 这种纯文本，混在"推理摘要"里；插件把它当成普通文字答案（状态显示 answered (with reasoning)），工具从未真正执行，用户以为任务在推进，实际什么都没发生。第二张截图进一步显示：真实端点吐出的是 `<| |DSML| | calls>`（竖线写成两道、各处多一个空格），且前面还带着一段正常的推理说明文字（"Let me check the designer file first..."）再接call块，两种都未被原判断逻辑识别。另外用户反馈：带"推理摘要"的回答气泡，鼠标悬停右下角看不到复制按钮，但移到按钮实际所在位置鼠标确实会变手型并弹出"复制这条消息"提示——按钮本身存在且可点，只是视觉上一直透明。另需求：每次发送就新增一条历史记录，同一话题（同一次聊天，从打开/新建对话到下一次新建对话之前）里的多轮应合并显示为 1 条，只有明确新建会话才另起一条。第三张截图又是一种全新写法：`<tool_use><tool_name>read_file</tool_name><parameters><path>Form1.twin</path></parameters></tool_use>`——外层标签、内部用独立子标签分装函数名和参数，和前四种已识别的格式（DSML、`<tool_call>`、`<function=>`、`[TOOL_CALLS]`）均不同，当时也未被识别。随后搜索了主流推理框架（SGLang/llama.cpp 等）实际维护的 parser 列表，发现业界普遍要处理 7+ 种变体，当时还缺 Llama-4/3.2 的"pythonic"调用列表、Salesforce xLAM/Hammer 裸 JSON 数组、Gemma 的非对称标签、以及 Qwen3-Coder 系列的逐参数 XML 共 4 种。
- 根因：（1）`add_form_control` 只能一次创建一个顶层控件，`children` 批量仅限 Frame 内部；（2）`replace_text`/`insert_text`/`delete_text` 同样没有批量模式，每处修改都要求先 `read_file` 再写，多处修改迅速消耗轮数；（3）`MAX_TOOL_ROUNDS` 既当"总预算"又当"卡死探测器"用，一个任务哪怕每轮都在真实推进，到第 16 轮也会被强制收尾；（4）`IsTextToolCall`（判断模型是否把工具调用写成了死文字、需要触发协议纠正）最初只识别 `<|dsml|...|>` 这一种包装格式、要求竖线恰好一道，也要求整段回答从头到尾只能是调用块本身——不认 Qwen/Hermes 系列常用的 `<tool_call>name(args)</tool_call>`，不认双竖线变体，也不认"先说明意图再紧跟调用"这种更常见的真实使用模式，命中这些情况时协议纠正机制从未被触发。随后真机又出现第五种写法（`<tool_use>`/`<tool_name>`/`<parameters>` 三层子标签），同样不在当时任何检测器的识别范围内。对照业界 parser 列表后确认还缺 4 种常见格式的识别。（5）页面脚本的悬停显隐逻辑只认 `tbaiMsg_` 这一种气泡 ID 前缀（`AppendChatBubble` 用的，覆盖用户消息和无工具的简单回答），但凡走过工具循环、可能带推理摘要的助手回答，气泡走的是另一套结构（`AppendPendingAssistantTurn`），真实 ID 前缀是 `tbaiTurnBubble_`，悬停事件沿父节点上溯时永远匹配不到，`opacity` 永远不会被设成 1；按钮元素、点击复制逻辑和 `title`/`cursor` 样式均未受影响，所以按钮依然可点、依然显示提示，只是看不见。（6）`mHistoryStore.Append` 原本每次调用都在历史索引里新增一条"seq|问题"行，没有任何机制把同一次聊天的多轮识别为同一话题，于是每条用户消息都单独占一条历史记录，列表很快被同一个话题的多条记录淹没。
- 改了什么：
  1. **`add_form_control` 支持顶层批量**：新增 `controls` 参数（1-8 个顶层控件一次提交，可包含自己的 `children`），与现有单控件写法互斥；`FormBridge.js`（`validateControl`/`apply`/`verify`）与镜像、`mFormTools.twin` 的工具 Schema 同步。
  2. **`replace_text`/`insert_text`/`delete_text` 支持批量 `edits`**：每个工具新增 `edits` 数组（1-8 项，字段形状与原单次调用一致），按顺序对同一份文本依次应用，前一处的查找锚点基于后一处修改前的最新文本；任一项未匹配整次调用全部不写入（原子性），报错标明第几项失败。与顶层单次写法互斥。
  3. **轮数判断从"总数硬顶"改为"停滞感知"**：`MAX_TOOL_ROUNDS` 从 16 调到 60，只作为成本兜底；新增 `session.RoundsSinceProgress` 计数器与 `MAX_STALL_ROUNDS = 10`，仅在连续 10 轮都没有任何真实推进（成功写入文件，或成功派发一次窗体改动类工具，不含纯 `read_form`）时才强制收尾，真实推进中的长任务不再被无辜打断；`repeatStreak >= 3`（完全重复调用检测）保持不变，两者并行而非替代。
  4. **`IsTextToolCall` 扩展到四种主流文本工具调用格式**：拆成独立检测函数并按序尝试，互不干扰（`compact` 按值传递，一种检测失败不影响下一种）：
     - `IsDsmlTextToolCall`：原有 `<|dsml|...|>` 逻辑，原样保留。
     - `IsTaggedTextToolCall`：识别 `<tool_call>`/`<tool_calls>`/`<function_call>`/`<function_calls>` 包裹，内容可以是 JSON 对象（`{"name":..,"arguments":..}`，Hermes 常见形态）或裸函数调用表达式（`标识符(参数)`，本次真机截图实测到的 Qwen 形态）。
     - `IsLlamaFunctionTag`（新增）：识别 Llama 3.1+/vLLM 常用的 `<function=名字>{json}</function>`——名字写在开标签的 `=` 后面，不在 JSON 体内，与上一种不同。
     - `IsMistralToolCallsTag`（新增）：识别 Mistral/Mixtral 的 `[TOOL_CALLS] [{"name":..,"arguments":..}, ...]`——裸标记后紧跟一个 JSON 数组，用括号配平做轻量结构校验（不是真正的 JSON 解析，和全文件一贯做法一致）。
     - 锚定规则按真机截图反馈放宽为"结尾匹配"：调用块前面可以有任意说明性文字（如"Let me check the designer file first..."），但调用块必须是整段回答的最后一部分，后面不能再接别的内容；每种格式各自的 `Is*` 判断函数保持不变（仍是"从给定位置到结尾必须恰好是完整调用块"），新增的 `EndsWith*` 系列函数负责在正文中定位各格式开头标记的每个出现位置，逐一截出后缀交给对应的 `Is*` 判断，命中即返回（单个标记最多尝试 256 次，防止病态重复文本拖慢检测）。解释性文字中间举例提到调用语法、但后面还有其他内容，不会被误判；原来"整段即是调用块"的严格场景仍被覆盖（标记出现在原文位置 1 时等价于旧逻辑）。刻意不识别 ReAct 风格的 `Action: name[args]` 和 Llama 的 `<|python_tag|>`：两者缺少独特的收尾界定符，和普通文字/代码的边界太模糊，误伤真实回答的风险高于漏检一次文本调用。
     - 新增双竖线归一化：真机截图显示端点把 `<|DSML|calls>` 写成了 `<||DSML||calls>`（疑似聊天界面把字面竖线当 Markdown 表格分隔符渲染导致，但不管起因，文本本身确实是双竖线），在四种检测前统一把连续多个 `|` 折叠成一个；其余三种格式的标记不含 `|`，不受影响。
     - 命中任意一种均复用既有的协议纠正提示，不新增判断分支或改变下游行为。
     - **第五种格式**：`IsToolUseTag`/`LooksLikeToolUseBody`/`EndsWithToolUseTag`，识别 `<tool_use><tool_name>名字</tool_name>[<parameters>..</parameters>]</tool_use>`——函数名和参数分装在独立子标签里，和前四种的内层写法都不同；`<tool_name>` 内容校验规则与 Qwen 裸调用的函数名校验一致（字母/下划线开头，后续字母数字下划线），`<parameters>` 可以整体省略（无参调用），出现时同样只做形状校验、不解析内容；同样走"结尾匹配"锚定，前面可以有任意说明文字。
     - **第六种格式（新增）**：`IsPythonicCallList`/`IsBareCallExpression`/`EndsWithPythonicCallList`，识别 Llama-4/Llama-3.2 的"pythonic"调用列表 `[fn(arg=val), fn2(), ...]`——方括号内按顶层逗号（深度感知，不会被调用自身的括号/中括号/花括号打断）切分成若干项，每一项必须是裸的 `标识符(参数)` 调用表达式，没有例外；**风险提示**：`[` 是非常常见的字符（普通数组、Markdown 链接、引用编号等到处都有），这个检测器要扫描文本里每一处 `[`，比其他检测器（标记都很罕见）天然承担更高的误判面——靠"每一项必须严格是调用表达式"和"结尾匹配锚定"两条收紧，已用 Python 模拟测试过 Markdown 链接、引用编号 `[1]`、普通颜色列表 `[red, green, blue]` 均不误判，但残留风险比其他检测器更高，如实记录于此。
     - **第七种格式（新增）**：`IsXlamToolArray`/`EndsWithXlamToolArray`，识别 Salesforce xLAM/Hammer 的裸 JSON 数组 `[{"name":..,"arguments":..}, ...]`——和 Mistral 的区别是**没有** `[TOOL_CALLS]` 这种独特前置标记，纯粹靠数组本身的形状识别；**风险提示**：同样扫描每一处 `[`，且没有任何前置标记兜底，是本次新增里风险最高的一个——用括号配平 + 同时要求 `"name":` 和 `"arguments":` 两个键都出现（比 Mistral 只要求 `"name":` 更严格）来收紧，但一段恰好同形状的 JSON 示例文本仍可能被误判，已如实记录，未来如果真机观察到误判需要优先复查这一个。
     - **第八种格式（新增）**：`IsGemmaToolCall`/`EndsWithGemmaToolCall`，识别 Gemma 的内联调用标记——开标签 `<|tool_call>`、闭标签 `<tool_call|>`，注意两者不是对称的 `<tag>`/`</tag>` 形式（竖线位置相反），这是从资料原样抄录的真实写法，不是手误；内部形状校验复用已有的 `LooksLikeCallBody`（JSON 对象带 `name` 键，或裸调用表达式）。
     - **第九种格式（新增）**：`IsQwenCoderToolCall`/`IsQwenCoderFunctionBody`/`EndsWithQwenCoderToolCall`，识别 Qwen3-Coder/3.5/3.6、Nemotron-3-Nano、Step-3.5-Flash 共用的逐参数 XML：外层 `<tool_call>` 包一层 `<function=名字>`，内部是零个或多个 `<parameter=键>值</parameter>` 子标签（不是 JSON），必须严格跟到 `</function>` 结尾、不能有多余内容；这是在已有的 Llama `<function=>` 格式外面又包了一层 `<tool_call>`、内部从 JSON 体换成逐参数子标签，结构不同所以单独写了检测器，不是复用 `IsLlamaFunctionTag`。
     - **IBM Granite 4 的"无引号 JSON"格式未实现**：搜索结果只给出了格式名称（"unquoted-JSON"），没有给出任何具体样例可供照抄；按本文件一贯原则（每个检测器都必须有真实观察到的样本或有完整示例的文档可依据，从不凭空猜测格式），这次没有实现，留待拿到确认样例后再补。
  5. **悬停显隐逻辑同时认两种气泡 ID 前缀**：新增页面脚本小函数 `tbaiIsHoverBubble`，`mouseover`/`mouseout` 两处都改为调用它，判定逻辑从"仅 `tbaiMsg_` 前缀"扩成"`tbaiMsg_` 或 `tbaiTurnBubble_` 前缀之一"；不改按钮创建、点击复制、样式本身，只修复"该出现时没出现"这一处判断。
  6. **同一话题的多轮合并为一条历史记录**：`mHistoryStore.Append` 磁盘格式不变（仍是每轮一行 JSON Lines，零改写风险），只新增一个可选的 `session`（话题 id）字段；真正的合并发生在读取侧：
     - `LoadIndex`（渲染历史列表用）：把 `session` 相同的行收进同一条记录，用该话题**第一轮**的问题当标签；判定"同一个 `session`"时记住**整份文件里出现过的所有 session id**，而不要求彼此紧邻——否则"回放一个旧话题并继续聊"这个场景会被遗漏（继续聊产生的新一行永远写在文件末尾，中间可能已经插入了别的、不相关的话题，不再和原话题的行紧邻）。用 Python 对等移植了一遍完整逻辑并模拟了这个场景，确认旧写法会产生一条游离的新记录、新写法能正确合并。
     - `LoadEntry`（回放用）：从话题首行往后扫描到文件末尾，只认 `session` 匹配的行、跳过不匹配的行（不再"遇到第一个不匹配就停"），同样是为了正确跨越中间插入的别的话题；单个话题最多回放 300 轮（`MAX_GROUP_TURNS`），防御性上限。
     - `Append`/`LoadIndex`/`LoadEntry` 对没有 `session` 字段的旧记录（历史遗留数据）完全透明——每行仍各自是独立一条记录，行为和改动前完全一致。
     - `HistoryEntry` 新增 `Session`、`Turns`（`HistoryTurn` 列表）字段；`Q`/`A`/`Images`/`AttachmentText` 这几个原有标量字段保留，代表话题第一轮，不影响其他潜在读者。
  7. **`TbAiAddin` 侧的会话边界与续聊语义**：新增 `mHistorySessionId`/`mHistorySessionFirstSeq`，在三个"新话题"边界清零：关闭面板（`Pane_OnClose`）、新建对话（`NewChat`）、回放一条**遗留单轮**历史（无 `session`）。`SaveHistory` 第一轮时铸造新 `session` id 并在列表里新增一行；同一话题的后续轮次复用同一 id，不再新增行。`ReplayHistory` 改为重建话题的**全部**轮次（而非只显示第一轮），并在回放一个**本身已有 `session`** 的话题时直接沿用它的 id——这样"回放旧话题再继续聊"会接着长在同一条记录里，而回放的是遗留单轮记录时，继续聊会开一个全新话题（不回头改写磁盘上的旧行，规避任何就地改写风险）。
  8. 顺带修复：设置面板"测试连通性"失败时文案过长挤变形"保存"/"测试连通性"按钮（两按钮加 `flex-shrink:0`+`white-space:nowrap`，状态文本改为自身区域折行）；模型列表刷新重试预算从最多 8 次/15s 降到 3 次/1s 起步（避免端点限流时整个 IDE 卡数分钟）；连通性测试不再直接复用聊天超时（单独限制在 20s 内，避免用户为慢模型设的长聊天超时把这个诊断性点击也拖住）。
- 怎么验证：真机构建（win32/win64）通过，且 `verify-anchor-0425.mjs`/`verify-budget-0418.mjs` 等既有回归套件全部 pass 后方可发布；批量 `controls`/`edits` 两个新参数需补充离线契约测试（互斥校验、顺序应用、原子失败）和一次真机多控件/多处代码编辑的端到端验证；停滞计数器需验证"持续真实推进的长任务不中断"与"换着说法但不落地的任务仍被停"两个方向；九种文本工具调用检测各需补充一条真实/模拟样例（Hermes JSON 体、Qwen 裸调用、Llama `<function=>`、Mistral `[TOOL_CALLS]`、`<tool_use>` 三层子标签——已用真机截图原文验证过模拟逻辑；pythonic 调用列表、xLAM 裸数组、Gemma 非对称标签、Qwen3-Coder 逐参数 XML 这四种新增的目前只有 Python 对等移植的模拟测试，尚无真实端点样本），其中 pythonic 与 xLAM 两个检测器需格外关注真机误判反馈（风险已在改了什么一节标注），以及"前置说明文字+结尾调用块应命中"、"中间举例+结尾仍有其他内容不应命中"、双竖线归一化三类专项边界测试（已用 Python 移植等价逻辑模拟验证这三类通过，尚未在真机 twinBASIC 环境复核）；悬停显隐修复需在真机验证"用户消息"、"无工具简单回答"、"带推理摘要的工具循环回答"三类气泡悬停均能正确显示/隐藏复制按钮，本次仅静态核对了字符串拼接结构，未执行页面脚本。 历史合并功能需真机验证：①单轮新话题仍是 1 行 1 记录；②同一话题连续多轮只在列表里占 1 条，回放能看到全部轮次；③回放一条遗留单轮记录后继续聊，开出的是新的第 2 条记录，原记录不变；④回放一个已分组话题后继续聊，新轮次合并进同一条记录——即使期间穿插过其他话题（这是用 Python 模拟发现并修复的真实设计缺陷，务必覆盖）；⑤历史文件在 IDE 重启后重新加载，分组结果与运行中保持一致。本次这几点均只在 Python 里移植等价逻辑模拟验证过，尚未跑过真实的 twinBASIC 编译和 IDE。首次 `sync-build.ps1` 构建失败于 `win32 (exit 5)`：诊断为空、errors/warnings 均为 0，失败原因是 `the build did not start within 10 s -- is a dialog open?`，即 IDE 构建流程本身的一个弹窗/环境问题，与本次源码改动无关，尚未重跑验证。本次会话内未执行成功的真机构建或自动化回归，发布前必须补齐。

---

## 0.4.31 (2026-12-01)

### 历史截图持久化与继续对话重新发送

- 历史旧格式只保存q/a，无法回放截图。新记录把实际发送的PNG/JPEG图片副本保存到历史同级TbAiHistory.attachments，JSONL仅保存随机文件名引用，不保存原图路径；保留旧纯文字记录兼容。
- 回放恢复图片缩略图/大图与原用户消息Images；继续对话在既有有界历史窗口内将恢复的图片提供给模型，不再被较早轮清理逻辑立即抹除。
- 单张/数量/总量限制复用发送侧，落盘与重读均验证；缺失损坏图片明确告警而不破坏文字回放。固定目录与纯basename限制，不从历史记录读取任意本地路径。
- 附件是本地持续保存的数据，继承父目录权限，不宣称独立私有ACL；不会自动删除旧附件。旧记录从未保存的截图不能还原。
- 完成验证：最终双架构安装 win32 `6DB0041F969D`、win64 `A59AB305A91E`，安装/发布哈希一致。verify-history-images-0431.mjs：positive 7项/3请求、corrupt 6项/2请求、boundary 7项/3请求均pass，清理0失败。真实IDE关闭重启后缩略图解码、大图精确dataURL、连续两次续问wire原图MIME/base64均核实；缺图保留文字且告警；8图回放加连续两轮8图请求≤16/64MiB，旧图省略明确提示。
- 独立复审发现图片预算叠加High已修并实测：历史图片累计≤8/32MiB，为当前8图预留；缺图告警真机曾失败，改为局部累计再显式赋回HistoryEntry后通过复测与复审。测试原配置/历史/布局/注册表及原sidecar字节恢复核验通过，无测试IDE或锁残留。
- 构建按钮被已安装浮动面板遮挡，隔离精确DLL后原流水线成功；原DLL hold副本保留供回滚，不将未生成产物的构建误报成功。测试仅模型响应为本地确定性模拟，不保证每种真实端点都支持图像输入。

---

## 0.4.30 (2026-12-01)

### 窗体工具串行批次与名称冲突

- 用户截图：同轮 read_file/read_form 被全批拒绝；删除后添加控件被 name collides with source identifier/member 拦截并终止。
- 名称检查目标：不再以所有单词当作声明；注释、字符串与普通引用不构成冲突，实际源码声明与现有控件重名仍拒绝，不自动删除或改名源码。
- 调度目标：模型原批次只记录一次 assistant 调用，逐调用串行回执；异步窗体/编译恢复继续队列而非额外请求模型。保持原请求提供的工具权限、只读限制及快照失效规则。
- 错误恢复目标：仅桥明确确认未产生修改的预校验错误可回模型修正；部分写入、超时、解析或状态不确定仍停止。
- 完成验证：双架构构建安装 win32 `084DA590CF14`、win64 `82FFEB953E4B`，安装/发布哈希一致；构建证据 build-batch-0430-show.log。独立静态审查发现的编译反馈插入未齐tool结果之间的High已修为DeferredFeedback批末追加并复审通过。
- 真机测试：basic（双读HTTP2）、full（重名失败恢复及刷新后添加HTTP4）、recreate（删除后源码引用保留并同名重建HTTP4）、tail（写后队列读取HTTP3且compiler反馈位于全体tool结果后）均pass；三只读模式basic及计划模式8项写调用整批拒绝回归pass。所有测试独立夹具+本机假端点，源码与布局按readProject精确校验，INI/历史原字节及注册表恢复验证通过，无测试IDE/锁残留。
- 离线桥VM 96/0；声明扫描不是完整语言解析器，局部Dim/Static及预处理未激活声明仍保守视为冲突。生命周期/unknown或部分写失败不继续剩余队列、不自动回滚；未把硬停场景未投递的call伪造为成功。真实模型是否选择同样步骤不由mock保证。
- 两次隐藏构建报告built:null且无诊断，不能当作成功；可见IDE流水线最终产生并安装上述DLL。

---

## 0.4.29 (2026-12-01)

### 计划、目标与手动模式提供只读探索工具

- 根因：三种模式此前完全不发送工具；当前编辑器上下文为空时模型无从主动读取源码。计划模式不允许写入，不应因此禁止读取。
- 三种模式进入有界工具循环，每轮仅提供 read_file / read_form；读取成功后仍保持只读阶段，可继续读取其它源文件与窗体。
- 会话捕获模式与只读能力，分发前拒绝所有非读调用（混合批次全部不执行、每个 id 独立回执）。窗体异步恢复与响应返回后重新核对会话/模式；保存编译入口独立拒绝只读会话。
- 验证完成：0.4.29 双架构构建安装（win32 6BD76A2561D5，win64 09CECDF1228D）。verify-readonly-0429.mjs 对 0/1/2 三模式均 pass:true、各 9 项：真实 read_file → 8 个修改/保存/编译调用整批逐 id 拒绝 → 真实 read_form → 总结；每次请求只含两只读工具，live 源码/窗体状态与 packed 两文件原字节不变，INI/历史逐字节和注册表恢复核验通过。允许模式 DSML 恢复场景 1 回归通过。独立静态审查未发现新增阻塞写入/保存路径。mock 只替代模型决策，不代表真实端点一定按同样顺序调用工具。

---

## 0.4.28 (2026-11-30)

### 识别未被执行的 DSML 文本调用，避免误报回答完成

- 用户历史第 61 条把读取 Form1.twin 的 DSML 调用标记存成了回答，没有读取结果。当前解析器只接受结构化工具调用，无调用时工具循环直接结束；历史不含原始请求/响应，不能据此断定是上游模板还是请求适配导致。
- 修复目标：整段 DSML 调用视为协议异常而非可执行代码；允许模式在原工具权限与总轮次内至多纠正一次，持续异常明确停止。推理中的标记不直接执行，也不作为纠正消息回传。
- 安全边界：恢复次数绑定整个工具会话，跨异步继续不重置；无工具降级与非允许模式不能借协议恢复重新启用工具；正常文字说明与结构化调用保持原行为。
- 改了什么（VB 侧三处）：
  1. **识别而非执行**：新增 `AiResult.TextToolCall` 标志与 `mAiClient.IsTextToolCall()`，只识别**整段**专用调用块（`calls` / `tool_calls` / `function_calls` 包裹若干 `invoke`，兼容全角竖线与空格）。**不解析其参数、不提取工具名、更不执行**；正文里引用标记、代码围栏里的示例、普通解释都不算异常。结构化 `tool_calls` 始终优先：模型同时给出两者时只执行结构化调用，文本标记被丢弃而不触发恢复。
  2. **有界纠正**：允许模式在原工具权限与原轮次预算内**至多一次**纠正请求（`ToolLoopState.TextToolRecoveryUsed`，跨异步 resume 不重置）。纠正请求**占用一轮**（总模型请求数不因恢复而增加），带的是固定提示语（不回显模型原始异常文本），仍按当轮实际提供的工具集合执行。端点拒绝工具而降级为无工具请求后，降级响应里的任何调用**一律不执行**，也不会借恢复重新启用工具。
  3. **明确失败而非回答**：重复异常、只剩收尾轮、无可用工具或非允许模式时，以协议失败结束：状态**不显示 answered**，异常文本**不写入历史**。恢复请求前仍校验授权模式、当前工程与操作基线，取消/换工程后不会复活。
- 怎么验证：**真机 E2E 6 个场景全部 pass:true**（`verify-dsml-0428.mjs`，每场独立 fixture + 本机 mock + 假 key，finally 恢复 INI/历史字节与注册表）：①回答为整段 DSML → 一次纠正 → 结构化 read_file **真的执行**（工具结果回到模型）；②DSML 只出现在 reasoning 字段 → 同样恢复；③连续两次 DSML → 明确协议失败、**状态不是 answered**、异常文本**不入历史**、只有 2 次请求；④正文引用标记 → **不触发**恢复（仍 1 次请求）；⑤结构化调用与 DSML 并存 → 结构化优先执行、无额外恢复；⑥端点拒绝工具 → 降级为无工具请求 → **没有重新启用工具**、状态不是 answered。另有离线检测测试 14 项（全角/ASCII 竖线、三种 wrapper、引用示例、围栏示例、截断块、畸形块、空响应）与一条**负对照**：把 0.4.27 的 DLL 装回去跑场景 ① → **失败**（DSML 被当回答直接结束），证明测试有鉴别力。
- 回归：窗体 6、删除 8、字体 6、编译预算 8、错误边界、锚点容错 9、控件清单 9、离线窗体桥 90/0、离线检测 18 项，全部通过。安装哈希 win32 `E05E655EF6D9` / win64 `CE673A33A150`（与 `Build/release-0.4.28/` 下的产物逐字节一致）。
- 独立对抗审查后的修正（第一轮复审无 Critical，High 2 / Medium 4 / Low 4，全部处理）：
  1. **场景 6 曾是假阴性**：原 mock 对每个请求都回 400，从未走到 DSML 分支，那条「降级不重新启用工具」其实没有证据。现改为「首次 400 → 降级 → 降级响应给 DSML」，并断言**降级后的任何请求都不带工具、没有工具被执行**。
  2. **面板点击会中止整场会话**：恢复分支原先查 `FormActionChanged`，而那个盒子由**每个**面板控件（复制/插入/保存/历史/模式）写入，用户点一下就整场停止。现改为只校验授权模式与工程身份；`FormActionChanged` 仍守它原本的窗体写入路径。
  3. **轮次算两遍**：恢复分支显式 +1 与循环头 +1 重复，轮号跳号且总请求上限被缩小。现只由循环头计数。
  4. **检测漏掉常见变体**：原先只认整段以闭合标签结尾的块。现在剥一层代码围栏、invoke 头按**属性**匹配（`invoke id=… name=…` 的顺序也认），散文在前仍不识别（避免误判）。
  5. **收尾轮的工具调用不再被当成协议失败**：本轮没有提供工具时，模型的调用改为**作为工具错误回给模型**（与预算耗尽路径一致），让它总结，而不是整轮失败。
  6. **协议失败后 LastAnswer 残留上一轮的值**（「插入编辑器」可能误用它）→ 置空。
  7. 有结构化调用时不再清空模型的伴随说明；非允许模式的失败文案改为「当前模式不提供任何工具」，不再误导用户去检查端点的工具支持。
  8. **工具拒绝变成粘性的**：端点拒绝工具后，本回合不再提供任何工具（`ToolLoopState.ToolsRefused`），协议恢复也不能把它们加回来。
- 验证补充：离线检测用例从 14 项增到 **18 项**（新增围栏块、invoke 属性顺序、无 name 属性的 invoke）。
- 2026-12-01 最终收尾：修正循环入口无关面板点击导致中止、工具拒绝标志被编译预算分支覆盖、无工具多调用仅回一个结果、重复拒绝计数跳过终止检查。最终双架构构建 0 errors / 0 warnings，哈希 win32 `5CD2C16D2329`、win64 `A7C3CB3A0BC4`，见 `.scratch/theme-probe/build-0428-closeout.log`。同一最终构建七个 DSML 真机场景通过（`closeout-dsml-1.log` 至 `closeout-dsml-7.log`），新增场景验证两个未授权调用各自收到匹配 id 的错误回执、无执行、后续请求仍无工具；每场配置和历史逐字节恢复核对通过。先前广泛回归属于上一构建；不将其冒充本次所有边界均已复测。此前窗体回归出现一次未定位的对话超时，重跑通过不能证明根因已消除。
- 边界（明确未做）：不执行文本调用、不解析其参数、不放宽任何工具权限；不判断上游为何返回文本形态（用户历史不含原始请求/响应，无法断定是端点模板还是请求适配所致）；跨会话记忆未涉及。

---

## 0.4.27 (2026-11-30)

### 修「AI 把修复工作推给用户」：文本锚点工具容错换行符 + 失败时给出可操作反馈

- 问题现象（用户实测）：AI 改一个音乐播放器的 `ScanFolder` 过程时，只成功替换了其中一行（`ScanFolder sFull` → `colFolders.Add sFull`），却**没有**把 `colFolders` 的声明和迭代循环一起写进去，于是编译失败 `TB5079 Unrecognized symbol 'colFolders'`。随后 AI **没有自己修**，而是把整段修正代码贴给用户、让用户手工替换，并说「后续想整段替换 ScanFolder 没成功」。文件停在半改状态。
- 根因（真机复现）：AI 要替换的是**整段多行代码**，它用 LF 换行生成 `find_text`，而文件是 CRLF。VB 的 `InStr`（区分大小写的任意位置子串查找）因此**找不到**，工具回了 `error: find_text was not found in the file`。模型**无法逐字复刻**多行原文（它是生成 token 的），换行符差一个、或缩进差一格、或末尾多一个空格，精确匹配就失败；而工具**没有任何降级路径**，模型收到一次失败后就转向「给建议」，把活留给用户。
- 改了什么：
  1. **锚点搜索容错换行符**：精确匹配失败时，把锚点的换行换成另一种再找一次；**两个方向都试**（手工编辑过的工程可能混着 CRLF 与 LF）。命中后**替换内容按文件的换行符写出**，文件不会被改成混排。`replace_text` / `insert_text` / `delete_text` 三个工具都受益。
  2. **失败反馈可操作**：报错指出**差异在哪**（文件是 CRLF 而你的文本是 LF / 忽略换行与空白后你的文本确实在文件里 / 文本确实不在），并明确要求**用更小的锚点（一两行）重试**。
  3. **提示词与编译反馈都禁止「把活推给用户」**：锚点找不到时自己读文件、用更小的锚点重试；编译报错指向「你自己上一次编辑引入的符号」时，说明上次编辑不完整，要**一次性替换整块**，不能停在半改状态。（唯一的例外是锚点**确实**不在文件里——例如用户改了它——此时要说清缺的是哪段文本并停止。）
- 怎么验证：**真机 E2E pass:true**（`verify-anchor-0425.mjs`，9 项）：夹具里的 `Form1.twin` 是 CRLF；模型**故意用 LF** 提交整段 11 行的 `ScanFolder` → 工具回 `ok: replaced 1 occurrence`（不再 not found）→ **保存后的工程里已是完整的新块**，且断言 **CRCRLF 计数为 0**。另有离线逻辑测试 10 项（CRLF/LF/混合文件 × CRLF/LF 锚点 × 单行锚点 × 缩进差异）与一条**负对照**：旧写法 `Replace(newText, vbLf, vbCrLf)` 会把已有 CRLF 变成 **CRCRLF**（IDE 切行后每个多出一个空行，实测 11 行代码多出 18 个空行），新写法两步归一后为 0。
- 第二轮复审又抓到**唯一能证明修复的断言被削弱**：断言只剩子串包含，且读的是**二进制工程容器**（里面有**两份**源，命中哪份都算过），于是「文件里有 18 个多余空行」也能 pass。现断言改为：**保存工程里最后一份源**（被改的那份）**的空行数 <= 8**，并配一条**鉴别测试**——把同一段断言跑在归档的 20 次历史 run 上：**13 次有缺陷的构建（23 个空行）全部被拒、5 次好构建（4 个空行）全部通过，零漏判零误判**。缺陷的真指纹是**空行数**而不是 CRCRLF 计数（IDE 保存时会把 CRCRLF 规范成空行）。
- 第三轮复审的三点收尾：离线 JS 镜像的 CollapseSpace 漏了「LF→空格」这一步（与 VB 不等价，已改并加断言）； 原会在「模型把换行写成空格」时谎称「你的文本确实在文件里」（模型会无限重试），改为**同时要求换行位置一致**才这么说； 成了死代码（已删）。
- 独立对抗审查抓到的三个缺陷（已修）：①**我自己引入的 CRCRLF**：VB 的 `Replace` 不回扫替换文本，单步替换把 CRLF 变成 CRCRLF——比原缺陷更糟（原缺陷是「找不到」，变成「找到了但写坏」）；改为**先全部压成 LF、再按文件换行写出**。②**「文件用什么换行」与「匹配上了哪个变体」被混成一个标志**：精确匹配时长度算错（多吃/少字符），也会往 LF-only 文件写进 CRLF；改为用一个小结果类（`AnchorHit`）分别携带两件事。③**E2E 断言被削弱**：只剩子串包含、且断言的是**二进制容器**（里面有**两份**源，命中哪份都算过），于是「文件里有 18 个多余空行」也能 pass；改为断言**最后一份源**（被改的那份）、CRCRLF 计数与空行数。
- 实现时踩到的 twinBASIC 陷阱（记录下来）：`Select Case` 的各分支**共享同一个作用域**（同名 `Dim` 报 duplicate definition）；**`ByRef` 参数不能出现在表达式里**（报 Unexpected call arguments）；需要返回多个结果时用**一个小 Class**，不要用模块级变量传标志（多次调用之间会串）。
- 附带记一笔（构建纪律）：直接用 `tbbuild` 构建 `.twinproj` 会编译**旧的工程容器**——源码改动必须先经 `sync-build.ps1` 回灌到容器再构建，否则改动根本不在编译输入里。

---


### 修「AI 把修复工作推给用户」：文本锚点工具容错换行符 + 失败时给出可操作反馈

- 问题现象（用户实测）：AI 改一个音乐播放器的 `ScanFolder` 过程时，只成功替换了其中一行（`ScanFolder sFull` → `colFolders.Add sFull`），却**没有**把 `colFolders` 的声明和迭代循环一起写进去，于是编译失败 `TB5079 Unrecognized symbol 'colFolders'`。随后 AI **没有自己修**，而是把整段修正代码贴给用户、让用户手工替换，并说「后续想整段替换 ScanFolder 没成功」。文件停在半改状态。
- 根因（真机复现）：AI 要替换的是**整段多行代码**，它用 LF 换行生成 `find_text`，而文件是 CRLF。VB 的 `InStr`（区分大小写的任意位置子串查找）因此**找不到**，工具回了 `error: find_text was not found in the file; call read_file and copy the exact text`。模型**无法逐字复刻**多行原文（它是生成 token 的），换行符差一个、或缩进差一格、或末尾多一个空格，精确匹配就失败；而工具**没有任何降级路径**，模型收到一次失败后就转向「给建议」，把活留给用户。
- 改了什么（三处）：
  1. **锚点搜索容错换行符**：精确匹配失败时，自动用另一种换行再找一次（文件用 CRLF 就试 LF，反之亦然）；命中后**替换内容按文件的换行符写出**，文件不会被改成混排。`replace_text` / `insert_text` / `delete_text` 三个工具都受益。
  2. **失败反馈可操作**：报错不再是干巴巴的「not found」，而是指出**差异在哪**（文件是 CRLF 而你的文本是 LF / 忽略换行后你的文本确实在文件里 / 文本不在文件里），并明确要求**用更小的锚点（一两行）重试**。
  3. **提示词与编译反馈都禁止「把活推给用户」**：系统提示新增「锚点找不到时自己读文件、用更小的锚点重试，绝不把半改的文件和粘贴代码的活交给用户」；编译反馈新增「若报错是你自己上一次编辑引入的符号未声明，说明上次编辑不完整：读文件后**一次性替换整块**，不要停在半改状态」。
- 怎么验证：**真机 E2E pass:true**（`verify-anchor-0425.mjs`，8 项）：夹具里的 `Form1.twin` 是 CRLF；模型**故意用 LF** 提交整段 11 行的 `ScanFolder` → 工具回 `ok: replaced 1 occurrence`（不再 not found）→ **保存后的工程容器里已是完整的新块**（`Dim colFolders As Collection` / `colFolders.Add sFolder` / `Do While colFolders.Count > 0`）。
- 附带记一笔（构建纪律）：直接用 `tbbuild` 构建 `.twinproj` 会编译**旧的工程容器**——源码改动必须先经 `sync-build.ps1` 回灌到容器再构建，否则改动根本不在编译输入里；本次因此先看到 14 个编译错误，定位后才发现是容器未回灌。另：twinBASIC 的 `Select Case` 各分支**共享同一个作用域**，同名 `Dim` 会报 `duplicate definition in the current scope`。

---
## 0.4.26 (2026-11-30)

### 布局按「语义」放置：AI 不再靠猜像素

- 问题：还原界面时，控件位置全靠模型估像素——排版总差一点：左右不对称、上下没对齐、边距不一致。
- 先做了一次实测（真机探针），结论推翻了原计划的两个方案：
  - **Anchors 是宿主「派生」的属性**：宿主按控件当前位置算出锚点（控件在左上角 → `Anchors.Left/Top` 为真、`Right/Bottom` 为假）。插件写入 Anchors 会被覆盖，所以「直接设置锚点」不可行。
  - **Dock 改不动**：走宿主自己的三步路径（`changeProperty` + `syncDesignerControlToProperties` + `doAnchoringAdjustments`）之后，`Dock` 依然是 `vbDockNone`。
  - 唯一真正决定布局的是**控件本身的位置**，而这恰恰是模型最不擅长的。
- 因此改为：**模型说「意思」，插件算像素**。`add_form_control` 新增可选成员：
  - `align`：`left` / `center` / `right`（相对窗体宽度），配 `margin`（默认 8 像素）；
  - `row`（0 基的横向带，控件在其中居中）与 `rows`（窗体高度分几带，默认 8）。
  - 给了 `left`/`top` 时仍以显式像素为准（不破坏已有行为）；用了语义时，`left`/`top` 可以不传。
  - 计算依据是**当前窗体的真实尺寸**（取自已捕获的状态树），不是模型脑子里的尺寸。
- 怎么验证：**真机 E2E pass:true**（`verify-layout-0426.mjs`，7 项）：窗体宽 300、控件宽 140、margin 12 → 期望 left = 148；**实时控件 Left=148**、**保存后的 .tbform 也 Left=148**。离线窗体桥 90/0（新增 5 项：align 左/中/右、row、非法 align、缺尺寸、以及「显式像素优先于语义」）。
- 边界：语义只影响**新建**控件的位置；改已有控件的位置仍需显式像素（宿主没有提供可写的几何属性编辑通道，尚未开放）。

---
## 0.4.24 (2026-11-30)

### 新增 remove_form_control：AI 现在也能删控件

- 背景：AI 能加控件、能改属性，却**不能删**。所以「把界面改成参考图那样」这件事永远做不完整——旧的不匹配的控件删不掉，模型只能把清单交给用户自己动手。
- 改了什么：新增窗体工具 `remove_form_control`（参数 `{name}`，必须先 read_form）。删除走**宿主自己的删除路径**（`deleteControl` + `refreshPendingControls` + `undoPoint`），所以设计器状态、撤销点与编译回环都和用户按 Delete 键完全一致。工具在读/写两个阶段都提供。
- **源码不自动改**：`.twin` 里的成员声明与事件处理器**不会**被静默改写——工具结果会把仍提到该控件的源码行逐条列出（成员声明 / 事件处理器 / 引用），让模型用代码工具（replace_text）去清理。这样「删控件」与「改源码」职责清晰，也不会悄悄替用户做删除源码的决定。
- 怎么验证：**真机 E2E pass:true**（`verify-remove-0424.mjs`，8 项）：请求里提供了 `remove_form_control` → 删除**未被拒绝** → 实时设计器只剩 `btnAI, Command1` → **保存后的 .tbform 同样只剩 `Form1, btnAI, Command1`** → 工具结果明确报告源码残留（`reference: btnAI2.Caption = "clicked too"; event handler: …`）。离线窗体桥 85/0（含 4 项新增的删除用例：删除成功、拒绝不存在与窗体本身、必须有快照、必须报告源码残留）。
- 已知边界：删除的是**控件**；它在源码里的事件处理器若仍引用已删控件，编译可能仍通过但运行时会出错——工具结果已逐条列出这些残留，需要模型（或用户）用代码工具清理。

---
## 0.4.23 (2026-11-30)

### set_form_property 现在可以改字体、对齐与边框（界面还原度的关键一步）

- 背景：0.4.22 让模型知道了有哪些控件，但能改的属性仍只有 Caption/Text/Visible/Enabled/BackColor/ForeColor 六个——**字体、字号、对齐、边框一个都改不了**，所以界面还原仍然差得很远。
- 实测结论（真机探针）：
  - `FontName` / `FontSize` / `FontBold`（以及 FontItalic/FontUnderline）由宿主当作**普通控件属性**处理，经 `changeProperty` 写入后落在实时控件表里，保存并编译后写回状态树，**不涉及 .twin 源码同步**。
  - `Alignment` / `BorderStyle` 在**不声明该属性的控件**上会被宿主静默忽略（CommandButton 两者都没有），因此「控件是否真的有这个属性」必须逐个判断。
  - 这两个属性在 twinBASIC 里是**枚举名**而不是数字：真实窗体存的是 `"vbLeftJustify"`、`"vbCenter"`、`"vbNoBorder"`、`"vbFixedSingleBorder"`（取自 IDE 的 VB 包内真实窗体样例）。
- 改了什么：白名单新增 `FontName`（非空字符串）、`FontSize`（点数，0<size<=400）、`FontBold`/`FontItalic`/`FontUnderline`（布尔）、`Alignment`（受控枚举名）、`BorderStyle`（受控枚举名）。属性是否存在改为**向实时控件节点求证**（状态树只存「写过的值」，没设过字体的控件在那里没有 FontName 键；实时节点带宿主默认值，才是「这个控件到底有没有这个属性」的答案）。工具 schema 的描述与枚举同步更新，模型因此知道能改什么。
- 怎么验证：**真机 E2E pass:true**（`verify-font-0423.mjs`，6 项）：模型连续改 FontName/FontSize/FontBold 三次（每次都先 read_form，因为快照一次性消费）→ **无一次被拒** → 实时控件显示 `Consolas` / `12` / `true` → **保存后的 .tbform 里同样是 `Consolas` / `12` / `true`**。离线窗体桥 81/0（含新增的字体正例与非法取值反例）。
- 边界：字体类属性会让宿主多一次编译回写，比纯标量慢一点；`Alignment`/`BorderStyle` 只在控件真的声明它们时可用，否则会给出「this control does not have a … property」的明确拒绝。

---
## 0.4.22 (2026-11-30)

### 把 IDE 真实可用的控件清单告诉模型：界面还原不再靠猜

- 问题现象：AI 还原界面时明显偏离参考图——参考图里的进度条、滑块、数值框、列表、文件树一个都没出现；模型对这些控件**根本不知道存在**，于是只用它熟悉的少数几个控件拼凑，或者干脆把待办清单交给用户自己动手。
- 根因：插件把可创建类型硬编码成 20 个，而 **twinBASIC 实际有 33 个控件**——另外 13 个是宿主提供的 Windows 公共控件（Slider、ProgressBar、UpDown、ListView、TreeView、DTPicker、MonthView、ImageList 等），插件从未提及，模型自然无从使用。
- 改了什么：
  - 页面桥在就绪信息里发布**宿主当前的工具箱清单**（读自运行中的设计器 `customControlsArray`，即 IDE 真实持有的那份），并保留见过的最长一份（IDE 分批推送包时先到的是子集）。
  - 插件在每次请求时读取该清单，注入系统提示：「The forms designer of this IDE offers these controls: … Use them instead of WinForms or VB6 names that do not exist here.」。清单**随工程实际引用的包变化**，不预存、不维护，永远与当前安装一致——将来安装了新包带来的控件也会自动出现。
  - 清单是**建议**而非承诺：`add_form_control` 仍只接受有限类型集，被拒绝时模型会改用相近类型并说明。
- 怎么验证：**真机 E2E pass:true**（`verify-catalog-0422-real.mjs`，9 项，用户的真实工程）：桥发布的清单 **33 个**，与设计器实际持有的**逐项相等**，且包含 Slider / ProgressBar / UpDown / ListView / TreeView；系统提示携带**每一个**控件名，总长 2314 字符（注入成本可忽略）。另有一个 25 项清单的工程夹具同样通过（清单 == 该工程工具箱）。

---
## 0.4.21 (2026-11-29)

### 修复「本次请求只提供了 read_file 和 read_form，没有可写的工具」：窗体写工具不再随源码读取状态消失

- 问题现象（用户截图）：模型先用 read_form、再 add_form_control（活动行显示「已调用窗体工具 add_form_control（验证中）」「已保存，编译检查通过（0 errors）」，说明**那次添加是成功的**），但**下一轮请求只带 read_file 和 read_form**，于是模型写道「本次请求只提供了 read_file 和 read_form，没有可写的工具（write_file / add_form_control / set_form_property），我无法落笔修改源码」，并把计划表交给了用户自己动手。
- 根因（三处，互相叠加）：
  1. **一个开关控制了两类工具**：`requestWritingPhase = hasRead`，而 `hasRead` 只表示「源码刚读过且未变」。读阶段工具集是 `[read_file, read_form]`，**不含窗体写工具**。模型全程没有 read_file（它只在改窗体），所以 `hasRead` 一直为 False，窗体写工具就**从未出现在请求里**。
  2. **窗体写入会清零源码读取状态**：窗体工具成功后 `HasRead = False`（伴随源码确实变了，这是对的），于是相位又退回读阶段，窗体写工具随之消失。
  3. **快照在 read_form 之后被自己清掉**：`session.FormSnapshot = ""` 是无条件执行的，read_form 刚建立的快照也被清掉，下一次写操作没有快照可用。
- 改了什么：把「代码写工具」与「窗体写工具」的可用性**解耦**：
  - 窗体写工具（add_form_control / set_form_property）绑定的是**窗体快照**，不是源码文本，所以它们在**读阶段也始终提供**（模型用 read_form 刷新快照，read_form 也在列表里）。
  - 读阶段工具集改为 `[read_file, read_form, add_form_control, set_form_property]`；写阶段仍是 `[replace_text, insert_text, delete_text, add_form_control, set_form_property, read_form]`。
  - 快照只在**设计器真的变了**时（add_form_control / set_form_property）才失效；一次 read 不改变任何东西，因此保留它刚建立的快照。
  - 没有快照就调用窗体写工具时，返回明确的引导：「the form snapshot is empty. Call read_form first (it returns the controls and a fresh snapshot), then call … alone.」，而不是含糊的拒绝。
- 怎么验证：**真机 E2E pass:true**（`verify-formtools-0421.mjs`，5 项）：模型全程不调 read_file，只做 read_form → add_form_control → read_form → add_form_control → … → 实际请求工具集为 **读阶段 `[read_file, read_form, add_form_control, set_form_property]` / 写阶段完整写工具集**，**没有任何一次窗体调用被拒**（refusals 为空），模型**没有**再声称「没有可写的工具」。

---
## 0.4.20 (2026-11-29)

### 修复「模型连续 3 次重复调用同一个工具（read_form）」：预算耗尽后窗体工具要真的可用，且回合不结束

- 问题现象（用户截图）：窗体工具在预算耗尽后被连续拒绝三轮，最后「已停止：模型连续 3 次重复调用同一个工具（read_form），没有进展」。
- 根因（三处，均由真机 E2E 的请求/活动行日志证实）：
  1. **提供了工具却不接受它**：0.4.18 在编译预算耗尽时把窗体工具放进了请求，但接受条件仍写着 `Not forcedWrap` → 每个窗体调用都被判成「混批」而拒绝。工具在请求里、却被拒绝，模型只能反复重试。
  2. **预算耗尽直接结束回合**：`BeginCompileForSession` 在预算用尽时调用 `FinishToolSession "自动修复已停止。"`。这与 0.4.18「预算耗尽不结束工作」自相矛盾。
  3. **预算耗尽不保存**：`mCompile.BeginCheck` 内部才做 `mProject.Save`（编译检查与保存是同一个动作）。直接跳过就等于**把用户的修改丢掉**。
- 改了什么：
  1. 窗体工具的接受条件改为「只要提供了就接受」——唯一撤走它们的是**轮数用尽**（真正的最后一轮），不再是 `forcedWrap`。
  2. 预算耗尽时**不再结束回合**，而是继续工具循环（窗体工具仍可用），并在气泡里说明「后续修改不再自动编译验证」。
  3. 预算耗尽时**仍然保存工程**（新增 `mCompile.SaveOnly`），只是不再等待编译诊断；保存结果写进编译注记（「工程已保存」/「保存失败，请手动保存工程」）。
  4. 拒绝文案补一句「窗体工具在此阶段是可用的」，避免模型被告知去调用一个刚被拒的工具。
- 怎么验证：**真机 E2E pass:true**（`verify-budget-0418.mjs`，8 项）：连续窗体写入耗尽编译预算 → 预算耗尽后的请求工具集实测 `[read_form, add_form_control, set_form_property]` → 预算耗尽后的 read_form **被接受**（工具结果为表单源码，不是拒绝）→ 回合**没有**以「连续 3 次重复调用」结束 → 模型**没有**报告工具不可用 → 全程没有任何请求丢失窗体工具。

## 0.4.19 (2026-11-29)

### 修复：0.4.18 提供的窗体工具在预算耗尽时仍被拒绝（0.4.18 的漏洞）

- 问题现象：0.4.18 在编译预算耗尽时把窗体工具放进请求，但接受条件仍要求 `Not forcedWrap`，于是每个窗体调用都被判成「混批」拒绝，模型连续重试三次后整轮停止。
- 改了什么：窗体工具的接受条件改为「提供了就接受」；只有**轮数用尽**（真正的最后一轮）才撤走工具。拒绝文案补充说明窗体工具在此阶段可用。
- 怎么验证：与 0.4.20 同一套真机 E2E 覆盖（预算耗尽后的 read_form 被接受、回合不因重复调用结束）。

---
## 0.4.18 (2026-11-29)

### 修复「没有可用的设计器工具通道」：编译预算耗尽不再撤掉窗体工具

- 问题现象（用户截图）：模型回答「这一轮我这边没有可用的设计器工具通道（read_form / add_form_control / set_form_property 都不在本次请求里），所以没法直接把控件摆上去」。
- 根因：`RunToolLoop` 里 `forcedWrap = (rounds >= MAX_TOOL_ROUNDS Or session.CompileAttempts >= MAX_COMPILE_ATTEMPTS)`，而 `forcedWrap` 一律 `thisTools = ""`。**自动编译检查的预算（5 次）被每次改文件消耗**，预算一用完，整个工具循环就切到一个**不带任何工具**的请求；模型看到请求里没有工具，就得出「设计器工具通道不可用」这个**错误结论**并对用户这样说明——而实际上窗体工具一直可用，工作可能还没做完（截图里模型正准备给出待新增控件清单）。
- 改了什么：
  1. **区分两种收尾**：轮数用尽（真正的最后一轮）才撤掉全部工具；**编译预算用尽不再结束工作**——窗体工具（read_form / add_form_control / set_form_property）继续提供，因为它们不依赖编译反馈闭环；撤下的只是代码写工具（replace_text 等），它们的反馈来源正是被预算买掉的那次编译检查。
  2. **收尾轮明确说明**：请求里追加一条说明，告诉模型这是收尾轮/代码工具已撤下但窗体工具仍在，并要求它总结已完成与未完成的部分，**不要报告「工具不可用」**。
  3. 状态文案区分两种情况：「思考中（最终轮）…」与「思考中（编译预算已用完，仅剩窗体工具）…」。
- 怎么验证：**真机 E2E pass:true**（`verify-budget-0418.mjs`，6 项）：假模型连续做窗体写入耗尽编译预算 → 预算耗尽后的请求工具集实测为 `[read_form, add_form_control, set_form_property]`（窗体工具仍在、代码写工具已撤）→ 全程没有任何请求丢失窗体工具 → 模型**没有**报告「工具不可用」。另有决策表离线测试 6 项（读阶段/写阶段/预算耗尽/轮数用尽/两者同时/预算可达性）。

---
## 0.4.17 (2026-11-29)

### 独立对抗审查后的修复：失败文案改为结构化拼接，不再用字符串切分

- 审查结论：0.4.16 的方向对，但**用字符串切分来拆分来源是错的**，且有 5 个真实缺陷。0.4.17 推倒重来。
- **P1（Critical，本次新引入的回归）**：0.4.16 用 `InStr(own, upstream)` 在拼接后的句子里定位上游原文，再把其余部分切掉。VB 的 `InStr` 是**区分大小写的子串查找**，命中的是**任何位置**——上游原文只要是本地判断的子串，就会把判断吃掉。实测：上游返回 `the` 时本地判断**整段消失**，面板只显示「上游返回 HTTP 502」；上游返回 `server` 时变成「the」，`not found` 时变成「the address was」。这类短上游文本极常见（404/400 尤其）。**比 0.4.15 更糟**。
  - 修法：不再做减法。新增 `AiFailure`（Own / Upstream / Status / RequestFailed 四个独立字段），`DescribeFailure` 直接返回两个部分，`UserFailureText` 只做**拼接**。上游原文再短也吃不掉本地判断。
- **P2（High）**：HTTP 200 但响应体带 error 时，标题写成「上游返回 HTTP 200」，读起来像成功；且 `ParseAnswer` 的失败分支从不写 `result.Body`，来源无从拆分。修法：解析失败分支也保存响应体，标题改为「上游返回了无法使用的响应」，并用 `RequestFailed` 区分「请求失败」与「响应无法使用」。
- **P3（Medium）**：超时在气泡和状态栏各出现一次（同一句两遍），且被标成「连接失败」。修法：超时在气泡保留完整文案（含秒数），状态栏只写「请求超时」，且超时的 `RequestFailed` 为 False（不再是连接失败）。
- **P4（Medium）**：工具循环路径的状态栏丢掉 HTTP 状态码（显示「请求失败」而不是「请求失败（HTTP 502）」），两条路径不一致。修法：`FinishToolSession` 额外接收失败部分，状态栏用同一份数据。
- **P5（Medium，漏改的出口）**：模型列表刷新失败仍用旧文案把两种来源粘在一起。修法：模型列表也保存结构化失败，显示为「模型列表获取失败：上游返回 HTTP 502：the server failed；上游原文：…」。
- **顺带**：设置页的「测试连通性」失败也改用同一套拆分；该状态框无法可靠换行（DOM 属性袋会折叠换行），因此那里保持**单行**并用「；」分隔，聊天气泡仍是两行（其文本元素用 pre-wrap）。
- 怎么验证：**审查者自建的边界 E2E `verify-error-edge-0416.mjs` 全通过**（A–G 与 H/I/J/K/L/M/N 共 14 例）：上游原文分别为 `server`、`the`、`not found`、`the server failed` 时本地判断**均完整保留**；200 带错误体不再像成功；超时/连接拒绝不再重复也不再叫「连接失败」；504 状态栏只写「请求超时」；含冒号与换行的上游文本完整保留；**XSS 载荷显示为字面量且 `window.__TB_EDGE_XSS` 未被设置**（气泡用 innerText 写入）。另有：连接测试 E2E pass、模型列表 E2E pass（来源已分开）、本项目错误显示 E2E pass（4 项）、结构化文案离线 11 项、离线窗体桥 79/0。

---
## 0.4.16 (2026-11-29)

### 错误只显示一次，并区分「本地判断」与「上游原文」（**已被 0.4.17 取代**：它用字符串切分来拆分来源，引入 P1 回归）

- 问题现象（用户截图）：同一个失败显示两遍——气泡里一遍、状态栏又一遍，全文重复；且两种来源糊成一句「the server failed: 讯飞 Loomy: 请求有误…」，读者分不清哪段是插件的判断、哪段是上游说的。
- 改了什么：
  1. **只显示一次**：气泡保留完整失败信息，状态栏只给短摘要（如「请求失败（HTTP 502）」），不再重复全文。涉及 `ShowFailure`、`ShowResult` 的失败分支、以及工具循环的失败路径（原来 `FinishToolSession` 写进气泡后，`FinishToolSession` 末尾又把同一句写进状态栏）。
  2. **来源分开**：气泡里的文案改成两行——第一行是插件自己的判断（「上游返回 HTTP 502：the server failed」），第二行是**原样保留**的上游原文（「上游原文：讯飞 Loomy: 请求有误…」）。上游原文不翻译，翻译只会让排查变难；只标注它的出处。
  3. 新增 `mAiClient.UpstreamText`（从原始响应体取上游原文）、`UserFailureText`（完整文案）、`StatusFailureText`（短摘要）；并修掉一个隐藏缺陷——`AiResult.Body` **从未被赋值**，导致无法从响应体精确拆分来源，现在失败时保存原始响应体。
- 怎么验证：**真机 E2E pass:true**（`verify-error-0416.mjs`，4 项）：假端点返回真实 HTTP 502 + 上游原文 → 面板实际显示为两行（判断 / 上游原文）→ 状态栏只有「请求失败」且**不含上游原文**→ 上游原文在面板中**总共只出现一次**。另有文案契约离线测试 8 项（源码、鉴权失败、连接失败、超时、上游原文不翻译）。回归：窗体工具真机 6 项、离线窗体桥 79/0 全过。

## 0.4.15 (2026-11-29)

### 独立对抗审查后的修复：补齐发布产物、补掉 0.4.14 引入的 read_form 硬停、路径比较归一化、构建门禁

- 审查结论：0.4.12 的目标解析、0.4.13 的相位修复**成立且无回归**；0.4.14 方向正确但**引入一条新的整轮终止路径**。另有**发布产物与源码不同步**的严重问题。
- **发布产物没进 DLL（Critical）**：`FormBridge.js` 是作者源，真正编译进 DLL 的是它的生成镜像 `mFormBridgeScript.twin`。0.4.12 改了 `FormBridge.js` 却**没有重新生成镜像**，于是发布版跑的是「未与宿主按名索引对齐」的旧解析器——在「宿主索引指向 live 节点、数组里残留项在前」时会**改错控件**。这是 0.4.11 已记录过的同一个坑（改 .js 必须重新生成镜像），0.4.12 又踩了一次，而 `sync-build.ps1` **从不**重新生成镜像，也没有任何门禁会报错。
  - 修复：`sync-build.ps1` 在导入前自动生成两个镜像（窗体桥 + 图片归一化）并断言**镜像与源文件逐行一致**，不一致即构建失败。门禁本身经反向验证：故意让镜像漂移 → 审计脚本返回 1 → 构建会被拦下。
- **0.4.14 引入的 read_form 硬停（Critical）**：0.4.14 让写阶段也能调 `read_form`，但 `mFormTools.BeginOperation` **无条件**把调用方的快照令牌发给页面，而页面明确规定 `read_form` 不接受令牌（`read_form does not accept a snapshot token`）。于是**连续第二次 read_form 必然被页面拒绝**，且页面侧失败会让整轮直接终止（`已停止；请检查窗体后再试`），而不是软错误——这比修复前的症状更快、更容易踩到（模型「读一次确认、再读一次确认改完了」很常见）。
  - 修复：`read_form` 一律**不带快照令牌**发送（读操作不消费快照）。真机 E2E 现在连续两次 read_form 均成功。
- **路径比较未归一化（Medium）**：写阶段的 `read_form` 会用页面侧虚拟路径覆盖记住的读取路径，而 `mTools.Run` 比较活动文件路径时**没有归一化**（同文件其它两处比较都用了 `VirtualPath`）。格式差异会让代码写工具被全部拒绝。修复：改为 `VirtualPath` 归一化比较。
- **混批拒绝文案与现实矛盾（Medium）**：0.4.14 之后写阶段已有 read_form，原文案仍让模型「first read_form」；现按相位生成两套文案。
- **Line 控件几何比较不实（Low）**：`liveControlMatches` 只比 Left/Top/Width/Height，而 Line 用 X1/Y1/X2/Y2（两侧都 undefined 会被判为相等）。Line 本身没有可编辑标量属性，实际不可达，仍改为诚实比较。
- 怎么验证：**真机 E2E pass:true**（`verify-form-0412.mjs`，6 项，加强版）：真实设计器打开 → **同一 DOM 控件在 live 表里登记两次**（残留注册的真实形态）→ 模型 read_file → read_form → set_form_property → **read_form → read_form（连续两次，证明硬停已消除）** → **保存到工程的 Caption 是「AI按钮已编辑」** → 对话中无唯一性错误。离线：窗体桥 79/0、解析器 9/0、镜像一致性 711/711 逐行一致。已安装 DLL 经二进制审计确认含 rev2 解析器（`allControlsByLowercaseName` 存在、rev1 措辞不存在）。
- 坑（第三次）：**改 `FormBridge.js` 一定要重新生成 `mFormBridgeScript.twin` 镜像**。现在 `sync-build.ps1` 会自动生成并断言一致，但直接手工跑构建流程时仍要记得。

## 0.4.14 (2026-11-28)

### 修复窗体工具在写阶段无法再读窗体：写阶段补上 read_form，且窗体工具不再清空代码读取状态

- 问题现象（真机 E2E 活动行原文）：
  ```
  ✓ 已读取文件 Form1.twin
  ✓ 已拒绝混批调用（窗体工具须单独调用）：read_form
  ✓ 已拒绝混批调用（窗体工具须单独调用）：set_form_property
  ✓ 已拒绝混批调用（窗体工具须单独调用）：read_form
  已停止：模型连续 3 次重复调用同一个工具（read_form），没有进展。
  ```
- 根因（三处，均由真机请求日志与宿主源码证实）：
  1. **写阶段工具集里没有 read_form**。读阶段是 `[read_file, read_form]`，写阶段是 `[replace_text, insert_text, delete_text, add_form_control, set_form_property]`。但窗体工具是**快照绑定**的——改一次窗体后快照即失效，模型必须重新 `read_form` 才能再改。模型一旦进入写阶段，就再也调不到 read_form，只能反复调用被拒的同一个工具直到停止。
  2. **窗体工具执行后把代码读取状态清零**（`hasRead`/`readPath`/`readText`），导致 `requestWritingPhase` 翻回 false，工具循环在两个阶段之间来回跳。窗体工具改的是设计器，不是源码文件，不该影响「源码是否已读」。
  3. **混批拒绝的措辞误导**：混批被拒时给出的提示是「first read_form, then add_form_control or set_form_property」，但当时 read_form 根本不在可用工具里，提示与现实矛盾。
- 改了什么：`mTools.WriteToolsJson` 在写阶段补上 `mFormTools.ReadToolDef()`；`TbAiAddin` 里 `read_form` 在读/写两个阶段都允许（它不修改任何东西，只刷新快照）；窗体工具分支不再清空 `hasRead`/`readPath`/`readText`（代码写工具写坏源码时仍然清空——那条路径的语义不变）。
- 怎么验证：见 0.4.12 条目的真机 E2E（同一套 harness，0.4.14 安装版）——`pass:true`，6 项：工程加载编译通过、真实设计器打开、重复注册注入成功、模型完成 read→set→reread、对话中不再出现唯一性错误、**保存到工程的 Caption 确实是「AI按钮已编辑」**。

## 0.4.13 (2026-11-28)

### 修复窗体工具清空代码读取状态导致相位回退

- 问题现象：窗体工具成功后 `hasRead`/`readPath`/`readText` 被无条件清零，`requestWritingPhase` 翻回 false，工具循环在读/写阶段之间来回跳，模型反复重读。
- 改了什么：窗体工具分支不再清空代码读取状态（它不改源码）；代码写工具路径保持原样（源码被改，旧文本必须失效）。
- 怎么验证：与 0.4.14 同一轮真机 E2E 覆盖（工具集序列从 `[read_file,read_form] → [写工具集] → [写工具集]` 稳定保持写阶段，不再回退）。

## 0.4.12 (2026-11-28)

### 修复 set_form_property 在同名控件场景下失败：目标解析改为与宿主一致

- 问题现象：read_file / read_form / 窗体工具链路全部跑通后，set_form_property 在最后一步报「窗体操作未验证完成: target control node is not unique in the designer」，整轮停止，窗体未改动。
- 根因（实测宿主源码）：BETA1045 的 `getControlByName(e,t)` 读 `e.allControlsByLowercaseName[t.toLowerCase()]`，**同名时直接取第一个节点**——宿主持「同名控件」为合法状态（改名时甚至会提示 "A control already exists with the name ..."）。TbAi 却要求实时表里**恰好一个**同名节点，于是宿主能正常操作的场景被插件自己堵死。宿主按名索引是 `allControlsByLowercaseName`（数组，push/splice 维护），删除流程漏掉一次 splice 就会残留已删控件的旧注册，于是出现「状态树唯一、实时表不唯一」。
- 改了什么：新增 `resolveLiveNode`，以**捕获的状态树为权威**（模型指的是哪个控件，状态树唯一且确定），按「类+几何 → 类 → 仅名称（宿主自身规则）」三级匹配实时候选；匹配到多个完全相同的注册时取第一个并附注说明「the designer lists N identical registrations of X」。找不到候选时快速失败。既有 `verifyEdit` 的全量签名比对仍然生效，所以选错控件不会被静默放过。备注会随工具结果回传给模型。
- 怎么验证：**真机 E2E pass:true**（`verify-form-0412.mjs`，6 项）：工程加载并零错误编译 → 真实设计器打开 → 注入重复注册（live 表 4 项、btnAI 出现 2 次）→ 模型完成 read_file → read_form → set_form_property → read_form → **保存到工程的 Caption 是「AI按钮已编辑」** → 对话中不再出现 "target control node is not unique in the designer"。
- 全量回归（0.4.14 安装版）：离线窗体桥 79 项（含 2 项新增的重复注册用例）0 失败、既有 77 项无回归；解析器离线单元 9 项全过；真机设计器场景 27 项全过（results-designer-0414.log）；真机 read_form 路径 21 项全过（results-readform-0414.log）；注入脚本两种换行形态均可解析（check-pane-046）。环境逐项恢复（无 IDE/锁/3478 端口残留），安装哈希 win32 `E4012C6C9F63`、win64 `D21ED6208823`。

## 0.4.11 (2026-11-28)

### 修复「AI 找不到已打开的窗体源码」：改用工程树判定打开的设计器

- 问题现象：工程已打开、Form1.tbform 与 Form1.twin 都在编辑器里，但用户停在**设计器标签**时，read_file（无路径）与 read_form 都找不到源码：read_file 报 "no code editor is open"，read_form 报 "invalid source path"，模型只能停下来向用户索要路径。
- 根因（真机实测）：0.4.10 的回退依赖 COM `host.ActiveEditors` 枚举设计器并读其 `Path`，但 **BETA1045 不在 ActiveEditors 里暴露窗体设计器的 Path**（页面侧 `openEditors.getOpenEditors()` 只返回无 path/text 的空壳对象），因此 `CompanionTwinOfOpenDesigner` 永远返回空。0.2.41 修过一次同类问题（`ActiveEditors(0)` 未必是 CodeEditor），但只解决了"取第一个代码编辑器"，没有解决"从设计器反查 .twin"。
- 改了什么：可靠的判据是**工程树**——`.tbform` 节点若 `openEditorNode.domContainer.globalVars` 存在即该设计器正在打开（FormBridge 的设计器可用性判定本就基于此）。页面桥 `readiness()` 新增 `openDesigners` 字段列出这些设计器对应的 .twin；`mFormTools` 解析它并公开 `OpenDesignerSource`，`mTools.Run` 新增可选参数接收页面 requestBox，无活动代码编辑器时用该清单（COM 回退保留为次级）自动打开对应 .twin 并重读；`read_form` 的回退链同样接入该清单。
- 怎么验证：安装版真机 E2E（`verify-designer-0411.mjs`）**`ok:true` 27 项全通过**。决定性证据：真实 IDE 中打开 Form1.tbform 设计器后，模型发出**不带 path** 的 `read_file {}`，工具结果直接返回 480 字节完整源码（`Class Form1`、`FormDesignerId`、`Command1_Click` 全在），对话中不再出现 "no code editor is open" / "invalid source path"；`read_form` 不带 path 同样能解析。页面 readiness 的 `openDesigners` 从 `[]` 变为 `["/NewProject/Sources/Form1.twin"]`。三段式布局、图片、8 附件上限等回归全部保持通过。环境逐项恢复（无 IDE/锁/3477 端口残留），安装哈希 win32 `7F4E363BDC45`、win64 `5D1A3C589C65`。证据在 `.scratch/theme-probe/results-images-0411/tbai-att042-fixture-IkBSwN/` 与 `results-designer-0411d.log`。
- 坑（三个，都会让真实验证走偏）：①**改 `FormBridge.js` 必须重新生成 `mFormBridgeScript.twin` 镜像**（`implement-form-030.mjs --generate`），否则改动根本没进 DLL，readiness 里连 `openDesigners` 字段都没有——与 0.4.5 的 `//` 注释事故同类；②`JsonValue` 的数组元素在 `Items` 集合里，没有 `Count` 属性（用 `node.Count` 报 TB5027）；③无头环境里 `onDblClick` 打不开设计器，须用 `openEditors.openFile`，且必须等页面发布出 `openDesigners` 再断言，否则会误判产品失败。

## 0.4.10 (2026-11-28)

### 修复 read_file 无路径时的死胡同：设计器在前台也能自动找到 .twin 源码

- 问题现象：窗体设计器与 .twin 代码都已打开，但用户停在设计器标签时，模型调用 `read_file`（未带 path）得到 "no code editor is open; open the .twin source first"，于是误以为没有源码可读，停下来向用户索要路径——而文件明明是打开的。
- 根因：`mTools.Run` 无路径时只依赖 `mContext.ActiveCodeEditor`；活动编辑器是设计器时该集合暴露不出 CodeEditor，函数直接返回死胡同错误，没有任何回退（read_form 在 0.4.9 已修，read_file 漏了）。
- 改了什么：`read_file` 无路径且无活动代码编辑器时，先经 `mFormTools.CompanionTwinOfOpenDesigner` 反查打开的设计器的同名 .twin 并自动 `ActiveEditors.Open`；打开后重读活动编辑器，若尚未就绪则把**确切路径**写进重试契约（"call read_file with {"path":"…"} again"）让模型自助重试；完全找不到时错误信息也指明应带 path。不再出现让模型误判"没有源码"的死胡同文案。
- 怎么验证：待构建、真机 E2E 与独立审查后回填。

## 0.4.9 (2026-11-28)

### 修复 read_form "invalid source path"：路径解析支持模型指定path与打开的设计器，空路径改为可重试的明确反馈

- 问题现象：窗体设计器与 .twin 代码都已打开，AI 调 read_form 仍失败并整轮停止（活动行显示「窗体工具被拒」「invalid source path」）。第一轮模型把 read_file 与 read_form 混在同批发出（窗体工具必须单独调用，整批被拒属正确防护），导致没有任何成功读取；第二轮单独的 read_form 又因路径解析失败而终止。
- 根因：mFormTools.BeginOperation 的 read_form 分支有三个缺口：①模型显式传入的 path 参数被声明却从未使用；②默认路径只取「当前激活代码编辑器」单一来源，无任何回退（激活的是设计器标签或枚举顺序不同时就拿不到路径）；③解析失败时 sourcePath 保持空串仍发送请求，被页面校验拒绝为难懂的 invalid source path，且整轮直接终止，模型无法自救。
- 改了什么：read_form 路径按优先级解析——模型显式 path（新增 PathArgumentOf 有界解析，页面仍严格校验并反查快照树）→ 激活代码编辑器 → 打开的窗体设计器反查同名 .twin（新增 CompanionTwinOfOpenDesigner）→ 最近读取路径；全部失败时以中文明确报错作为工具反馈回给模型（可重试或向用户询问），不再发送空路径。同时把混批拒绝的活动行措辞改为「已拒绝混批调用（窗体工具须单独调用）」，不再把连带拒绝的 read_file 误标为窗体工具。
- 怎么验证：安装版真机 E2E（`verify-readform-049.mjs`）**`ok:true` 21 项全通过**。关键证据：假模型发出 `read_form {"path":"Sources/Form1.twin"}` 后，工具结果返回了**完整源码**（`Source: /NewProject/Sources/Form1.twin`、`Class Form1`、FormDesignerId），全程对话**未出现 invalid source path**，也没有空路径失败；三段式回合布局、图片、8 附件上限等 0.4.5–0.4.8 回归全部保持通过。环境逐项恢复（无 IDE/锁/3471 端口残留），安装哈希 win32 `6D955C354DD1`、win64 `0844281104D4`。
- 坑与边界：设计器反查依赖 COM `ActiveEditors` 枚举里能拿到设计器编辑器的 `Path`（`.tbform` 后缀）——这是版本限定行为，若某版 IDE 不暴露该属性则回退链会少一级，最终仍会给出中文明确报错而不是空路径静默失败；`PathArgumentOf` 只做有界宽松解析，真正的路径安全（防伪造、必须在快照树内）仍由页面桥严格校验，与既有安全模型一致。

## 0.4.8 (2026-11-28)

### 助手回合重排：推理摘要最上、工具活动居中、总结气泡最后；仅总结内容有气泡

- 问题现象：0.4.7 里活动行与答案都在同一个气泡里，推理摘要在最底部，层次与参考界面相反。
- 改了什么：新增 `AppendPendingAssistantTurn`，把助手回合渲染为三段式普通容器 `tbaiTurn_*`：顶部 `tbaiTurnReasoning_*`（初始隐藏，循环结束时由 `AddReasoningSummary` 填充并显示）、中部 `tbaiTurnActivity_*`（`AppendActivityLine` 的目标改为该容器，活动行不再进入气泡）、底部 `tbaiTurnBubble_*`（等待期是透明纯文本「思考中…」，`StyleAsAnswerBubble` 在出结果/失败时才赋予气泡样式并写入总结或错误文案）。`ShowAnswerText`、普通请求成功/失败两条路径同步接入。历史回放与用户气泡不变。
- 怎么验证：安装版真机 E2E（`verify-turn-048.mjs`）**`ok:true` 19 项全通过**：回合容器三段顺序「推理摘要 < 工具活动 < 总结气泡」成立；活动行全部位于气泡外（气泡内活动行数 = 0）；总结气泡样式为不透明背景且「思考中…」被最终答案替换；普通图文路径同样得到样式化气泡且无活动行；取消路径冒烟通过。证据在 `.scratch/theme-probe/results-images-048/tbai-att042-fixture-llt9jJ/` 与 `results-turn-048b.log`。构建后环境逐项恢复（无 IDE/锁/3470 端口残留），安装哈希 win32 `5BE0738B3DDD`、win64 `CC5E11BA0577`。
- 坑：首次构建失败 TB5092 `Missing argument 'DomPropertyName'`——twinBASIC 里**函数返回对象必须 `Set ReasoningTarget = ...`**，缺 `Set` 会变成对 HtmlElement 默认属性赋值；加 `Set` 后构建通过。

## 0.4.7 (2026-11-28)

### 工具循环实时活动流：先看到思考与工具动作，再看到结论

- 问题现象：发出问题后要等整个请求-工具循环结束，气泡才一次性显示结论与思考过程，中间只有状态栏文字，等待过程不透明。
- 根因：`RunToolLoop` 是多轮同步 HTTP（每轮工具调用就是一次独立请求），轮与轮之间插件线程空闲且**明确知道**刚发生了什么工具活动，但这些信息只写进了状态栏，没有进入对话气泡。
- 改了什么：新增 `AppendActivityLine`——在当前助手气泡内追加一行灰色小字进度（`tbaiAct_*`，与 `tbaiText_` 互为兄弟节点，最终答案写入 `tbaiText_` 时不会清掉它们）。插入点覆盖整个循环：每轮开始气泡文本更新为「思考中（第 N 轮）…」；工具执行后按结果显示「✓ 已读取文件 xxx / ✓ 已修改文件 xxx / ✓ 已调用工具 xxx」；阶段不符与重复调用被拒时显示拒绝行；窗体工具显示「… 已调用窗体工具 xxx（验证中）」；写后编译检查显示「… 正在编译检查…」与结果行。初始等待文案从「...」改为「思考中…」。仍为轮次级粒度——真正的逐字流式需要 `stream:true`+四协议 SSE 解析，未在本版实施。
- 怎么验证：安装版真机 E2E（`verify-activity-047.mjs`）**`ok:true` 全通过**：普通图文轮无工具行、工具轮出现含 `read_file`/「已读取文件」的活动行、最终答案与活动行**同气泡共存**、「思考中…」占位被最终答案替换、预览回归与取消路径冒烟均通过；证据在 `.scratch/theme-probe/results-images-047/tbai-att042-fixture-W26BCR/` 与 `results-activity-047-retry.log`。构建后环境逐项恢复（无 IDE/锁/3469 端口残留），安装哈希 win32 `1DB6F1E7B50B`、win64 `43BC0175838C`。

## 0.4.6 (2026-11-28)

### 图片附件可单击预览、发送后在用户气泡里显示

- 问题现象：粘贴/选择截图后，缩略图单击或双击都没有反应；截图与文字一起发送后，用户气泡只有文字，看不到图片。模型请求里其实早已正确携带图片（0.4.2/0.4.5 真机 E2E 证明），缺的是本地查看与会话呈现。
- 根因：`AppendChatBubble(role, text)` 只接受文本，发送时 `AppendChatBubble "user", question` 没有把附件传进去；缩略图与气泡图片都没有点击处理器。
- 改了什么：页面脚本新增轻量预览层——单击任何 `tbaiAttImg_`（composer 缩略图）或 `tbaiMsgImg_`（气泡图片）打开全屏层显示原 data URL，单击遮罩或按 Esc 关闭；全程纯 JS，不把大 data URL 再送回桥，避开此前 base64 大图桥的尺寸限制。VB 侧 `AppendChatBubble` 新增可选 `images As Collection`，新增 `AppendBubbleImages` 在用户气泡里渲染 128×96 缩略图行，`SendClicked` 把 `userMessage.Images` 传入。历史回放仍只有文字（磁盘历史不保存附件），符合既有边界。
- 怎么验证：待构建、真机 E2E 与独立审查后回填。→ 已回填：安装版真机 E2E **60 项断言全通过**（见下方坑与边界节前的验证条目）。
- 怎么验证：安装版真机 E2E（`verify-images-046.mjs`）**60 项断言全通过**（`ok:true`，5 次假端点请求），覆盖：粘贴图片+文字、用户气泡显示与请求字节一致的图片、单击气泡图/缩略图打开全屏预览（Esc/单击关闭）、两张不同图片顺序正确、6 种 BMP 变体与 WebP 归一化后气泡字节与 wire 一致、RLE 拒绝、8 附件上限、Responses/Anthropic/Gemini 三协议 BMP 图片块；证据在 `.scratch/theme-probe/results-images-046/tbai-att042-fixture-BuBZX3/` 与 `results-images-046-final8.log`。构建后 INI/历史/注册表逐字节恢复，无残留 IDE/端口/锁。
- 坑与边界：内嵌脚本严禁 `//` 行注释（0.4.5 回归教训）；`check-pane-046.mjs` 提取注入脚本，在有换行和无换行两种形态下都通过 `vm.Script`，避免再次触发加载期 SyntaxError。调试期间曾误判两个问题：①IDE 页面存在**全局 `root` 对象**遮蔽 pane 作用域——探针必须走 `ev()`（带 PANE 前缀）而非裸 `cdp.evaluate`；②E2E 早期使用的 1×1 合成 PNG 常量 **IDAT CRC 无效**，Chromium 严格校验 CRC 故拒绝解码，报 "The source image could not be decoded."——是夹具坏数据而非产品缺陷，已换成 CRC 有效的蓝色/绿色 1×1 PNG。归一化会重新编码，输出字节与原图不同属预期，断言只比较「气泡/预览 ↔ wire」一致性，不再与原图字节比较。

## 0.4.5 (2026-11-28)

### 修复 0.4.4 内嵌脚本加载期回归：AI 面板按钮全部失效

- 问题现象：安装 0.4.4 后 AI 面板 DOM 能渲染，但 `root.__tbaiRing` 与 `root.__tbaiNormalizeImage` 都未定义，发送、附件、设置等按钮全部无响应。CDP 从 `#tbaiBridge` 取回注入脚本后 `eval` 抛 `SyntaxError: Unexpected end of input`，说明整个 pane 脚本在解析期就失败了。
- 根因：`script.Properties.innerText` 注入时换行被规范化为空格，`//` 行注释会吞掉同一"行"后面的所有代码。0.4.4 新增 BMP 解码器时引入了 4 行 `//` 注释，而项目内既有脚本一律用 `/* */` 块注释；结果脚本解析失败，拼接在其后的 `root.__tbaiRing = ...` 从未执行。严格对照：0.4.3 DLL 在相同 harness 下全通过，0.4.4 DLL 超时，确认问题由 0.4.4 改动引入。
- 改了什么：把 `ImageNormalize.js` 里 4 行 `//` 注释全部改成 `/* */` 块注释，重新生成 `mImageNormalizeScript.twin`；不改动任何解码/归一化逻辑。项目版本 Revision 4 → 5。
- 怎么验证：`ImageNormalize.js` 已无任何 `//`；`check-embedded-044.mjs` 确认镜像逐行一致、`node --check` 通过；离线 BMP 单测 11 项仍全通过；安装版真机 E2E（`verify-images-045.mjs`）92 项全通过，覆盖附件、BMP/PNG/JPEG/WebP/GIF 归一化、8 附件上限与四协议图片块；证据在 `.scratch/theme-probe/results-images-045/` 与 `results-images-045.log`。

## 0.4.4 (2026-11-28) — 已由 0.4.5 取代（加载期回归）

### 内置纯JS BMP解码器，BMP附件从明确拒绝改为真正支持

- 问题现象：0.4.3 中 BMP 经文件选择器添加会被明确拒绝并提示转换格式。根因是当时判断 WebView2 的 createImageBitmap 对 BMP 解码不可靠；依赖浏览器解码还会随版本/配置变化（例如 Edge 145 起移除了 BMP 内嵌 JPEG/PNG 的非标准扩展）。用户澄清 Chromium 原生支持标准 BMP 且关键是 `Content-Type: image/bmp`；本方案的 data URL 一直是 `data:image/bmp;base64,...`，MIME 正确。为了不依赖浏览器实现细节，仍选择内置解码器作为主路径。
- 改了什么：在 `ImageNormalize.js` 新增纯 JS 解码器 `bmpInfo`/`decodeBmp`：解析 BITMAPFILEHEADER 与 DIB 头，支持 BITMAPCOREHEADER(12)、BITMAPINFOHEADER(40)、V4(108)、V5(124)；支持 BI_RGB 与 BI_BITFIELDS，1/4/8/16/24/32 bpp，调色板、4 字节行对齐、自底向上与负高度 top-down、BITFIELDS 三/四掩码（含 alpha）；按小端解析 BGR/BGRA、5-5-5 与掩码位移。解码为 RGBA 后经离屏 canvas 进入既有等比缩放与 PNG/JPEG 输出流程，状态提示注明“BMP已本地解码”。RLE 压缩与截断/畸形文件仍明确拒绝，不静默失败。mAttachments 已按扩展名给 `image/bmp`，无需新增通道。
- 怎么验证：离线单测 `test-bmp-decode-044.mjs` 用合成 4×2 夹具断言 8 种变体（24bit/32bit/8bit/1bit/16bit/top-down/BITFIELDS/CORE）顶部红、底部绿像素正确，RLE8 与截断样本被拒绝，`image/x-ms-bmp` 别名可用，共 11 项通过。原计划的安装版真机 E2E 未通过：本版本引入的 `//` 行注释使注入脚本解析失败，pane 按钮全部失效，已由 0.4.5 修复并重跑（证据见下）。
- 坑与边界：夹具一度写错 1bit 的 MSB 位序、BITFIELDS 掩码与 LE 字节序、4 掩码数据的 bfOffBits，解码器一度在 `header(b)` 中误用 `bytes` 变量名——均由离线单测即时暴露并修正。BMP 通常无压缩、体积大，成功解码后仍受 4 MiB 输出上限与隐藏 input 的 base64 桥限制；20 MiB 原图上限仍未获真机证实（见 0.4.3）。非标准 JPEG/PNG-in-BMP 明确不支持，与 Edge 145 的移除方向一致。

## 0.4.3 (2026-11-28)

### 放宽原图接收并增加本地图片归一化

- 原图PNG/JPEG/WebP/GIF/BMP先按实际头部检查格式、单图20MiB/6400万像素/单边65535；WebView本地解码并等比缩放到4194304像素、最长8192，不放大。输出兼容PNG/JPEG，单图4MiB硬上限；透明图保持PNG，GIF明确仅第一帧。附件总数8，原图总50MiB。
- 新增独立单任务异步请求/结果邮箱，处理时禁止发送，结果按ID接受；新聊天/关闭后丢弃旧结果。输出尺寸、大小及首帧提示显示在状态与缩略图悬浮说明。默认自动清晰度模式，未增加额外清晰度选择开关。
- **实测边界/限制**：四种主格式、动图首帧、透明图、长截图已完成安装版真实body验收；但通过WebView隐藏input传入base64的桥在约4.8MiB JPEG上失效（请求未写入），因此以前声称的“单图20MiB原图上限”**未被真机证实，不能作为可用能力宣传**。大图片上限需要另立流式分块传输后再开放；当前有效范围以常见截图/中小图片为准。
- 最终证据：安装版真实UI十次假端点请求全通过（results-images-043/tbai-att042-fixture-savb55/summary.json）：PNG/JPEG/WebP/GIF/动图首帧/透明图/长截图均完成本地归一化、尺寸提示、四协议图片块；8附件上限、新聊天取消迟到结果、Responses/Anthropic/Gemini归一化块均通过。BMP明确拒绝。双架构安装哈希与最终构建一致，INI/历史/布局/注册表逐字节恢复，无测试进程残留。产物核对27项通过（results-final-images-043/summary.json）：内嵌源码镜像逐行一致、Settings/CRLF/双架构安装哈希全过；win32 SHA256 BDDD95D9EF55B000299C3AF6B71815BBBC561816E1CCCF72617ED01D265F42313，win64 66CA6041F0DD720E7664B0B3944E1438F92114AD64CB2556F6E228E54696A7BE。独立审查（agent-4）复核解码器字节序/像素预算、单作业队列与30s硬超时、附件与线上限溢出防护、对0.4.2 diff 无回归：无 Critical/High，无需改动；残余为已知限制（BMP拒绝、GIF首帧、单作业串行、mock非真实供应商能力）。
- 此阶段不声称模型上游保证接收大请求；四协议模型能力仍由端点决定。

## 0.4.2 (2026-11-28)

### 修复附件仅显示而未进入模型请求

- 附件改为已读取/校验的数据快照：PNG/JPEG图片生成typed image parts，文本白名单读取UTF-8或带BOM UTF-16正文；不再把缩略图/chip当发送成功。未知二进制、PDF/Office/压缩包明确拒绝。
- 四协议各自构造图片块（Chat image_url / Responses input_image / Anthropic base64 source / Gemini inlineData），无图片保持原文本形状；不改变既有非Chat工具协议，图片支持不等于四协议工具往返已验证。
- 每条最多4附件；每图2MiB、文本256KiB且64000字符上限；检查MIME签名/base64/严格解码和二进制字符。发送按唯一ID快照，删除只删除所选附件；受理后清输入附件，工具会话保持原请求快照。只保留最近一轮图片供下一次用户请求，旧图省略有文字说明；磁盘历史不保存附件，回放提示重添。
- 最终验证：安装版真实UI→本地假端点14次请求全部通过（results-attachments-042/tbai-att042-fixture-XW8XjY/summary.json）：四协议手动模式图片字节/MIME/正文、仅图空问题、UTF8/BOM UTF16、同名文件独立与删除、两张不同PNG、4附件上限、畸形/MIME不符/超限拒绝；Chat真正read_file工具返回源码并保持图片和文本快照。假端点不能证明真实上游视觉能力，非Chat工具协议未在本次修复。
- 两架构构建退出0；最终嵌入源码/Settings/CRLF/安装哈希24项全过（results-final-attachments-042/summary.json），win32 SHA256 91EC37CE7C24CBCF3341F07CB782A6632D5EF008A1394A5E071E35242D666283；win64 FF9D76785CE33D59E526F7007863B7F09058819FEB9FF333D433DEB3098200C5。另20项协议表达式离线检查通过，不冒充原生执行。独立审查发现添加失败残留可发送数据风险，改成UI成功后最后提交、删除先去数据后操作DOM；最终无未关闭High/Critical。
- 真实测试只发假图片和假文本；live设置修改前有受限ACL持久恢复清单，finally先退出自有IDE再精确恢复INI/历史/布局/注册表，无残留IDE/3464监听/附件锁。未发送用户截图或真实文件到外部。回滚基线：.scratch/backup-0.4.1-before-0.4.2（Sources/Settings/内嵌工程），上版DLL保留在Build/release-0.4.1。

## 0.4.1 (2026-11-27)

### 固定 AI 面板：隐藏自身关闭按钮，保留原生停靠与缩放

- 新增“固定 / 已固定”按钮，默认未固定；General/PanePinned 仅保存偏好，不保存任何布局坐标。固定时仅隐藏 AI 自己标题栏的 ×，并捕获同一标题栏的关闭点击；不覆盖 IDE 全局关闭函数、不修改其它窗口、不拦截退出。
- 固定时 Ctrl+Alt+A 只显示面板；解除固定恢复原有关闭与快捷键行为。拖动中的临时 DOM 脱离不视作销毁，按注册身份跟随标题栏重建。
- 设置写入改为同目录临时文件完整写完再 ReplaceFile 原子替换（新目标 no-clobber move）；固定偏好保存失败则保持旧状态并显示错误，避免无关固定动作因截断写入损坏端点配置。
- 真机修正：原生布局切换会销毁实例并以新运行时 ID 恢复占位；仅隐藏 × 不能覆盖此路径。固定模式下关闭通知启动 500ms 单次重绑定，要求仍为同一非空 CurrentProject，使用相同持久 ID 填回宿主占位，不记录坐标、不调用停靠 helper。切换布局沿用关闭语义：取消在途任务、开始新聊天；未固定时不自动重建。待最终生命周期验收回填。
- 已运行：固定防护离线 8/0，原生表单桥回归 77/0；最终源码/内嵌工程/生成 JS/安装双架构一致性 25 项。真实浮动与停靠固定/解除、自己的关闭拦截、快捷键、只读 INI 保存失败旧字节保留均通过；六点真实按下与宿主 dragover/drop/dragend 已证明实际停靠，未使用构造 DOM helper。原生布局保存与恢复已验证真实 AI 正文、持久 ID、完整布局及其它面板几何匹配。同一最终 DLL 的完整用户路径（含原生保存/恢复、重启位置匹配、解除后原生关闭及图标重开）已通过，证据 results-pane-pin-041/tbai-pane-pin-041-rcK7XV/summary.json。最终生命周期全流程也通过：固定且已加载工程时调用原生关闭窗口命令，测试 PID 在任何强制清理前自行退出；重启后原生关闭工程，等待 1.2s 无 AI 复活、插件列表保持空。完整证据 results-pane-pin-041/tbai-pane-pin-041-KoVyng/summary.json（真实流程与恢复共计以该文件统计为准）。本版宿主菜单未提供已实现的单插件卸载接口，此项明确未测。

## 0.4.0 (2026-11-27)

### 任务 B：编辑已有控件的标量属性（set_form_property）

- 新增 `set_form_property` 工具：按精确名称唯一定位已有控件，修改一个标量属性。白名单仅 `Caption`、`Text`（字符串）、`Visible`、`Enabled`（布尔）、`BackColor`、`ForeColor`（有符号 32 位 OLE color）；严格按类型校验值，逐字段白名单拒绝 `Name`/`Index`/`TabIndex`/几何/`_clsid`/`_className`/`_children`/图片/字体等字段。
- 复用现有 token → apply → undo → verify → save 闭环：`applyEdit` 通过原生 `prepareForMultipleChangeProperties` → `changeProperty` → `handleMultipleChangeProperties` → `undoPoint` 提交；`verifyEdit` 改为「把 before 中目标属性替换成新值后与 after 全等」，并用 `editSignature` 忽略原生 `changeProperty` 写入的 `_propertyChanged_*` 内部标记。单次编辑后快照即失效，必须重新 `read_form`；工具必须单独调用。
- **为什么**：这是用户要求的任务 B 的**最小安全子集**。改名/删除会破坏伴生 `.twin` 源码的事件处理器与成员引用，几何/媒体/字体有原生联动与复合结构，风险远高于标量属性，因此明确排除；z-order、控件数组、移动到已有容器也不开放。
- 系统提示与工具 schema 同步说明新工具及其边界。

**验证（Node v24.19.0，BETA1045）**：

- 离线安全回归 **77 passed / 0 failed**（20 种控件全量保留 + 属性编辑的标量/布尔/颜色类型校验、黑名单拒绝、定位歧义、部分写入、原生标记归一化）。
- 真实 IDE + 真正加载的 TbAi + 本地假模型端点：
  - 单属性闭环 `pass=true`（Caption 编辑 → 1 次保存/零错误编译 → 关闭重开保留）；在 `applied` 判定修正后的最终 DLL 上重跑仍 `pass=true`（runId `form-030-1795754782997-1700`）。
  - 属性批次1 `pass=true`：Caption / Visible / Enabled（6 次调用、3 次编译）。
  - 属性批次2 `pass=true`：BackColor / ForeColor（4 次调用、2 次编译）。
- **标记落盘疑问已用真机证据关闭**：对抗审查指出原生 `replacer` 只过滤 `__` 前缀，`_propertyChanged_*` 是单下划线可能进入序列化。对三个真机 E2E 保存后的打包 `.tbform` 直接检查：**markers = 0**，编辑后的 Caption 正确持久化（服务端回包已清理标记）。桥侧 `editSignature` 仍作比对层兜底；`applyEdit` 的 `applied` 判定改用 `editSignature`，避免 no-op 编辑仅因标记而误报写入。
- **对抗审查其余发现**：阶段门控与一次性 snapshot 设计严密，无「同一 snapshot 连 set 两次」漏洞；`call.Arguments` 布尔/数字原样保真；OLE color 有符号 32 位范围合法。审查提出的属性假失败风险（BackColor 连带 BackStyle 等）在真机批次2 未出现。
- 其余真机回归（本版安装 DLL，串行）：取消竞态 `pass=true`；源码编辑与工具批次 **25 passed / 0 failed**（工具清单已含 `set_form_property`）；对话历史 / 换模型 **16 passed / 0 failed**。运行点击沿用 0.3.0 六控件证据。
- **构建与安装**：`sync-build.ps1` 退出 0，errors=0、warnings=0；`Build/release-0.4.0/win32|win64/TbAi.dll` 与 `%APPDATA%/twinBASIC/addins/win32|win64/TbAi.dll` SHA256 一致（完整值见终审 summary）。
- **终审**：32 项检查全通过（16 个内嵌 `.twin` 源码逐字节一致、生成 JS 与 `FormBridge.js` 一致、双架构哈希、任务 B + 四批控件 E2E + 取消/源码/历史/运行点击证据、离线日志 `failed=0`）；每轮真机后 INI、历史与注册表快照逐值恢复，无残留 IDE 进程或独占锁。

**已知限制（发布说明）**：

1. **Text 属性未在真机验证**：原 fixture 只有三个 CommandButton（无 `Text` 键），Text 编辑由类型白名单与离线测试覆盖；真机 TextBox/ComboBox 的 Text 编辑留待后续专项。
2. Frame 子控件编辑、控件数组（同名多 Index）、窗体自身作为目标均不支持或会被安全拒绝。
3. 失败时**不自动撤销**：报错可能意味着属性已改（`possible partial change`），须手工检查设计器后重试。
4. 颜色仅做有符号 32 位范围校验，不校验 OLE_COLOR 语义；模型给无符号颜色值会被拒绝。
5. 自动保存 + 实时编译检查不等于运行测试。

**证据**：终审 `.scratch/theme-probe/results-final-030/summary.json`；离线 `.scratch/theme-probe/test-form-bridge-030-latest.log`；任务 B E2E `results-form-030/form-030-1795754782997-1700`（最终 DLL 的 Caption 闭环）、`form-030-1795754566429-11352`（Caption/Visible/Enabled）、`form-030-1795754625899-4992`（BackColor/ForeColor）；取消 `results-form-cancel-030/form-cancel-030-1795753720517-6992/`；源码 `results-source-030/`；历史 `results-0265/summary.json`。原生语义探针与审查结论在 `.scratch/form-ext-probe/probe-taskb-040.mjs`。**回滚**：同 0.3.4，`.scratch/backup-0.2.65-before-0.3.0` 保留改动前 Sources / Settings / 内嵌工程与已安装 DLL；仅 IDE 完全关闭后按原架构恢复。

---

## 0.3.4 (2026-11-27)

### 新增：补齐剩余 12 种普通 VB 窗体控件

- `add_form_control` 的 `type` 枚举从 8 种扩展到 20 种，新增 PictureBox / Image / Shape / Line / HScrollBar / VScrollBar / Timer / FileListBox / DirListBox / DriveListBox / Data / OLE。CLSID 全部取自 IDE 已安装 VB 包源码中带 `[WindowsControl]` 配对的 `[ClassId]`，有样例的 5 种另由包内嵌 `.tbform` 的 `_clsid` 交叉确认。
- 把每种控件的类型专属语义收敛到 `TYPE_META` 表（text: caption/text/none，geom: rect/line），避免继续堆正则判断：
  - **Line** 使用 `x1/y1/x2/y2` 端点坐标（原生 `.tbform` 实测 Line 无 Left/Top/Width/Height），要求 x1<x2 且 y1<=y2；工具 schema 把 x1/y1/x2/y2 作为可选整数字段，几何必填由 JS 按类型校验。
  - PictureBox / Image / Shape / Line / 滚动条 / Timer / 三种列表框 / Data / OLE 无标量文字属性，`text` 一律拒绝；`read_form` 摘要对 Line 显示 X1/Y1/X2/Y2。
- 系统提示与工具 schema 同步列出全部 20 种类型及 Line 的几何口径。
- **为什么**：用户要求覆盖 BETA1045 已知的全部普通控件。`no_designer`（Report/MDIForm/PropertyPage/Menu）、窗体根 Form、内部类/包/ActiveX 控件仍明确排除，不属于「可拖入窗体的普通控件」。
- **E2E 策略**：生产 `MAX_COMPILE_ATTEMPTS=5` 不放宽；12 种新控件分 4 批、每批 3 种（各 1 次编译）做真机验证，每批从干净的原始 fixture 起步，避免批次间状态污染。

**验证（Node v24.19.0，BETA1045）**：

- 离线安全回归 **71 passed / 0 failed**（20 种类型的 state/live 双向 retain 全量覆盖 + Line 端点几何/退化坐标 + 13 种无标量文字类型的 text 拒绝）。
- 真实 IDE + 真正加载的 TbAi + 本地假模型端点：**4 批 E2E 全部 pass=true**，每批 3 种新控件、6 次工具调用、3 次真实保存与零错误编译反馈；12 种新控件的类型、CLSID、位置（Line 为 X1/Y1/X2/Y2）在打包工程与关闭重开 IDE 后均保留。逐批：①PictureBox/Image/Shape ②Line/HScrollBar/VScrollBar ③Timer/FileListBox/DirListBox ④DriveListBox/Data/OLE。早期 8 种类型沿用 0.3.1–0.3.3 证据，代码路径未改动。
- **原生尺寸钳制口径（真机实测修正）**：Timer 等不可见控件原生强制 27×27；FileListBox/DirListBox/DriveListBox 按整行吸附高度（请求60px 实测56px）；滚动条按系统厚度。这些类型在 `TYPE_META` 标 `nativeSize`，桥 `verify()` 与 E2E oracle 只严格核对身份、Left/Top 与 Line 端点，宽高只要求原生值为正，不谎称任意像素尺寸。最初批次3因 FileListBox 高度钳制失败，按真机证据修正后重跑通过。
- **对抗审查发现并已修的 High 项**：工具 schema 的 `required` 原含 left/top/width/height，与 Line 用 x1..y2 矛盾（严格客户端会拒发）→ 改为只要求 type/name，几何由宿主按类型严格校验；E2E 补丁脚本不可重入 → 改为从 0.3.3 模板每次生成对应批次（`make-e2e-batch-034.mjs`），批次间不累积。
- **E2E 分批策略**：生产 `MAX_COMPILE_ATTEMPTS=5` 未放宽；每批 3 种新控件（3 次编译），从原始 fixture 独立复制，避免批次间状态污染。
- 其余真机回归（本版安装 DLL，串行）：取消竞态 `pass=true`；源码编辑与工具批次 **25 passed / 0 failed**；对话历史 / 换模型 **16 passed / 0 failed**。运行点击沿用 0.3.0 六控件证据：本版只扩展类型表与几何口径，未触及运行/源码/历史路径。
- **构建与安装**：`sync-build.ps1` 退出 0，errors=0、warnings=0；`Build/release-0.3.4/win32|win64/TbAi.dll` 与 `%APPDATA%/twinBASIC/addins/win32|win64/TbAi.dll` SHA256 一致；win32 `2DFAA00CF5D9E17A…`、win64 `75553A6E55217B85…`（完整值见终审 summary）。首次构建因 mFormTools.twin 注释插入破坏 VB 续行而失败，修正注释位置后重建通过。
- **终审**：31 项检查全通过（16 个内嵌 `.twin` 源码逐字节一致、生成 JS 与 `FormBridge.js` 一致、双架构哈希、四批 E2E + 取消/源码/历史/运行点击证据、离线日志 `failed=0`）；每轮真机后 INI、历史与注册表快照逐值恢复，无残留 IDE 进程或独占锁。
- 明确排除：`no_designer`（Report/MDIForm/PropertyPage/Menu）、窗体根 Form、内部/包/ActiveX 控件与自定义控件；属性编辑/删除/改名/z-order（任务 B）不在范围。

**证据**：终审 `.scratch/theme-probe/results-final-030/summary.json`；离线 `.scratch/theme-probe/test-form-bridge-030-latest.log`；四批 E2E `results-form-030/form-030-1795739755985-11776`（批1）、`form-030-1795739807087-4816`（批2）、`form-030-1795740109919-11980`（批3）、`form-030-1795740160649-9444`（批4）；取消 `.scratch/theme-probe/results-form-cancel-030/form-cancel-030-1795740258587-1972/`；源码 `.scratch/theme-probe/results-source-030/`；历史 `.scratch/theme-probe/results-0265/summary.json`；运行点击（0.3.0）`.scratch/theme-probe/runtime-030/runtime-030-20261126T134151874Z-d952f546/`。取证脚本 `extract-12-types-034.mjs` / `probe-missing7-034.mjs`，E2E 分批脚本 `make-e2e-batch-034.mjs`，对抗审查结论见 `.scratch/form-ext-probe/`。对应目录含原始 summary 与诊断，不以中间失败轮次冒充最终通过。**回滚**：同 0.3.3，`.scratch/backup-0.2.65-before-0.3.0` 保留改动前 Sources / Settings / 内嵌工程与已安装 DLL；仅 IDE 完全关闭后按原架构恢复。

---

## 0.3.3 (2026-11-27)

### 新增：Frame 容器 + 白名单子控件

- `add_form_control` 的 `type` 枚举新增 `Frame`（设计期 CLSID `{33AD4EE8-6699-11CF-B70C-00AA0060D393}`，取自 IDE VB 包源码中带 `[WindowsControl]` 的 `[ClassId]`，并由包内嵌 `.tbform` 样例交叉确认）。Frame 的 `text` 映射到 `Caption`。
- Frame 可选 `children` 参数：**仅 Frame 支持**，深度限 1、数量 1–8；每个子控件只能是七种非容器类型之一，字段仍限 type/name/text/left/top/width/height，几何相对 Frame；不接受嵌套 `children`、不接受 Frame 作为子控件、不接受控件数组。
- 桥复用同一 token→apply→undo→verify→save 闭环：`makeProps` 递归构造父与子的原生 props（`deserializeControls` 按原生 `_children` 递归语义创建），`checkTree` 递归校验父与每个子的身份/CLSID/几何/文字，`retainsExplicit`/双签名与「移除新增子树后与 before 相等」的无关属性证明保持严格。
- 系统提示与工具 schema 同步说明 Frame 与 children 边界。
- **为什么**：只读探针（`probe-container-report.md`）确认 IDE 原生 `getControlFromProperties` 支持 `_children` 递归粘贴，裸 Frame 在桥副本中可走同一 verify；但现有 schema 拒绝子控件、verify 只覆盖单个控件，因此本版按「结构化白名单 + 深度1」专门设计，不开放任意 JSON 或任意嵌套。

**验证（Node v24.19.0，BETA1045）**：

- 离线安全回归 **56 passed / 0 failed**（原 50 项全保留，新增 Frame 裸用、Frame+children 递归校验、children 仅 Frame、禁止嵌套/重复/超限等 6 项）。
- 真实 IDE + 真正加载的 TbAi + 本地假模型端点：**2 次工具调用、1 次真实保存与新鲜零错误编译反馈，pass=true**；Frame 的 `_isFrame:true`、Caption、位置尺寸，以及两个子控件（CommandButton / Label）的 CLSID、中文文字与相对几何，在打包工程与关闭重开 IDE 后均保留。早期七种类型沿用 0.3.1/0.3.2 证据，代码路径未改动。
- **E2E 范围说明**：生产 `MAX_COMPILE_ATTEMPTS=5` 未放宽；本轮只验证新增的 Frame+children 路径（1 次编译），早前类型保留既有真机证据。
- 其余真机回归（本版安装 DLL，串行）：取消竞态 `pass=true`；源码编辑与工具批次 **25 passed / 0 failed**；对话历史 / 换模型 **16 passed / 0 failed**。运行点击沿用 0.3.0 六控件证据：本版只改窗体桥类型表与 children 校验，未触及运行/源码/历史路径。
- **构建与安装**：`sync-build.ps1` 退出 0，errors=0、warnings=0；`Build/release-0.3.3/win32|win64/TbAi.dll` 与 `%APPDATA%/twinBASIC/addins/win32|win64/TbAi.dll` SHA256 一致；win32 `D1F8DF2096AC20B3…`、win64 `AD981181D4989538…`（完整值见终审 summary）。
- **终审**：28 项检查全通过（16 个内嵌 `.twin` 源码逐字节一致、生成 JS 与 `FormBridge.js` 一致、双架构哈希、五条真机/回归证据、离线日志 `failed=0`）；每轮真机后 INI、历史与注册表快照逐值恢复，无残留 IDE 进程或独占锁。

**证据**：终审 `.scratch/theme-probe/results-final-030/summary.json`；离线 `.scratch/theme-probe/test-form-bridge-030-latest.log`；表单 E2E `.scratch/theme-probe/results-form-030/form-030-1795736839144-8196/`；取消 `.scratch/theme-probe/results-form-cancel-030/form-cancel-030-1795736896868-6540/`；源码 `.scratch/theme-probe/results-source-030/`；历史 `.scratch/theme-probe/results-0265/summary.json`；运行点击（0.3.0）`.scratch/theme-probe/runtime-030/runtime-030-20261126T134151874Z-d952f546/`。只读探针与结论见 `.scratch/form-ext-probe/probe-container-report.md`，可复用清单见 `.scratch/form-ext-probe/label-playbook.md`；对应目录含原始 summary 与诊断，不以中间失败轮次冒充最终通过。**回滚**：同 0.3.2，`.scratch/backup-0.2.65-before-0.3.0` 保留改动前 Sources / Settings / 内嵌工程与已安装 DLL；仅 IDE 完全关闭后按原架构恢复。

---

## 0.3.2 (2026-11-27)

### 新增：原生窗体设计器支持 CheckBox / ComboBox / OptionButton

- `add_form_control` 的 `type` 枚举新增三种 VB 原生控件，设计期 CLSID 全部取自 IDE 已安装 VB 包源码中带 `[WindowsControl]` 配对的 `[ClassId]`（CheckBox `{33AD4EF8-6699-11CF-B70C-00AA0060D393}`、ComboBox `{33AD4F08-6699-11CF-B70C-00AA0060D393}`、OptionButton `{33AD4F00-6699-11CF-B70C-00AA0060D393}`），CheckBox/ComboBox 另由 VB 包内嵌 `.tbform` 样例的 `_clsid` 交叉确认。
- 文字属性按控件类分别映射：CheckBox / OptionButton 用 `Caption`，ComboBox 用 `Text`（与 TextBox 一致）。OptionButton 保留原生 `_isExclusiveWithinContainer=true` 语义。
- **ComboBox 高度口径（真机实测修正）**：ComboBox 默认 `IntegralHeight=true` 会把高度吸附到整行，创建时显式设 `False`；但**闭合状态的 ComboBox 高度最终由字体/样式决定，原生仍会钳到单行高度**（本轮 FontSize 8.25 下请求120px 实测为21px），与 ListBox 设 `IntegralHeight=false` 即可保留任意像素高度不同。因此桥的 `verify()` 对 ComboBox 只要求高度为正数，仍严格核对 Left/Top/Width、类型、CLSID 与文字；不谎称 ComboBox 支持任意像素高度。
- 系统提示与工具 schema 的 `text` 描述同步列出七种类型及各自文字映射；其余状态机、一次性快照、原生 Undo、保存与新鲜编译闭环不变。
- **为什么**：0.3.1 用 Label 打通了「新类型离线 + 真机验收」的可复用路径（`.scratch/form-ext-probe/label-playbook.md`），本版按同一清单扩展到三种与现有模板同构的简单控件；容器类（Frame）、报表类、UserControl / 自定义控件与任务 B 仍不在范围内。

**验证（Node v24.19.0，BETA1045）**：

- 离线安全回归 **50 passed / 0 failed**（原 44 项全保留，新增三种类型的 state/live 双向 retain、Caption/Text 映射、原生默认补齐、ComboBox 原生钳高语义，以及覆盖全部七种 CLSID 的 schema 一致性用例）。
- 真实 IDE + 真正加载的 TbAi + 本地假模型端点：**6 次工具调用、3 次真实保存与新鲜零错误编译反馈，pass=true**；CheckBox / ComboBox / OptionButton 的类型、CLSID、中文文字与位置在设计器、打包工程和关闭重开 IDE 后均保留。原四种类型（CommandButton / TextBox / ListBox / Label）的代码路径未改动，沿用 0.3.1 真机证据。
- **E2E 范围说明**：生产 `MAX_COMPILE_ATTEMPTS=5` 是防跑飞的安全上限，本版**没有为了塞进 7 种类型测试而放宽它**；真机 E2E 每轮只验证本次新增的三种类型（3 次编译），原四种类型保留 0.3.1 已通过的证据。
- 其余真机回归（本版安装 DLL，串行）：取消竞态 `pass=true`（模型等待期真实取消，延迟 add 未投递、无保存/编译、工程 SHA 未变）；源码编辑与工具批次 **25 passed / 0 failed**（6 个 case、40 次请求）；对话历史 / 换模型 / 多行与重复提问 **16 passed / 0 failed**。运行点击沿用 0.3.0 六控件证据：本版只改窗体桥类型表，未触及运行/源码/历史路径。
- **构建与安装**：`sync-build.ps1` 退出 0，errors=0、warnings=0；`Build/release-0.3.2/win32|win64/TbAi.dll` 与 `%APPDATA%/twinBASIC/addins/win32|win64/TbAi.dll` SHA256 一致；win32 `9499ED9665AB096AFBDAED8195158DC14614A85CEC375F50801C49298A81EB0A`；win64 `7442B4F6E76D4EFF879E508633EF7A6C8B5CDA18585BB9B9E5198633F6B18B`。
- **终审**：28 项检查全通过（16 个内嵌 `.twin` 源码逐字节一致、生成 JS 与 `FormBridge.js` 一致、双架构哈希、五条真机/回归证据、离线日志 `failed=0`）；每轮真机后 INI（`D5D2B16BD3CE6C6845EE381AFEF5D2BCFEAD694B4B039DB3D903DF59E936EB06`）、历史（`C7000D3EAAE25CDC881BF7B2D7FDF2CD6426AD534142E48EC4F1B09EF9EA6D0F`）与注册表快照逐值恢复，无残留 IDE 进程或独占锁。

**证据**：终审 `.scratch/theme-probe/results-final-030/summary.json`；离线 `.scratch/theme-probe/test-form-bridge-030-latest.log`；表单 E2E `.scratch/theme-probe/results-form-030/form-030-1795735217959-7476/`；取消 `.scratch/theme-probe/results-form-cancel-030/form-cancel-030-1795735349955-3600/`；源码 `.scratch/theme-probe/results-source-030/`；历史 `.scratch/theme-probe/results-0265/summary.json`；运行点击（0.3.0）`.scratch/theme-probe/runtime-030/runtime-030-20261126T134151874Z-d952f546/`。可复用清单见 `.scratch/form-ext-probe/label-playbook.md`；对应目录含原始 summary 与诊断，不以中间失败轮次冒充最终通过。**回滚**：同 0.3.1，`.scratch/backup-0.2.65-before-0.3.0` 保留改动前 Sources / Settings / 内嵌工程与已安装 DLL；仅 IDE 完全关闭后按原架构恢复。

---

## 0.3.1 (2026-11-27)

### 新增：原生窗体设计器支持 Label 控件

- `add_form_control` 的 `type` 枚举新增 `Label`（CLSID `{33AD4ED8-6699-11CF-B70C-00AA0060D393}`，取自 IDE 已安装 VB 包源码，不是运行时 ProgID 猜测）。模型的 `text` 映射到原生 `Caption`（与 CommandButton 一致），而不是 `Text`；不传 `text` 时沿用 VB 原生默认值（控件名）。工具 schema 的 `description` 同步写明「button or Label Caption」，`read_form` 提示词同步列出第四种类型。
- **为什么**：0.3.0 只支持 CommandButton / TextBox / ListBox。Label 是 VB 窗体最常用的无窗口控件之一，但它与有窗口控件的原生补齐路径不同（AutoSize / WordWrap / UseMnemonic / BackStyle / `_paintedByParent` 等默认属性、图像初始化行为）。按对抗审查的建议，本版**只打通单个新类型的「真机验收」路径并沉淀成可复用脚本**，跑通全部回归后再决定其余类型以及是否立项 B（嵌套容器 / Report / UserControl），避免一次性引入多个未经真机验证的原生交互差异。
- **离线可复用验收能力**：`test-form-bridge-030.mjs` 的 fixture 新增 `nativeDefaults` 选项，模拟原生设计器 `refreshPendingControls` 对新控件补齐的默认属性；断言这些属性被持久化到提交状态、不改写显式几何与 Caption、不降级成超时或「可能部分写入」。后续每加一种控件类型都可复用同一路径先做离线验收。

**验证（Node v24.19.0，BETA1045）**：

- 离线安全回归 **44 passed / 0 failed**（原 39 项全保留，新增 Label 类型回归、Caption/Text 映射、无 text 默认值、原生默认补齐、工具 schema 与 CLSID 一致性共 5 项）。
- 真实 IDE + 真正加载的 TbAi + 本地假模型端点：**9 轮 / 8 次工具调用、4 次真实保存与新鲜零错误编译反馈**；CommandButton / TextBox / ListBox / Label 的类型、CLSID、中文文字与位置尺寸在设计器、打包工程和关闭重开 IDE 后均保留；原控件及原有属性值保留。真机 `saved-form.json` 里 Label 为 `_className:"Label"`、`Caption:"AI标签"`、`Left:160 Top:180 Width:120 Height:20`、`AutoSize:false` / `WordWrap:false`，并**不含 `TabStop`**（桥统一设置，原生按控件类清理，未污染工程）；允许 IDE 现场已观察到的缺省属性补齐（Alignment / BackStyle / UseMnemonic / 字体等），不忽略几何或 Caption 变更。
- **其余真机回归（本版安装 DLL，串行执行）**：取消竞态 `pass=true`（模型等待期真实取消，延迟的 `add_form_control` 未进入设计器、无保存/编译）；源码编辑与工具批次 **25 passed / 0 failed**（6 个 case、40 次请求，含读→坏批写→真实诊断→修复→保存、同诊断停止、5 次编译上限、16 次请求上限、编译等待中关窗）；对话历史 / 换模型 / 多行与重复提问 **16 passed / 0 failed**。运行点击证据沿用 0.3.0 的六控件运行时结果：本版只改窗体桥的类型表，不改动运行、源码与历史路径。
- **构建与安装**：`sync-build.ps1` 退出 0，errors=0、warnings=0；Sources 与 Settings 重新导入 twinproj 后完成双架构构建、暂存与安装。`Build/release-0.3.1/win32|win64/TbAi.dll` 与 `%APPDATA%/twinBASIC/addins/win32|win64/TbAi.dll` SHA256 分别一致；win32 `95039212204FFC53807F115116AF85D711873B5CB11C5C3748A9A592C759E8F0`；win64 `C666999BADFC8661E8B77D60766B2949B61ADF5FA1857D3439DC1EB4ED2949AE`。
- **终审**：28 项检查全通过（16 个内嵌 `.twin` 源码与磁盘逐字节一致、生成 JS 与 `FormBridge.js` 一致、双架构哈希、五条真机/回归证据、离线日志 `failed=0`）；每轮真机后 INI（`D5D2B16BD3CE6C6845EE381AFEF5D2BCFEAD694B4B039DB3D903DF59E936EB06`）、历史（`C7000D3EAAE25CDC881BF7B2D7FDF2CD6426AD534142E48EC4F1B09EF9EA6D0F`）与注册表快照逐值恢复，无残留 IDE 进程或独占锁。
- **证据隔离修复**：`setupFixture()` 每次运行都会删除整个 `p256-export` 树（历史回归也调用它），原本写在 `_verify-0256` 里的源码回归证据会被后续回归清空。本版把源码回归的 jsonl / feedback / summary 改写到 `.scratch/theme-probe/results-source-030/`，共享 `.running` 锁仍留在 `_verify-0256` 以维持跨脚本互斥；并把表单 E2E / 取消 / 源码 / 历史 / 运行点击五条证据全部纳入 `final-form-030.mjs` 断言。

**证据**：终审 `.scratch/theme-probe/results-final-030/summary.json`；离线 `.scratch/theme-probe/test-form-bridge-030-latest.log`；表单 E2E `.scratch/theme-probe/results-form-030/form-030-1795710158364-8036/`；取消竞态 `.scratch/theme-probe/results-form-cancel-030/form-cancel-030-1795710376958-3448/`；源码回归 `.scratch/theme-probe/results-source-030/`（25/0）；历史回归 `.scratch/theme-probe/results-0265/summary.json`（16/0）；运行点击（0.3.0）`.scratch/theme-probe/runtime-030/runtime-030-20261126T134151874Z-d952f546/`。新增类型可复用清单见 `.scratch/form-ext-probe/label-playbook.md`。对应目录含原始 summary 与诊断，不以中间失败轮次冒充最终通过。

**回滚**：同 0.3.0，`.scratch/backup-0.2.65-before-0.3.0` 仍保存改动前的 Sources / Settings / 内嵌工程与已安装 DLL；仅 IDE 完全关闭后按原架构恢复。

---

## 0.3.0 (2026-11-26)

### 新增：AI 在原生窗体设计器创建控件

- 新增 `read_form` 和 `add_form_control`；支持普通 Windows Form 的 CommandButton、TextBox、ListBox，显式像素位置尺寸、控件名及按钮/文本框文字。模型不接触任意 JS、CLSID 或工程二进制。
- `read_form` 读取伴生源码和真实设计器快照；新增前检查当前工程/树根/编辑器/文档版本/源码与布局，快照一次消费。严格 JSON 检查拒绝重复键、尾随内容、未知字段、非法类型、重名和越界；工具调用混合批次整体拒绝并逐 call-id 反馈。
- 设计器通过异步邮箱及 Timer 驱动，使用 IDE 原生批量新增与 Undo 提交；等待控件初始化和提交后，复用保存/实时编译闭环，并额外核对表单内容、版本及保存确认。表单不是 Monaco，不伪装成源码文本写入。
- 取消/新会话/关窗清理待办，副作用前检查模型等待期间已排队的用户操作。已创建但未确认的异常明确报告可能部分修改，不盲目回滚/重试；窗体使用 IDE 原生撤销，AI 文本撤销按钮不冒充表单撤销。
- 兼容范围限定 BETA1045；尚不开放 Report、UserControl、自定义控件、嵌套容器或新建窗体。保留原有源码编辑/会话历史/端点设置/宿主原生布局管理。

**实现过程**：首次真实测试发现直接 `addControl` 加 DOM 后的图像初始化回包会用默认 Caption 覆盖模型文字；改为设计器稳定后走原生批量粘贴/新增通道，不能用离线模拟通过替代真实宿主验证。修复 VB 参数 `readText` 遮蔽同名函数以及 ByRef 类字段不回写问题。

**验证（最终安装版，Node v24.19.0，BETA1045）**：

- win32/win64 构建均退出 0、errors=0、warnings=0，安装与暂存 SHA256 一致。win32 `45B73466D48DA8F541FF0897A03B5D02C95350B8D4C0EAD4E143E4F2FEC1D33E`；win64 `2E117FD8283F33E4E9DACA5377D37494694DB5A076592A75B13DA71FD9518F72`。
- 离线安全回归 **39 passed / 0 failed**：严格参数、路径、GUID、token、重复请求、源码/布局版本、取消/错误/超时、空媒体序列化、默认属性补齐与列表框精确高度。
- 真实 IDE + 真正加载的 TbAi + 本地假模型端点：**6 次工具调用、3 次真实保存与新鲜零错误编译反馈**；CommandButton/TextBox/ListBox 的类型、CLSID、中文文字与位置尺寸在设计器、打包工程和关闭重开后均保留；原控件及原有属性值保留。仅允许 IDE 现场已观察到的缺省属性补齐，以及指定空图片字段 `[]`/空字符串等价，不忽略非空图片或布局变更。
- 独立复制的运行项目完整链接 errors=0/warnings=0，运行时六控件可用、中文 UTF-16 值与 px/twip 几何准确、可见且启用、列表框 AddItem 成功。只对本次启动的进程按钮发送原生 `BM_CLICK`，确实进入生成按钮事件并记录 `CLICK_OK=1`；不运行用户工程。
- 真实取消竞态：第二次模型 HTTP 响应暂缓，点击真实取消按钮并确认 action 入队，再返回合法 add 调用；新增工具没有投递、没有保存/编译、工程 SHA256 未变，观察期无后续请求。
- 旧源码读→坏批写→真实错误反馈→修复→保存回归 **7/7**；对话历史、换模型、多行与重复提问回归 **16/16**。独立只读对抗审查最终无 Critical/High 阻断。
- 本次双架构均已安装，但真实控件/点击链路执行架构为 win32；未宣称 win64 运行点击已测。INI、历史与注册表逐字节/逐值恢复，只关闭测试启动的 IDE/EXE。

**证据**：`.scratch/theme-probe/results-final-030/summary.json` 汇总内嵌源码/生成 JS/安装哈希，真实表单为 `results-form-030/form-030-1795700187614-17700`，运行点击为 `runtime-030/runtime-030-20261126T134151874Z-d952f546`，取消为 `results-form-cancel-030/form-cancel-030-1795701008793-24536`；对应目录含原始 summary 和诊断，不以中间失败轮次冒充最终通过。

**本次实测发现**：ListBox 默认 IntegralHeight=True 会将72px调整为69px，创建新列表框时明确设 False。Form_Load 时控件 Visible=False 是窗体未显示的正常时序，运行 witness 放 Form_Activate 一次执行。`AscW` 为有符号16位，需要 Long 掩码后核对UTF-16。

**回滚**：`.scratch/backup-0.2.65-before-0.3.0` 保存原 Sources、Settings、内嵌工程及安装的 win32/win64 DLL；仅 IDE 完全关闭后按原架构恢复。不修改用户端点、历史及已保存布局。

## 0.2.65 (2026-11-25)

### 1. 修复：换模型后新模型看不到上文导致答非所问

**用户报告**：更换模型后，模型不知道之前的问话，出现答非所问。

**根因**：`SendClicked` 每次新建一个只含当前问题的 `messages`；此前的提问和回答只存在于界面气泡（`tbaiMsg_*`）与本地历史文件，从未进入请求。切换端点只改变 `mConfig.Active`，新模型因此在完全空白的对话上回答当前一句话，与界面显示的对话不符。

**参考设计**：DSH 自身的 `@deepseek-ai/dsh-session` 把每个模型可见事实记为类型化事件（turn/start、user/message、assistant/message、tool/result、turn/end），由 `deriveMessages()` 派生模型历史；换模型只改请求头，不改历史。`dsh-session-turn-outline` 明确"提示词只取带人类来源的 user/message，注入上下文与工具结果不进入导航"。TbAi 采用同一思路的**最小实现**（不为插件引入事件溯源框架）。

**最终实现**：新增 `ConversationTurn.twin`（问题/回答/序号/generation 四字段的对象）。`SendClicked` 在发出请求**之前**创建该轮对象并入 `mTurns`，即使请求失败或被换模型，问题也已经留在本会话里；回答到达时由 `RecordAnswer` 按对象归属填入。发送时 `AppendConversationHistory` 把往期轮次转成真实的 user/assistant 消息放在当前问题前面。预算：内存最多40轮、发送最多12轮且合计最多12000字符，从最新往回累计，超长的最新轮仍发送而不退化成"全部发送"。新聊天/关闭窗格/回放历史都会递增 `mChatGeneration`，迟到的旧回答按 generation 判定丢弃。换模型提示改为"[model changed: 旧 → 新] (对话上下文已一并发送)"。

**实现要点与踩坑（含被推翻的中间方案，勿照抄）**:

- 中间方案曾用 `mTurnMessages` + 倒序找"最后一条 role=user 消息"来认领问题——**这是错的**：工具循环的编译反馈也是 role=user（TbAiAddin.twin 的 `feedback` 消息），会被认成用户问题。最终改为轮次对象直接持有问题，不从 messages 猜。
- 中间方案曾用字符串标记 `%%ANSWER%%` 拼接并截取第一行——用户提问里若含标记或多行提问会被截断/切错。最终改为对象两字段、完整原文。
- 中间方案曾按裸问题文本去重——用户重复问同一句、后一次回答不同会被吞掉。最终**不去重**，每次提问都是独立一轮。
- twinBASIC 坑：`For` 循环内 `Dim x As New AiMessage` **复用同一对象**，集合里两条历史都指向最后一条内容；必须 `Dim x As AiMessage` + `Set x = New AiMessage`。
- twinBASIC 坑：同一过程内两次 `Dim` 同名变量报 TB5134 重复定义/TB5073 歧义，需不同变量名。
- twinBASIC 坑：Public Class 带参构造会让 COM 生成隐式默认构造失败（TB5135）；改为无参 `New` + `Init` 方法。

**边界**：只发送本会话内的轮次，不跨会话回放历史文件；不改变工具循环的消息结构、读后写校验、编译闭环与自动保存行为；不引入跨会话长期记忆；工具调用往返不写入对话历史，只有用户问题与最终展示的回答（失败时为错误提示）作为一轮。

**预算语义**：MAX_HISTORY_CHARS=12000 是**带例外的软预算**——最新一轮若自身超过12000字符仍会发送（丢弃当前问题比偶尔超限更糟），此时不再附加更早轮次；其余情况从最新往回保持**连续后缀窗口**，第一个放不下的轮次即停止，不在中间留空洞。MAX_STORED_TURNS=40 是数量上限，不是严格字节上限。generation 守卫的保证限于当前"同步HTTP+单活动请求"执行模型；若改成真正异步并发请求，应把轮次对象随请求/回调显式传递而非回调时读共享 `mActiveTurn`。

**验证**：真实IDE（安装后的0.02.0065，启动后断言Add-Ins含TbAi AI Assistant）本地假端点回归 **16 passed / 0 failed**：三轮常规问答与换模型上下文、无重复；多行问题完整回放（核对历史消息原文，非当前问题）；重复提问保留两轮且两组不同回答在后续请求中都持久存在；**请求失败（HTTP 400、无回答）的问题仍出现在下一次请求中**；超过12轮后只发送最近12轮的连续窗口、丢弃最旧、保留最新；切换提示含"对话上下文已一并发送"；INI与历史逐字节恢复、注册表恢复、无遗留测试IDE。证据 `.scratch/theme-probe/results-0265/summary.json`。双架构构建：win32 `0BE5F22208F6…`、win64 `3B1CD5E428BD…`，安装文件与暂存产物SHA256一致，容器18个源文件与Sources逐字节一致。独立只读对抗复核最终结论：**无剩余blocking**。0.2.64回滚副本保留。

**过程中的测试教训**：先前几轮"通过"的结果不可信——测试用私有APPDATA启动IDE，IDE并不加载该APPDATA下的插件，实测插件根本未运行；且断言读取的是界面气泡而非请求体。已改为启动后断言 `root.getAddinsList` 确实含TbAi，并以**实际请求体**作为唯一判据。

## 0.2.64 (2026-11-25)

### 1. 按用户决定撤除专用布局兼容层，交由IDE原生布局管理

**用户决定**：使用「窗口 → 面板布局 → 将当前面板布局另存为…」即可，删除之前为专用布局记忆新增的条件和限制代码。

**修改**：移除独立布局邮箱/保存确认、关闭按钮拦截与延迟、位置轮询、局部dock恢复、sidecar存取及生成JS模块。主类精确恢复为0.2.61的布局基线；保留固定ToolWindow ID、首次520×680建议尺寸、正常关闭释放/重开重建、安全动作桥和编译检查的既有保护。不改变模型权限、读后写校验、自动编译或可选参数行为。

### 2. 源码容器清理和安全构建

只从Sources删文件不足以清除twinproj旧模块，构建同步显式剔除已退役的两个布局模块。新增SkipInstall选项与逐架构版本化产物暂存，用户IDE打开时不强行覆盖已加载DLL。原TbAiLayout.json保留但不再读取/写入，不修改用户端点/历史、IDE已保存布局和注册表。

### 3. 更正验证范围并说明原生使用方式

0.2.63的停靠用例通过helper构造局部分割，没有覆盖真实六点拖动，用户实际反馈重开仍浮动；历史19/0不能证明该操作路径已修复。本版不继续自建布局记忆，窗格摆好后由用户执行IDE原生“另存布局”，需要时选择保存的布局。关闭工具窗仍是正常关闭，不把任意关闭重开承诺为插件自动恢复停靠。

**验证**：BETA1045 + Node v24.19.0。win32/win64构建退出0、错误/警告0，产物0.02.0064暂存于`TbAiAddin\Build\release-0.2.64`（用户IDE当时打开，未覆盖其已加载DLL）。主类与0.2.61基线逐字节一致；导出容器15份源码与Sources归一化后完全相同，已退役的两个布局模块不再内嵌，版本0.2.64。

隔离IDE副本探针（私有APPDATA、私有INI，不触碰用户工程/配置/注册表）：无项目时IDE未加载任何插件，插件列表为空——**(currently unavailable) 是IDE自绘的占位文字，插件此时并未运行，无法由插件隐藏**；载入项目后插件被正常加载（Add-Ins列出TbAi AI Assistant），窗格由插件真实内容接管，IDE占位元素display:none、真实内容display:flex，即**载入项目后自动可用已成立**。

用户实机反馈（真实六点拖动停靠后重开仍浮动）作为0.2.63方案的撤销依据写入，不以自动化helper用例替代。0.2.63回滚副本保留（恢复时需一并恢复退役源码与同步脚本）。端点INI、历史、IDE已保存布局与注册表均未改动；用户IDE需自行重启后加载新版本。

**使用方式**：把AI助手摆到想要的位置后，用「窗口 → 面板布局 → 将当前面板布局另存为…」保存；之后选择该布局即可恢复。插件不再自行记忆位置，也不承诺关闭工具窗后自动恢复停靠。

## 0.2.63 (2026-11-25)

### 1. AI窗口专用布局记录，避免关闭后重建丢失位置

**用户报告与确认**：AI助手停靠/浮动位置和尺寸调整后，再次打开会变回；已确认继续做专用布局记忆。此前未交付的0.2.62实验只删除suggestedWidth/Height，真实拖动后关闭重开仍回到200×100，故已回滚；本版使用独立记录而非删默认尺寸。

**实现**：仅保存AI窗口的浮动坐标尺寸、停靠轴向、相邻窗格ID和本身尺寸。独立TbAiLayout.json通过临时文件替换保存，不混入端点和历史；关闭前即时抓取，布局变化去抖后记录。只恢复本窗格及其局部分割，不重放整套IDE布局；IDE已经恢复的停靠位置优先，锚点缺失或兼容层不可用时保守保留浮动窗口。保留首次打开的可用默认尺寸。

### 2. 验证与兼容边界

- BETA1045 + Node v24.19.0，最终双架构构建退出0、错误/警告0，安装DLL均为0.02.0063。win32 SHA256 `DB380209448E2F41BDC11FE5FD276E93F3F889ED2B013C5D5FD3A2CB2A4EA7F8`；win64 `A92CC39E108BD3A193A676F0A5245DA34D00F3AA2A9D61E57BEC6E6111868B55`。
- 真实IDE回归 **19 passed / 0 failed**：保留首次520×680默认尺寸；真实鼠标调整到600×580后关闭重开及重启都保持；立即改为(100,90,550,490)并关闭也保存最后位置；停靠编辑器旁、关闭后重开/关闭后重启恢复，264×502尺寸不变；多窗格同轴分组关闭重开253×340不变，其他窗格顺序不变。
- 锚点缺失或记录损坏时保守回到可用浮动窗。测试只使用隔离工程，无模型请求；IDE设置和文件关联从内存快照逐值恢复并验证，INI、历史、原布局记录和临时文件逐字节恢复，无遗留测试IDE。证据为 `.scratch/theme-probe/verify-0263-result.json`。
- 关闭按钮先等待独立布局保存确认，最多1秒后继续原关闭动作；布局文件暂时写入失败时3秒后重试，关闭时可强制再试，错误不重复刷屏。正常捕获去抖300ms，500ms轮询兜底；关闭/节点重建清理观察器和定时器，不改其他窗口的关闭行为。
- 踩坑：IDE设置script.innerText时会合并换行，新增脚本用block comments，不使用依赖换行的//；生成VB字符串与JS逐字符还原核验一致，去掉全部换行后仍可解析。15份内嵌源码与Sources归一化后完全一致。
- 独立对抗审查的写失败永久跳过已修复，正则转义疑点经直接执行证实为误报并撤回，关闭确认/局部回滚/多窗格比例补丁已复核，无未关闭阻断。宿主布局操作属于BETA1045兼容层，不对未验证的新版宿主或切换整套自定义布局作保证；锚点消失时不会重排其它窗格强行恢复。0.2.61回滚点保留。

## 0.2.61 (2026-11-25)

### 1. 审批模式名称由自动允许简化为允许

**用户要求**：审批模式中的「自动允许」改成「允许」。

**改动**：仅调整输入栏模式按钮初始名称、悬停提示、ModeCaption和菜单项四处显示文案；MODE_ALLOW编号、默认选择、权限、工具调用与自动编译行为不变。保留0.2.60的主类、Settings、工程容器和CHANGELOG回滚副本，主类保持UTF-8/CRLF。

**验证**：BETA1045下win32/win64构建退出0、错误/警告0，安装DLL均为0.02.0061；win32 SHA256 `931E1553FCBF9DBA1BFC086836D480FB1038079E2B80DBA4A5BFC4BDE31AC4C1`，win64 `DA0ADB56B9F40D18869B0C4B44773F9A0CF0916CE861D0FDB5CED46278C112AB`。与0.2.60备份精确预期替换比较一致，除四处字符串外主类字节和逻辑未改；内嵌源码与最终源码、内嵌版本一致。独立只读审查无阻断问题。纯文案改动未重跑网络/工具端到端，不改端点配置。

## 0.2.60 (2026-11-25)

### 1. 温度改为可选高级设置，留空使用模型默认值

**用户确认**：按建议进行，温度不必对所有模型强制0.2。

新端点默认不指定温度；已有显式温度保留。清空后保存会关闭AutoTemperature，重新打开/重启仍为空；实际请求不再携带temperature，显式填写0仍发送0。OpenAI Chat/Responses、Claude、Gemini共用既有开关。温度先校验0至2，非法值不更改任何端点字段。INI保留数值Temperature和独立AutoTemperature标记，便于旧版本回滚；禁用时数值为0，但界面与实际请求均为未设置。

### 2. 上下文长度更名为附带源码长度上限，单位明确为字符

旧字段实际上仅限制首次附带的源码，不是模型上下文窗口。界面改为「附带源码长度上限（字符）」，提示不限制read_file结果。留空使用40000字符的本地默认值，配置和重新打开的输入框始终保留未设置状态，不自动回填40000。显式输入至少1000字符的整数，直接按字符截断。

新增SourceChars配置键，空值代表自动；旧Context仅在新键不存在时按旧实现 `(旧值 \ 4) * 4` 与最小1000字符转换，保留原来实际的源码截断行为。新键即使为空也优先，避免清空后重启又被旧值填回。保存时保留数值Context作为回滚兼容字段。当前端点、地址、密钥与其它设置不变。

### 3. 验证、兼容与回滚

- BETA 1045、Node v24.19.0，双架构构建退出0，错误/警告为0，安装DLL `0.02.0060`。win32 SHA256 `5F44F377F3F1243421E9736A50573D756D1C7635B993CFF90C7A3A9034DB70B7`；win64 `C5C46E73BA30E6F74479FB1FA53F28C3A316E164E3D60D5EA997AD7D3ABA487B`。
- 真实IDE设置界面 + 本地mock请求 **29 passed / 0 failed**：旧配置保留；清空后保存/重启仍空；新端点默认空；温度留空的真实请求不含temperature，显式0/0.7/2/1e-7实际以对应数字发送；非法温度与源码上限不改INI；字符上界安全；新SourceChars空值优先旧Context。
- 真实编辑器加入长注释但不保存，检查实际请求中的源码段：自动上限恰好40000字符、显式上限恰好1000字符。工程容器逐字节不变，原INI/历史逐字节恢复，当前活动端点不变，临时mock已退出。
- 独立对抗审查无High/Medium阻断，指数温度解析补丁已复核。OpenAI Chat实际请求已测；其它三种协议沿用相同开关的静态审查，未访问其真实上游。保持主类UTF-8/CRLF、模块UTF-8/LF；七份内嵌源码与Sources规范化后相同，版本0.2.60。
- 已保存0.2.59回滚副本；本版不改变网络、超时、模型选择、工具写入和自动编译行为。验证脚本为 `.scratch/theme-probe/verify-0260.mjs`，证据为同目录 `verify-0260-result.json`。

## 0.2.59 (2026-11-25)

### 端点超时改为按秒显示和填写

**用户要求**：端点里的超时由毫秒改为秒，方便设置；另询问超时作用阶段及是否能够取消。

**实现**：标签、输入初值、现有配置回显与新端点默认提示统一使用秒；120000 毫秒显示为 120，填写 45 保存为 45000 毫秒。内部 TimeoutMs 与 INI 格式保持兼容，留空继续保留旧值；旧的毫秒余数按最多三位小数精确回显，未经修改的旧配置不会在打开保存时丢失精度。新输入允许 1 至 2147483 秒，最多三位小数，先校验再修改任何端点字段，防止换算溢出或无效超时污染配置。

界面说明超时是连接、发送和读取响应各阶段的上限，不是整个请求的总时限；本版没有变更请求执行、重试或取消机制。取消超时限制和中止在途请求是不同功能，目前仍不支持无限等待或中途停止同步 HTTP 请求。

**验证（BETA 1045，Node v24.19.0）**：
- 双架构构建退出 0、错误/警告为 0，安装 DLL `0.02.0059`；win32 SHA256 `AB6608006B2B4C00EFDD4F9FAC51360381B0C002205C101BCB45B442542A096D`，win64 `D0B502B8A2E19994FDC68C2FA8C430F0258533EF0427A663CB99D965ADF6D17A`。
- 真实设置界面 **20 passed / 0 failed**：原120000显示120；输入45保存45000并重新打开显示45；留空保持原值；120.5保存120500、重复保存不丢精度；上界2147483换算Long安全；0、负数、超界和超过三位小数均拒绝且配置字节不变；新端点提示默认120秒。
- 测试只使用假端点，不发送模型请求，工程容器逐字节不变；原INI和历史逐字节恢复，活动端点不变。六份内嵌源码与当前Sources换行规范化后完全一致，内嵌版本为0.2.59。
- 独立对抗审查未发现High/Medium阻断问题；源码保持UTF-8/CRLF。已备份0.2.58的主类、Settings、twinproj与CHANGELOG，可关闭IDE后恢复并重建。
- 运行入口为 `.scratch/theme-probe/verify-0259.mjs`，结果为同目录 `verify-0259-result.json`，说明见同目录 `脚本说明.md`。

## 0.2.58 (2026-11-25)

### 1. 修复：超时直接显示请求超时，避免笼统连接失败误导

**用户要求**：如果是超时就报超时，不报其他错误，避免误解。

**实现**：聊天 POST 与模型列表 GET 在每次请求前清零本次传输信息，保留 WinHTTP 错误码和实际生效的超时秒数；原生 `ERROR_WINHTTP_TIMEOUT=12002`（包含 HRESULT `0x80072EE2`）直接显示「请求超时（等待响应，超时设置 N 秒；WinHTTP 12002）」，不再套用 HTTP 0 或 connection failed。HTTP 408 显示请求超时、HTTP 504 显示上游请求超时；500/502/503 中明确的结构化 timeout/type/code 也显示上游请求超时。401/403/429 等保持真实错误分类，不因消息偶然包含 timeout 而误报。

### 2. 统一普通回答、工具循环、状态行和连接测试的超时文案

超时正文和状态直接使用同一明确文案，不套「请求失败」或 failed 前缀；非超时仍保留已有错误证据和失败状态。保留既有重试策略和端点选择，不新增自动切换模型。

**验证（BETA 1045，Node v24.19.0）**：
- 最终双架构构建无错误/警告，DLL `0.02.0058`；win32 SHA256 `86A3EDF68C8D85B99A72954228745784DC66ACD028146E6DBC2AADCBEF32D26E`，win64 `7B4471B0564CFC6877968A2B81C8BCF3F3475A0A04CB1986194DC343DB727466`。
- 真实 IDE 七场景 **41 passed / 0 failed**：normal、WinHTTP 无响应超时、HTTP 408、HTTP 504、500 明确 timeout 类型、socket reset、401。真实超时保持连接但不发送 HTTP 响应，由 WinHTTP 超时产生 12002；回答和状态均为「请求超时（等待响应，超时设置 1 秒；WinHTTP 12002）」，未出现 HTTP 0、connection failed 或 answered。测试中的 1 秒是 WinHTTP 各阶段的实际设置，测得整体约 5.3 秒，受阶段耗时与 WinHTTP 底层重连影响，不把设置值宣称为总墙钟截止时间。
- HTTP 408/504 与明确服务端超时均显示对应请求超时并保留真实状态；断连仍为非超时连接故障，401 即使正文含 tool 和 timeout budget 也不误分类或降级重发。七场均不修改源码、不保存、不自动编译；INI 和历史逐字节恢复，活动端点仍为用户选择的 GPT。
- 对抗审查无未关闭 blocking。重试仍沿用既有配置；七场测试使用 Retries=0，未扩大到启用重试的耗时行为。证据为 `.scratch/form-samples/p256-export/_verify-0258/summary.json` 与同目录 JSONL，请参阅 `.scratch/theme-probe/脚本说明.md`。
- 保留 0.2.57 的源码、Settings、twinproj 和 CHANGELOG 备份，供关闭 IDE 后恢复重建。

## 0.2.57 (2026-11-25)

### 1. 修复：请求失败只显示 HTTP 0，原始 WinHTTP 错误被吞掉

**现象与最终定位**：用户截图中 `auto/glm-5.3-flash` 返回「请求失败：the server answered with HTTP 0」，但底部仍显示 `answered`。现场检查 5 个端点均为真实中转 3425，无遗留 mock。简短 GLM 普通/工具请求和 WinHTTP GET 均返回 200，但完整 twinBASIC 上下文请求在自动分组的 `loomy` 上游等待。中转日志 `2026/11/25 15:02:04` 记录该请求在 `loomy` 等待 `1m59.995s` 后由客户端取消，与插件 120 秒超时吻合；后续 IDE 原配置与本地转发对照也在同路由等待，Node 发送同一完整上下文亦超时，限定输出和调整 thinking 无效。因此本次不是地址污染，主要是所选上游对完整请求的等待超时；未改中转路由或擅自永久换模型。

**根因与修复**：`Post/GetJson` 在 COM 失败时返回 0 并保留 `request failed: ...`，但 `DescribeError` 只尝试 JSON 解析，丢掉非 JSON 底层错误；现在状态 0 明确解释为“未取得 HTTP 响应”，保留调用阶段、十进制/十六进制错误码和原始原因。聊天/模型列表均记录 create/open/send/status/read/decode 阶段；错误详情遮蔽 key 和端点，限制长度，不输出请求正文。真实 HTTP 401/429/5xx 语义和已有重试策略保持不变。

### 2. 修复：请求失败后被最终显示过程重置成 answered

`FinishToolSession` 新增明确请求失败参数，仍清理会话、Timer 和编译请求，但最终状态为 `failed: ...`；不再把请求失败当作正常回答。

### 3. 收紧工具降级：连接、认证或额度故障不能因包含 tool 文本而重发

仅 HTTP 400/422 且明确提到 tool/function 时才允许首轮降级为无工具请求；HTTP 0、401/402/403/429/5xx 均不走该降级路径。对抗审查发现并关闭了错误文字包含 tool 时误重发的边界。

**验证（BETA 1045，Node v24.19.0）**：
- 最终双架构构建无错误/警告，DLL `0.02.0057`；win32 SHA256 `8A0D27514FEAA7667835CA30BA523BF8F3D636504AAAC5D18FDA93CE78FB7B57`，win64 `DE9F385F517D6ECCCC5E4F65D15C1F2959690C38426DC0FFA6B462364D1EDF31`。
- IDE 传输回归 **20 passed / 0 failed**（normal、真实 socket.destroy 断连、HTTP 401 JSON）。真实断连返回 `request failed at send (error -2147012744, 0x80072F78)` 与底层原因，正文和状态均为失败；401 的错误消息含 `tool access denied` 仍只有一次有效 POST、无工具降级。WinHTTP 自身可能在 reset 后做一次空体连接重试，测试予以区分，不把它算作插件模型重试。各场景都不改源码、不保存、不启动自动编译，正常推理摘要保留。
- 当前 GLM 原配置真实 IDE 请求 **未通过**：60 秒期限内仍在等待；本地转发确认收到完整请求体并在上游 45 秒无响应后超时，中转日志指向 loomy。简短 GLM 请求早先约 6/8 秒为 200，不能据此宣称完整编程请求恢复。
- 同一代码上下文的现有备用端点只读对照：GPT 约 14.1 秒返回 200，AMD DeepSeek 约 3.1 秒返回 200；临时选择已配置 GPT 后，真实插件界面正常返回「连接正常」，**6 passed / 0 failed**，测试结束逐字节恢复原 INI/历史及原 GLM 活动选择。
- 对抗审查无未关闭 blocking。已保留 0.2.56 回滚副本；本次不改变编译闭环和工具写入逻辑。真实 GLM 上游可用性仍是外部限制。排查后用户明确选择切换到现有 `auto/gpt-5.6-sol`；已仅更新 `ActiveEndpoint`，其他端点参数/地址/密钥保持不变，切换前原配置备份为 `.scratch/ini-before-approved-gpt-0257.bak`。使用持久切换后的当前配置再次通过真实 IDE **7 passed / 0 failed**，返回「连接正常」，INI 保持用户批准的选择且历史恢复。

## 0.2.56 (2026-11-25)

### 1. 新增：修改后自动保存、实时编译、诊断反馈和有界自动修复

**需求**：AI 改完源码后能够保存，读取 twinBASIC 编译错误并继续定点修复。用户确认采用当前 IDE 官方保存/实时编译/Problems 后端，避免外部 Node/tbbuild 依赖。

**实现**：每批工具写入完成后调用 `CurrentProject.Save`，暂停模型会话，由 AddinTimer 异步等待当前版本诊断。诊断带请求 ID、工程路径和源码版本校验，不把旧的零错误状态当成功。错误以编译反馈消息返给模型，重新先读后改；最多 5 次编译检查，连续两次相同诊断、超时、崩溃或 Safe Mode 都明确停止。

**边界**：这里的“编译检查通过”仅指当前架构的 IDE 实时编译诊断为 0 errors；不调用 `Project.Build`，不执行用户程序或 `[RunAfterBuild]`，不把它宣称为链接成功或功能验证通过。

### 2. 新增：按编译诊断安全读取项目源码、取消与生命周期清理

`read_file` 支持可选 `path`，必须精确匹配当前项目实际存在的 Sources 源码，不能读取磁盘任意路径、父级路径或 Packages/References。自动会话固定工程和端点；切换工程、关闭面板、取消或开始新会话时停止旧任务，清理 Timer。用户可点击「停止自动修复」。

### 3. 集成验证修复：路径规范化、IDE 格式化、结果字段与空读保护

**问题与根因**：真实 IDE e2e 进一步发现：虚拟文件路径可能带 `twinbasic:`，递归枚举匹配会误拒本工程源码；IDE 会自动移除右括号前空格，导致保存前后严格字符串比较误拒；把类字段直接传给 ByRef 输出参数时，twinBASIC 未把临时值回写，真实 3 errors 曾留为默认 0；SDK 偶发返回空文本不能当成功读取。

**修改**：用官方 `FileSystem.ResolvePath` 与统一虚拟路径白名单定位源码；只容忍已证实的代码右括号前水平空白变化，保持字符串/注释/数值后缀等真实源码差异拒绝，桥返回实际文本更新撤销快照；所有计数和文本先校验局部变量，再显式赋给结果字段，并反查原快照错误数；空读取明确停止，要求重新聚焦源码，不授权盲写、不自动保存。相同替换和空插入明确为 no change，不消费编译预算。Enter、发送按钮均先取消旧会话；构建脚本校验原生退出码、结构化报告及新产物路径，避免装入旧 DLL。

**验证结果（2026-11-25，twinBASIC BETA 1045，Node v24.19.0）**：
- 最终 win32/win64 双架构构建均退出 0，错误/警告均为 0；安装 DLL 版本 `0.02.0056`。win32 SHA256 `E1CFD44758691B437A9EDA873EE0316179EAD89C8B24E3B4B53D43D643DEF86B`；win64 `B5A7CBA2D8F816699123F51748B36F96C06464EF4A612107209494C1C0938C13`。
- 最终 DLL 的真实 IDE 核心六场景 **25 passed / 0 failed**（修复主链、只读不保存、重复诊断停止、5 次编译上限、16 次请求上限、关闭窗格取消）。mock 仅模拟模型 tool_calls；保存由真实插件执行，诊断来自真实 Problems 面板，并逐轮与磁盘 packed 源码核对。主链真实经历 `3 errors → 诊断反馈 → 精确修复 → 0 errors`，不是伪造编译结果。
- 补充回归：no-op **7/0**，Enter 取消 **7/0**，多文件特殊名 **8/0**，最终空读保护 **8/0**。多文件用例确认两份源码都在本次 generation 发布诊断，`Other [Copy].twin` 可跨文件打开、报错、修复并保存，Form1 未被修改。空读仅 1 次模型请求即由插件停止，原 dirty 空源和磁盘字节保持不变。
- 生成的编译桥 JS 语法与 **13 项离线边界检查**通过：旧版本/缺字段/未保存不得成功，源码变化/Safe Mode/新崩溃拒绝，诊断截断、严重度、格式化白名单和窗格销毁清理正确；超时与崩溃保护未通过故意崩溃真实 IDE 的方式测试。
- 对抗审查发现的问题均已修复并复核关闭，最终无未关闭 blocking。源码 UTF-8/原换行风格核验通过，twinproj 内嵌六份源码在换行规范化后完全一致，版本为 0.2.56；`mAiClient.twin` 与 0.2.55 未变。
- 测试结束后 live INI/历史逐字节恢复，端点回到真实中转 `127.0.0.1:3425`。证据目录：`.scratch/theme-probe/results-0256/`、`.scratch/form-samples/p256-multi/evidence/`；脚本入口和恢复流程见 `.scratch/theme-probe/脚本说明.md`。

**回滚**：关闭 twinBASIC，恢复 `*.v0.2.55.bak` 的四份源码、Settings、twinproj 与同步构建脚本，删除本版新增的 `mCompile.twin` / `ToolLoopState.twin`，按流水线重建安装；不需要迁移端点配置。

## 0.2.55 (2026-11-25)

### 新增：可折叠推理摘要 + twinBASIC 专家提示词

**现象**：界面已有“思考强度”选择，客户端也解析了部分 `Thinking` 字段，但回答气泡不显示内容；普通回答最多只在状态行显示 `answered (with reasoning)`，工具循环则完全丢弃每轮推理。系统提示词只区分 twinBASIC 与 VB6，没有覆盖本项目实证的非短路、Byte 运算和循环对象复用等高频错误。

**修复**：
1. AI 气泡下新增原生 `<details>` 折叠块「推理摘要」，默认折叠；仅展示接口实际返回的推理文本，不宣称是完整思维链。超过 32,000 字符明确截断；推理不写入历史记录。
2. 工具循环逐轮累计 `Thinking`，以「第 N 轮」分段，最终与回答一起显示；普通回答也显示同样的折叠摘要。
3. OpenAI 兼容解析除 `reasoning_content` 外，兼容 `message.reasoning` 和 `message.thinking`。实测当前 AMD DeepSeek 使用 `reasoning`。
4. 当前 OpenAI 兼容 DeepSeek 模型按界面思考等级发送 `reasoning_effort`；GLM 不强制该字段——实测 GLM 默认会返回 `reasoning_content`，强制 `high` 反而可能隐藏它。GPT 端点接受该字段但不保证返回可见推理。
5. 系统提示词强化为 twinBASIC 专家规则：最小改动、保留属性/API/换行、不得发明控件、`And/Or` 不短路、Byte 运算先转 Long、类/模块必须文件级、循环内独立引用对象必须显式 `Set x = New T`，不确定时查现有项目而不是猜。

**后续版本**：用户确认把“AI 修改后保存工程 → 编译检查 → 读取诊断 → 继续修复直到通过”作为 0.2.56 独立实现，避免与本版本 UI/提示词改动混在同一回滚边界；后续明确选择当前 IDE 官方 Save 与实时编译/Problems 后端，不再依赖外部 tbbuild JSON。

**验证**：
- 兼容性实测（真实本地中转 3425）：`auto/glm-5.3-flash` 默认返回 `reasoning_content`，强制 `reasoning_effort:high` 反而可能不返回；`amd/DeepSeek-V4.1-Flash` 默认不返回可见推理，带 `high` 后返回 `message.reasoning`；`auto/gpt-5.6-sol` 接受该字段但仍只返回答案。因此采用 DeepSeek 条件发送、GLM 保持默认的兼容策略。
- IDE e2e（`.scratch/theme-probe/verify-0255.mjs` + mock 3452）：**10 passed, 0 failed**——普通回答显示「推理摘要」且默认折叠、点击可展开、状态含 `with reasoning`；系统提示词包含非短路/Byte 转 Long/循环显式 New 三条专家规则；工具循环仍保持 read→write→read，相位不回归；四轮推理按「第 N 轮」累计，最终状态为 `answered (with reasoning) -- code changed with tools`；DeepSeek 请求均携带 `reasoning_effort: high`。
- 双架构编译安装成功；测试结束后 `TbAi.ini` 已从干净备份恢复。

## 0.2.54 (2026-11-25)

### 修复：模型连续重复 read_file、工具结果串线，始终不进入修改阶段

**现象（用户截图）**：问「点击按钮，文本框不会显示 hello world」时，模型连续 8 次或 3 次调用同一个 `read_file`，插件最终停止；即使第一次已经把源码读给模型，也始终不进入 `replace_text` / `insert_text` / `delete_text`。

**根因（代码与 e2e 双重确认）**：
1. `ReadToolCalls` 在 `For` 循环内使用 `Dim oc/ac/gc As New AiToolCall`；VB/twinBASIC 不会在每次循环重新构造对象，多个调用实际引用同一对象，后一个调用覆盖前一个。0.2.53 e2e 的三个不同工具结果因此全部变成了最后一个 `delete_text`。
2. `RunToolLoop` 同样用 `Dim ... As New AiMessage` 保存 assistant/tool 历史，后续轮次会覆盖前面的消息对象，模型看到的工具上下文不稳定。
3. 每轮一直把四个工具全部暴露给模型；弱模型读完后仍可继续选 `read_file`。重复签名又不区分文件版本，写入后的合法复读也会被当成旧重复。

**修复**：
1. 所有循环内的 `AiToolCall` / `AiMessage` 改为显式 `Set x = New ...`，每个调用与每条工具结果都是独立对象。
2. 工具严格分相位：未读时请求只带 `read_file`；成功读取后只带三个写工具；任一写入成功后重新只带 `read_file` 做验证。模型不再能对未变化文件无限重复读取。
3. 重复签名加入文件状态版本，写入后的 `read_file {}` 是新状态下的合法复查；同一状态的重复调用仍被拦截。
4. 写入绑定到最后一次成功读取的路径和全文；读 A 后切到 B，或用户在读写之间改了内容，写工具会拒绝并要求重新读取。
5. 修正 `insert_text` 的 1-based 下标边界：原实现会把锚点后的第一个字符（常见为 CRLF 的 `\r`）挪到插入文本前；现改为严格插在锚点末尾之后。

**验证**（e2e，`.scratch/theme-probe/verify-0254.mjs` + mock 3451，双文件窗体工程）：**14 passed, 0 failed**——①首轮请求只带 `read_file`，读成功后只带 `replace_text` / `insert_text` / `delete_text`，任一写成功后又只带 `read_file`，复读后再回写工具相位；②同一响应里的 `read_file` / `replace_text` / `delete_text` 名称和 ID 保持独立，三种写工具结果分别为 `ok: replaced` / `ok: inserted` / `ok: deleted`，不再串线；③写后合法复读取得更新后的 455 字符源码，循环正常返回「修改并复查完成」，状态为 `answered -- code changed with tools`，不再连续重复读；④安全撤销仍能准确回退最后一次写入；⑤读 Form1 后切到 Other 再写，被明确拒绝并自动切回只读相位，Other 的哨兵文本未被覆盖。安装 win32 `3FD6FD55C566` / win64 `C348690F9B38`，版本 `0.02.0054`。测试结束后 `TbAi.ini` 已从干净备份恢复，5 个端点均回到真实中转端口 `127.0.0.1:3425`。

## 0.2.53 (2026-11-25)

### 修复：切换文件后点撤销会把旧文件内容覆盖到当前文件

**现象（对抗审查发现）**：0.2.52 已保存 `UndoPath`，但撤销时只取当前活动编辑器、从不比较路径。AI 修改 A 文件后若用户切到 B 文件再点「撤销 AI 修改」，会把 A 的原文整段写进 B，破坏无关文件。另一个语义问题是每次工具写入都会覆盖快照，实际只能撤销最后一次写入，按钮却没有说清。

**根因**：`UndoAiClicked` 直接执行 `codeEditor.Text = UndoText`，缺少目标路径和当前内容校验；`ToolCallResult` 只保留写入前文本，不知道文件是否在 AI 写入后又被用户手动修改。

**修复**：
1. `ToolCallResult` 新增 `AfterText`，`replace_text` / `insert_text` / `delete_text` 成功后记录 AI 写完的实际文本。
2. 撤销前做三重保护：必须存在快照；当前编辑器路径必须等于 AI 修改的路径；当前文本必须仍等于 `AfterText`。切换文件或后续手改时只提示，不覆盖。
3. 按钮改为「撤销上一次 AI 修改」，明确它是单步撤销；写空文件也通过独立 `UndoAvailable` 标志判断，不再用 `Len(UndoText)` 误判。

**验证**：双架构编译安装成功（win32 `9B4C51837DF9` / win64 `2F23B2E1D0F7`）。安全撤销 e2e 的路径校验、用户后续修改保护、正常撤销等 **12 项通过**；第 13 项「一次响应的三个工具结果独立」失败并暴露了循环内 `Dim ... As New` 复用对象的更深缺陷，因此 0.2.53 未作为最终交付，已由 0.2.54 修复并取代。

## 0.2.52 (2026-11-25)

### 修复：AI 不读文件就写，把 VB6 代码写进 .twin 源文件（写坏 Form1.twin）

**现象**：问「点击按钮，文本框不会显示 hello world」，AI 连续 8 次调用 `replace_text`，参数里是 `Private Sub Form_Load()` / `Command1_Click()` 这类 **VB6 窗体事件写法**；随后 Form1.twin 出现编译错误 `TB5096 Unable to bind to reference; this is a ReadOnly binder`、`TB5098 Type 'String' is not an object`。

**根因（实测确认）**：
- `read_file` 机制本身正常：抓插件真实发出的请求体，tool 结果里是完整的真实源码（535 字符、`Module ModHelloWorld` 完整）。
- 用真实模型（`amd/DeepSeek-V4.1-Flash`）跑完整流程，喂回真实源码后模型行为**完全正确**：先 `read_file`、再准确分析 `WithEvents` 的真实语义、不编造 VB6 语法。
- 真正的问题：**模型可以在没有 read_file 的情况下直接调 `replace_text`**，此时它写的是"自己以为的文件内容"。0.2.51 之前还有关键词过滤兜底，删掉后这条路径就暴露了。

**修复**（用户确认：没 read_file 就禁止写入、写入前存档）：
1. **没 read_file 不许写**：`mTools.Run` 新增 `hasRead` 参数，本轮未调过 `read_file` 时，`replace_text` / `insert_text` / `delete_text` 一律拒绝并回 `error: call read_file first and use its exact text; do not write code from memory`。模型必须基于真实内容写。
2. **提示词补 twinBASIC 窗体写法**：明确 `Class Form1 ... End Class`、事件代码在 class 内部、控件声明在单独的 `.tbform` 里，**禁止** `Attribute VB_Name` / `Begin VB.Form` 等 VB6 文件头语法，也禁止凭空发明文件里没有的控件声明。
3. **存档 + 撤销**：写入前把文件原文存进 `ToolCallResult.BeforeText`，插件侧存为 `UndoText`；状态行旁出现「撤销 AI 修改」按钮（`tbaiUndoAi`），一点就恢复原文。

**关于"编译失败自动回滚"**：插件**无法感知编译结果**——twinBASIC 的 `Host` API 不向插件暴露编译状态（只有编辑器、工具栏、工程、文件系统）。所以做不了自动回滚，改为提供显式的撤销入口；这需要用户在发现编译错误后点一下。

**验证**（e2e，`.scratch/theme-probe/verify-0252.mjs` + mock 3449，工程用桌面 `po/NewProject.twinproj`（内嵌 Form1.twin / Form1.tbform））：**9 passed, 0 failed**——①未 `read_file` 直接调 `replace_text` 被拒，tool 结果回 `error: call read_file first and use its exact text; do not write code from memory`，状态无 `code changed`、文件未动（read_file 结果无标记）；②先 `read_file` 再 `replace_text` 成功（tool 结果回 `ok: replaced 1 occurrence`），状态 `answered -- code changed with tools`，「撤销 AI 修改」按钮出现（display:inline-block）；③点撤销后状态回 `the file was put back to how it was before the AI changed it`，按钮隐藏，再次 `read_file` 结果与写入前原文完全一致（480 字符、无标记）。安装 win32 `376cdbe471fee24e` / win64 `7255f3a70f53ad8a`，版本 `0.02.0052`。

## 0.2.51 (2026-11-25)

### 改为「始终带 tools，由模型自己决定」——删掉关键词猜测

**依据**：用户问"网络上有没有调用工具的关键词、其它模型怎么操作"。查 OpenAI 官方 function-calling 文档（[cookbook](https://raw.githubusercontent.com/openai/openai-cookbook/main/examples/How_to_call_functions_with_chat_models.ipynb)）：`tools` 是请求参数，`tool_choice:"auto"` 时**由模型自己决定何时调用哪个工具**；应用只负责给 tools 定义 → 读 `tool_calls` → 执行 → 把结果 append 回 messages → 再请求。**主流 agent（Cursor / Claude Code / Copilot Agent / DSH）都是每次请求带全套工具，不解析用户问题里的关键词。**

**实测**（`amd/DeepSeek-V4.1-Flash`，始终带 tools）：
- 「你是什么模型？」→ `tool_calls: []`，直接文字回答
- 「点击按键文本框不会显示 hello world」→ `tool_calls: [read_file {}]`，主动读文件

模型完全能自己判断对。反而是 v0.2.50 的 `WantsTools` 关键词过滤：一旦漏判（如"不会/不显示"不在表里）就**不带 tools**，某些模型便把 `<read_file>` 当文本输出、还声称工具没返回内容——这正是「读不到文件」那张截图的根因。关键词表无论扩到多少词都脆弱。

**修改**：
- 删除 `WantsTools`（40 词启发式）及其分支；ALLOW 模式**一律走 `RunToolLoop`**，每次请求都带 tools，由模型自主判断。
- 保留 `mAllowAutoWrite` 门控：纯问答（模型不调工具）的回答只在对话区显示，绝不写进 `.twin` 源文件。
- 三种 review 模式（手动/目标/计划）仍不带 tools、不改代码。
- 保留 v0.2.45/0.2.49 的 10 轮上限、重复调用强制停止，防止模型自己判断失误时失控。

**验证**（e2e，`.scratch/theme-probe/verify-0251.mjs` + mock 3448）：**6 passed, 0 failed**——①纯问答「你是什么模型」请求 `hasTools:1`（不再靠关键词过滤），模型自己不调工具、正常回答，状态无 `written into`（不写文件）；②故障类问题「点击按键文本框不会显示 hello world」带 tools、走两轮工具循环、正常完成；③连续重复调用仍在第 3 次重复时强制停止（共 4 个请求）。安装 win32 `13BA9A36B9FF` / win64 `FF10BE1F7DCF`，版本 `0.02.0051`。

## 0.2.50 (2026-11-25)

### 修复：问「点击按钮文本框不显示 hello world」时模型读不到文件

**现象**：AI 气泡里反复出现 `<read_file><path>Form1.twin</path></read_file>` 这样的**文本标签**，还说"read_file tool isn't returning content"；状态行是 `answered -- written into Form1.twin`（整段文本被写进了源文件）。

**根因（实测确认）**：用 `amd/DeepSeek-V4.1-Flash` 直测——
- 带 `tools`：正确返回 `tool_calls: [read_file {}]` ✅
- 不带 `tools`：输出"我无法读取文件"或把 `<read_file>` 当文本 ❌

用户的问题「点击按钮文本框不会显示 hello world」是**功能报错/要修代码**，但 `WantsTools` 的关键词全是"改/修改/增加/修复"等显式编辑词，**一个都没命中**（实测 `不会/不显示` 都不在表里）→ 判定为纯问答 → 请求**不带 tools** → 模型没收到工具定义，只能把工具调用写进文本里。而纯问答路径的 `ShowResult` 又按 `AutoWrite` 把这段文本写进了 `.twin` 源文件（很危险）。

**修复**：
1. `WantsTools` 关键词表从 16 扩到 40 个，新增两类：
   - **读取类**：读/读取/查看/看看/分析/源码/文件内容/当前文件/read the/show the file（读文件也需要 `read_file` 工具）
   - **故障报告类**：不会/不显示/没反应/不出/没效果/失效/出错/失败/解决/调整/怎么办/没法/没有显示/不生效——用户描述"点了没反应"本质就是要修代码
2. **纯问答绝不写进源文件**：新增 `mAllowAutoWrite` 门控，只有 ALLOW 模式且走工具循环时才为 True；`ShowResult` 的写入条件加上这个门。避免把 `<read_file>` 之类文本写坏 `.twin` 文件。

**注意**：关键词是启发式的，边缘表述仍可能漏判；但至少"不会/不显示/没反应"这类常见故障描述已覆盖。

**验证**：见下方 e2e（故障类问题命中 WantsTools→带 tools、纯问答不带 tools 且不写文件、工具循环结果正常）。

## 0.2.49 (2026-11-25)

### 修复：一问就出「Agent 连续 8 次调用同一个工具」——工具循环被重复调用卡死

**现象**：问「点击按钮文本框不显示 hello world」这类改代码问题，返回一段"这一轮在发给模型之前已被停止：Agent 连续 8 次调用了同一个工具…"的说明，而不是正常回答。用户指出是 TbAi 插件的行为导致的。

**根因**：不是额度/限流，是自动允许模式的工具循环：
1. 模型反复用相同参数调 `read_file {}`，结果每次都一样
2. v0.2.45 的重复检测只是"劝"——返回英文 `error: you already called...`，**决定权仍在模型手里**
3. 模型没把这句当"停"的信号，继续调同一个工具
4. 累积到网关/插件层的循环保护阈值，返回那段说明

顺带发现：连「你是什么模型」这种纯问答也会带 tools，模型看到工具就容易去调——没必要。

**修复**（用户确认两点）：
- **纯问答不带 tools**：新增 `WantsTools(question)`，只有明显要求改/写/删/实现代码的问题（"改/修改/增加/添加/删除/实现/编写/写一个/补上/修复/重构/创建"或 implement/add a/write a/fix）才进工具循环；普通问答直接走纯文本请求。
- **连续 3 次重复就强制结束**：`repeatStreak` 计数同一"工具名+参数"的连续重复（遇到不同调用清零），达到 3 次时**插件侧直接 `Exit Do`**，不再发第 4 个请求，并给出明确中文提示「已停止：模型连续 3 次重复调用同一个工具（read_file）…请换一种说法或换模型」。不再指望模型自觉。

**注意**：那段网关生成的中文说明本身不是插件硬编码的（全库 0 匹配），但触发它的循环行为在插件侧，这两处改动从源头避免。

**验证**（e2e，`.scratch/theme-probe/verify-0249.mjs` + mock 3446 按场景切换）：**6 passed, 0 failed**——①「你是什么模型」正常回答且请求 `hasTools:0`（纯问答不带 tools）；②连续重复 `read_file` 时给出明确中文提示「已停止：模型连续 3 次重复调用同一个工具（read_file）…」，**共 4 个请求**（1 次真实执行 + 3 次重复）即停，不再耗到 8 次；③「请修改当前文件」仍带 tools、两轮工具循环正常完成。安装 win32 `C4DC993FF2B8` / win64 `2C1955E6BD0B`，版本 `0.02.0049`。

## 0.2.48 (2026-11-24)

### HTTP 429 限流：让「重试次数」真正生效，按指数退避重试

**现象**：用 `qiniu/qiniu/conatus-free` 时报 `failed: the server is rate limiting: qiniu: Too many requests for this free model ... (HTTP 429, free_campaign global limit)`。这是 qiniu 免费模型的**全局共享额度**被限流，不是插件 bug。

**根因**：端点设置里的「重试次数」`MaxRetries`（默认 5）**从来没被任何网络请求使用**——它只是显示和存储的配置，`Post` 里只有一次 `Send`。所以 429 一出现就直接报错。

**修复**（用户确认：429/5xx 指数退避重试、工具循环也覆盖、模型列表也覆盖）：
- `Post`（聊天请求，工具循环也走它）和 `GetJson`（模型列表）都改成重试循环：
  - 只对 **429** 和 **5xx** 重试；401/400/403 等真正的错误立即返回，不浪费请求
  - 次数用端点的 `MaxRetries`，上限 8 次（即最多 9 次尝试）
  - 退避 **2/4/8/16 秒**（指数，封顶 16 秒），用 Win32 `Sleep`
  - 重试时复用已编码的 UTF-8 body，不重复编码
- 429 的错误文字改为更明确：`the server is rate limiting (free-model global limit); wait a moment or switch to another endpoint`。

**注意**：免费模型的 global limit 是所有人共享的，退避重试只能提高"下一次刚好通过"的概率；如果整个免费额度被打满，重试完仍会失败——这种情况下换付费端点是唯一可靠办法。重试期间状态行停在 `asking...`，界面不会卡死（请求本身是同步的，但退出由 WinHttp 超时兜底）。

**验证**（e2e，`.scratch/theme-probe/verify-0248.mjs` + mock 3445）：**3 passed, 0 failed**——场景1：前 2 次返回 429、第 3 次返回 200，答案「重试后成功」正常显示，mock 记录**正好 3 次请求**（退避约 2+4 秒）；场景2：返回 401，状态直接 `failed: the API key was refused: bad key`，**只发 1 次请求**（不重试）。安装 win32 `9CB24BFD9EF5` / win64 `CEFDAE289990`，版本 `0.02.0048`。

**附带修复**：工具循环里的"端点不支持 tools 时回退重发"原来对**任何**首轮失败都触发，导致 401/402/429 也会被白打一次。改成只有 `LooksLikeToolsRefusal` 为真（HTTP 400，或错误文字含 tool/function/unsupported parameter）才回退；其余错误直接上报。这也是场景2 能保持 1 次请求的原因。

## 0.2.47 (2026-11-24)

### 修复：新建端点刷新模型后，下拉框不变绿（其实刷新根本没跑）

**现象**：编辑已有端点，刷新模型后下拉按钮变绿；**新建端点**刷新后不变绿。

**根因（死循环）**：`RefreshModelsClicked` 第一步是 `SaveSettings()`，而 `SaveSettings` 对新建端点要求**地址和模型都不能为空**。但新建端点时用户正是要靠刷新才能拿到模型列表、才能选模型——于是：

1. 模型框还空着 → `SaveSettings` 报「模型不能为空」并返回 False
2. `RefreshModelsClicked` 第一行 `If Not SaveSettings() Then Exit Sub` 直接退出
3. **`ListModels` 根本没调用**，`MarkModelDropdown` 也从未执行 → 不变绿

编辑已有端点不报这个错，是因为那里 `mFormIsNew` 为 False，跳过整段必填校验，所以能正常刷新变绿。

**修复**：
- `SaveSettings` 拆成 `SaveSettingsFields(requireModel)`：刷新走 `SaveSettingsFields(False)`，**只要求接口地址**（连接必需），不再要求模型——这正是新建端点的用法。
- 刷新时的保存**不把 `mFormIsNew` 置 False**：否则新建后没填模型就关闭时，占位端点行不会被删掉（0.2.29 的行为）。只有带模型的真正保存才结束表单。

**验证**（e2e，`.scratch/theme-probe/verify-0247.mjs` + mock 3444）：**4 passed, 0 failed**——新建端点表单模型框为空；只填地址点刷新，状态 `models: 2 fetched, pick one from the list`，下拉按钮变 `rgba(34, 197, 94, 0.35)` 绿；关闭对话框后端点数量 4 → 4（占位行正确删除，没有被刷新时的保存"留下"）。安装 win32 `1952F945266D` / win64 `375156998B95`，版本 `0.02.0047`。

## 0.2.46 (2026-11-24)

### 模型刷新：成功后下拉按钮变绿；刷新超时从端点超时改为 15 秒上限

用户要求：模型刷出来后，下拉按钮（▾）变绿色背景。同时反馈"刷新模型还是会有显示慢的问题"。

**1. 绿色标记**：
- `MakeSmallButton` 改成返回按钮元素（原本是 `Sub`），`BuildPane` 里留住 `tbaiModelDropdown` 的引用 `ModelDropdown`。
- 新增 `MarkModelDropdown(ready)`：刷新**成功且拿到模型**后，下拉按钮背景变 `rgba(34,197,94,.35)`、边框变绿——"列表已就绪"一眼可见。
- 三种情况会**取消**绿色，避免"绿着但列表是旧的"：开始新一轮刷新时、刷新失败时（`Failed:` 分支）、切换/重新加载到另一个端点时（`LoadSettingsIntoView`）。

**2. 刷新慢的根因**：
- `GetJson`（拉 `/models`）原来直接沿用端点的 `TimeoutMs`，而聊天端点常设 120000ms = **120 秒**。模型列表只有几百 KB、本该秒回，端点不通时却要白等 2 分钟，看起来就是"刷新很慢"。
- 改为 `LIST_TIMEOUT_S = 15`：取"端点超时"和"15 秒"中较小的那个。端点本身设得更短时仍用端点值，不破坏自定义配置。

**验证**（e2e，`.scratch/theme-probe/verify-0246.mjs` + mock 3443，可切换 `/models` 成功与 500 失败）：**4 passed, 0 failed**——初始下拉按钮 `background: transparent`；刷新成功后变 `rgba(34, 197, 94, 0.35)`、边框 `rgba(34,197,94,0.65)`；刷新失败（500）后恢复 `transparent`。安装 win32 `30967B4E0F5B` / win64 `002662A59686`，版本 `0.02.0046`。

## 0.2.45 (2026-11-24)

### 修复：模型一直调工具不出文字，只回 `(stopped after 5 tool rounds)`

**现象**：截图里 AI 气泡只显示 `(stopped after 5 tool rounds)`，用户看不到任何解释——不知道模型到底改了什么、还是什么都没做。

**根因**：`RunToolLoop` 的轮数上限是 5，但设计上有三个缺陷：
1. **最后一轮没有机会总结**：第 5 轮模型仍然要工具时，直接跳出循环，模型从未被要求「说说你做了什么」。
2. **上限太低**：读-改-验一轮轮下来，5 轮很容易用完（read_file → replace_text → read_file → 再改…）。用户确认提到 **10 轮**。
3. **没有重复调用检测**：模型有时会连续用完全相同的参数调 `read_file`，白耗轮次。
4. **失败信息没有信息量**：只说 "stopped"，不说跑了哪些工具。

**修复**：
- `MAX_TOOL_ROUNDS` 从 5 提到 **10**。
- **最后一轮强制总结**：第 10 轮把 `tools` 去掉再发请求，模型只能回文字回答，不会再要第 11 次编辑。
- **重复调用检测**：同一轮里「工具名 + 参数」完全相同（`HasSeen`）时不重复执行，直接返回 `error: you already called X with these exact arguments this turn...`，提示模型用已有结果继续。
- **总结有信息量**：真到上限时显示 `(stopped after N tool rounds; ran M: read_file, replace_text)`，用户能看出插件做了什么。
- 状态行在最后一轮显示 `asking... (final round, wrapping up)`，不再只是 `asking... (round 10)`。

**验证**（e2e，`.scratch/theme-probe/verify-0245-loop.mjs` + mock 3442 每轮都返回同一个 `read_file` 调用、从不给文字）：**4 passed, 0 failed**——循环正好跑到 10 轮；`ROUND10 hasTools:0`（最后一轮确实去掉了 tools，强制模型总结）；最终气泡显示 `(stopped after 10 tool rounds; ran 1: read_file)`——**轮数、执行的工具名都在**，而且只跑了 1 次 `read_file`（后 9 轮全被重复检测挡住，没有白调 9 次）。安装 win32 `2DCFB280CD92` / win64 `F19013AB0BFB`，版本 `0.02.0045`。

## 0.2.44 (2026-11-24)

### 每条消息气泡带复制按钮（悬停显示）

用户确认：每条消息气泡（用户和 AI 都有）带一个复制按钮，鼠标悬停时显示。

**实现**：
- 气泡结构改成「文本子元素 `tbaiText_<n>` + 复制按钮 `tbaiCopy_<n>`」两个兄弟节点，都绝对定位在气泡内。之前文本直接写在气泡上、按钮也是子元素，改写文本时 `innerText` 会把按钮一起删掉；分开之后两者互不影响。
- 新增 `AddCopyButton`、`SetBubbleText`（配合 `mLastBubbleText` 记住刚建的文本元素）——填「...」占位气泡时只改文本元素，按钮保留。
- 页面脚本全程接管：`bubbleText` 读气泡的 `tbaiText` 子元素（不含按钮字形）、`copyText` 用 `navigator.clipboard.writeText`，失败回退 `execCommand('copy')`；`mouseover`/`mouseout` 控制按钮显隐（`relatedTarget` 判断真的离开气泡才隐藏，避免子元素间移动时闪烁）；点复制后按钮短暂显示「已复制」再变回图标。
- 顺带修掉 4 处 `PendingBubble.Properties.innerText = ...`（会删掉按钮），全部改走 `SetBubbleText`。

**注意**：复制在前端完成，不经过 bridge，无需往返；剪贴板被浏览器拒绝时静默失败（气泡按钮不变「已复制」）。

**验证**（e2e，`.scratch/theme-probe/verify-0244.mjs` + mock 3440）：**7 passed, 0 failed**——对话区两个气泡（用户/AI）各自带 `tbaiCopy_` 按钮、默认 `opacity=0` 隐藏；AI 气泡文本是纯回答「这是AI的测试回答ABC」，**不含复制按钮的字形 ⧉**（证明文本元素与按钮已分离）；鼠标移到气泡上后按钮 `opacity` 变 `1` 显示。安装 win32 `C087208C2C02` / win64 `28DB04B27F8F`，版本 `0.02.0044`。

## 0.2.43 (2026-11-24)

### 改为模型调用工具（function calling）直接改代码

用户确认：不再让模型把 JSON 指令写进回答文本再解析，改成**把编辑器操作暴露成工具（function calling）**，模型通过调用工具直接改代码——这是主流 agent 的做法，比文本指令可靠（模型能读到实际文件内容、根据结果调整）。

**四个工具**（`mTools.ToolsJson()`）：
| 工具 | 作用 |
| --- | --- |
| `read_file` | 读当前代码编辑器的完整源文件 |
| `replace_text(find_text,new_text)` | 替换文件里一段精确原文 |
| `insert_text(after_text,text)` | 在精确锚点后插入 |
| `delete_text(find_text)` | 删除一段精确原文 |

**实现**：
- `mAiClient` 新增 `AiToolCall` 类、`AiResult.ToolCalls`；`AiMessage.RawJson` 让一条消息可原样透传（用于回传 assistant 的 `tool_calls` 轮和 `tool` 结果轮）。
- `StartRequest` / `BuildBody` 增加可选 `toolsJson` 参数；OpenAI 形式发 `tools` + `tool_choice:"auto"`，Anthropic / Gemini / responses 各自按协议带 `tools`。
- `ParseAnswer` 新增 `ReadToolCalls`：读 OpenAI `choices[0].message.tool_calls`、Anthropic `content[].tool_use`、Gemini `parts[].functionCall` 三种形状；**只有工具调用没有文本也不再算失败**。
- `SendClicked`：自动允许模式走 `RunToolLoop`——发请求 → 模型要工具就执行、把结果回传 → 再发，直到模型用文字回答或到 `MAX_TOOL_ROUNDS = 5` 轮上限。其余三种模式（手动/目标/计划）仍是纯问答，不允许改代码。
- **回退**：第一轮若因端点不支持 tools 而失败，自动去掉 tools 重发一次（走 0.2.41 的文本指令路径），兼容老端点。
- 新增 `mTools.twin`：工具定义、`Run`（执行并返回给模型看的文本）、回传消息的 JSON 构造。
- 工具都作用于 `mContext.ActiveCodeEditor`，不开代码编辑器时工具返回错误文本而不是失败整个请求。

**注意**：0.2.39-0.2.42 的 JSON 指令路径保留为回退（`ApplyEditOps` 仍在），但自动允许模式的正常路径已变成工具调用。

**验证**（e2e，`.scratch/theme-probe/verify-0243.mjs` + mock 3439 分三轮返回 read_file → replace_text → 文字回答）：**8 passed, 0 failed**——请求体 3370 字节、带 `tools`（含 read_file）和 `tool_choice`；发生 3 轮往返；第 2 个请求回传了 assistant 的 `tool_calls` 轮（`call_r1`）和 `"role":"tool"` 结果轮，且结果里是**真实源码** `ModHelloWorld`（证明 read_file 真读到了文件）；状态行 `answered -- code changed with tools`（工具真的改了代码）；对话区显示最终文字回答。安装 win32 `D35260BEAFCD` / win64 `CE805E2EDC84`，版本 `0.02.0043`。

## 0.2.42 (2026-11-24)

### 修复：输入框右键菜单选完一项后不消失

**现象**：在提问输入框里右键弹出菜单，点「复制」「粘贴」「全选」等任意一项后，菜单仍然停在屏幕上。

**根因**：菜单挂载位置和查找位置不一致。`buildMenu` 把菜单 `appendChild` 到 **`document.body`**（在 shadow root 之外），因为要避免 absolute 定位撑宽 shadow root 的滚动区；但关闭函数 `closeMenu` 用的是 **`root.querySelector('#tbaiCtxMenu')`**——在 shadow root 里找，找不到（返回 null），于是 `m.style.display = 'none'` 根本没执行。点外面能关，是因为外部点击处理用的是 `document.getElementById`。

**修复**：
- 新增 `menuEl()`：先 `document.getElementById('tbaiCtxMenu')`，找不到再退回 `root.querySelector`（没有 body 的页面）。`closeMenu` 改用它。
- 菜单项的处理顺序改成**先关菜单、再执行动作**：原先是 `fn(); closeMenu();`，如果动作抛异常（比如剪贴板被拒）菜单就永远留着；现在先 `closeMenu()`，动作失败也不影响菜单消失。

**验证**（e2e，`.scratch/theme-probe/verify-0242.mjs`）：**4 passed, 0 failed**——在输入框右键后菜单 `display=block`、共 8 项（撤销/重做/剪切/复制/粘贴/全选 + 2 条分隔线）；点击第一个菜单项后 `display` 变回 `none`，菜单消失。安装 win32 `CA86A84839E1` / win64 `19EDCB361432`，版本 `0.02.0042`。

## 0.2.41 (2026-11-24)

### 修复：Form1.twin 的源码没被改（AI 拿到的是空代码，答的是 VB6 语法）

**现象**：截图里问「当前项目增加一个按钮和文本框…」，AI 返回的 `find` 是 `Attribute VB_Name = "Form1"` 这种 **VB6 `.frm` 语法**，而 Form1.twin 里实际是 `Class Form1 ... End Class`；同时 Form1.twin 的源码没有任何改动。

**根因（两处，都指向同一个错误假设）**：

1. **`ActiveEditors(0)` 不一定是代码编辑器**。截图里 Form1.twin 和 Form1.tbform 两个标签同时开着——窗体设计器也是一个 Editor，但它**不是** `CodeEditor`。`mContext.Build` 和写回逻辑都盲目取索引 0：
   - 发送时 `TypeOf editor Is CodeEditor` 为假 → **代码一个字节都没发给 AI** → AI 只能凭「VB6 传统」的提示词编一段 `.frm`（提示词里还写着 "in the tradition of VB6 and VBA"，加重了误导）
   - 写回时同样不是 CodeEditor → `Exit Function` → **静默什么都不做**，用户看到的就是"源码没变"
2. **提示词没有明确禁止 VB6 文件头语法**，只说"twinBASIC / VB6 传统"，模型很容易输出 `Attribute VB_Name` / `Begin VB.Form`。

**修复**：

- 新增 `mContext.ActiveCodeEditor(host)`：遍历 `host.ActiveEditors`，返回**第一个真正的 CodeEditor**（没有就返回 Nothing）。`mContext.Build`、`ApplyEditOps`、`WriteAnswerIntoEditor`、`InsertClicked` 全部改用它，发送和写回用同一套选择逻辑，不会再"发的是 A、写的是 B"或"两边都拿不到"。
- `BuildSystemPrompt` 重写：明确说明 twinBASIC 是独立语言、`.twin` 文件里类是 `Class X ... End Class`、**`Attribute VB_Name` / `Begin VB.Form` 这类 VB6 文件头语法不存在也不能输出**；窗体设计器数据在单独的 `.tbform` 文件里。
- 提示词新增：当读不到任何源码时，要求 AI **直接说明读不到**，而不是猜测文件内容。

**验证**（e2e，`.scratch/theme-probe/verify-0241.mjs` + mock 3438 记录请求体）：**6 passed, 0 failed**——请求体 2070 字节且**含真实源码**（`Module ModHelloWorld`），不再是空代码；提示词含 `Attribute VB_Name` / `Begin VB.Form` 的禁止说明和 `.twin` 类的 `Class` 写法；写回命中代码编辑器（`applied 1 edit(s) into HelloWorld.twin`）；链式 replace 把上一轮的结果再改一次仍成功，证明写回真的进了编辑器。安装 win32 `58BEBED75D21` / win64 `84108AB2E8D9`，版本 `0.02.0041`。

## 0.2.40 (2026-11-24)

### 修复：编辑/新建端点时模型刷新后下拉框不显示

**现象**：在端点编辑表单（更改/创建端点）里点模型刷新按钮，模型列表拉到了，但点开模型下拉框不显示（显示"(无匹配)"或空白）。

**根因**：`openModelPanel`（打开模型下拉面板的页面脚本）只调了 `filterModels()`，用的是**缓存的 `modelPanel.__all`**，没有调 `renderModels()` 去读最新的 `#tbaiModelData`。刷新按钮更新了 `#tbaiModelData`，但 ring（400ms 轮询）还没跑到，下拉框打开时 `__all` 还是旧的（空或上次的数据）。对比端点选择面板的 `openEndpointPanel` 是调了 `renderEndpointPicker()` 的，模型面板漏了这一步。

**修复**：`openModelPanel` 里先调 `renderModels()`，确保用最新的 `#tbaiModelData` 填充 `__all`，再 `filterModels()` 渲染。`renderModels` 有 `__sig` 缓存，数据没变时不会重复渲染，无副作用。

**验证**（e2e，`.scratch/theme-probe/verify-0240.mjs` + mock 3436）：**3 passed, 0 failed**——点开模型下拉面板后显示 block、列出 3 个模型（含把 `oc/OC · mock-gamma` 显示为空格版），不再是"(无匹配)"。安装 win32 `C520424EADDD` / win64 `215D5E81D2B2`，版本 `0.02.0040`。

## 0.2.39 (2026-11-24)

### AI 直接在源文件定点改代码（结构化编辑指令）

用户确认：让 AI 直接在源文件里改代码，而不是只输出整段文本让人粘贴。实现方式是**结构化编辑指令 + 插件解析定点应用**（用户确认：JSON 格式、replace+insert+delete、解析失败回退整段写入）。

**指令格式**（ALLOW 模式的 `ModeInstruction` 里明确要求 AI 输出）：
```json
{"ops":[
  {"op":"replace","find":"源文件里的精确原文","with":"替换后的新代码"},
  {"op":"insert","after":"精确锚点代码","text":"在锚点后插入的代码"},
  {"op":"delete","find":"要删除的精确代码"}
]}
```

**实现**：
- 新增 `ParseEditOps(answer)`：从 AI 回答中提取 JSON 编辑对象。先尝试整体解析；回答里有解释文字时，取第一个 `{` 到最后一个 `}` 的部分解析。
- 新增 `ApplyEditOps()`：读 `codeEditor.Text` 完整源文件，按 `ops` 数组逐条应用——`replace` 用 `InStr` 找 `find` 替换成 `with`；`insert` 在 `after` 之后插入 `text`；`delete` 删除 `find`。改完用 `codeEditor.Text = text` 写回。返回报告（应用几条、跳过几条）。
- `ShowResult`：ALLOW 模式先调 `ApplyEditOps`；解析出指令就定点修改并报告；回答不是 JSON（无指令）时**回退到原有 `WriteAnswerIntoEditor` 整段写入**；JSON 有效但 `ops` 为空则不写（`no changes`）。

**容错**：
- `find`/`after` 在源文件里找不到 → 跳过该条，计入 `skipped`，不影响其他指令。
- 解析失败 → 回退整段写入，不把坏内容写进源文件。
- 写回失败 → 报错，不损坏文件。

**注意**：这是"模型输出指令 + 插件解析应用"的方式，不是模型原生直接操作文件（模型没有文件操作能力）。可靠性取决于模型是否遵守 JSON 格式，靠解析容错兜底。

**验证**：
- 单条 replace（`.scratch/theme-probe/verify-0239.mjs` + mock 3435）：**3 passed, 0 failed**，状态行 `answered -- applied 1 edit(s) into HelloWorld.twin`。
- **完整 e2e**（`.scratch/theme-probe/verify-0239-full.mjs` + mock 3437，覆盖全部操作与回退）：**8 passed, 0 failed**：
  1. replace 应用成功（`applied 1 edit(s)`）
  2. 链式 replace（把上一轮改成的结果再改一次）成功——**证明写回真的进了编辑器**，不是只报告成功
  3. insert 应用成功
  4. delete 应用成功
  5. 多指令 + 一条 find 找不到 → `applied 1, skipped 1`
  6. 全部 find 找不到 → 回退整段写入（`written into`）
  7. 非 JSON 回答 → 回退整段写入
  8. 空 ops `{"ops":[]}` → 不写文件，状态仍 `answered`

**验证过程踩的坑**（都修了）：
1. **错误 91 静默卡住**：首次验证状态行停在 `asking...`、气泡显示了 JSON 但编辑没应用。加 `ShowResult` 的 `On Error` 后定位为错误 91（对象未设置）。根因有两处：
   - `If opsNode Is Nothing Or opsNode.Kind <> "array"` —— **VB 的 `Or` 不短路**，`opsNode` 为 Nothing 时仍求值 `opsNode.Kind` 抛 91；拆成两个独立 `If`。
   - **对象函数返回/局部对象初始化用法错误**：`ParseEditOps = Nothing`（缺 `Set`）、`Dim root As JsonValue = mJson.Parse(...)`、`Dim opNode As JsonValue = opsNode.Items(i)` —— 这种对象初始化在 twinBASIC 中触发 91；全部改成先 `Dim x As JsonValue` 再 `Set x = ...`。诊断阶段用 `errStage` 变量把出错阶段拼进状态行，一步定位到 `parse` 阶段。
2. **诊断收尾**：`ShowResult` 保留 `ShowFailed` 错误处理器（把异常显示到状态行而非静默卡住，符合 Fail Fast）；`ApplyEditOps` 的临时 `errStage` 诊断代码已清理。
3. 编辑器内容改在内存里（`codeEditor.Text`），写磁盘由 IDE/用户保存触发，所以测试中 `.twinproj` 文件未变是正常的。

## 0.2.38 (2026-11-24)

### 历史会话改为本地 JSON Lines 持久化 + 下拉框浏览回放

用户确认：历史会话单独存 `TbAiHistory.json`（与 `TbAi.ini` 同目录），**所有会话都保持**（不设 30 条上限），点击历史按钮弹出**下拉框**列出全部会话，点击其中一条在对话框内回放完整问答。

**数据模型**：
- 新增 `mHistoryStore.twin` 模块，历史存为 **JSON Lines**（每行一个完整会话 `{"q":"问题","a":"回答"}`），放在 `<IDE>\addins\TbAiHistory.json`。
- 选 JSON Lines 而非单个 JSON 数组：每条会话**追加**到文件末尾，**从不重写整个文件**，写入开销是 O(单条)，不随历史条数增长；某一行损坏只丢那一条，不影响其他所有历史。
- 历史只存**完整问答**（回答完成后一次性追加），不再像旧版那样"先存问题、后补回答"。

**内存策略**（对应"记录可能很大"的担忧）：
- 内存里只保留**问题索引**（每条一行 `seq|问题摘要`），不加载全文；回放某条时按行号从文件读那一行的完整问答。内存占用与历史条数无关。
- 下拉面板渲染时限制最多 300 行，超出提示"结果过多，请用搜索筛选"，避免 DOM 爆炸。

**编码与容错**：
- 文件读写走 UTF-8 字节（`WideCharToMultiByte(65001)` 写、`Utf8DecodeBytes` 读），中文不会乱码；解码里所有位运算先 `CLng()` 转 Long，避开 0.2.37 修过的 Byte 算术溢出（错误 6）。
- JSON 转义用 `mJson.Quote`，双引号/反斜杠/控制字符正确处理。
- 文件不存在或损坏时，索引为空、回放失败给提示，不崩插件。

**UI**：
- 历史按钮（顶栏时钟图标）点击 → 弹出下拉面板（固定定位、可滚动、带搜索框），列出全部历史会话（新→旧）。
- 点击某条 → `ReplayHistory` 清空当前对话气泡，用用户气泡显示问题、AI 气泡显示回答，完整回放。
- 点击面板外关闭（复用现有 `composedPath` 外部点击关闭模式）；面板锚定在历史按钮下方。

**验证**（e2e，`.scratch/theme-probe/verify-0238.mjs` + mock 3434）：**8 passed, 0 failed**——发两问后对话区有 4 个气泡；`TbAiHistory.json` 生成、2 行 JSON Lines、JSON 解析后含完整问答（问题与回答都在，非 ASCII 存为合法 `\uXXXX` 转义）；点历史按钮弹出下拉面板、列出 2 条；点击第一条回放，对话区显示用户气泡（问题）+ AI 气泡（回答）共 2 个；重启 IDE 后历史下拉仍有 2 条。安装 win32 `1602046D0635` / win64 `66A75C42287F`，版本 `0.02.0038`。

**实现备注**：
- `HistoryEntry` 类放在文件级（twinBASIC 的类不能嵌在 `Module` 内，参照 `mConfig.twin` 的 `AiEndpoint`）；模块内引用用裸名 `HistoryEntry`，不能加模块前缀。
- `LOF` 收文件号变量（`LOF(f)`），不是 `#f`；`Continue` 语法 twinBASIC 不支持，改用 `If` 嵌套。
- 历史数据字段 `#tbaiHistoryData` 在 `SaveHistory` 和启动时都刷新（`RefreshHistoryData`），因为页面脚本渲染下拉在 bridge 异步处理 `history` 动作**之前**跑，若只靠 `ShowHistory` 更新会读到旧值。
- `mCurrentQuestion` 在 `StartRequest`（同步阻塞）之前赋值，否则 `SaveHistory` 存进去的 `q` 是空。

## 0.2.37 (2026-11-24)

### 修复：模型返回中文答案时报 `failed: Overflow`

**现象**：用 `th/deepseek-v4.1-flash` 提问后，AI 气泡和状态行都显示 `failed: Overflow`（VB 运行时错误 6）。用户以为是模型问题。

**根因定位**（加诊断字段把出错阶段拼进错误文本，一次构建定位）：

```
failed: Overflow [FixUtf8/decode/i=1047/p=214/cp=96/err=6]
```

`cp=96` 是**上一次成功迭代留下的旧值**，说明错在给它赋值的那次算术。看旧代码：

```vb
cp = ((b0 And 15) * 4096) + ((b(p + 1) And 63) * 64) + (b(p + 2) And 63)
```

`b(...)` 是 `Byte`，twinBASIC 把 `Byte And 常量` 推断为 **Byte**，再 `* 64` / `* 4096` 就超出 Byte 的 0–255 → **错误 6 Overflow**。只要响应里有 3 字节 UTF-8 序列（中文）就必炸。

这也解释了为什么之前测试没炸：mock 返回 `MOCK-OK`（纯 ASCII，直接提前返回），而 0.2.36 那次中文回答恰好没走到出问题的分支。**与模型无关**，任何返回中文的模型都会触发。

**修复**：
- 不再用 `request.ResponseText`（它按系统 ANSI 代码页解码 UTF-8 响应，是这一切的源头），改用 `request.ResponseBody` 拿**原始字节**，再用新的 `Utf8DecodeBytes(Byte())` 解码。解码时所有位运算先 `CLng(...)` 转 Long，Byte 不会再被推断成运算类型。`Post` 和 `GetJson`（模型列表）都改了。
- 请求侧 `Utf8BytesOf` 从手写编码器改成 `WideCharToMultiByte(65001, ...)`，避免同一类陷阱；API 失败时用 `Asc()` 兜底（不会 Overflow）。
- 删除原来的 `FixUtf8Response`（"误解码再还原"那套不再需要）。
- 移除临时诊断字段 `mDiag`。

**验证**：
- **Overflow 修复**（`.scratch/theme-probe/repro-overflow.mjs` + mock 3433 返回 740 字节中文答案）：修复前 `failed: Overflow`，修复后状态 `answered`、AI 气泡显示完整中文「美国今天的天气：大部分地区晴到多云，纽约约 8°C，洛杉矶约 21°C。建议出行前查看当地最新预报。以下是详细说明，包含…」，无乱码、无 Overflow；用户气泡「美国今天的天气怎么样」正常。
- **回归**：0.2.36 对话样式 `verify-0236.mjs` **8/8**（用户/AI 气泡、多轮累积、新建聊天清空）；0.2.35 UTF-8 请求体 `verify-0235.mjs` **3/3**（Content-Type、JSON 解析后中文正确、回答正常）；0.2.32 模型列表 `verify-0232.mjs` **11/11**（U+00B7 模型名经 `ResponseBody` 解码仍为干净的单个 `·`、下拉显示/选中/落盘全对）。
- 安装 win32 `204CE2EE9220` / win64 `86FF9269CD38`，版本 `0.02.0037`。

**排查备注**：验证时发现活跃端点是用户新增的第 4 个端点（`th/deepseek-v4.1-flash`，Id4），早期测试脚本只改写 BaseUrl2，导致请求打到真实代理拿到 402，已把脚本改为重定向所有端点到 mock。这是测试环境问题，非产品缺陷。

---

## 0.2.36 (2026-11-24)

### 聊天区改成对话样式：用户消息和 AI 回答都显示、多轮累积

用户确认：用户气泡 + AI 气泡成对累积、欢迎块首条消息后隐藏、新建聊天清空对话区且历史仍可用。

- `AnswerBox` 改成 flex-column 容器，新增 `tbaiChatLog`（欢迎块的兄弟元素，默认隐藏）。每条消息用 `AppendChatBubble(role, text)` 追加一个 div 气泡：用户右对齐蓝底、AI 左对齐面板色。**不再用 `AnswerBox.innerText` 写消息**——那会删掉欢迎块和所有气泡（0.2.x 的 `RebuildWelcome` 注释里踩过）。
- `SendClicked`：`StartConversation`（隐藏欢迎、显示 log）→ 追加用户气泡（原始问题）→ 追加 "..." 占位气泡存进 `PendingBubble` → 滚到底。
- `ShowResult`：把 `PendingBubble` 填成 AI 回答（失败时填错误），不再覆盖整个 AnswerBox。
- `RebuildWelcome`（新建聊天）：`innerText=""` 后重新建 welcome + ChatLog，重置气泡序号和 `PendingBubble`；`ShowHistory` 也改成往 ChatLog 追加一条 AI 气泡，不再 `AnswerBox.innerText = text`。
- `ScrollChatToEnd` 在新消息后把答案区滚到底。

**注意**：`SaveHistory` 仍只保留每轮的简短文本（"问题 -- 回答"），历史按钮列出的是摘要，不是完整气泡回放；多轮气泡只在当前会话里累积，新建聊天即清空。

**验证**（e2e，`.scratch/theme-probe/verify-0236.mjs` + mock 3432）：**8 passed, 0 failed**——初始显示欢迎块、隐藏 log；首轮发送后欢迎块隐藏、log 显示，气泡依次为「第一问」(flex-end 用户) 与 `MOCK-OK` (flex-start AI)，输入框清空；第二轮累积成 4 个气泡；点新建聊天后气泡清零、欢迎块恢复。安装 win32 `37FA9A9DA193` / win64 `A9200CF12D20`，版本 `0.02.0036`。

## 0.2.35 (2026-11-24)

### 请求体按 UTF-8 编码发送，修掉中文问题发到服务端变乱码

承接 0.2.34 的观察：`WinHttp.Send(body)` 把字符串按系统 ANSI 代码页发，中文问题在 mock 记录的请求体里是乱码。现在在 `Post` 里用 `WideCharToMultiByte(65001, ...)` 把 JSON 字符串转成 UTF-8 字节数组再 `Send`（WinHttp 对字节数组原样写出），`Content-Type` 改成 `application/json; charset=utf-8`。转换失败时回退到逐字符低字节，不至于是空 body。

- 响应侧 0.2.32 的 `FixUtf8Response` 保留：`ResponseText` 的 ANSI 误解码仍靠它补救。请求、响应两侧现在都按 UTF-8 处理。

**国外客户 / 国际化的影响**：
- **ASCII-only 客户**（英文）：改动无影响——`WideCharToMultiByte` 对纯 ASCII 输出的字节和原来完全一致，`charset=utf-8` 也是 JSON 的标准声明。
- **非 ASCII 客户**（中文/日文/韩文/带重音的欧洲语言）：这次是**修复**——以前他们的提问、API Key 以外的一切非 ASCII 内容发到服务端是乱码，现在正确。
- **服务端**：要求服务端按 UTF-8 解析 JSON（现代 OpenAI 兼容服务、`/v1/messages`、`/v1beta/models` 默认都是 UTF-8；不支持 UTF-8 的老服务会出错，但那类服务本来就处理不了中文）。
- **系统区域设置**：改后不再依赖 Windows 系统代码页，德语/日语/中文系统行为一致——这是"国外客户也适用"的关键。
- **一个遗留边界**：Gemini 的 `RequestUrl` 把模型名拼进 URL 路径；若模型名含非 ASCII（如 `oc/OC · ...`），URL 部分仍未做百分号编码，WinHttp 按 ANSI 处理可能有问题。这次没动，需要时可再补 `EncodeUriComponent`。

**最终实现与验证**：先试 `WideCharToMultiByte(65001)` 转字节，编译通过但请求体出现"前两个中文是 UTF-8 字节、后面变字面 `\uXXXX`"的混合形式；排查后改为**纯字符串手写 UTF-8 编码器**（`Utf8BytesOf`：按码点手算 1/2/3 字节序列，不依赖任何 Win32 API），完全可控、跨区域设置一致。e2e（`.scratch/theme-probe/verify-0235.mjs` + mock 3431 记录原始 body）：**3 passed, 0 failed**——`Content-Type: application/json; charset=utf-8`、把请求体按 JSON 解析后 user content 是完整「当前项目都有哪些文件」、回答 `MOCK-OK` 正常。

**验证坑**：一开始用"hex 必须含完整中文 UTF-8 字节"做断言，误判为失败——中文在 JSON 里可以是原始 UTF-8 字节，也可以是合法的 `\uXXXX` 转义，二者服务端 `JSON.parse` 都还原成同一串中文。正确判据是解析 JSON 后比对文本，而不是比对裸 hex。

安装 win32 `6C49E74E1699` / win64 `BF1FC1B49050`，版本 `0.02.0035`。

## 0.2.34 (2026-11-24)

### 修复：AI 无法回答「当前项目有哪些文件」

**现象**：截图里问「当前项目都有哪些文件」，AI 回答「仅根据你提供的这段 MainForm.tbform 片段，我无法获知整个项目的完整文件列表」。

**根因**：`SendClicked` 写死 `mContext.Build(Host, mContext.SCOPE_SELECTION, ...)`。而 `ListProjectFiles` 只在 `scope = SCOPE_PROJECT` 时才调用，`SCOPE_SELECTION` 只带选中代码/当前文件——项目文件树从来没进过请求。用户确认：仅在问到项目结构时附带、递归子文件夹 + 相对路径、项目清单与当前代码都发。

- 新增 `WantsProjectScope(question)`：问题含「项目/整个项目/目录/结构/有哪些/列出/清单」或 `project/files/file list/structure/tree` 时用 `SCOPE_PROJECT`，否则仍 `SCOPE_SELECTION`（普通代码问题不增大请求）。去掉过宽的「文件」避免「这个文件有 bug」误命中。
- `mContext.Build`：`SCOPE_PROJECT` 时不再跳过当前编辑器代码——清单 + 代码一起发。
- `ListProjectFiles` 改为递归遍历 `Folder` 的 for-each 子项（官方文档 Sample 15 的规范遍历模式），跳过 `IsPackagesFolder` 的引用包目录，每行输出相对路径如 `- Sources/Module1.twin`；`IsSourceFile` 仍过滤 `.twin/.bas/.cls`。

**注意**：关键词检测是启发式的，边缘表述可能漏判；真需要强制带清单时可再考虑加开关。

**验证**（e2e，`.scratch/theme-probe/verify-0234.mjs` + 本地 mock 3430 记录请求体）：**4 passed, 0 failed**——问「当前项目都有哪些文件」时请求体含 `The project's files:` 段并列出 `- Sources/HelloWorld.twin`（递归相对路径生效）；普通代码问题不带清单；两个请求都收到。安装 win32 `AF5CF146CEAE` / win64 `A1CAB754AFAA`，版本 `0.02.0034`。

**顺带观察（未改，留待后续）**：mock 记录的请求体里中文问题是乱码/转义混杂——上一轮讨论过的 `WinHttp.Send` 请求体未按 UTF-8 编码，会让中文问答在服务端收到错字。这轮没动请求侧（避免扩大改动面）；关键词检测在插件内用 Unicode 字符串，不受它影响，功能验证通过。

## 0.2.33 (2026-11-24)

### 修复：消息发出去后文字还留在输入框里

**现象**：截图里上方已有 AI 回答（状态行 `answered (with reasoning)`），但输入框还留着「当前项目都有哪些文件」，看起来像没发出去。

**根因**：`SendClicked` 从 `QuestionBox.Properties.value` 读出问题、发请求、显示答案，全程**没有清空输入框**。消息其实已经发送并回答了，只是文字残留。用户确认：点发送/按 Enter 后立即清空。

- `SendClicked` 在读到非空 `question` 后立刻 `QuestionBox.Properties.value = ""`。点发送按钮（`Case "send"`）和按 Enter（`BridgeQuestionKey` → `SendClicked`）都汇到这一个函数，一处清空覆盖两条路径。
- `mAiClient.Busy`（已有请求在跑）时仍提前返回**在清空之前**，正在输入的内容不会丢；无端点 / StartRequest 失败时按用户确认也保持清空，状态行提示原因。
- 删掉 `BridgeQuestionKey` 里 `QuestionBox.Properties.value = CStr(QuestionBox.Properties.value)` 这无意义的自赋值。

**注意**：只是清空输入框；回答、历史记录（`SaveHistory`）和请求内容都不变。

**验证**（e2e，`.scratch/theme-probe/verify-0233.mjs` + 本地 mock 3429 避免真代理延迟）：**4 passed, 0 failed**——点发送按钮后输入框为空、回答 `MOCK-OK` 出现；按 Enter 后输入框为空、回答出现；mock 日志收到 2 个 POST，证明两条路径都真正发出去了。安装 win32 `D614491BF7E4` / win64 `186C093BC309`，版本 `0.02.0033`。

**验证环境坑**：ini 里 `ActiveEndpoint` 指向 Id2 而不是 Id1，首轮只把 Id1 的 BaseUrl 改到 mock，请求仍发去 3425（当时响应慢），状态一直 `asking...`；CDP 的 `char` 事件还给 textarea 插了换行。两处都属测试脚本问题，改对 active 端点、去掉 char 事件后通过。

## 0.2.32 (2026-11-24)

### 模型名里的 U+00B7 中点显示成方块：显示时替换成空格，API 仍用原始 id

用户确认：模型名如 `oc/OC · GLM-5.3-Flash Free` 里的圆点是 **U+00B7 MIDDLE DOT**（探针实测码点 `b7`），在输入框的字体下显示成方块/乱码；且它和端点名用的 U+2022 分隔符 ` • ` 字形几乎一样，容易混淆。处理：**显示时把 U+00B7 换成空格**（`oc/OC  GLM-5.3-Flash Free`），**API 请求与落盘仍用原始 id**；实时计算，不新增 ini 字段。

- `mConfig.ModelDisplayOf(model)`：把 U+00B7 逐个换成空格（保留两侧原有空格）。
- 下拉数据打包改成 `显示值<TAB>原始id` 每行：`RefreshModelsClicked` 用 `ModelDisplayOf` 生成显示值，`filterModels` 按 tab 拆开——option 显示文字用显示值、`data-val` 用原始 id，点选后 `#tbaiModelId` 存原始 id。
- `SetModelFromPicker` / `LoadSettingsIntoView`：模型输入框填 `ModelDisplayOf(原始)`，`#tbaiModelId` 存原始。
- `SaveSettings`：框中文字若等于 `ModelDisplayOf(#tbaiModelId)` 就写回原始 id（API 用）；只有用户手改的文字才直接当新 id。端点显示名 `基础名 • 模型` 与 `RenameTo` 里也用显示值，避免两个圆点。

**注意**：`endpoint.Model`（发给 API、存 ini）始终是原始 id；变的只是各处显示的文本。旧端点名里的 U+00B7 若存在，下次保存/重命名会收敛成空格版。

**实测发现的更深根因**：WinHttp 的 `ResponseText` 按系统 ANSI 代码页解码 UTF-8 响应，U+00B7 的字节 `C2 B7` 到插件里已经变成两个字符 `Â·`（探针实测 `data-val` 是 `oc/OC Â· GLM...`）——这才是"方块/乱码"的来源，光在显示层替换圆点会留下那个 `Â`。加 `mAiClient.FixUtf8Response`：把 ANSI 误读字符串的每个字符按低字节还原成原始 UTF-8 字节流，再手写 UTF-8 解码回 Unicode（1/2/3/4 字节序列，纯字符串运算、不引 Win32 API）。`GetJson`（模型列表）和 `Post`（聊天答案）都过它；全 ASCII 响应原样返回、不误伤。

**编译坑**：`Dim b(n-1) As Byte` 动态维度在 twinBASIC 里报 TB5002/TB5117，改 `Dim b() As Byte` + `ReDim b(0 To n-1)`；`&H1000`/`&H40000` 等 hex 字面量按 Integer 截断，改十进制常量；循环内 `Dim` 提到循环外。

**验证**（e2e，`.scratch/theme-probe/verify-0232.mjs`，真实端点 3425 的 274 个模型）：**11 passed, 0 failed**——打包数据含干净的单个 U+00B7、无 `Â` 乱码、用 TAB 分显示/原始；下拉选项显示 `oc/OC   GLM-5.3-Flash Free`（无圆点）、`data-val` 是 `oc/OC · GLM-5.3-Flash Free`；点选后输入框空格版、`#tbaiModelId` 原始；保存后 ini `Model1=oc/OC \u00B7 GLM-5.3-Flash Free`（原始 id）、`Name1=Endpoint 4 \u2022 oc/OC   GLM-5.3-Flash Free`（端点名无 U+00B7）。安装 win32 `9A62D21CECA0` / win64 `4A12834EC087`，版本 `0.02.0032`。

## 0.2.31 (2026-11-24)

### 新建端点的背景提示改为默认值建议，不再写「留空则保持原值」

用户确认：新建时各字段提示显示默认值（如「默认 5」「默认 120000 毫秒」「默认 0.2」「默认 200000」），密钥「可选，留空则不设置」；编辑已有端点时保持「留空则保持原值」不变。地址和模型两个必填项的「必填，例如… / 必填，输入或点 ▾ 选择模型」保留。

- 新增 `SetFormPlaceholders(isNew, endpoint)`，由 `LoadSettingsIntoView` 按 `mFormIsNew` 调用。默认值从刚创建的 `AiEndpoint`（其 `New()` 里设的默认值）读取，提示与实际落盘值永远一致，不硬编码第二份数字。
- 构建时（BuildPane）的静态 placeholder 仍是「留空则保持原值」，作为编辑态的初值；打开新建表单时动态覆盖成默认值提示，编辑已有端点时切回。闭环覆盖「新建 → 关闭 → 编辑」「编辑 → 新建」两种切换。

**注意**：只是提示文案变化；新建时字段仍为空、留空保存仍保持默认值（0.2.22 的规则不变）。

**验证**（e2e，`.scratch/theme-probe/verify-0231.mjs`）：**10 passed, 0 failed**——编辑已有端点时密钥/重试次数等仍是「留空则保持原值」；新建表单里密钥变「可选，留空则不设置」、重试次数「默认 5」、超时「默认 120000 毫秒」、温度「默认 0.2」、上下文「默认 200000」，地址和模型的必填示例保留；关掉新建再编辑已有端点后提示切回「留空则保持原值」，无残留。安装 win32 `1BB8F8997E3C` / win64 `E76E02DC5F74`，版本 `0.02.0031`。

## 0.2.30 (2026-11-24)

### 设置不再写注册表，改存到 IDE 安装目录下 addins\TbAi.ini

用户确认：配置文件放 **IDE 安装目录的 addins 文件夹**（如 `D:\Desktop\twinBASIC_IDE_BETA_1045\addins\TbAi.ini`），不是 APPDATA；key=value 文本；首次启动把注册表旧数据迁移过来并**删除旧注册表键**。

- 路径来源：`GetModuleFileNameW(0, ...)` 拿 IDE 进程的 EXE 完整路径，去掉文件名得安装目录，拼 `addins\TbAi.ini`。`hModule` 用 `LongPtr`（win64 下 `Long` 会截断，官方 Windows API 教程的实测案例）。失败才回退 `Environ$("APPDATA")` 拼接。
- `LoadIni`：一次性把 ini 读进模块级 `Collection`（键 `section|key`）；`ReadSetting` 改为查这个内存字典，不再逐次 `GetSetting`。
- `Save()`：整文件覆盖写 `Print #f`（`[General]` / `[Endpoints]` 两段），所以不再需要 0.2.8 那套 `DeleteSetting` 清尾行。`EnsureIniFolder` 在写之前 `MkDir` 兜底。
- `MigrateFromRegistry()`：ini 不存在且注册表有旧数据时，用 `GetSetting` 读出全部旧键 → `WriteIniFromValues` 写 ini → `DeleteSetting REG_ROOT` 删掉整棵旧键。`GetSetting`/`DeleteSetting` 只在这里出现，迁移后插件完全不碰注册表。
- 去重回写（`If repaired Then Save`）现在写 ini，行为不变。

**注意**：`endpoint.Model` 等值与之前一致；变的只是存储介质。ini 是纯文本，API Key 也在里面（和之前注册表里一样，无额外加密）。

**实测发现并修正的两个坑**：
1. `GetModuleFileNameW(0)` 拿到的是**编译器进程**（`<IDE>\bin\...`）而不是 IDE 根 exe，ini 一开始落在 `bin\addins\`。`ExeFolder()` 去掉结尾的 `\bin` 后落到 `D:\Desktop\twinBASIC_IDE_BETA_1045\addins\TbAi.ini`。
2. `Print #` 按系统 ANSI 代码页写文件，` • `（U+2022）被写成 `?`，重启后会丢字符。加 `IniEscape`/`IniUnescape`：写盘时把非 ASCII 转成 `\uXXXX`、读盘时还原，ini 保持纯 ASCII。验证里 ini 存的是 `Name1=Endpoint 2 \u2022 auto/glm-5.2`，重启后读回仍是 `Endpoint 2 • auto/glm-5.2`。

迁移删注册表键前，已把用户真实数据（3 个端点）从 `bin\addins` 的旧 ini 备份恢复到正确位置并转成 `\u2022` 转义格式，实测重启后读回正确。

**验证**（e2e，`.scratch/theme-probe/verify-0230.mjs`）：**11 passed, 0 failed**——迁移后 2 个端点名字保留、ini 生成在 IDE 根 addins、内容含 `\u2022` 转义、注册表旧键被删；改模型保存后 ini 的 `Model1` 更新；重启 IDE 后从 ini 读回 2 个端点、模型改动与圆点名字都在。安装 win32 `04F24793877F` / win64 `BAB2711E73F8`，版本 `0.02.0030`。

## 0.2.29 (2026-11-24)

### 新建端点未填完就关掉对话框，不留空行；清理两行历史残留

**现象**：清单里出现 `Endpoint 4` / `Endpoint 5` 两行，名字没有 ` • 模型` 后缀，看起来"没有必需数据也能保存"。注册表实测这两行其实数据齐全（地址 `http://127.0.0.1:3425/v1`、模型 `auto/glm-5.3-flash`），只是名字停留在新建时的裸 `Endpoint N`——说明它们是**点了新建、直接关掉对话框没保存**留下的行。

**根因**：`AddEndpointClicked` 立即调 `mConfig.AddEndpoint`（写注册表 + 加入集合），所以列表马上能看到一行；0.2.22 的「地址/模型不能为空」校验只在**点保存时**生效，直接关对话框完全绕过了它。用户不要这种"没填就存在的行"。

**改了什么**（用户确认：新建时立即校验、未填不许建；删掉现有两行）：
- `HideEditForm`：若 `mFormIsNew` 仍为 True（新建表单未保存就关闭），用 `RemoveEndpointAt(ShownIndex)` 删掉那行、刷新列表/chip。`SaveSettings` 成功时会先把 `mFormIsNew` 清成 False，所以保存过的端点绝不会被误删。效果等同于"必须填完点保存才真正建端点"，但不改动 AddEndpoint 的数据流。
- 数据清理：删除注册表第 4/5 行（`Endpoint 4` / `Endpoint 5`），`EndpointCount` 3，保留前 3 个端点。

**验证**：见下方 e2e（新建后不保存直接关闭 → 端点数不变；填完保存 → 端点数 +1；现有 3 个端点保持）。

## 0.2.28 (2026-11-24)

### 设置里的模型输入框只显示纯模型 id，不带前缀和圆点

用户确认：端点名（清单 / 对话框标题 / chip）仍保持 `基础名 • 模型` 用于区分供应商，但**模型输入框回到纯模型 id**——下拉条出来的是什么就显示/保存什么，前面不加 `Endpoint 5 • `。

- `LoadSettingsIntoView`：模型输入框由 `endpoint.Name`（完整名）改回 `endpoint.Model`（纯 id）。
- `SaveSettings`：模型框内容直接写 `endpoint.Model`，删掉 `SplitDisplayModel` 拆分逻辑（该函数随之删除）。端点显示名仍由 `#tbaiBaseName` + ` • ` + 新模型算，保存时更新。
- `SetModelFromPicker`：下拉点选后输入框填纯模型 id，不再拼完整名。
- `#tbaiModelId` 隐藏字段保留并同步（供页面逻辑 / 测试读取）；`#tbaiBaseName` 仍是端点显示名的基础名来源。

**注意**：`endpoint.Model`（发给 API 的 id）与模型输入框现在完全一致；变的只是输入框的显示，端点名格式不变。

**验证**（e2e，`.scratch/theme-probe/verify-0228.mjs`）：**10 passed, 0 failed**——模型框显示纯 `auto/glm-5.3-flash`（无前缀无圆点）；端点名/标题/chip/清单仍是 `Endpoint 2 • auto/glm-5.3-flash`；下拉选项都是纯模型 id；点选 `auto/gpt-6-sol` 后输入框就是该纯 id；保存后 `Model1=auto/gpt-6-sol`、`Name1=Endpoint 2 • auto/gpt-6-sol`。安装 win32 `2CE77008A938` / win64 `20F4CE5AF24F`，版本 `0.02.0028`。

## 0.2.27 (2026-11-24)

### 端点名与对话框模型名统一为「基础名 • 模型」，区分同模型的不同供应商

用户确认：显示格式 `Endpoint 2 • auto/glm-5.3-flash`（基础名标明供应商/客户，` • ` 后面就是模型名）；**改用圆点分隔而不是 `-`**，因为模型 id 本身含 `-`（`auto/glm-5.3-flash`），用 `-` 拆会混淆。基础名保留并复用现有名字，名字已是纯模型名时退回 `Endpoint N`；**模型输入框也显示完整名**，保存时拆出纯模型 id 写回 `endpoint.Model`（API 不受影响）；从下拉点选模型后输入框显示完整名；基础名与模型都相同的两个端点保存时拒绝；**重命名只改基础名**（框里只预填基础名，模型后缀自动保留）。

- `NAME_SEP = " • "` 常量统一所有拼接/拆分点。
- `LoadSettingsIntoView`：模型输入框由 `endpoint.Model` 改为填 `endpoint.Name`（完整名）。新增隐藏字段 `#tbaiModelId`（纯模型 id）与 `#tbaiBaseName`（基础名）；有了独特分隔符，拆分不再需要猜。
- `BaseNameOf` / `SplitDisplayModel`：按 ` • ` 拆分；同时兼容旧格式 `base-model`（剥掉存储的模型后缀）和纯模型名。
- `SaveSettings`：优先用 `#tbaiBaseName` / `#tbaiModelId` 得基础名与模型 id；`endpoint.Model` 只存纯 id；显示名 = `基础名 • 模型`；算出的名字被别的端点占用时拒绝保存（0.2.26 允许同名的规则收回）。
- 模型下拉点选改走 `setmodel <id>` → `SetModelFromPicker`：用 `#tbaiBaseName` 拼出完整名填回输入框，并同步 `#tbaiModelId`。
- `RenameTo` 把用户输入当基础名、自动拼回 ` • 模型`；`RenameClicked` / `RenameEndpointByIndex` 预填 `BaseNameOf(...)` 而不是完整名。
- `ComposeEndpointName`（0.2.26 的纯模型名版）删除，逻辑并入上面的函数。

**注意**：`endpoint.Model` 始终是纯模型 id，发给 API 的值不变；变的只是 `endpoint.Name` 与各处的显示文本。

**验证**（e2e，`.scratch/theme-probe/verify-0227.mjs`）：**9 passed, 0 failed**——chip、对话框标题、模型框、端点清单四处都显示 `Endpoint 2 • auto/glm-5.3-flash`；隐藏字段 base=`Endpoint 2`、modelId=`auto/glm-5.3-flash`；保存后 `Model1` 仍是纯 id、`Name1` 保持圆点格式；重命名框只预填基础名 `Endpoint 2`，改成「客户A」后名字变 `客户A • auto/glm-5.3-flash`（模型后缀自动保留）。安装 win32 `ABF02665E1F9` / win64 `AC70525DF497`，版本 `0.02.0027`。

**测试坑**：PowerShell 5.1 读无 BOM 的 UTF-8 `.ps1` 会按 GBK 解码，` • ` 被写成 `鈥?`，导致 seed 数据乱码、9 项全失败；给 seed 脚本加 UTF-8 BOM 后通过。插件本身在 WebView2（UTF-8）里显示正常，不是产品 bug。

## 0.2.26 (2026-11-24)

### 端点显示名直接等于模型名（不再拼「基础名-模型」）

用户确认：端点清单 / 编辑对话框标题里显示的端点名 = 模型输入框里的模型名（纯显示名，**不动 API 请求用的 model id**）；两个端点用同一模型时允许同名；composer chip 只显示一次模型名。

- `ComposeEndpointName` 从「剥 `-旧模型` 再拼 `-新模型`」改成**直接返回模型名**。0.2.23 的 `Endpoint 2-auto/glm-5.2` 那套废弃，旧名字在下一次保存编辑页时自动收敛成纯模型名，无需迁移。
- `SaveSettings` 去掉保存时的重名拒绝：显示名等于模型后，两个端点同模型必然同名，这是允许的。`RenameTo`（手动改名）的重名拒绝保留。
- `UpdateModelChip` 不再拼 `名字 | 模型`（会变成 `model | model` 重复，正是用户第一张截图里的问题），只显示一次显示名；端点选择面板每行也只在「名字 ≠ 模型」时才拼两段。

**注意**：`endpoint.Model`（发给 API 的 id）完全没动，改的只是 `endpoint.Name` 这个显示字段。清单、对话框标题、composer chip、切换面板都读 `endpoint.Name`，一处赋值全部同步。

**验证**（e2e，`.scratch/theme-probe/verify-0226.mjs`）：**7 passed, 0 failed**——旧名字 `Endpoint 2` + 模型 `auto/glm-5.2` 保存后显示名变 `auto/glm-5.2`、`Model1` 仍是 `auto/glm-5.2`（API id 未变）、不再有 `Endpoint` 前缀；清单、对话框标题、composer chip 三处都显示 `auto/glm-5.2`；再新建一个同模型端点，保存成功、两端点并存。安装 win32 `DE9C81E34CDB` / win64 `9A7A7A69F7FD`，版本 `0.02.0026`。

**首轮 e2e 抓出的漏刷新**：保存后 `endpoint.Name` 改了，清单和对话框标题都刷新了，只有 composer chip 还是旧名——`SaveClicked` 缺一次 `UpdateModelChip()`。已补上并重编验证。

## 0.2.25 (2026-11-24)

### 会话中切换模型：不清空对话，只显示一行切换提醒

用户确认：仿截图格式 `[model changed: 旧模型 → 新模型]`、在答案末尾追加、仅在已有会话内容时显示。

- **对话本来就不会断**：`SendClicked` 每次都读 `mConfig.Active`，切换端点后下一条消息自然用新模型；`PickEndpoint` 也不碰 AnswerBox。这轮补的是那条提醒。
- `mHasConversation` 标志：`SendClicked` 置 True、`RebuildWelcome`（新聊天）置 False，用来判断"当前正在会话"。
- 新增独立提示元素 `#tbaiModelNotice`（AnswerBox 的兄弟，默认隐藏，等宽 11px 次要色）。**不用 `AnswerBox.innerText = ... & 提示`**：innerText 会替换掉所有子元素（欢迎块就是子元素，0.2.x 的 `RebuildWelcome` 注释里踩过），独立元素最安全。
- `PickEndpoint` 记录切换前 `mConfig.Active.Model` 与新端点 `Model`，仅当「有会话 且 模型变了」时显示 `[model changed: 旧 → 新]`；模型相同不提示。
- 提示是一次性的：`ShowResult`（下一条答案到达）和 `RebuildWelcome`（新聊天）都会隐藏它——它标记的是"这次切换"，不是聊天记录的一部分。

**验证**（e2e，`.scratch/theme-probe/verify-0225.mjs` + 本地 mock 3428 记录每条请求的 model）：**7 passed, 0 failed**——欢迎页切换不提示；发一条消息建立会话（答案 `OK`）后切换端点，答案文本仍为 `OK`（对话没停）、提示显示 `[model changed: model-a → model-b]`、chip 更新；mock 记录两条请求分别为 `model-a` / `model-b`，证明切换后的消息确实走了新模型。安装 win32 `7EA53C0105F6` / win64 `2E01910A44C2`，版本 `0.02.0025`。

## 0.2.24 (2026-11-24)

### composer 模型位置改成端点选择器（可搜索、可手输筛选）

用户确认：chip 显示「端点名 | 模型名」，点开是带搜索框的可点击端点列表，选中只切换 active + 更新 chip（不跳设置页、不开编辑框）。

- chip 文案由纯模型名改为 `端点名 | 模型名`，边框/宽度调到 230px，title 给完整信息。
- 点 chip 不再跳设置页：页面脚本弹出 `#tbaiEpPanel`（搜索框 + 最多 240px 可滚动列表），数据来自隐藏域 `#tbaiEpPickerData`（`index|name|model` 逐行，`*` 标 active）。`RefreshEndpointList` 统一发布这份数据，`InstallBridge` 末尾补一次，避免初次为空。
- 搜索框按「名字 + 模型」过滤，端点多时可手动输入定位；点某项发 `pickendpoint <index>` → `PickEndpoint` 用 `EndpointAt(index+1)` 定位、`mConfig.SetActive`、刷新列表/chip，不碰设置页。
- 面板纳入 0.2.19 的点外部关闭（`composedPath`），排除点 chip 自身；Esc 关闭。
- 旧 `model` action（跳设置+编辑表单）移除；`ShowEndpointMenu` 简化为 `RefreshEndpointList`，只有一处构建端点行。

**验证**（e2e，`.scratch/theme-probe/verify-0224.mjs`，造 3 个端点）：**11 passed, 0 failed**——chip 显示「A1-endpoint | model-a」；点开面板列出全部 3 个端点、有搜索框；输入 `B2` 过滤到 1 项；点第 2 项后 `ActiveEndpoint` 变 `PICK-2`、chip 变「B2-endpoint | model-b」、面板关闭；再次打开后点外部关闭。安装 win32 `F0277C6D4828` / win64 `AA1D6015328F`，版本 `0.02.0024`。

**编译坑**：`RefreshEndpointList` 里新增 picker 数据时又 `Dim active`，与过程开头已有的同名变量冲突（TB5134 duplicate definition），改成 `activeEp` 后通过。教训：twinBASIC 同一过程内 `Dim` 名字必须唯一，循环内 `Dim` 也一样。

## 0.2.23 (2026-11-24)

### 端点保存后名字带上模型：基础名-模型

用户确认：每次换模型都跟着变（不新增字段，从旧名字剥掉 `-旧模型` 得基础名再拼 `-新模型`）；重命名框仍显示完整名、用户输入什么存什么，保留重名拒绝。

- `SaveSettings` 在覆盖 `endpoint.Model` 前记住 `oldModel` / `oldName`，字段写完后用 `ComposeEndpointName(oldName, oldModel, newModel)` 算新名字：若旧名以 `-旧模型` 结尾就剥掉那段当基础名，否则整个旧名当基础名，再拼 `-新模型`。所以模型切换时名字替换而不是越拼越长。
- 算出的名字若已被别的端点占用，保存失败并提示「端点名字已被其它端点占用」，与 0.2.13 的重名拒绝一致。
- `SaveClicked` 保存后补 `RefreshEndpointList` + `LoadSettingsIntoView`，让列表和对话框里的名字立刻更新。
- `TestClicked` / `RefreshModelsClicked` 也走 `SaveSettings`（先保存再测/拉列表），模型没变时算出的名字与旧名相同，不会误改。

**已知边界**：用户手工把名字改成不带模型后缀的自定义名（如 `MyProxy`）后，下一次保存编辑页会补成 `MyProxy-<模型>`；之后保持稳定，换模型时只替换后缀。

**验证**（e2e，`.scratch/theme-probe/verify-0223.mjs`）：**4 passed, 0 failed**——`Endpoint 2` + `auto/glm-5.2` 保存后名字变 `Endpoint 2-auto/glm-5.2`；换成 `another/model` 保存后变 `Endpoint 2-another/model`（不累积）；再换 `third-model` 仍是 `Endpoint 2-third-model`。安装 win32 `16EEE29E3A41` / win64 `065CC4250D6D`，版本 `0.02.0023`。

## 0.2.22 (2026-11-24)

### 新建端点的表单字段默认空白 + 背景提示；地址与模型必填

用户确认两点：**仅新建时空白**（编辑已有端点照常显示已保存的值），**留空保持原值**；随后补充"连接及模型项不能为空"→ 确认做法是**保存时校验、为空拒绝**，不擅自塞默认值。

- `mFormIsNew` 标志：`ShowEditForm(isNew)` 带参数，只有 `AddEndpointClicked` 传 True；`HideEditForm` / 保存成功后清掉。`LoadSettingsIntoView` 在新建时把 7 个输入框 value 设空，否则照常加载端点值。
- **背景提示（placeholder）**：接口地址「必填，例如 http://127.0.0.1:3425/v1」、模型「必填，输入或点 ▾ 选择模型」、API 密钥与四个请求参数「留空则保持原值」。
- `SaveSettings` 改成 `Function As Boolean`：字段有内容才覆盖端点值，空白不覆盖（不误清已有配置）；新建表单里接口地址或模型为空时返回 False、写入状态行「接口地址不能为空」/「模型不能为空」、不保存、不关闭对话框。`SaveClicked` / `TestClicked` / `RefreshModelsClicked` 都检查返回值。

**验证**（e2e，`.scratch/theme-probe/verify-0222.mjs`）：**12 passed, 0 failed**——编辑已有端点显示注册表里的真实地址/模型；新建时 7 个字段全空白且 placeholder 正确；空地址保存被拒（状态行「接口地址不能为空」、对话框不关）、只填地址仍空模型也被拒；地址和模型填全后保存成功；新端点其它留空字段保持默认值（5 / 120000 / 0.2 / 200000）未被清空。安装 win32 `FF701E655FE3` / win64 `2842E93288AA`，版本 `0.02.0022`。

## 0.2.21 (2026-11-24)

### 修复：刷新后下拉只显示一个模型

**根因（真 IDE 诊断）**：0.2.20 用原生 `<datalist>` 做下拉。实测真实端点 `http://127.0.0.1:3425/v1/models` 返回 **274 个**标准 `data[].id`，插件侧状态行是「models: 274 fetched」、隐藏数据 6588 字符、datalist 里也真的有 274 个 option——**拉取和解析都是对的**。问题在 datalist 的语义：它只显示**与输入框当前文字匹配的选项**，输入框里是 `auto/glm-5.3-flash`，274 个里只有它自己匹配，于是看起来"只有一个"。datalist 也没有"点箭头列出全部"的能力。

**改了什么**（用户确认：点箭头才展开 + 加过滤搜索框）：

- 去掉 datalist，改由页面脚本建一个自定义面板 `#tbaiModelPanel`：`固定定位在输入框下方` + 过滤框（打字即过滤）+ 限高 240px 可滚动的选项列表。
- 输入框仍是普通 `<input>`，可直接输入任意模型名；旁边新增「▾」箭头按钮，点它展开/收起面板；「↻」刷新按钮保留。
- 点面板里某项即把名字填进输入框并关闭面板；过滤框支持 Esc 关闭。
- 点外部关闭沿用 0.2.19 的全局 mousedown（`composedPath`），并把模型面板纳入，排除点箭头/输入框本身，避免"mousedown 关、click 又开"。

**验证**（e2e，`.scratch/theme-probe/verify-0221.mjs`，真实端点 3425 返回 274 个模型）：**9 passed, 0 failed**——刷新拿到 274 个、面板默认隐藏；点箭头展开后列出全部 274 项且有过滤框；输入 `gpt-6` 过滤到 40 项；点第一项填入 `auto/gpt-6-astra` 并关闭面板；手动输入任意名仍可保存。安装 win32 `833A2259B15E` / win64 `0086AD4838A2`，版本 `0.02.0021`。

## 0.2.20 (2026-11-24)

### 模型框改成可输入可下拉的 combo，加刷新图标拉取真实模型列表

用户确认：刷新从接口拉真实列表，下拉用 `input + datalist`（可直接输入任意模型名，也能下拉选）。

- **端点**：`mConfig` 新增 `ModelsUrl()`——OpenAI 兼容/responses 用 `{base}/models`，Anthropic 用 `{base}/v1/models`，Gemini 用 `{base}/v1beta/models?key=...`。
- **客户端**：`mAiClient` 新增 `ListModels(endpoint)` —— GET + 与聊天请求相同的鉴权头，解析三种响应形状（OpenAI/Anthropic 的 `data[].id`、Gemini 的 `models[].name`，去掉 `models/` 前缀），返回换行分隔的 id；失败原因由 `ModelsError()` 给出。列表请求短、走 IDE 线程，与 `StartRequest` 一致。
- **编辑页**：原来 `AddField` 建的纯文本框换成一行 flex：`label + input(list=tbaiModelList) + 刷新按钮(↻)`。`input` 保留 `value` 读写，所以 `LoadSettingsIntoView` / `SaveSettings` 不用改。
- **数据流**：刷新按钮 → `SaveSettings`（先落盘用户刚填的地址/密钥/协议）→ `ListModels` → 结果写隐藏域 `#tbaiModelData` → 页面脚本 `renderModels()` 把它变成 `<datalist id="tbaiModelList">` 的 options。插件不碰元素增删，遵守 BETA 1044。失败时状态行提示原因、输入框里已填的名字不丢。

**验证**（e2e，`.scratch/theme-probe/verify-0220.mjs` + 本地 mock 在 3427 返回 `/v1/models`）：**8 passed, 0 failed**——模型是 `<input>` 且带 `list="tbaiModelList"`、刷新按钮为「↻」；点刷新后 datalist 出现 mock 返回的三个模型、状态行「3 fetched」、原输入值不丢；手动输入任意模型名可保存。

**实现中踩的坑**：第一版用 `.Properties.list = "tbaiModelList"` 试图在插件侧设属性，实测 `getAttribute('list')` 为 `null`——属性包把它当成 JS 属性而非 HTML attribute（与 BETA 1044 里"写不了带破折号属性"同源）。改由页面脚本 `renderModels()` 里 `mi.setAttribute('list', 'tbaiModelList')` 设置后生效。教训：HTML 布尔/引用类属性一律交给页面脚本 `setAttribute`，别依赖插件属性包。

安装 win32 `D47E21ADC19F` / win64 `A1D3D57DC59E`，版本 `0.02.0020`。

## 0.2.19 (2026-11-24)

### 审核模式改为四种，且两个菜单点外部可关闭

**四种模式**（用户确认"各自驱动不同行为"）。`ReviewMode As Boolean` 改成 `ModeIndex As Long`（0 手动 / 1 目标 / 2 计划 / 3 自动允许），默认 3（等同原"自动"）：

| 模式 | 发给 AI 的指令 | 答案自动写进编辑器 |
| --- | --- | --- |
| 手动 | 只审查不改代码、逐次批准写入 | 否 |
| 目标 | 拆成有序长期任务清单与里程碑，批准任务前不改文件 | 否 |
| 计划 | 先探索出实施方案（改哪些文件、每步做什么、风险），批准前不改代码 | 否 |
| 自动允许 | 无附加指令，直接给完整修改 | 是 |

`BuildUserText` 用 `ModeInstruction(mode)` 加提示词；`ShowResult` 只在 `MODE_ALLOW` 时自动写入。菜单四项（标题 + 说明）与截图一致，chip 显示当前模式中文名。

**点其它界面关闭菜单**：思考强度和审核模式菜单原先只能再点一次 chip 才关。现在扩展右击菜单已有的 `document mousedown` 监听，用 `composedPath()` 判断（shadow DOM 里 `ev.target` 会被 retarget 到 host，`contains()` 不可用）：点击落在菜单外且不在自己的 chip 上就关掉该菜单；点 chip 自身不关，避免"mousedown 关、click 又开"打架。配套把 `ShowModeMenu` 的开关判断从 `ModeMenuOpen` 布尔字段改成直接读 `display`，否则页面脚本关掉菜单后标志位不同步，下次点 chip 会误判成"已打开→关闭"。

**验证**（e2e，`.scratch/theme-probe/verify-0219.mjs`）：**11 passed, 0 failed**——初始 chip「自动允许」；菜单四项标题与说明与截图一致；选「计划」后 chip 变「计划」、菜单关闭、状态行反映模式；分别打开模式/思考菜单后点输入框（外部），两个菜单都关闭。安装 win32 `7166F35F2D55` / win64 `50B6D169C94B`，版本 `0.02.0019`。

## 0.2.18 (2026-11-24)

### 调整：进设置页时隐藏聊天顶栏

点齿轮进入设置页后，顶部仍显示聊天页的「AI ASSISTANT」+ 新建/历史/设置图标那条顶栏（截图红框），和设置页自己的「AI 模型」标题重复。

`tbaiTopBar` 原本是 Shell 下的独立元素、始终可见。现在保存为模块级字段，`ShowSettings` 把它 `display: none`、`ShowChat` 恢复 `flex`。设置页有自己的返回按钮（`tbaiBack`）和标题，隐藏顶栏不影响导航。

**验证**（e2e，`.scratch/theme-probe/verify-0218.mjs`）：**4 passed, 0 failed**——聊天页顶栏 `flex`；点设置后顶栏 `none`、设置页 `block`；点返回后顶栏恢复 `flex`。安装 win32 `EFE5C46C98F2` / win64 `06972086C3BA`，版本 `0.02.0018`。

## 0.2.17 (2026-11-24)

### 调整："保留最后一个端点"提醒移到设置页 AI 模型 之后，改文案

0.2.15 的警告写在聊天页状态行 `tbaiStatus`，所以出现在输入框上方——位置不对（截图里那块提示压在消息框上）。用户要求它显示在设置页「AI 模型」标题之后，文案改为「需要保留最后一个端点！」。

- 新增 `tbaiKeepTip` 元素，放在设置页 header row 的 `tbaiSetTitle`（AI 模型）之后、`tbaiSetSpacer` 之前，默认隐藏；强调色 + 粗体 12px。
- `SetStatusWarn` 不再写聊天页状态行，改为显示 `KeepTip`；`HideKeepTip` 在切回聊天页、以及删除成功时把它收起。
- 三处删除拒绝的文案统一为「需要保留最后一个端点！」。

**验证**（e2e，`.scratch/theme-probe/verify-0217.mjs`，只剩一个端点时点删除）：**6 passed, 0 failed**——初始提醒隐藏、聊天状态行无该文字；点删除后提醒文案为「需要保留最后一个端点！」、可见（`block`）、位于「AI 模型」标题之后（titleX=790 → tipX=800）；聊天页状态行仍无该文字。安装 win32 `57B07BA2DB6A` / win64 `96C4951AEF1E`，版本 `0.02.0017`。

## 0.2.16 (2026-11-24)

### 调整：思考强度移到审核模式按钮前面，编辑页里去掉

原来「思考等级」是编辑对话框「模型」分组里的一个下拉框（`tbaiThinking`），离聊天时的输入区很远。现在把它移到聊天面板的输入工具行，放在**审核模式（自动/审查）按钮的正前方**：

- 工具行顺序：附件 → 模型 →（弹性空隙）→ **思考强度 chip** → 审核模式 chip → 发送。
- chip 直接显示当前端点思考等级的中文简称（关闭/低/中/高/超高/最大/极限）；点它弹出七级菜单，选中即写回当前端点的 `ThinkingLevel` 并落盘，chip 同步更新。
- 编辑对话框里删掉 `tbaiThinking` 字段及其全部读写引用（`ThinkingBox` 字段、Reset、`LoadSettingsIntoView`、`SaveSettings`）——思考等级不再从表单读写，改由 chip 直接写 `mConfig.Active`。
- 菜单用与模式菜单相同的页面脚本桥（`tbaiThinkingChip` → `thinkingmenu`；`tbaiThink_<value>` → `setthinking <value>`），遵守 BETA 1044 无元素事件约束。

**验证**（e2e，`.scratch/theme-probe/verify-0216.mjs`）：**7 passed, 0 failed**——工具行顺序为 附件→模型→思考强度→审核模式→发送（思考 x=1083 < 模式 x=1121）；chip 显示中文「高」；点开菜单七级齐全；选「最大」后写回注册表 active 端点的 Thinking（max），chip 同步显示「最大」；编辑页已无 `tbaiThinking` 字段。安装 win32 `4773D5E463F9` / win64 `8C288551C79B`，版本 `0.02.0016`。

**测试脚本自身的坑**：最初读注册表用了 PowerShell 单引号路径，在 Node 子进程的 cwd 下被解析成相对路径而失败，误报"写到了第 3 行而不是第 1 行"——其实 active 端点本来就是第 3 行，写回是正确的。改用 `reg query` 绝对路径并按 active id 定位行号后，验证通过。教训：跨进程读注册表一律用绝对 `reg query`，别依赖 cwd。

## 0.2.15 (2026-11-24)

### 改进：删到最后一个端点时给醒目提醒

**要求**：端点至少保留一个，删到最后一个要提醒。

现状其实已经有保护（三条删除路径都在 `Count <= 1` 时拒绝），但提示只是 11px 次要色状态行里一行英文 `there is only one endpoint; it cannot be deleted`，很容易被忽略。

现在统一改成中文醒目提醒："⚠ 至少需要保留一个端点，最后一个不能删除"，用强调色、`600` 粗体、13px 显示。新增 `SetStatusWarn`；普通 `SetStatus` 会把颜色/字重/字号复位，所以任何后续状态更新都会自动恢复安静样式，不需要定时器。

**验证**（e2e，`.scratch/theme-probe/verify-0215.mjs`，注册表只留一个端点）：**5 passed, 0 failed**——旧摘要行已移除（`tbaiShownRow` 不存在）；清单只有一行且三个按钮；点删除后状态行显示「⚠ 至少需要保留一个端点，最后一个不能删除」；count 仍为 1；删除确认框未弹出。另外这项验证也覆盖了 0.2.14 的"去掉重复摘要行"修复。安装 win32 `94F368814644` / win64 `7ED2C42E1D1B`，版本 `0.02.0015`。

## 0.2.14 (2026-11-24)

### 修复：清单下面多了一行重复的「当前端点」，且只有编辑按钮

**现象**（截图）：端点清单从上到下列出 7 行，最底下又多出一行「Endpoint 8」，只有「编辑」一个按钮，和清单里选中的那一行名字相同。

**根因**：0.2.9 加 `tbaiEpList` 清单时，**保留了 0.2.6 时代旧的摘要行 `tbaiShownRow`**。它本来的职责是"显示当前正在编辑的端点名 + 一个编辑按钮"，加清单后没有删，于是当前端点被显示两次：清单里一行（带 编辑/重命名/删除 三个按钮 + 高亮边框），旧摘要行又一行（只有一个 编辑 按钮）。所以看起来"两个相同的，底下那个少两个按钮"。

**改了什么**：删掉整条 `tbaiShownRow` 摘要行及其 `ShownNameBox` 字段、`tbaiEditEndpoint` action 表项和 `editendpoint` 死分支；`UpdateShownName` 只保留对话框里 `EditNameBox` 的名字（表单仍要说明在编辑谁）。当前端点由清单里的 `*` 高亮（加粗 + 强调色边框）指示，不再需要第二行。

**验证**：见下方 e2e（行数 = 数据条数、无重复名字行、每行三按钮）。

## 0.2.13 (2026-11-24)

### 保证端点名字不重名：新建已避开，重命名也拒绝重名

- **新建**：`FreshEndpointName()` 在 0.2.9 已经是"从 `Count+1` 起找第一个没被占用的 `Endpoint N`"。实测在有两个「Endpoint 11」的真实数据上连点三次新建，得到 `Endpoint 12/13/14`，无一重名。
- **重命名**（本次补上）：`RenameTo` 原先允许改成别的端点正在用的名字，等于用户自己制造重名——那正是 `ById` 命中错行、删除删错行的温床。现在遍历所有其它端点，名字已存在就拒绝，状态行提示 `the name is already used by another endpoint`。判断用对象身份 `Is` 排除自己，所以"改成自己的原名"仍然允许。
- **现有数据**：注册表里第二个「Endpoint 11」改成「Endpoint 12」，当前 7 个端点名字全部唯一（MyProxy / Endpoint 7..12）。
- **验证**（e2e，`.scratch/theme-probe/verify-0213.mjs`）：**2 passed, 0 failed**——把第一行试改成已存在的「Endpoint 7」被拒绝、注册表名字未变；连点三次新建得到 Endpoint 13/14/15，与既有名字无一冲突。安装 win32 `FD222F10B17A` / win64 `908D9AB39EE4`，版本 `0.02.0013`。

## 0.2.12 (2026-11-24)

### 修复：重复 id 的数据下，改名字串到第一个、有删除按钮却删不掉

**现象**：用户只剩两个端点，其中一个带删除按钮但点了没效果；改这个端点的名字，另一个名字也跟着变。

**根因（注册表实证）**：`EndpointCount=11`，Id1..Id5 全是同一个 GUID `4B46EF45-...`。两条路径都按 id 定位，重复 id 时永远命中第一个：

1. `ShownEndpoint()` 用 `ById(ShownEndpointId)` → 编辑/改名写到第一个同名端点。
2. `DeleteConfirmed()` 用 `RemoveEndpoint(endpoint.Id)` → `RemoveEndpoint` 按 id 删第一个匹配行，用户点第二行的删除却删了第一行，看起来"删不掉"。

**还发现一个隐患**：0.2.8 的去重里 `If repaired Then Save` 写在读取 `mActiveId` **之前**——此时 `mActiveId` 还是空串，Save 会把 `ActiveEndpoint` 冲成空。已把读取移到 Save 之前。

**改了什么（按位置定位，不按 id）**：

- 新增 `ShownIndex`（1-based 位置）作为选择的唯一依据；`ShownEndpoint()` 改用 `EndpointAt(ShownIndex)`，不再 `ById`。
- `RefreshEndpointList` 用索引标记当前行；查找 active 用 `Is`（对象身份）而非 id 比较。
- `mConfig` 新增 `RemoveEndpointAt(index)`，`DeleteConfirmed` 改用它——删除用户点的那一行，不再按 id 删错行。
- 所有会改变选择的地方（点行、行内重命名/删除、新建、删除后）同步维护 `ShownIndex`。

**验证**（e2e，`.scratch/theme-probe/verify-0212.mjs`）：**4 passed, 0 failed**——两个同 id 的端点启动后收敛为 1 行，且 `active` 保留 `DUP-ID-SAME` 不被冲空；4 行唯一 id 数据下，改名只改所点行、删除只删所点行。安装 win32 `CBD0317ABAC5` / win64 `7CDE1405DE06`，版本 `0.02.0012`。

## 0.2.11 (2026-11-24)

### 改进：行高/字号调回，每行三个操作按钮；标题栏只留新建

三点用户反馈：

1. **行太矮、编辑字太小**：0.2.10 的行 `padding 6px 10px`、`fontSize 12px`、按钮 `fontSize 11px`、`padding 2px 8px`、圆角 6px。调回与摘要行一致：`padding 8px 10px`、名字 `14px`、按钮 `12px`、`padding 4px 10px`、圆角 8px。
2. **每行都要有编辑/重命名/删除**：`renderList` 的行从"名字 + 一个编辑"改成"名字（自适应、超长省略）+ 编辑 + 重命名 + 删除"三个按钮，标题栏的「重命名」「删除」删掉，只留「新建端点」。
3. **"改一个端点，第一个名字也变了"**：用唯一 id 复现不出（改第 3 个只改第 3 个）；根因是旧版本重复 id 时 `ById` 返回第一个匹配对象，保存就写到第一个上——0.2.8 的启动去重已消除重复 id。但为彻底消除这条歧义路径，新增的每行重命名/删除**按行索引**用 `EndpointAt(index+1)` 直接定位对象（`renameep` / `deleteep` action），不再经 `ById`。

**验证**（e2e，`.scratch/theme-probe/verify-0211.mjs`，4 个端点）：**7 passed, 0 failed**——4 行高度均 44px、名字 14px、按钮 12px；每行都有「编辑/重命名/删除」；标题栏按钮只剩「新建端点」；点第 3 行重命名只改第 3 个（Name-1/2/4 不变）；点第 2 行删除只删第 2 个（剩 Name-1/Renamed3/Name-4）。安装 win32 `47308B8010E7` / win64 `2A2638D558B1`，版本 `0.02.0011`。

## 0.2.10 (2026-11-24)

### 改进：端点清单的每一行都带「编辑」按钮

0.2.9 的清单每行只有名字，要点整行才打开表单，只有顶部摘要行有一个「编辑」按钮——用户要求每个端点都直接看到编辑入口。

现在 `renderList` 把每行做成 flex：左边是名字（自适应宽度、过长省略号），右边一个「编辑」按钮（`tbaiEpEdit_<i>`，与整行 `tbaiEpHit_<i>` 分开），一样走 `selectendpoint` 安全桥：点某行的编辑按钮即选中该端点并打开表单。行本身仍可点击。

**验证**（e2e，4 个端点）：**7 passed, 0 failed**——4 行都有 `tbaiEpEdit_0..3` 编辑按钮，y = 315/354/393/432 不重叠；点第三行编辑按钮后当前端点从「测试端点1」切到「测试端点3」并打开表单。安装 win32 `ACFFAD163CDC` / win64 `14DBF988DC14`，版本 `0.02.0010`。

## 0.2.9 (2026-11-24)

### 新增：设置页把端点从上下列成清单，点一行就切换

**现象**：修好 0.2.8 的重复 id / 撞名后，用户反馈"端点都叠在一起，不是从上到下排下来"。实测 DOM 布局（`probe-layout.mjs`）证明没有 CSS 重叠——`tbaiSetHeader` 在 y=279、端点行在 y=315，排布正常。

**根因**：0.2.6 把设置页改成"只显示当前端点一行摘要 + 编辑才开表单"时，删掉了原来的端点清单。无论有多少端点，页面上只渲染一个 `tbaiShownRow`，其它端点根本不可见也选不到——这才是"叠在一起/互相覆盖"的真实感受。多端点管理事实上不可用。

**改了什么**：

- 摘要行上方新增 `tbaiEpList` 容器，端点从上到下一行一个。
- 遵守 BETA 1044 约束（插件侧不碰元素事件）：插件把端点写成隐藏域 `#tbaiEpData` 的 `id|name` 多行文本（当前端点前缀 `*`），**页面脚本**用 `createElement` 渲染行、点击行发 `selectendpoint <index>` 走安全桥；setInterval 400 ms + 每次 ring 都重绘，不依赖插件增删元素。
- 当前行用强调色边框 + 加粗标出；点一行设为当前、打开表单，和"选中 + 编辑"等效。
- 保留原摘要行和 新建/重命名/删除/编辑 按钮，行为不变；`RefreshEndpointList` 和 `ShowSettings` 都会刷新清单数据。

**验证**（e2e，`.scratch/theme-probe/verify-ep-list.mjs`，注册表填 4 个端点）：**6 passed, 0 failed**——清单渲染出 4 行，y = 315/349/383/417 逐行递增、不重叠；当前端点行带 `*` 标记；点第二行后当前端点从「测试端点1」切到「测试端点2」并打开编辑表单（`display: block`）。

**实现中踩的坑**：页面脚本 `sig.split('\\n')` 在 VB 源码里写成 `\\n` 时，生成 JS 是字面两字符 `\n` 而**不是**换行符，导致 4 条端点数据被当成 1 行（首轮 e2e 抓出：1 行 / 数据 4 条）。VB 里反斜杠不是转义符，源码应写 `"\n"`（一个反斜杠 + n），生成 JS `'\n'` 才是换行。教训：从 VB 拼 JS 字符串时，转义层数要按"VB 字面 → JS 源码 → JS 运行时"三层验算，不能照搬通用转义直觉。

## 0.2.8 (2026-11-23)

### 修复：新建端点不新增，反而覆盖了第一个、名字全变

**现象**：点「新建端点」保存后，列表里没有多出一个新端点；原来第一个端点被覆盖，而且几个端点的名字都变成了同一个。

**根因（注册表实证）**：`HKCU\Software\VB and VBA Program Settings\Software\twinBASIC\TbAi\Endpoints` 里 `EndpointCount = 11`，却有 12 组记录，其中 `Id1..Id5` **全是同一个 GUID** `4B46EF45-...`、`Name1..Name5` 全是 `MyProxy`。这是 twinBASIC 的 `As New` 陷阱第二次咬人：

- [mConfig.twin](/TbAiAddin/Sources/mConfig.twin) 的 `AddEndpoint` 写成 `Dim endpoint As New AiEndpoint`。0.2.6 已实测 twinBASIC 会把 `As New` 提升到过程开头、**每次调用只建一个实例**——因此每次 `AddEndpoint` 拿到的都是同一个对象，新名字写进去就把之前加入集合的元素全改了。注册表里前 5 行重复同一个 id，就是「同一个对象被存了 5 次」的指纹。
- 讽刺的是同文件 `Load` / `Save` 在 0.2.6 已经改成正确的 `Dim endpoint As AiEndpoint` + `Set ... = New`，只有 `AddEndpoint` 这一处漏网。
- `Save` 还有一个放大器：只按顺序写 `Name1..NameN`，不删尾部旧键，所以 `Id12` 这种超出 count 的孤儿记录会永久残留。

**改了什么**（方案 A，用户确认）：

1. `AddEndpoint` 改成显式声明 + `Set endpoint = New AiEndpoint`，与 `Load`/`Save` 一致——从根上保证每次新建是独立对象。
2. `Load` 用 `Collection` 的 key 做 id 去重，重复 id 的行跳过。这样**已污染的用户数据下次启动自动收敛**，不必手清注册表；后续 `Save` 会把收敛后的集合写成干净的行。
3. `Save` 写完 N 行后，把 `Id(N+1)..Id100` 的 12 个字段用 `DeleteSetting` 清掉（包 `On Error Resume Next`，因为删不存在的键会抛 5），杜绝孤儿行。

**首轮 e2e 又抓出两处**：第一版只做到「新建的 id 唯一」（9 行 9 id、孤儿 Id12 被清），但——

- `Load` 的去重只在内存里，没立即写回注册表，`[after load]` 仍是脏数据，要等用户下一次编辑才收敛。已改成 `If repaired Then Save`，启动即写回。
- 新端点叫 `Endpoint 8`/`Endpoint 9`，和已有端点**撞名**——名字原来用 `Count+1` 生成，去重或删除后序号和现存的重了。已新增 `FreshEndpointName()`：从 `Count+1` 起向后找第一个没被占用的 `Endpoint N`，杜绝撞名。这才是「端点名字都变了」的另一半来源。

**验证**（e2e，`.scratch/theme-probe/verify-endpoints.mjs`，先把注册表恢复到原始脏数据 count=11、Id1..Id5 重复）：**6 passed, 0 failed**——

- 启动即收敛：`[after load]` 的 11 行（5 个重复 MyProxy + 孤儿 Id12）自动变成 7 行、7 个不同 id；count 与行数一致；无超尾孤儿行。
- 连续点两次新建：`Endpoint 12` / `Endpoint 13`，各自独立 GUID，不与既有名字撞名，count 从 7 递增到 9。
- 面板显示的名字跟到最新新建的 `Endpoint 13`。

安装：win32 `7EA4A9250E1E`、win64 `C9C93BACD458`，版本资源 `0.02.0008`。

## 0.2.7 (2026-11-23)

### 修复：设置页和对话框的字读不出来（浅灰字压白底）

面板里的字是 IDE 给的浅灰 `rgb(214,214,214)`，可设置页把**背景**写成了 `var(--background-color, #fff)`——这个名字 IDE 根本没有。`var()` 取不到值就退回字面量 `#fff`，于是浅灰字落在白底上，对比度只剩 1.4:1。同一个名字错误还牵着另外三个变量，全都退回浅色主题的字面量：

| 代码里写的 | IDE 里根本不存在的名字 | 退回的值 |
| --- | --- | --- |
| `var(--background-color, #fff)` | `--background-color` | 白 |
| `var(--border-color, #d0d0d0)` | `--border-color` | 浅灰 |
| `var(--foreground-color, #666)` | `--foreground-color` | 灰 |
| `var(--font-family, sans-serif)` | `--font-family` | `sans-serif` |

twinBASIC 发布 `--themeAddin*Color` 这一组（探针实测 `documentElement` 的内联样式 + 阴影根继承，八个全在；本插件实际用到其中 5 个——`Back` / `AccentBack` / `AccentFore` 三个未被引用，面板底色是透出 IDE 底层而不是显式写 `#2b2b2b`）：

```
--themeAddinBackColor          #2b2b2b   面板底
--themeAddinPanelBackColor     #494343   浮起的面（对话框、菜单）
--themeAddinControlBackColor   #575050   输入框
--themeAddinBorderColor        #666060   边框
--themeAddinForeColor          #eeeeee   正文
--themeAddinSecondaryForeColor #BCB5B5   次要文字
--themeAddinAccentBackColor    #AC947A   强调底
--themeAddinAccentForeColor    #1F1B18   强调字
```

现在全部换成真名：

- **对话框 / 菜单 / 遮罩层**用 `--themeAddinPanelBackColor`，正文显式写成 `--themeAddinForeColor`，不再靠 `inherit` 捡到一个和背景同色的浅灰。
- **输入框和下拉框**补上 `--themeAddinControlBackColor` 底色、`--themeAddinForeColor` 字色、`--themeAddinBorderColor` 边框——之前一个都没写，是浏览器默认的白色方框，在深色面板上格外扎眼。
- **「当前端点」摘要行**从 `rgba(37,99,235,.06)` 换成 `--themeAddinControlBackColor`：6% 的蓝色压在深色面板上什么都看不见。
- **字体**从 `var(--font-family, sans-serif)` 改成 `inherit`，拿到 IDE 自己的 `'Segoe WPC','Segoe UI',sans-serif`。

删掉的四个名字一个都不存在，所以这不是样式偏好的问题，是**四个死变量**：只要 IDE 用深色主题，设置页就必然白底浅灰字。浅色主题下反而正常，这也是它一直没被发现的原因。

**审查时抓到一个反例**：全局替换 `--font-family` 时，第 244 行面板根元素的 `fontFamily` 被错写成了 `var(--themeAddinForeColor, #eeeeee)`——一个**颜色**值塞进了字体属性。浏览器不认这个 `font-family`，直接退回默认字体，界面字体于是和 IDE 不一致。本条目上面写的「改成 inherit」第一次其实没落实，审查时逐行核对才抓出来并改成 `fontFamily = "inherit"`。教训：批量替换变量名时，`var(...)` 替换目标必须按**属性语义**分别给（字体该给 `inherit`，颜色才给 `--themeAddinForeColor`），不能一刀切。

**验证**（e2e，真鼠标点开设置 → 编辑端点）：对话框底色 `rgb(73,67,67)`、正文 `rgb(238,238,238)`，按 WCAG 相对亮度公式实算对比度 **8.35:1**（正文，> 4.5:1 达标）；输入框底色 `rgb(87,80,80)`、字 `rgb(238,238,238)`，对比度 **6.78:1**；「编辑」按钮的字从看不见变成可见。`.scratch/theme-probe/verify-027.mjs` 实测 `getComputedStyle`，19 项断言全通过。

**审查时抓到的第二个同类错误**：第 432 行设置视图漏写成 `.Properties.overflow = "auto"`（少了 `.style.`）。`overflow` 是 CSS 属性而非 DOM 属性，这个赋值静默无效，设置视图内容超高时既不滚动也够不到底部的「保存」按钮。对照能跑的 v0.1.3，全部 3 处 overflow 都写的 `.style.overflow`——当前文件 7 处 overflow 里也只有这一处漏了 `.style.`。已改成 `.Properties.style.overflow = "auto"`。这和 244 行的字体错误是同一个批量替换事故的两个漏网之鱼：**误替换不只改错了变量值，还可能改坏了属性访问路径**，审查时要逐个属性看，不能只看变量名。

**两处后补修复的实测**：`.scratch/theme-probe/verify-font-scroll.mjs` 在真 IDE 里读 `getComputedStyle`——面板根的 `fontFamily` 是 `"Segoe UI", "Segoe UI", sans-serif`，与 `document.body` 一致（继承生效）；设置视图 `overflowY = auto`、内联 `style.overflow = auto`（滚动生效）。两项 PASS。最终安装：win32 `0970F211F047`、win64 `45EFACF9E8D0`，版本资源均 `0.02.0007`。

### 修复：编出来的 DLL 版本号一直停在 0.1.1

**现象**：CHANGELOG 已经写到 0.2.7，可装进 `%APPDATA%\twinBASIC\addins` 的 `TbAi.dll` 资源里写的是 `0.01.0001`，对不上任何一个版本条目。

**根因**：`sync-build.ps1` 往导出目录回灌时只拷了 `Sources\*.twin`，没拷 `Settings`。而 `Settings` 里的 `project.versionMajor/Minor/Revision` 才是项目版本的唯一来源——它没进项目，`.twinproj` 就永远停在上一次导入时的 0.1.1。脚本第 4 步确实读了 `TbAiAddin\Settings` 并打印版本、还拿它去核对 CHANGELOG，所以**日志里显示的版本是对的**，只是那个值从没被写进项目；核对通过、编出来的却是旧版本。

**改了什么**：`sync-build.ps1` 第 2 步后面加一行，把 `TbAiAddin\Settings` 一并拷进导出目录再 import。`TbAiAddin\Settings` 与项目内 `Settings` 逐字节比对过，除了版本号没有别的差异，所以这一步只带版本、不动其他设置。

**验证**：重跑 `sync-build.ps1`，两个架构的 `FileVersion` / `ProductVersion` 都是 `0.02.0007`；win32 `7FE4AF06D160`、win64 `35FA15D8B9C8`。

## 0.2.6 (2026-11-23)

### 修复：对话框里的「测试连通性」一直说失败

`mJson.twin` 的 `ParseObject` 把 `Dim pair As New JsonPair` 写在循环里。twinBASIC 会把 `As New` 的变量提升到过程开头、每次**调用**只建一个实例（VB6 的老语义），于是整个对象里所有 pair 都是同一个对象，只留下最后读到的 key 和 value——`{"error":{"message":"BOOM"}}` 读出来只剩 `message`（探针实测：三个 `Dim ... As New` 加进集合，全是同一个 `item3`）。

连通性测试和聊天答案都靠 `ParseAnswer` 取值，于是：

- 400 时取不到 `error.message`，细节丢掉；
- 200 时取不到 `choices`，答案永远是空串。

现在先把 `Dim pair As JsonPair` 声明在循环外，循环里 `Set pair = New JsonPair`。`mConfig.twin` 的端点加载循环有同一个写法（`Dim endpoint As New AiEndpoint`），一并改成显式 `Set ... = New`，否则多个端点会是同一个对象。

**验证**（e2e，真鼠标点，mock 先 400 后 200）：400 那次状态行是 `failed: the server refused the request: BOOM`，200 那次是 `connected`；聊天视图发一句真问题，答案 `DONE` 显示出来，状态 `answered (with reasoning) -- written into HelloWorld.twin`。

### 设置页的表单收进对话框，「编辑」才打开

设置页原来一打开就是一张**常驻**的表单：接口协议、地址、密钥、模型、重试、超时、温度、上下文长度，加上保存和测试连通性。右侧那个「编辑」按钮当时什么也不做——表单已经在眼前了，它没有可打开的东西，点下去自然看不出反应。

现在页面只留一行摘要，表单收进一个居中的对话框：

```
AI 模型                    [新建端点] [重命名] [删除]
当前端点：  MyProxy                              [编辑]
```

- **编辑** 是打开表单的唯一入口。
- **关闭**、**保存**、**点对话框外的遮罩**，三条路都关掉它。保存会顺手把值写进端点并落盘，摘要行就是「保存成功了」的回执。
- **新建端点**后直接打开表单——新端点什么都没填，点新建就是为了填。
- **删除端点**后表单关掉——它显示的那个端点已经不存在了。

### 为什么是对话框，不是就地展开

表单有八段内容和一条按钮行，就地展开会把页面撑得很长，而且「点编辑」和「页面一开始就是这样」区分不开。对话框只在这些字段真的被要的时候出现，关掉后页面回到一行的摘要。

### 字段的 id 一个没改

`tbaiProtocol` / `tbaiAddress` / `tbaiKey` / `tbaiModel` / `tbaiThinking` / `tbaiRetries` / `tbaiTimeout` / `tbaiTemperature` / `tbaiContext` 全部原样保留，只是多套了一层 `div`。所以 `LoadSettingsIntoView`、`SaveSettings` 和桥接脚本的动作表**一行都不用动**——它们按 id 取值，不关心这个控件在页面的哪一层。

打开前先 `LoadSettingsIntoView`，再 `display = "block"`：否则会先闪一帧**上一个**端点的值。切回设置页时 `ShowSettings` 里也调一次 `HideEditForm`，对话框不会跟着页面回来。

**验证**（e2e，真鼠标点）：`编辑` 前 `dialog`/`backdrop` 都是 `none`，点后都是 `block`；`关闭` 后回 `none`；再开、点 `保存` 后回 `none`；再开、点遮罩（视口 30,30）后回 `none`。全程 `tbaiAddress` 都是 `http://127.0.0.1:3425/v1`，`tbaiEditEndpoint` 始终在摘要行内（`editInsideRow: true`）。

---

## 0.2.5 (2026-11-23)

### 设置页有了端点管理：新建 / 重命名 / 删除

设置页原来只能改**当前**端点的字段，多端点用户没有办法增删改名。现在标题行右侧有四个控件，第一行是按钮，第二行是当前端点的名字：

```
AI 模型                        [新建端点] [重命名] [删除]
当前端点：  Endpoint 7
```

- **新建端点**：按 `Endpoint N` 命名，新端点直接成为当前端点并显示，状态行写 `added Endpoint 7 (endpoint 7)`。
- **重命名**：点开输入框，回车或点「确定」应用；名字去空格后为空则不改名，只提示。
- **删除**：**先确认**。删除是不可逆的，页面弹出「确定删除 Endpoint 7 吗？」，「确定」才删，「取消」什么都不做。只剩一个端点时直接拒绝删除——add-in 总得有个端点能用。

### 为什么删除要二次确认

端点带着协议、地址和 API 密钥，删掉就得重填。一次误点不该造成这种损失，所以删除按钮只负责**提问**，真正的删除走确认框。

### 重命名的值从输入框读，不是从控件 id

桥接脚本对所有动作的约定是「值 = 被点控件的 id」，重命名是唯一的例外：用户打进来的字才是值。所以 `renameto` 在脚本里特判，从 `#tbaiRenameInput` 读。顺带把值里的 `|` 换成空格——add-in 用 `|` 分隔协议字段，名字里带一个就会把后半截切掉。

**验证**（e2e，真鼠标点 + 真键盘输入）：新建后 `shownName` 变成 `Endpoint 8`、状态 `added Endpoint 8 (endpoint 8)`；重命名输入 `MyProxy` 后 `shownName` 为 `MyProxy`、状态 `renamed to MyProxy`；点删除弹出确认框、点「取消」后状态为 `delete cancelled` 且端点还在；点「确定」后状态 `deleted MyProxy (6 left)`。

---

## 0.2.4 (2026-11-23)

### 思考等级从 4 项扩到 7 项

按参考图改成七级，默认仍是**高**：

| 显示 | 值 | OpenAI effort | Anthropic budget | Gemini budget |
|---|---|---|---|---|
| 关闭 | `off` | 不发 | 不发 | 不发 |
| 低 | `low` | `low` | 2048 | 2048 |
| 中 | `medium` | `medium` | 4096 | 4096 |
| **高**（默认） | `high` | `high` | 8192 | 8192 |
| 超高 | `xhigh` | `high` | 16384 | 16384 |
| 最大 | `max` | `high` | 24576 | 24576 |
| 极限 | `ultra` | `high` | 32000 | 32000 |

### 为什么这样映射

四家 API 的词汇表不一样，所以七级要**分别映射**：

- **OpenAI 系（Chat / Responses）**只有 `reasoning.effort`，取值是 `low` / `medium` / `high`（部分新模型另有 `minimal`）。所以 `xhigh`/`max`/`ultra` **统一落到 `high`**——发一个它不认的值会被拒，而不是被忽略，宁可饱和也不报错。
- **Anthropic（Claude）**用 `thinking.budget_tokens`，是**数字**不是档位，所以七级直接映射成递增的 token 预算。
- **Gemini** 用 `generationConfig.thinkingConfig.thinkingBudget`，同为数字，映射同上。

### 统一的 `ThinkingBudget` 函数

原来 Anthropic 分支里写死了三个 `If/ElseIf`（high=8192 等），Gemini 分支则完全没有思考参数。现在抽成一个 `ThinkingBudget(level)` 供两者共用，`ReasoningEffort(level)` 只管 effort 那一路。

**验证**：下拉七项齐全（`off/low/medium/high/xhigh/max/ultra` → 关闭/低/中/高/超高/最大/极限），当前值是 `high`。

### 如实说明

本次**没能联网核对官方文档**（`web_search` 返回 API key 无效，直接 fetch Anthropic/Gemini 文档页也被重定向或网络失败拦住）。上表的档位名与预算数值是基于已知 API 规范写的，其中：

- `low`/`medium`/`high` 是 OpenAI 明确的取值，可靠。
- `minimal` 是较新模型才有的值，**没有加进来**，避免在旧模型上报错。
- 各家的 token 预算是经验值，不同模型有自己的上下限（例如某些模型要求 budget 小于 `max_tokens`），实际使用时可能需要在设置里手工微调。

---

## 0.2.3 (2026-11-23)

### 设置页的输入框全是细线 — 把 type 当成了标签名

**现象**：设置页里「接口地址」「API 密钥」「模型」「重试次数」「超时」「温度」「上下文长度」全是**一条细线**，没有输入框；只有两个下拉（接口协议、思考等级）正常。

**根因**：`AddField` 把 `controlType` 直接当标签名传给元素工厂：

```vb
Dim control As HtmlElement = parent.ChildDomElements.Add(id, controlType)
```

而调用方传的是 `"text"` / `"password"` / `"number"`——这些是 **`<input>` 的 type 值，不是标签名**。浏览器对未知标签（`<text>`、`<password>`、`<number>`）不报错，只是当成自定义行内元素渲染，于是塌成一条细线。`"select"` 恰好是真实标签，所以下拉正常——这个对比就是定位的关键。

**修法**：标签统一用 `input`，类型走 `type` 属性：

```vb
Dim tagName As String
tagName = controlType
If controlType <> "select" Then tagName = "input"
Dim control As HtmlElement = parent.ChildDomElements.Add(id, tagName)
...
If controlType <> "select" Then
    .Properties.type = controlType
    .Properties.value = initialValue
End If
```

一处修好，九个字段全恢复（它们都走 `AddField`）。

**验证**：九个控件全部是正常可见的框，高度 27px、宽度 460px；`input` 的 `type` 分别是 `text`/`password`/`number`，两个 `select` 是 `select-one`。`fields without a visible box: none`。

---

## 0.2.2 (2026-11-23)

### 接口协议从 2 项扩到 4 项

按参考图，协议下拉改成四项：

| 显示 | 值 | 请求路径 | 请求体要点 |
|---|---|---|---|
| **OpenAI Chat** | `openai` | `{base}/chat/completions` | `messages` 数组，`Authorization: Bearer` |
| **OpenAI Responses** | `openai-responses` | `{base}/responses` | `instructions`（系统提示）+ `input`（对话），`reasoning.effort` |
| **Gemini** | `gemini` | `{base}/v1beta/models/{model}:generateContent?key={key}` | `contents[].parts[].text`、`systemInstruction`、`generationConfig` |
| **Claude** | `anthropic` | `{base}/v1/messages` | `system` + `messages`，`anthropic-version` + `x-api-key` headers |

### 各协议的具体差异

- **Responses**：系统提示走 `instructions` 而不是 `messages` 里的一条；思考等级映射到 `reasoning.effort`（high/medium/low，off 时不发）；响应从 `output_text` 或 `output[].content[0].text` 取，思考摘要从 `output[].summary[0].text` 取。
- **Gemini**：**API key 放在 URL 查询串里**（不是在 header），模型名在路径里；系统提示走 `systemInstruction`；对话是 `contents[].parts[].text`，角色用 `user`/`model`（不是 `assistant`）；响应从 `candidates[0].content.parts[*].text` 取。
- **Claude**：沿用原来的 Anthropic 实现，只是显示名改成「Claude」。

### 兼容与默认值

- 读取设置时用 `NormalizedProtocol` 归一化：旧版本存的 `openai`/`anthropic` 原样可用，`claude`/`anthropic-messages` 也认作 Claude，未知值落到 OpenAI Chat。
- 新增 `ProtocolCaption` / `DefaultBaseUrl`：切换协议时，**如果地址还是某个协议的默认值**（或为空），自动换成新协议的默认地址；用户自己填过的地址不动。
- 编辑界面额外存了 `AiResult.Protocol`，让 `ParseAnswer` 知道按哪种格式解析（Responses/Gemini 的结构和 Chat 差别很大，只靠响应形状猜不可靠）。

### 踩到的坑

`ParseAnswer` 里两个 `For` 循环各声明了一个 `Dim part As String`，在同一个 `Select`/`If` 作用域里**重复定义**（TB5134 duplicate definition）。改成 `outPart` / `contentPart` 后通过。

（另一个反复出现的坑：改完 `Sources\*.twin` 直接 `tbbuild` 编的是**旧工程**——必须走 `sync-build.ps1` 才会 `impexp import`。这次又踩了一次，报错行号都没变。）

**验证**：设置页下拉四项齐全且值与文案都对（`openai`/`openai-responses`/`gemini`/`anthropic` → OpenAI Chat / OpenAI Responses / Gemini / Claude）。

---

## 0.2.1 (2026-11-23)

### 右键只弹出滚动条、菜单看不见 — 定位与挂载点都是错的

**现象**：在输入框上点右键，面板右侧和底部各出现一条滚动条，菜单本身没出现。

**两个根因**：

1. **坐标算错**：定位代码用了 `root.getBoundingClientRect()`，但 `root` 是 **ShadowRoot**，它没有这个方法（`getBoundingClientRect` 属于 Element）。表达式退化成 `{left: 0, top: 0}`，于是 `left/top` 被直接设成 `clientX/clientY` 的视口坐标（实测 961 / 797），远超出面板范围。
2. **挂载点错**：菜单 `appendChild` 到 `root`（ShadowRoot）里，`position: absolute` 在 shadow root 内没有定位祖先，巨大的偏移量直接把**滚动区域**撑大了——这就是两条滚动条的来源。

**修法**：

- 定位改成 **`position: fixed`**，直接吃 `clientX/clientY`（视口坐标），不再做任何矩形换算。
- 菜单**挂到 `document.body`**（脱离 shadow root 的布局流），并加视口边界钳制：右/下越界时翻回可见区域。
- 因为菜单在 shadow root 外，它自己的点击监听改挂 `document`（任意处点击关闭）；右键事件加 `stopPropagation` 避免同时触发 IDE 的原生菜单。
- `z-index` 提到 `2147483000`，避免被面板内容盖住。

**验证**（同一面板 520×680）：`hasVScroll` / `hasHScroll` 都从 `true` 变为 **`false`**，`menuParent` 是 **`BODY`**，菜单 `display: block` 且六项（撤销/重做/剪切/复制/粘贴/全选）齐全，位置 `fixed` 于 961,797。

---

## 0.2.0 (2026-11-23)

### 1. 输入框右键菜单

原来右键没有任何菜单。现在在问题输入框上右键弹出菜单，按参考图分三组：

- **撤销** / **重做**
- **剪切** / **复制** / **粘贴**
- **全选**

菜单由**页面脚本**实现并直接操作文本框（`document.execCommand`），不经过宿主的 job 通道——所以既没有延迟，也不会触发元素事件那个崩溃路径。菜单项有悬停高亮，点击空白处自动关闭。

### 2. 截图可以粘贴了

原来粘贴截图没有任何反应。现在两条路都能收图片：

- **右键菜单里的「粘贴」**：用 `navigator.clipboard.read()` 读剪贴板，发现 `image/*` 就转成 data URL 交给插件。
- **Ctrl+V 直接粘贴**：监听 `paste` 事件，从 `clipboardData.items` 里取图片，`preventDefault` 后同样处理。

插件收到 `pasteimage|<dataURL>` 后，用 `AddImageThumbFromUrl` 在输入框左上角生成一张 56×56 的缩略图，命名为 `pasted-image-N.png`（贴进来的图没有文件名），带 `x` 删除按钮。纯文本粘贴仍然走浏览器默认行为。

### 3. 实现要点

- 菜单和粘贴全部在**页面侧**完成，只有图片这一步经桥接交给插件——因为只有插件能把 data URL 变成元素属性。
- `AddImageThumbFromUrl` 和文件附件用的 `AddImageThumb` 分开：前者直接拿 data URL，后者自己读文件再编码。

**验证**：右键输入框后 `#tbaiCtxMenu` 出现且 `display: block`，六个菜单项文字与参考图一致；喂入 data URL 后生成 `tbaiAtt_pasted_image_1_png` 缩略图，`naturalWidth/Height` 正常，状态栏显示 `pasted image attached`。

---

## 0.1.9 (2026-11-23)

### 1. 附件改成弹文件选择框

原来点回形针是「附加当前编辑器文件」，没有选择过程。现在点了弹出 **Windows 标准打开文件对话框**（标题 `Attach a file`）。

新增模块 `mFilePicker.twin`：直接调 `comdlg32!GetOpenFileNameW`，因为 IDE 自己的对话框在 add-in 里拿不到。`OPENFILENAMEW` 结构按 `commdlg.h` 完整声明（含 64 位对齐），Flag 用 `OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR`。过滤器分三组：全部文件 / 图片 / 源码。

**验证**：可见模式下点击回形针，窗口列表新增标题为 `Attach a file` 的窗口。

### 2. 附件显示在输入框左上角

原来附件行挂在 `Composer` 外面（`StatusBox` 之后），在输入框上方但与框分离。现在把 `tbaiAttachRow` **移进 `Composer` 内部、输入框之前**，用 flex 列布局排在输入框上面，就是参考图里左上角的位置。

**验证**：`rowParent: "tbaiComposer"`、`rowBeforeQuestion: true`。

### 3. 图片显示缩略图

附件按扩展名分流：`.png/.jpg/.jpeg/.gif/.bmp/.webp` 走缩略图，其余走文件名 chip。

图片的处理：`DataUrlOf` 把文件读成字节 → `Base64Of` 编码（自己实现的 Base64，3 字节转 4 字符）→ 拼成 `data:image/png;base64,...` → 写进 `<img>` 的 `src`。这样页面不需要被允许读磁盘。

缩略图是 **56×56、圆角、`object-fit: cover`**，右上角有半透明遮罩的 `x` 删除按钮。

**验证**：喂入一张 120×120 测试 PNG，`img` 的 `naturalWidth/naturalHeight` 都是 120——浏览器真的解码了这张图，不是空白。

### 4. 顺带加了 `attachpath` 动作

`RunBridgeAction` 新增 `attachpath|<路径>`，可以直接按路径添加附件（不走对话框）。当前用于自动化测试，将来接拖放也用它。

---

## 0.1.8 (2026-11-23)

### 1. 附件 chip 出现在输入框下方 — 位置修好

**现象**：点附件后，chip 跑到输入框**下面**，而且状态栏还有一行重复的 `attached xxx`。

**根因**：`AttachRowBox` 是在**点击时**才 `Root.ChildDomElements.Add(...)` 创建的。`Root` 是 IDE 控制的 block 元素，往它里面追加的新元素只能落在**最后**——所以 chip 跑到了输入框之后。这和 0.1.7 里 `display:block` 是同一个根因的另一面。

**修法**：附件行改成在 `BuildPane` 里**预先创建**（`StatusBox` 之后、`Composer` 之前，默认 `display:none`），点击时只往这一行里填 chip 并切换显示。删除掉状态栏那行重复提示。

### 2. 点 x 删不掉 / 重复附加报错 `Object required`

两个 bug 同一个原因：用 `For Each known In mChips` 遍历 `Collection`，元素类型声明成 `Object` 后取值失败。

**修法**：改用**索引遍历** `For i = 1 To mChips.Count` + `CStr(mChips(i))`。`RemoveAttachmentChip` 里同样改掉，并且先判空 `mChips` 再用。

（`Collection` 在 twinBASIC 里用 `For Each` 取出的元素类型不确定，索引访问才可靠。）

**验证**：附件行在 y=729、输入框在 y=766，位置正确；重复附加提示 `HelloWorld.twin is already attached`；点 x 后 chip 消失且行自动隐藏；**NATIVE EXCEPTION = 0**。

---

## 0.1.7 (2026-11-23)

### 1. 输入框下移到底部 — 根因是 IDE 覆盖了 root 的 display

**现象**：输入条悬在面板中上部，下面一大片空白。

**根因**（实测 `getComputedStyle`）：IDE 显示工具窗口时会把 `RootDomElement` 的 `display` 强制改成 `block`，**加在 root 上的 `display: flex` 全部失效**，`flex: 1` 也就没有意义——所以 ChatView 只有 387px 高（面板 680），剩余空间全堆在底部。

**修法**：不把 flex 加在 root 上，而是加在**内层包裹元素**上——IDE 只碰 root，不碰它里面的元素。

```
Root (display:block, height:100%)     ← IDE 会覆盖 display
  └─ Shell (display:flex, column, height:100%)   ← flex 在这里才有效
       ├─ TopBar
       ├─ ChatView (flex:1)
       │    ├─ AnswerBox (flex:1)   ← 占满剩余
       │    └─ Composer            ← 自然贴底
       └─ SettingsView
```

**效果**（面板 680 高）：ChatView 387→**603**，AnswerBox 251→**467**，输入条 y 550→**766**，下方空白 225px→**9px**。

### 2. 附件按钮没有反馈 — 改成附件 chip

原来只是把 `@文件名` 塞进输入框，看不出"已附加"。改成在输入框上方生成**附件 chip**：带文件名标签和 `x` 删除按钮，重复附加会提示"已附加"。

（用户截图里的 `attached MainForm.tbform` 说明旧逻辑其实生效了，只是没有可见的附件区。）

### 3. 模式图标点击没有弹窗 — 加模式菜单

原来点一下直接在「自动/审查」之间切换，没有任何选择界面。改成点击弹出菜单：

- **自动** — 写入代码前无需逐次确认
- **审查** — 先审查，确认后再写入

当前生效项高亮（淡蓝底），选中后关闭菜单。

**踩坑**：`Root.ChildDomElements.Item(id)` 对不存在的 id 不是返回 `Nothing`，而是抛错或未定义行为。改成**把菜单和菜单项的引用存进字段**（`ModeMenu` / `ModeItemAuto` / `ModeItemReview`），不再按 id 回查。

### 4. 环境变化

twinBASIC IDE 从 **BETA 1044 升级到 BETA 1045**，`sync-build.ps1` 的 IDE 路径已同步更新。

**验证**：模式菜单点击后 `display: block` 且含两个选项；附件点击后生成 3 个 chip 子元素；布局数值如上；**NATIVE EXCEPTION = 0**。

---

## 0.1.6 (2026-11-23)

### 1. 顶栏加「新建对话」「历史对话」图标

设置齿轮左边加了两个图标：`tbaiNewChat`（笔形）和 `tbaiHistory`（时钟箭头），顺序为 **新建 → 历史 → 设置**。

- **新建对话**：清空答案区并重建欢迎块（`RebuildWelcome` → `BuildWelcomeInto`），状态显示 `new chat`。
- **历史对话**：把已问过的问题列在答案区（`ShowHistory`，最新在前，最多 30 条），每条显示为 `问题 -- 回答摘要`。

**踩坑**：欢迎块原来是 `BuildPane` 里的内联代码，`AnswerBox.innerText = ""` 会连它一起清掉。提取成 `BuildWelcomeInto` 后新建对话才能重建。

### 2. 输入条下方加附件 / 模型 / 模式

输入区改成两行（对齐参考图）：上行是输入框，下行左侧 `tbaiAttach`（回形针）、`tbaiModelChip`（模型名），右侧 `tbaiModeChip`（模式）和发送按钮。

- **附件**：把当前编辑器的文件名以 `@文件名` 形式追加进输入框（`AttachCurrentFile`），已在框里则提示"已附加"。
- **模型**：芯片显示当前端点的模型名（`UpdateModelChip`）；点击进入设置页，那里才是改模型的地方。
- **模式**：在 `自动` / `审查` 间切换（`ToggleMode` / `UpdateModeChip`）。审查模式下，问题末尾会附加"只审查、先别改代码"的指令。

### 3. 写回代码能力（自动写入）

- **自动模式（默认）**：AI 回答一到就写进编辑器光标处（有选区则替换选区），状态栏显示 `written into <文件名>`。
- **审查模式**：回答只留在面板里，不写回；切回自动后下一条才写。
- 写回走 `WriteAnswerIntoEditor`，用 `codeEditor.SelectedText = LastAnswer`；失败（无编辑器/非代码编辑器）会在状态栏说明原因。

### 4. 两个必须记下来的坑

- **`Dim` 会遮蔽类字段**：`Dim ModelChip As HtmlElement` 写进 `BuildPane` 后，`UpdateModelChip` 访问的字段永远是 `Nothing`，芯片文字不更新。删掉 `Dim` 才修好。
- **快捷键键名必须是真实按键**：桥的敲门铃原为 `{CTRL}{ALT}{SHIFT}TBAI`，`TBAI` 不是合法键名，`KeyboardShortcuts.Add` 直接失败，导致整个 `InstallBridge` 抛错、桥完全没装上。改为 `{CTRL}{ALT}{SHIFT}T` 后正常。

**诊断经验**：`BuildPane` 的 `Failed:` 分支原本静默吞错，导致"面板能显示但所有按钮都没反应"。加了 `buildpane failed: <错误号> <描述>` 打印后，一眼看到 `91 Object variable or With block variable not set`，才定位到 `Set SettingsView` 那行被误合并进注释。

**验证**：CDP 实测顶栏 3 图标 + 工具栏 4 控件全部存在；模式切换（`自动`↔`审查`，文案同步）、附件（`attached HelloWorld.twin`）、历史（列表显示）、新建对话（欢迎块恢复）全部正常，**NATIVE EXCEPTION = 0**。

---

## 0.1.5 (2026-11-23)

### 1. 去掉聊天页的两行旧控件

按反馈，移除两处与新界面重复/多余的控件：

- **Endpoint 行**（`Endpoint:` 标签 + `New` / `Delete` 按钮）——端点管理已经在设置页头部（新建端点 / 重命名 / 删除），聊天页不必再放一份。
- **Context 行**（`Context:` + Selection / Current file / Project 下拉）——单行下拉在聊天界面里显得拥挤，且与"取消多余控件"的方向一致。

### 2. 去掉底部的三个英文按钮

移除 `Insert at caret` / `Replace selection` / `Copy` 这一行。它们原本是把回答写进代码的入口，现在聊天区只保留输入条与发送按钮。

**连带调整**（否则会留下死代码或空引用）：

- `SendClicked` 原本从 `ScopeBox` 读上下文范围；下拉删除后，改为固定使用 `SCOPE_SELECTION`（有选中取选中、无选中取整个文件，规则由 `mContext.Build` 决定）。
- `RefreshEndpointList` 原本负责重建端点下拉；下拉删除后，改为只维护 `ShownEndpointId` 的有效性——端点被删/改名后不会指向一个已不存在的 id。
- 删除随之无用的 `EndpointChanged`、`BridgeEndpointChanged`（原下拉的 change 处理）与桥脚本里的 `change` 监听。
- 删除字段 `EndpointSelect` / `ScopeBox` / `EndpointRow` / `mListedEndpointIds` 及其在 `Pane_OnClose` 里的清理语句。
- 三个处理方法 `InsertClicked` / `ReplaceClicked` / `CopyClicked` **保留**（只是不再有按钮调用它们），以便后续需要时挂到别处。

**验证**：CDP 实测 8 个被删控件全部不存在（`endpointRow/endpointLabel/scopeRow/scopeSelect/actions/insert/replace/copy` 均 `false`），
保留项全部正常（顶栏、齿轮、欢迎语、4 个建议、输入条、发送）；齿轮→设置、返回→聊天、建议→填词全部可用，**0 崩溃**。

---

## 0.1.4 (2026-11-23)

### 1. 界面改成 AutoLinker 风格 — 顶栏 + 齿轮开设置

**诉求**：聊天界面参照 AutoLinker（顶栏标题 + 齿轮图标），点齿轮弹出独立设置界面。

**改造**：

- 去掉原来的 Chat / Settings 两个标签按钮，改为顶栏：左侧标题 `AI ASSISTANT`，右侧齿轮图标（内联 SVG）。
- 设置页不再是"另一个标签"，而是齿轮打开的独立视图；设置页头部加了返回箭头 `tbaiBack` 回到聊天。
- 设置页改成 AutoLinker 那样的分节卡片（`新建端点 / 重命名 / 删除` 在头部，下面是「连接」「模型」「请求」三张卡片），底部`保存` + `测试连通性`。

**验证**：齿轮 → 设置（`settings: block`）、返回 → 聊天（`chat: flex`）均正常，**0 崩溃**。

### 2. 聊天页改成欢迎态 + 底部输入条

- 空状态居中显示渐变标题「需要做点什么？」，下面 4 个建议按钮。
- 输入区改成圆角输入条 + 圆形发送按钮（内联 SVG），提示语`输入消息，Enter 发送，Shift+Enter 换行`。
- **建议按钮是填入而非直接发送**：点一下把预置问题写进输入框，可先编辑。中文提示文案在插件侧 `SuggestionText` 里按 id 映射（页面脚本只传 id），避免把长文本塞进 DOM 属性。

**验证**：点「解释我选中的代码」→ 输入框变成 `Explain the selected code.`；点「帮我修复当前文件的问题」→ `Find and fix bugs in the current file.`。

### 3. 顺手修掉一个可用性缺陷

原来切到设置页后**回不到聊天**（标签按钮被齿轮取代后没有出口）。设置页头部加了 `tbaiBack` 返回箭头，并接入桥接动作表（`'chat'`）。

---

## 0.1.3 (2026-11-23)

### 1. 点击面板控件导致编译器崩溃 — 规避改造

**问题**：BETA 1044 下，面板里任何元素事件送达插件后约 0.1–1 秒，编译器抛
`NATIVE EXCEPTION: ACCESS_VIOLATION {no-basic-code} [$00000000]`，随后 `restarting from MEMORY`。
每点一次崩一次，插件被重新加载，模块级状态（聊天内容、端点列表）全部丢失，IDE 还会常驻 TRACE-MODE。

**根因定位**（读 `ide/main.js`）：宿主只有两条 job 通道——

| 通道 | 调用 | 实测 |
|---|---|---|
| 工具栏按钮 / 快捷键 / OnClose | `sendJobInfo(threadJobs, threadJob)`（2 参） | 正常 |
| 元素事件 `AddEventListener` | `sendJobInfo(threadJobs, threadJob, elementId, eventInfoId)`（4 参） | 崩溃 |

崩溃点在 4 参通道的收尾，不在处理器：**空处理器同样崩**，所以不是插件代码问题。

**改造**：元素事件彻底不走 4 参通道。

- 移除全部 **13 处** `AddEventListener`（click 11 处、keydown 1 处、change 1 处）。
- 新增 `InstallBridge`：往 pane 里放一个隐藏域 `#tbaiAction` 和一个 `script` 元素。
- 新增 `BridgeScript`：生成页面脚本，在 pane 的 shadow root 上装**单个委托监听**
  （click / keydown / change），后建的元素（端点列表会重建）自动覆盖。
- 点击时脚本把 `action|arg|seq` 写进隐藏域，再调 `window.addinKeys` 里桥自己的快捷键回调唤醒插件
  （2 参 job，安全）。
- 新增 `ReadBridge` / `RunBridgeAction`：按 `seq` 去重后 `Select Case` 分发到原有 11 个处理器。
- 新增 `AddinTimer` 每 **150ms** 轮询同一隐藏域作兜底（方案 B）：页面若不再保留 `addinKeys`，
  功能仍在，只是响应稍慢。

**验证**（CDP 驱动真实 IDE + 真实鼠标事件）：Settings/Chat 切换、Save（`saved`）、
Test connection（`testing...`）、Copy/Insert（提示文案）、New endpoint（1→2）、
关闭面板后工具栏重开（端点保留）全部正常，**NATIVE EXCEPTION 计数 = 0**。

### 2. 动作不能用 `data-` 属性 — 改用元素 id 映射

`Properties.dataAction = "chat"` 从插件侧落地是 JS 属性 `dataAction`，**不是** `data-action` 属性，
选择器找不到（实测 `getAttribute('data-action')` 返回 `null`）。
改为：页面脚本内建 `ACTIONS` 表，按控件 id（`tbaiChatTab` → `chat` 等）映射动作，插件侧无需写任何属性。

### 3. 响铃连带隐藏窗口 — 只响桥自己的键

最初遍历 `addinKeys` 全部回调，顺带触发了插件原有的 `{CTRL}{ALT}A` → `TogglePane`，
面板被切成隐藏（`floatingPanel` 的 `display` 变 `none`），看起来像"桥把窗口藏了"。
改为只调用桥专用键 `{CTRL}{ALT}{SHIFT}TBAI`。

### 4. 构建流水线固化 + 版本校验

- `sync-build.ps1`：`Sources\*.twin` → `impexp import` → 双架构 tbbuild → 安装 → 打印 SHA。
  踩过的坑：`.twinproj` 内嵌源码，只改 `Sources\` 不 import 会编出旧代码。
- 构建前读取 `Settings` 版本号并检查 CHANGELOG 是否有对应 `## x.y.z` 条目，缺失则告警。

### 5. 面板关掉后打不开 — 修复

**问题**：点面板自己的关闭按钮后，再点工具栏按钮不弹出。

**根因**：IDE 把关闭的窗口移出页面，插件仍持有的 `ToolWindow` 再设 `Visible = True`
不报错也不显示，且无法复活，只能重建。

**改造**：`Pane_OnClose` 里把 `Pane`、`Root` 及各元素引用全部 `Set Nothing`；
`AiButton_OnClick` 与 `TogglePane` 在 `Pane Is Nothing` 时调 `BuildPane` 重建。

**验证**：关闭 → 工具栏重开，面板重现、端点列表保留，无崩溃。

**注**：`ToolWindows.Add` 传已存在 id 会返回同一窗口（并被清空），所以加载时只调一次 `BuildPane`。

### 6. 缺陷报告与痕迹

- 上游缺陷报告追加到 `tools\documentation-main\BUGS-TO-REPORT.md` 末尾：
  含最小复现（空处理器即崩）、三条对照（工具栏按钮/关闭按钮/页面脚本均不崩）、
  `$00000000` 空指针证据、两条规避路径、以及本文件第 2、3 条的两个坑。
- 诊断脚本归档在 `.scratch\e2e-2026-11-23\`。

**已知边界**：方案 A 依赖页面内部变量 `addinKeys`（未公开），IDE 升级可能失效，方案 B 兜底。
`Rename` 会弹模态 `InputBox`，自动化未覆盖，需人工点一次确认（与 Save 同路径）。

---

## 0.1.2 (2026-11-23)

### 面板关闭后无法重开 — 修复

- `Pane_OnClose` 新增：关闭时清空面板及其全部元素引用。
- `AiButton_OnClick` / `TogglePane` 新增 `Pane Is Nothing` 时 `BuildPane` 重建分支。
- `BuildPane` 的 `Failed` 分支加 `If Not Pane Is Nothing` 保护。

**验证**：关闭→按钮重开正常。**备份**：`TbAiAddin.twin.v0.1.1.bak`。

---

## 0.1.1 (2026-11-23)

### 编译安装基线

- 首次走通 `tbbuild.mjs`（WebView2 CDP 驱动 IDE）双架构编译 + 安装到 `addins\win32|win64`。
- 记录关键坑：多次构建共用 `%TEMP%\tbbuild\<n>\` 槽位，后一次会清空前一次产物，**必须串行**；
  编译前需结束 twinBASIC 进程，否则 DLL 被占用。
- 新增 `mJson.twin`、`mAiClient.twin` 改动（对应 `.v0.1.0.bak`）。

---

## 0.1.0 (2026-11-22)

### 首版

- 工具栏一个按钮，打开一个工具窗口，含 Chat 视图和 Settings 视图。
- 端点配置：协议、地址、API Key、模型、思考等级、重试、超时、温度、上下文大小，以及连接测试。
- 聊天视图：提问、回答，三个按钮把回答写进代码（插入光标处 / 替换选区 / 复制）。
- 文件：`Entry.twin`、`TbAiAddin.twin`、`mConfig.twin`、`mContext.twin`、`AiContext.twin`、`AiWorker.twin`。
