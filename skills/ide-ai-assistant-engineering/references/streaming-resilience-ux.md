# 异步流式、防误停与交互演进（0.4.28–0.4.52）

本分册整理 `TbAi 0.4.28–0.4.52` 期间从“同步阻塞调用 + 易误停自动循环”演进为“只读探索 + STA 异步流式 SSE + 编译桥软恢复 + 安全 Markdown 渲染 + 动态发送/停止与中途插队”的工程事实与可迁移模式。版本别名见[来源与证据](sources.md)。

> **隐私与范围声明**：本分册只保留可迁移设计与结构事实，不包含真实凭据、live 端点或本机绝对用户路径。关于 `0.4.43–0.4.52` 的当前验证边界：双架构构建、`SHA-256` 产物 parity、容器导出一致与 8 项离线 Node VM 测试套件均已实测通过；实机 IDE GUI 面板端到端长对话回放仍标为**待实机补测**。

---

## 1. 只读探索、文本调用纠正、唯一锚点与上下文瘦身（0.4.28–0.4.44）

### 1.1 非允许模式的只读工具集

- `计划（MODE_PLAN）`、`目标（MODE_GOAL）`、`手动（MODE_MANUAL）` 不再是“纯聊天瞎猜”，而是暴露只读探索工具集合：`read_file`、`read_form`、`search_project`、`get_diagnostics`。
- 宿主分发层在任意源码/窗体写入口之前实施**整批拒绝（mixed-batch reject）**：只要同一响应批中包含写工具、保存或修改请求，整批均不产生任何副作用并向模型返回只读错误说明。
- 对应案例：`C-V0.4.29`。

### 1.2 文本伪工具调用识别与有界协议纠正

- 即使在 API 传入完整 `tools` schema，部分模型仍会在正文或推理块内输出文本化工具标签（DSML、XML 子标签变体、`<tool_call>` 等，案例已扩展覆盖 9 种格式）。
- 原则：**识别但不静默执行，也不当成正常文本回答直接结束**。
  - 若识别出未执行的文本工具调用且本轮未消耗纠偏额度，宿主保留可审计状态后追加一条明确的 `[protocol correction]` user 消息要求改用结构化 API tool channel，最多允许 **1 次**（持久化 `TextToolRecoveryUsed = True`，异步恢复不重置额度）。
  - 纠偏耗尽或本轮未提供工具时，以受限协议失败收尾，避免假成功。
- 对应案例：`C-V0.4.28`、`C-V0.4.32`、`C-V0.4.34`。

### 1.3 有界异步源码读取与路径/行号分离

- **异步 `read_file` 状态机（`0.4.33`）**：冷打开工程源码或空文件时，同步读取易把“编辑器尚未加载完成”误判为空文件或错误。改为 `BeginSourceRead` + `SourceReadTimer` 有界轮询（`150ms` 间隔、最多 `54` 轮），严格校验编辑器类型与实际打开路径后才授予写相位资格。
- **`search_project` 与分段 `read_file`（`0.4.44`）**：`ReadProjectSourceText` 优先读取未保存的活编辑器缓冲，未打开时回退虚拟文件系统文本。`read_file` 支持 `start_line` / `end_line` 分段读取并在返回模型的视图中注入 `N: ` 行号（上限 `36000` 字符）；**关键不变量**：`session.ReadText`（编辑器精确匹配底座）仍保存无行号的原始源码，防止模型把展示行号抄进写入锚点后破坏匹配。
- **`get_diagnostics` 实时探针（`0.4.44`）**：编译桥在全局计数或 `compileId` 变化时把精简诊断快照推送至状态桥（`ReadLiveDiagnostics` 附带最多 3 处错误行 `±5` 行上下文、总长上限 `3000` 字符），使模型无需靠无意义试写来试探工程报错。

### 1.4 唯一锚点保护与上下文预算治理

