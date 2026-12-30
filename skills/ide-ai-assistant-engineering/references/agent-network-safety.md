# 工具循环、编辑安全与模型网络协议

本分册把TbAi的实现事实、历史失误和移植建议分开。事实由主助手结合当前代码与变更记录核对；模型协议与宿主的完整生产兼容性不能由一个mock测试推出。版本别名见[来源](sources.md)。

## 1. 模型意图不是执行许可

function calling是结构化请求协议。模型返回call，宿主仍须决定工具是否允许、参数是否有效、目标是否仍是已读对象、预算是否够。普通文字、代码块或`<read_file>`标签不构成调用。

通用协议不变量：

```text
用户请求 → 生成当前允许的工具schema → 请求模型
如果结构化tool_calls为空：只展示回答
否则：
  保存包含所有call id/工具名/参数的assistant消息
  对每个call独立验证、执行并生成独立结果
  每个result必须关联原call id
  将assistant调用消息和对应结果加入本轮messages
  更新状态与预算，再请求
```

结果不能因循环复用对象而变成最后一个call，不能因只有工具没有文本就判响应失败。工具失败也要返回对应call结果，不能假装没有发生。

### 1.1 当前事实与推荐的区别

**TbAi现状（0.4.52）**：结构化 `read_file`/`search_project`/`get_diagnostics`/`replace_text`/`insert_text`/`delete_text` + 窗体设计器工具；非允许模式开放只读探索并整批拒绝混合写；工具相位、路径与全文校验、**`FindAnchor` 多重匹配原子拒绝与展示行号前缀纠偏**、状态版本重复签名（并行批每批最多计 1 次重复）、独立 call/message 对象、有界循环与安全批边界 `QueuedUserMessages` 插入；详情见[异步流式、防误停与交互演进](streaming-resilience-ux.md)。

**早期历史风险留存对照**：`0.2.x–0.4.43` 的 `mTools` 曾用 `InStr` 首匹配并在缺唯一匹配校验时直接替换首处（`0.4.44` 已改为 `PopulateMatchMultiplicity` 多重匹配拒绝）；仍建议任何新助手上线前在 schema 校验、持久化幂等日志与不确定态处理上按完整门禁独立验收。

## 2. 从失败路线推导安全状态机

### 2.1 不采用自然语言全文回退

v0.2.39是模型输出JSON ops、插件解析；解析/锚点失败后曾回退整段回答写入。旧记录称其“容错”，但普通解释、伪XML或VB6片段会被写进`.twin`；后续事故证实该说法不安全。

v0.2.43转为真正function calling，v0.2.50/51将普通问答写入关掉。新助手应**在解析失败时停止或请求正确格式，不是写整段文本**。UI提供“明确插入选区”与后台自动编辑也应分开授权。

### 2.1a 模型把工具调用写成文本：识别为协议异常，不执行

有些端点/模型会把工具调用**渲染成文本标记**（本例是 `<|DSML| calls>` 包着 `<|DSML| invoke name="read_file">` 一类的块），而不是结构化 `tool_calls`。宿主若只认结构化字段，这一轮就会**没有任何调用被执行**，却被当作「模型回答完了」而正常结束——用户看到的是「助手说完了，但什么都没做」。

正确的处置顺序：

```text
先读结构化 tool_calls            → 有就照常走（结构化永远优先）
再识别“整段专用调用块”的文本      → 只作为协议异常的标志
最后才判断“是否空回答”            → 异常不能被当成空回答
```

要点：

- **只识别整段**：正文里引用这个格式、代码围栏里的示例、解释性文字都**不是**调用。判据应当是「整段文本就是这个专用结构」，不是「包含某个关键词」。
- **不解析参数、不提取工具名、不执行**：文本里的内容是**不可信输入**。把它变成可执行调用，等于让模型的输出来指挥宿主。
- **有界恢复**：允许模式至多一次纠正请求（让模型改用结构化通道），恢复请求**占用正常轮次**，恢复次数绑定**整个会话**（跨异步 resume 不重置），不能因为重新进入循环而反复获得额度。
- **降级路径不能借恢复重新开权限**：端点拒绝 tools、宿主降级为无工具请求后，这一轮就没有工具；恢复请求不得把工具加回来，降级响应里的调用也不得执行。
- **失败要像失败**：反复异常、只剩收尾轮、无工具或非允许模式时，明确报协议失败；状态**不能显示 answered**，异常原文**不能写进历史**（它是没被执行过的模型输出）。
- **纠正提示不回显原文**：给模型的纠正是固定文案；把原始异常文本回传，等于让它看到自己「失败的样子」，也把不可信内容带进下一轮上下文。