- **多重匹配原子拒绝（`0.4.44`）**：`FindAnchor` 执行 `PopulateMatchMultiplicity` 全文统计；当 `find_text` / `after_text` 在文件中出现次数 `> 1` 时直接拒绝写入，并回传总匹配次数及前 6 个行号，要求模型提供更长上下文锚点；若检测到锚点疑似误贴 `N: ` 展示行号前缀，`AnchorHint` 返回明确纠偏提示。
- **零浪费读取与 Prompt Cache（`0.4.43`）**：
  - 首轮上下文已完整、未截断地携带活动源码时，由 `SeedPreReadState` 直接授予初始读写态（`PreReadPath`），免除首轮多余 `read_file`。
  - 编译检查返回新鲜源码快照后，把校验通过的 `checked.SourcePath` / `checked.SourceText` 同步回 `ActiveToolSession.HasRead` / `ReadPath` / `ReadText`，报错续修无需再先绕一轮 `read_file`。
  - 写相位与读相位尽量保持一致的固定 `tools` 声明，由分发层强制校Phase/权限，从而提升服务端 Prompt Cache 命中率。
- **被取代读取结果瘦身（`0.4.44`）**：`CompactSupersededReads` 自动将同一文件已被新写入或完整重读取代的历史长 `read_file` 工具返回压缩为简短占位摘要，控制长任务 token 膨胀。

---

## 2. 非阻塞 STA 异步传输与四协议真流式 SSE（0.4.45）

> **取代旧口径**：`0.2.x–0.4.44` 阶段的同步阻塞 `WinHttpRequest.Send`（文件头残留旧后台线程注释）已于 `0.4.45` **完全取代**。

### 2.1 STA 非阻塞轮询 + 状态机退避

- twinBASIC / COM STA 主线程上直接 `CreateThread` 运行 BASIC 对象会引发内存/COM 异常；`TbAi` 通过 **外部非阻塞句柄/子进程 + UI `HttpTimer(80ms)`** 实现无阻塞异步：
  1. `BeginSessionHttpRequest` 发起请求即刻返回，控制权交回 IDE 消息泵；等待期间界面滚动、按键与取消操作均保持流畅。
  2. `429` / `5xx` 重试退避改为 `STATE_BACKOFF` 定时器状态机（检查 `GetTickCount64` 截止时刻），彻底消除阻塞主线程的 `Sleep`。
  3. 用户点停止、按 Enter 发新问题、切模式/工程或关窗触发 `CancelHttpRequest`，立即调用 `TerminateProcess`（流式通道）或 `Abort`（WinHTTP 异步通道），实现秒级真正中止在途网络请求。

### 2.2 系统 `curl.exe --config -` Stdin 管道 SSE + 安全退路

```text
BeginAsyncRequest
  ├── 请求体 <= 512 KB 且系统 curl.exe 可用 ──▶ CreateProcessW(CREATE_NO_WINDOW) + 匿名管道
  │                                            stdin 写入 config & body（命令行不露密钥，不写临时文件）
  │                                            HttpTimer(80ms) PeekNamedPipe 增量读取 SSE
  │                                            ├── 收到合法 SSE event/data → 四协议增量解析 + 跨块 UTF-8 还原
  │                                            └── 服务端返回非 SSE 或启动失败 → 自动无缝回退 WinHTTP
  └── 请求体 > 512 KB 或无 curl.exe ─────────▶ WinHttpRequest(async=True) + WaitForResponse(0) 非阻塞轮询
```

- **凭据安全边界**：`Authorization` / `x-api-key` 等敏感头通过标准输入管道喂给 `--config -`，`GetCommandLine` 进程列表中完全不可见，且零临时文件落盘。
- **四协议流式契约与状态保留**：
  - 支持 `openai`、`openai-responses`、`anthropic`/`claude`、`gemini`（`:streamGenerateContent?alt=sse`）。
  - 增量阶段维护跨 TCP 分片的不完整 UTF-8 多字节缓冲区，避免半个汉字损坏。
  - 正确累积并透传推理侧元数据：`thinking`、`signature`、`redacted_thinking`、`thoughtSignature` 及工具调用的增量 JSON 片段（`input_json_delta` 等），流式结束后由统一的 `FinalizeParsedAnswer` 收口并与非流式结构对齐。
- **最小重试保障（`0.4.50`）**：`mHttpStream.StartAsync` 对 `mMaxAttempts` 设置下限 `>= 2`（上限仍为 `8`），确保即使端点未显式配置重试次数，单次瞬态断流或网络抖动仍具备 1 次自动重连。

---

## 3. 编译桥 30 秒死锁修复与自动修复防误停（0.4.50）

### 3.1 旧编译桥的两类隐蔽死锁

在较新 IDE（如 BETA 1052）或多文件/纯窗体编辑场景中，旧 `mCompile.BridgeScript` 容易在 30 秒后报 `timeout: the current saved document did not receive complete diagnostics within 30 seconds`：

1. **`docVersion === 0` 拒绝死锁**：IDE 的 `event_textDocument_publishDiagnostics` 对全量/特定事件允许下发 `docVersion === 0`（对应源码判断 `docVersion === 0 || ideVersionId === 0 || docVersion === ideVersionId`）；旧脚本使用严格 `p.docVersion === n.ideVersionId`，导致记录永远写不进 `records`。
2. **全工程重推诊断死锁**：旧完成条件要求**所有** `.twin`/`.bas`/`.cls` 文件都在当前 `compileId()` 下重新收到过 `publishDiagnostics`。但在多文件工程增量编译仅重推变动文件，或仅修改 `.tbform` 设计器而不改 `.twin` 代码时，未修改文件不会重发诊断事件，导致永远卡到 30 秒超时。

### 3.2 Fast-Path + Settled-Idle 双路完成判定（Fail-Closed）

`mCompile.BridgeScript` 改造后的双路判定规则：

- **诊断记录绑定**：接受 `p.docVersion === 0 || n.ideVersionId === 0 || p.docVersion === n.ideVersionId`，同时在记录中持久化绑定 `nodeVersion: n.ideVersionId`。
- **路径 A（`directFresh`）**：当全工程源码均有本代记录且目标文件 `cachedDiagnostics` 一致、无 pending、编译器 `servicesOK` 且已保存时，立刻通过。
- **路径 B（`settledFresh`）**：仅当以下条件**同时严格成立**时才开始/维持空闲稳定计时：
  - `s.saved === true`（`saveIssued && projectIsDirty === false && !pending && formClean`）；
  - `g_SessionFilesystemTransactions` 无未决事务（检查 `.size > 0` / `.length > 0`）；
  - `compilerStatusOuter.classList.contains('servicesOK') === true`（编译器未断连或重启）；
  - `statusProgressBar.style.display === 'none'`（编译器后台进度条已隐藏）；
  - `sources > 0`。
- **跨请求隔离与二次稳定窗口**：
  - `idleKey` 必须把请求身份 `String(q.id)` 与 `generation`、`seq`、`n.ideVersionId`、诊断数量拼接；且当 `!request.value` 时立即清空 `__tbaiIdleKey` / `__tbaiIdleSince`，**绝不能让新编译请求继承上一次请求的稳定计时**。
  - JS 侧需连续满足条件 `>= 900ms`，随后 VB 侧 `mCompile.Poll` 继续叠加 `STABLE_MS = 750ms` 双重确认。任何中间修改或脏写立即将计时清零，保持严格 Fail-Closed。

### 3.3 防过早停止的多层机制

1. **安全分类 + 非致命瞬态软恢复（`IsFatalCompileFailure` / `TryRecoverCompileCheckFailure`）**：
   - **必须立即硬停止的致命条件**：安全模式（`Safe Mode`）、只读模式（`read-only`）、切换/错配/缺失工程、无宿主、路径越界、崩溃基线变化（`crash`）、检查期间源/窗体被修改或篡改（`source changed after` / `document changed during` / `form changed after` / `form version or instance changed`）、用户主动取消。
   - **非致命瞬态超时/桥异常**：取消当次等待 → 尝试 `mCompile.SaveOnly` → 调用 `ReadLiveDiagnostics` 读取实时问题快照 → 将恢复说明作为 user 消息回注模型重新检查或修复，最多连续软恢复 **3 次**（`MAX_COMPILE_SOFT_RECOVERIES`）。