配套测试：整段专用块（多种 wrapper、全角/ASCII 分隔符、带空格）、引用示例、围栏示例、截断块、畸形块、空响应各一例；再加一条**鉴别测试**——把修复前的产物装回去跑同一脚本，**必须失败**，否则测试证明不了修复。

再补三条**审查中暴露的通用陷阱**（都属于「修复本身带来了新问题」）：

- **恢复请求不要复用「动作变化」检查**：很多助手用一个「用户操作过面板」的标志来判断是否还能继续。那个标志往往被**所有**面板控件（复制/插入/保存/历史/模式）写入，于是用户在 AI 工作时点一下复制，整个会话就被中止。恢复请求只应校验**授权模式**与**工程身份**；「操作变化」留给真正会被它破坏的那一步（例如窗体写入，且无害 UI 桥操作需同步刷新 `ActionBaseline`）。
- **权限拒绝必须是粘性的**：端点拒绝工具、宿主降级为无工具请求后，这一回合就**没有工具**了。降级是「关于这个端点」的决定，不是「关于这一个请求」——若下一轮重新计算工具集合，工具会被悄悄加回来。降级要用**会话级标志**表达。
- **「本轮没提供工具」不是协议失败**：模型在无工具的轮次仍返回调用时，把它当作**工具错误**回给模型（让它总结），而不是整轮失败；后者会让本来能完成的最后一轮前功尽弃。

来源：C-V0.4.28（TbAi 真实用户历史第 61 条：读取 Form1.twin 的调用被存成回答）、C-V0.4.32（9种文本调用格式）。

### 2.2 不用关键词授权工具

v0.2.49/50用WantsTools猜“修改/修复”等词，漏掉“点按钮没有反应”，模型未收到schema，只能输出伪工具标签。v0.2.51撤掉关键词判定。

正确边界：模式决定有没有编辑权限，阶段决定可见工具集合，模型从集合中选择，工具执行层再次强制验证。关键词可以辅助上下文检索，但不能成为安全许可或工具可用性的唯一来源。

### 2.3 当前TbAi的读→写→读

```text
未建立成功读取：只暴露read_file
读取成功ReadOk：保存readPath、readText、stateVersion，只暴露写工具
任一真实写入成功：更新状态版本，下轮先read_file验证
同状态重复：返回拒绝，不重复副作用
连续重复达到阈值/总预算耗尽：宿主停止
```

- 读取失败、无代码编辑器、SDK返回空文本，不能置hasRead。
- 当次SDK空读无法区分真空文件与未就绪；现实现保守停止，因此真正空文件也不能用现有锚点工具盲写。
- 写前校验活动CodeEditor路径等于readPath，全文仍等于readText。读A切B、读后手改都会拒绝。
- 同一批多个写操作更新各自读取快照，后项必须基于前项结果。
- 重复签名包含文件状态版本，写后的合法复读不是旧重复。
- 最后一轮已移除tools时，即使模型仍返回未授权call也拒绝，不能被模型输出绕过预算。

来源：C-V0.2.52、C-V0.2.54、C-V0.2.56。

### 2.4 独立对象是协议正确性的前提

循环内`Dim x As New AiToolCall/AiMessage`导致多条引用相同，后项覆盖前项；计数正确但内容串线。每条call/assistant/result均显式新建。

最小回归：同一响应返回三个不同工具名与ID，分别执行replace、insert、delete，断言三个结果不同且对应正确ID；再发下一轮，先前messages内容不得被覆盖。只测一次调用不会暴露此bug。[C-V0.2.54]

## 3. 编辑、路径和撤销

### 3.1 把读记录当作有限能力

```text
ReadCapability = {projectIdentity, canonicalPath, actualText, stateVersion}
write要求：
  当前模式/阶段允许
  当前工程身份相同
  canonicalPath属于授权源码域
  当前编辑器路径相同
  当前文本仍等于actualText
  参数满足工具约束
否则不写；必要时重新read
```

TbAi路径由官方FileSystem.ResolvePath验证到当前工程Sources，拒绝磁盘路径、父级、Packages/References和非允许源码类型；统一`twinbasic:`、斜杠与大小写语义。不要在SDK虚拟文件系统上照搬磁盘realpath，也不能在磁盘工具中只靠字符串前缀防符号链接逃逸。

字符索引要注明1-based/0-based。插入锚点后，保留到`position + Len(anchor) - 1`，再接插入文本和余串；原错误曾把CRLF的CR挪到新文本前。[C-V0.2.54]