2. **相同诊断签名纠偏升级（`SameDiagnosticStreak`）**：不再首次重复同一错误签名就立即暂停，而是递增 `SameDiagnosticStreak` 并在反馈末尾追加 `[Add-in escalation]`（要求模型停用原改法、重读跨文件声明或窗体控件后换方案）；连续 **4 次**（`MAX_SAME_DIAG_STREAK`）完全无进展才暂停；编译归零后清零计数。
3. **并行批调用按批计重复（`BumpRepeatStreakOncePerBatch`）**：一次模型响应包含多个并行 tool call 时，`BatchCountedRepeat` 保证该批最多使 `repeatStreak` 加 `1`（阈值提升至 `MAX_REPEAT_CALL_STREAK = 5`），避免一次多工具失误被连加 4 次当场误杀。
4. **无害 UI 交互同步基准（`ActionBaseline`）**：`RunBridgeAction` 处理复制、置顶、切换视图或输入按键等非取消操作且未退出时，实时刷新 `ActiveToolSession.ActionBaseline`，防止后续窗体工具因 `FormActionChanged` 误判用户干预而中止。
5. **适度放宽上限**：案例调整为 `MAX_TOOL_ROUNDS = 80`、`MAX_STALL_ROUNDS = 15`、`MAX_COMPILE_ATTEMPTS = 40`、`MAX_FAILED_REPAIR_CHECKS = 12`（仍是经验参数，需配合重复/停滞防线，不能代替状态机修复）。

---

## 4. 宿主版本下限门控与动态工具箱解析（0.4.47–0.4.48）

- **版本号只检下限不锁等号（`0.4.47`）**：对 IDE 主版本字符串（如 `tbVersionInfo`）做正则精确匹配（仅认 `1045`）会在升级至 `BETA 1052` 后直接拒载。正确做法是提取版本号并检查 **`>= 最低要求版本`**（如 `>= 1045`），同时配合关键宿主 DOM/方法存在性探测。构建脚本亦应按版本号排序自动发现最高本地 IDE，避免硬编码路径。
- **全量内置 CLSID + 运行时动态工具箱（`0.4.48`）**：
  - 将内置常用设计期 CLSID 从 20 种扩展至 31 种（补全 Common Controls：`ProgressBar`、`Slider`、`DTPicker`、`ImageList`、`ListView`、`MonthView`、`TreeView`、`UpDown`、`CheckMark`、`QRCode` 以及 `WebView2`，同时支持根窗体与 `Frame` 子控件）。
  - **动态工具箱解析**：`resolveControlType(type, designer, isChild)` 在严格黑名单（禁止 `Form`、`MDIForm`、`Report`、`UserControl`、`PropertyPage`、`Menu`、`MultiFrame`）前提下，优先从实时 `designer.customControlsArray` 匹配当前工程已启用的所有 Windows 控件及真实 CLSID。
  - 当工程未勾选 `[COMPILER PACKAGE] twinBASIC - Common Controls Compatibility Package` 导致找不到 `ProgressBar`/`Slider` 时，工具必须返回清晰的开启引导而非通用 unknown error；`read_form` 摘要同步输出当前实时可用工具箱列表。

---

## 5. Markdown 纯 DOM 渲染、折叠推理与动态停止/插队交互（0.4.49, 0.4.51–0.4.52）

### 5.1 流式推理折叠与纯 DOM Markdown 展示/原样复制分离（0.4.49）

- **默认折叠实时推理**：流式推理 `<details>` 默认不设 `open = True`（摘要显示 `"推理摘要（推理中…）"`，点击左侧箭头随需展开）；且仅在首次创建推理容器时滚动一次，防止后台持续流式写入时界面频繁跳动。
- **零 `innerHTML` 安全 Markdown 渲染（`mMarkdownScript`）**：
  - 严禁把模型输出直接拼成 `innerHTML`（存在 XSS 风险且易破坏子节点）。采用纯 DOM API（`createElement` / `createTextNode`）支持流式与历史回放中的标题、粗体、行内代码、围栏代码块（含流式未闭合代码块）、有序/无序列表、表格、引用与安全文本链接（拒绝 `javascript:` 等危险 scheme），并适配宿主 `--themeAddin*Color`。
  - **代码标识符保护**：对 VB/twinBASIC 下划线标识符（如 `Form_Load`、`HsbVolume_Change`）做单词边界防护，不把成对 `_` 误斜体化。