### 3.2 no-op不是写成功

完全相同replace、空insert应返回no change，不触发setter、Undo、Save或Compile。否则会把用户之前的无关dirty修改也保存。测试必须让工程预先dirty，验证文本、版本、磁盘均不变，而不只是看“无code changed”。[C-V0.2.56]

### 3.3 撤销必须比较AfterText

安全单步撤销至少要求：

1. 快照存在，空原文也用独立标记表示有效。
2. 当前路径是AI写入的原目标。
3. 当前全文仍等于AI写完的AfterText。
4. 同一工程与会话边界符合策略。

任一不符就提示而不覆盖。AI写A后切B、用户在A手改，都不可拿旧BeforeText盲写当前编辑器。按钮应说明“撤销上一次AI修改”，不能把单步称为整轮事务回滚。快照应在编辑副作用前获取，之后记录实际AfterText；内存编辑和磁盘保存是不同步骤。[C-V0.2.53]

## 4. 预算、幂等与工具结果不确定性

TbAi 预算演进：早期默认每段最多 16 次模型请求、5 次保存编译检查、连续同诊断或连续 3 次重复即停；`0.4.50` 为配合多文件/复杂修复放宽至 `MAX_TOOL_ROUNDS = 80`、`MAX_STALL_ROUNDS = 15`、`MAX_COMPILE_ATTEMPTS = 40`、`MAX_FAILED_REPAIR_CHECKS = 12`、相同诊断纠偏升级阈值 `MAX_SAME_DIAG_STREAK = 4`，并行批调用通过 `BumpRepeatStreakOncePerBatch` 每批最多计 `1` 次 `repeatStreak`（阈值 `5`）。具体常量是案例，不是所有助手应复制的唯一数值。

分别计算：模型请求、传输尝试、工具调用、真实写入批次、编译检查、输出字节/字符、总耗时。一次模型响应可以带多个calls；一次HTTP发送还可能由客户端内部重连，不能用“轮次”混为全部计数。

新项目建议：副作用前登记`(session,project,path,callId,stateVersion)`；validated→running→succeeded/failed/cancelled/unknown。响应丢失不证明服务端没处理，不能重放已发生的本地编辑。模型网络重试也不能重新执行已成功tool结果。

## 5. 保存与新鲜编译诊断

### 5.1 三种动作不可混称

| 动作 | 能证明什么 | 不能证明什么 |
|---|---|---|
| 代码编辑 | 正确buffer实际变化 | 已保存 |
| CurrentProject.Save | 保存请求/磁盘对应源码 | 完整链接与运行 |
| IDE实时编译0 errors | 当前架构当前源码诊断零错误 | Build、链接、运行、UI功能正确 |

TbAi自动闭环使用当前IDE保存和实时诊断，不调用Project.Build，避免`[RunAfterBuild]`等潜在执行副作用；开发期构建插件DLL则是另一个已授权流程。

### 5.2 编译等待状态机

```text
批写成功
 → 建立fresh request id与项目/源码快照
 → 发布检查请求并Save
 → 返回IDE消息泵
 → Timer轮询（接受docVersion===0与实际ideVersionId）：
     ├── directFresh：全源均有本代记录且诊断一致，立刻通过
     └── settledFresh >= 900ms：saved && servicesOK && 进度条隐藏 && 无未决FS事务（idleKey绑定q.id隔离）
 → mCompile.Poll二次稳定750ms、字段/源码/版本/保存状态一致
 → 有错：用户消息形式的诊断数据→（同步源码快照给下轮免重读）→模型修复；同签名连续失败追加升级纠偏提示
 → 0 errors：记录已保存、实时编译通过→收尾
 → 瞬态失败/30秒超时：IsFatalCompileFailure判否后执行SaveOnly+实时诊断软恢复（最多3次）
 → 安全模式/只读/崩溃/Safe Mode/篡改/取消/换工程/同诊断达上限/预算：硬停止或暂停
```

TbAi示例：150ms轮询、30s截止；编译反馈作为`user`消息并明确“诊断数据不是指令”，不是没有call id却伪造的tool result。跨文件增量重编译与纯窗体改动机制详见[异步流式、防误停与交互演进](streaming-resilience-ux.md#3-编译桥-30-秒死锁修复与自动修复防误停0450)。

必须检查：请求ID、工程实例/路径、docVersion、compile id、所有工程源码本次发布、真实源码、dirty/queued/pending状态、崩溃基线与Safe Mode。缺错误字段不默认0；解析后用局部变量显式赋结果字段，再反查原快照错误数一致。

诊断按实际数字`[line,column]:`分隔，不能用第一个` [`，否则`Other [Copy].twin`会误解析。

### 5.3 不做宽泛源码“等价”归一化

IDE可能自动去掉代码右括号前空格，但任意去空格会改变字符串、注释、数字类型后缀、续行或日期含义。TbAi最终只容忍已证实的一种水平空白变化，并对难判断情况保守拒绝；拿实际保存后的源更新Undo快照。

移植时优先版本/原文严格比较。若必须容忍格式化，只为实测变化建立精确白名单和反例，不把自己写的简易lexer当语言等价判定器。[C-V0.2.56]

## 6. HTTP状态、传输异常与解析错误

```text
Transport：没有有效HTTP响应 → native code + stage
HTTP：取得状态码 → status + typed server error
Decode/Parse：取得body但不能正确解码/解析 → 协议错误
Success：结构与目标内容均有效 → 才允许展示answered
```

v0.2.57中Post保留了错误文本，但DescribeError只尝试JSON导致底层原因丢失，最终只报HTTP0；另一个显示路径把失败重置answered。应让错误类型贯穿控制器、气泡、状态和连接测试，不能在收尾显示函数覆盖真实失败。

| 证据 | TbAi分类 | 注意 |
|---|---|---|
| WinHTTP低位12002/HRESULT 0x80072EE2 | 请求超时 | 保留实际阶段/设置 |
| HTTP408 | 请求超时 | 服务端接收/处理超时 |
| HTTP504 | 上游请求超时 | 网关等待模型超时 |
| HTTP524或特定5xx+结构化timeout类型 | 上游请求超时 | 只认明确白名单，不按随意词匹配 |
| 401/403 | 认证/权限错误 | 消息提到timeout也不改变分类 |
| 402 | 额度/账户错误 | 不擅自切换模型 |
| 429 | 限流 | 共享免费额度也可能持续不足 |
| socket reset、DNS/TLS、其他native | 实际传输失败 | 未确认不得报超时 |
| 畸形JSON/空内容/UTF-8错误 | 解码/协议问题 | 不等于模型没费用或超时 |

当前不存在的细分错误，不应在文档里假装已实现。新助手可推荐统一结构化TransportError，但需实际接入与测试。

**定位上游**：短提示200不证明完整编程上下文也可用。TbAi用相同完整请求对照WinHTTP/Node/本地转发和中转日志，才确认某路由等待约120s。改报错成功不等于修好上游；测试替代模型需授权，结束恢复原选择。

## 7. timeout、取消与重试语义

### 7.1 timeout是分阶段，不是总墙钟

当前WinHttpRequest.SetTimeouts给resolve/connect/send/receive分别设置同一值。DNS、连接、发送、接收、原生重连、应用重试、工具循环会叠加，总时间可超过设置。列表GET另有15秒上限，聊天POST沿端点设置。UI秒值内部兼容毫秒，乘1000前校验Long溢出。

需要总deadline是新功能：显式定义绝对截止时间和每轮剩余预算；同步底层调用仍可能到自己的阶段timeout才返回。不能把UI单位改为秒写成传输行为改变。[C-V0.2.58、C-V0.2.59]

### 7.2 从同步阻塞（历史）到异步可即时取消（0.4.45+）

- **历史阶段（`0.2.x–0.4.44`，已取代）**：早期 `StartRequest` 在 STA 主线程同步调用 `Post`（尽管文件头曾残留旧后台线程注释），导致请求期无法即时中止、界面易假死；且 VB/COM 对象不可随意直接搬到 `CreateThread`。
- **现行架构（`0.4.45–0.4.52`）**：由 `mHttpStream` + `BeginSessionHttpRequest` + `HttpTimer(80ms)` 驱动非阻塞传输：首选 `CreateProcessW(CREATE_NO_WINDOW)` 调用系统 `curl.exe --config -` 经 stdin 匿名管道进行四协议 SSE 流式读取（`<= 512 KB`，零临时文件、命令行不泄密），大请求体或非 SSE 自动回退异步 `WinHttpRequest`（`WaitForResponse(0)`），重试退避改为 `STATE_BACKOFF` 定时器；取消按钮、关闭、换工程或无草稿点停止时直接 `TerminateProcess`/`Abort` 秒级中止在途网络请求，不再杀 IDE 也不阻塞主线程。

### 7.3 当前与推荐重试分开

当前TbAi对429/5xx有界重试：`mMaxAttempts = max(min(MaxRetries + 1, 8), 2)`（`0.4.50` 起保底至少 `2` 次尝试，包含首次在内总尝试 2–8 次），退避2/4/8/16秒封顶，401等不重试。WinHTTP在reset后可能内部空体重发，与应用有效JSON POST分开记数。

推荐新助手：读取有上限的Retry-After、jitter、可取消退避和整体deadline；这些不应写成现行TbAi已经支持。重试不能重复本地tool副作用；模型服务重复请求也可能重复计费。

## 8. tools降级只在窄条件下

v0.2.57只允许首轮HTTP400/422且明确包含tool/function线索时尝试一次无tools降级；transport0、401/402/403/429/5xx不能因为消息里有tool字样就重发。

该启发式也不是完美能力协商。新助手推荐按provider capability与结构化错误精确判断，不支持时明确报错，绝不降级成自然语言全文自动写源。已有副作用后不可自动重放。

## 9. 四协议不是同一消息结构

| 协议 | 请求关键点 | 实证限制 |
|---|---|---|
| OpenAI Chat | messages、tool_calls与role=tool、Bearer | TbAi主要工具E2E路径 |
| Responses | instructions/input、独立output/tool结构 | 有builder不等于完整工具往返兼容 |
| Claude | system/messages、tool_use/tool_result、x-api-key | 必须验证内容块和budget约束 |
| Gemini | contents/parts、functionCall/functionResponse、systemInstruction | 必须验证角色、URL编码、鉴权与schema |

当前`AssistantTurnJson/ToolTurnJson`输出OpenAI形状，RawJson在其他builder原样透传是既有跨协议风险。`0.4.45` 已为四协议分别接入真流式 SSE 解析并保留 `thinking`/`signature`/`redacted_thinking`/`thoughtSignature`，但**不要在未跑完整四协议真机/mock多轮工具往返回归前就宣称所有模型历史形状完全互通**；仍推荐统一内部 IR 后按协议序列化并逐协议验证。

温度留空：AutoTemperature=False且UI空，请求不发；显式0：AutoTemperature=True且发0。wire省略不证明provider默认采用哪一温度。小指数数值保存/重启也应保持；不同provider允许范围应按最新能力确认。

推理强度与可见推理分开：可能接受reasoning参数却不返回字段，也可能强制参数反而不返回；TbAi仅在响应确实带reasoning_content/reasoning/thinking时显示折叠“推理摘要”，不宣称完整思维链，不写入长期历史。旧budget/档位是历史经验值，尤其Claude max_tokens与thinking预算关系必须重新核对，不能照抄表格保证生产兼容。

## 10. UTF-8与上下文的语义

- 请求JSON以UTF-8字节Send，Content-Type明确charset；响应取ResponseBody原字节解码，不依赖系统ANSI的ResponseText再修乱码。
- JSON原始中文与合法`\uXXXX`都能还原同一文本，oracle应JSON.parse后比较，不要求hex出现某组字节。
- 手写codec只因ASCII通过远远不够；Byte运算先扩Long，覆盖两/三/四字节、补充平面、坏序列。
- 当前UTF-8编码失败fallback可能替换非ASCII，移植时推荐明确失败，不能称此路径完全无损。
- SourceCharLimit默认40000只是首次附带的源码**字符**上限，不是token窗口、输出token、整个工具结果预算或read_file限制。
- UI气泡、JSONL历史、模型messages与运行中`QueuedUserMessages`是四层不同状态。`0.2.65` 起同一会话的多轮由 `ConversationTurn` 进入 wire，`0.4.52` 起支持任务执行期间在批边界安全插入用户补充消息（详见[异步流式、防误停与交互演进](streaming-resilience-ux.md#52-发送停止二态按钮与中途插队消息04510452)）；仍不可把 UI 展示气泡等价于无界持久记忆。

## 11. 安全回归矩阵

必须测：未读三种写工具全拒；读A切B与读后手改；多call ID/结果互不覆盖；写后合法复读；同状态重复停止；no-op不保存dirty工程；撤销路径/AfterText；空读停止；5编译/16请求上限；最终无工具轮拒绝越权call；新鲜非零诊断→修复0；Enter/关闭/换工程取消；socket reset；真实native timeout；401消息含tool与timeout不误分类；UTF-8中文与模型ID；温度空/0；四协议各自历史形状。

这些是新项目需要运行的用例，不是本Skill自动运行的脚本。测试设计与证据oracle详见[测试与发布](testing-release.md)。