- **双层子节点保障原样复制**：同一助手气泡拆分为隐藏的 `tbaiRaw_<seq>`（保存原始 Markdown 文本）与可见的 `tbaiText_<seq>`（展示排版 DOM）；复制逻辑优先从 `tbaiRaw_` 读取文本，实现“视觉去语法符号、复制仍得原样 Markdown”。

### 5.2 发送/停止二态按钮与中途插队消息（0.4.51–0.4.52）

- **同一主按钮的清晰状态契约**：

| 任务状态 | 输入区草稿（文字或附件） | 按钮外观 | 点击动作 |
|---|---|---|---|
| 空闲（`idle`） | 有/无 | 蓝色 `#2563eb` 纸飞机（`"发送"`） | 发起新会话请求 |
| 运行中（`running`） | 无（纯空白且无附件） | 红色 `#dc2626` 方块（`"停止任务"`） | 立即终止当前任务，绝不发出空/误操作 |
| 运行中（`running`） | 有非空白文字或附件 | 蓝色 `#2563eb` 纸飞机（`"插入消息到当前任务"`） | 将补充消息入队，随后按钮切回红色停止 |

- **前后端双侧瞬时同步**：仅靠 VB 侧 150ms 轮询无法在打字/粘贴时瞬间变色。后端通过 `SendButton.Properties.value = "running" | "idle"` 发布状态，页面委托脚本 `syncSendButton()` 监听 `#tbaiQuestion` 的 `input`、`change`、`compositionend` 与粘贴回调并检查 `#tbaiAttachRow` 可见子节点，实现毫秒级切换；VB 侧在推荐词填充及增删/清空附件时调用 `RefreshSendButtonUi()` 同步。
- **中途插队的核心不变量（`QueuedUserMessages`）**：
  1. **严禁破坏 `assistant(tool_calls) → tool_result*` 配对序列**：在当前批 `BatchCalls` 仍有未执行 call、或模型响应返回过程中，绝不往中间强插 `user` 消息（主流 LLM API 均会报 400 协议错）。
  2. **三处安全汇合点**：仅在 `BatchCalls` 全部排空（且编译/诊断反馈 `DeferredFeedback` 刷入后）、或新一轮请求前、或模型打算仅以纯文本结束本回合（`noToolCalls`）但队列非空时，把挂起的 `QueuedUserMessages` 刷入 `messages` 并清零 `roundsSinceProgress` 与 `repeatStreak` 继续执行。
  3. **UI 时间线与旧流屏蔽**：`InsertMessageIntoRunningTask` 在旧活动提示后追加当前用户插入气泡并新建下方的 `PendingBubble`；`UpdateLiveStreamUi` 在 `QueuedUserMessages.Count > 0` 时屏蔽旧轮过期 token 覆盖下方新等待气泡；同时把补充文本/图片并入当前持久化 `mActiveTurn`。

---

## 6. 凭据加密、统一目录迁移与离线检查门禁（0.4.39, 0.4.46）

- **凭据加密落盘与错误脱敏（`0.4.39`）**：避免配置明文落盘裸密钥（当前方案对存储密钥执行加密并与上游错误原文中可能回显的头/密钥脱敏）。
- **用户级统一数据目录与原子/无损迁移（`0.4.46`）**：配置、历史 JSONL 与附件文件夹集中到宿主用户配置根目录（twinBASIC 案例为 `%APPDATA%\twinBASIC\`，仅环境变量不可用时回退安装包目录），并提供无损迁移校验（不误删历史附件）。
- **提交前自动化门禁**：每次发版经 `sync-build.ps1` 自动执行：JS 镜像生成 + 逐行比对（不一致即阻断）→ `Sources/*.twin` & `Settings` 导入 `.twinproj` → 串行双架构编译（`0 errors / 0 warnings`）→ 复制产物并校验 `SHA-256` 一致性 → `impexp export` 归一化零差异核验 → 静态循环 `Dim ... As New`（`LOOP_AS_NEW_HITS = 0`）扫描 → 离线 Node VM 套件（8 组脚本覆盖表单桥、BMP 解码、面板固定、Markdown 渲染、编译桥接、发送/停止按钮）。
- **明确边界**：离线 VM 测试高度有效于捕捉回归，但**不能替代真实宿主 IDE GUI 里的端到端交互**；未重跑实机回放的新特性应在交付日志中如实标明。
