# TbAi — twinBASIC IDE 的 AI 编程助手

TbAi 是一个嵌入 **twinBASIC IDE** 的 AI 编程助手插件（twinBASIC Standard DLL + WebView2 面板）。它让模型在 IDE 内部直接读写当前工程的 `.twin` 源码、操作 `.tbform` 窗体设计器，并在每次修改后保存、取回**新鲜编译诊断**再继续修复——而不是把代码贴给用户手工替换。

- 当前版本：**0.4.60**（`TbAiAddin/Settings` 的 `project.versionRevision`）
- 宿主：twinBASIC IDE（BETA 1052+ 为当前主线；历史上兼容 BETA 1044 / 1045）
- 架构：win32 / win64 双架构 Standard DLL
- 变更记录：`TbAiAddin/CHANGELOG.md`（每步一条，写明改了什么、为什么改、怎么验证）

---

## 1. 核心能力

### 1.1 多端点与四协议

| 协议 | 端点形态 |
|---|---|
| `openai` | `/v1/chat/completions`（OpenAI 兼容，DeepSeek、GLM、本地网关等） |
| `anthropic` | `/v1/messages`（Claude 及兼容网关） |
| `gemini` | `:generateContent`（Google Generative AI） |
| `openai-responses` | `/v1/responses` |

- 设置页可增删改端点、切换模型、拉取模型列表；API Key 以 DPAPI 按用户加密后写入 `TbAi.ini`，不明文落盘。
- 四协议统一走**异步 SSE 流式**传输（STA Timer + `curl.exe` stdin 管道 / 异步 WinHTTP 回退），界面不卡死、支持秒级即时取消。
- 兼容各协议的思考（reasoning）字段：折叠展示推理摘要，回放历史后仍可继续基于上下文提问。

### 1.2 四种工作模式

| 模式 | 语义 |
|---|---|
| 手动 | 只读审阅：指出问题与风险，写入前逐次请求批准 |
| 目标 | 把请求拆成有序任务清单，批准后才执行 |
| 计划 | 先探索并提交计划，批准后执行 |
| 允许 | 模型用工具直接改代码、改窗体，无需逐次批准 |

> 除「允许」外的三种模式同样进入**只读工具循环**：可 `read_file` / `search_project` / `get_diagnostics` / `read_form` 探索真实工程，但任何写入、保存、编译都被宿主拒绝——计划阶段不再需要用户手工粘贴源码。

### 1.3 结构化工具（function calling）

**代码工具**（读→写严格分相位，未成功读取不允许写入）：

- `read_file`：读取活动编辑器或指定工程源码；带编辑器的**有界异步等待**（精确目标路径、脏缓冲优先、空读不授权盲写）。
- `search_project`：按符号 / 过程名 / 字面量在全工程源码中检索，可用 `path_prefix` 限定目录，返回所在文件与行号。
- `get_diagnostics`：取回当前工程的最新编译诊断（错误 / 警告 / 位置），让模型自行判断该修什么。
- `replace_text` / `insert_text` / `delete_text`：支持批量 `edits`；锚点换行容错、唯一匹配、原子拒绝；无副作用校验失败可恢复、部分写入即停。

**窗体工具**（读写 `.tbform` 设计器，快照绑定）：

- `read_form`：读取窗体控件、像素边界与宿主工具箱清单（宿主当前真实提供的控件类型）。
- `add_form_control`：新增控件（顶层批量 1–8，含 Frame 子控件；支持语义布局 align/row）。
- `set_form_property`：改属性（Caption、字体、颜色、布尔、标量）。
- `remove_form_control`：删控件（保留源码侧待清理报告）。

调度层把模型的**同一批调用按顺序串行执行**：每个 call 独立结果、按 `tool_call_id` 配对；跨 `assistant(tool_calls) → tool_result*` 序列绝不插入其他消息；编译反馈等延后消息只在批边界追加。

### 1.4 保存与新鲜编译诊断

- 每次真实写入后自动保存工程，并等待本次编译诊断（兼容 `docVersion=0`、增量重编译与空闲稳定判定）。
- 诊断新鲜、非零错误时把错误回注模型继续修；安全类失败（Safe Mode、换工程、源码篡改、崩溃、取消）立即硬停。
- 编译预算分离：**正常检查不扣失败额度**；同一组错误（忽略行列平移）连续出现判停滞；到限可点「继续修复」开启新一段，不重放旧调用。
- 只有**本次新鲜零错误**才报告「编译检查通过」；通过 ≠ 链接 ≠ 运行 ≠ 功能正确。

### 1.5 交互与产品细节

- **图片附件**：粘贴/拖入支持 PNG·JPEG（data URL 路径），文件选择另支持 GIF·WebP·BMP；统一本地解码归一化（等比缩放、单图与总消息字节预算，不上传原图路径，GIF 仅取第一帧，输出为 PNG/JPEG），按协议序列化为多模态输入。
- **历史会话**：本地 JSONL 持久化，回放题目/回答/截图；截图副本随历史存放，回放后继续对话可重新提供给模型。
- **队列消息**：任务执行中可继续输入，进入队列卡片（修改/撤回/删除/立即发送），严格遵守工具协议配对后送达模型。
- **多语言**：顶栏一键切换 **简体中文 / English / 繁體中文 / 日本語**；语言包外置为 `%APPDATA%\twinBASIC\language\*.json`，用户自定义会被保留并自动补全新键。
- **布局与固定面板**：可拖动、可停靠，位置记忆恢复；聊天区自动跟随最新消息，手动上滚不被打断。
- **撤销**：仅当目标文件仍是 AI 写入后的文本时才允许单步撤销，不覆盖用户后续修改。

---

## 2. 安全边界（产品红线）

1. **自然语言与伪 XML/DSML 工具文本永不自动执行**：只把结构化 `tool_calls` 当调用；文本形态只做协议异常识别与一次格式纠正，随即明确失败。
2. **读后写**：写入前校验当前工程、活动编辑器路径、全文仍等于最近一次成功读取的文本。
3. **权限由宿主执行**：模式决定工具集合、阶段决定可见工具、恢复不扩大权限；端点拒绝工具后不再自动恢复工具。
4. **最小诊断**：日志只记录工具名、路径、字符数、HTTP 状态等固定事实，不回显请求体/源码/密钥/原始错误文本。
5. **测试隔离**：所有 E2E 使用独立夹具 + 假端点 + 假 Key，运行前后逐字节恢复 INI/历史/布局/注册表，绝不碰用户工程与已安装插件。

---

## 3. 目录结构

```
D:\Desktop\TbAi\
├─ sync-build.ps1        # 唯一发布入口：impexp import → tbbuild → 安装双架构
├─ TbAiAddin\
│  ├─ TbAi.twinproj      # 工程容器（源码内嵌其中；只改 Sources 不会生效）
│  ├─ Settings           # 版本号（project.versionRevision）等工程设置
│  ├─ CHANGELOG.md       # 每步一条的变更记录
│  └─ Sources\           # 22 份 .twin 源码 + 4 份 JS 作者源与生成镜像
├─ skills\               # 开发技能包（ide-ai-assistant-engineering）与分发压缩包
└─ artwork\              # 美术资源
```

> 本机开发目录里的 `.scratch\`（测试脚本、探针、归档与回滚备份）、`.dsh\`（DSH 本地会话记忆）、`tools\`（twinBASIC 官方文档参考副本）与 `TbAiAddin\Build\`（编译产物）不纳入仓库，见根目录 `.gitignore`。

源码模块速查（`TbAiAddin/Sources\`）：

| 文件 | 职责 |
|---|---|
| `Entry.twin` | 插件入口、加载/卸载生命周期 |
| `TbAiAddin.twin` | 主控制器：面板、桥接脚本、工具循环、编译闭环、模式与状态 |
| `AiWorker.twin` | 主循环状态与工作线程协作 |
| `mAiClient.twin` | 四协议请求/响应解析、SSE 传输、工具定义序列化 |
| `mHttpStream.twin` | 异步流式 HTTP（curl 管道 / WinHTTP 回退） |
| `mTools.twin` | 读写工具 schema 与执行（锚点、批写、异步读源） |
| `mFormTools.twin` | 窗体工具与宿主设计器桥（异步轮询） |
| `mCompile.twin` | 保存 + 新鲜诊断桥 |
| `mContext.twin` | 活动编辑器、工程源码路径、系统提示组装 |
| `mConfig.twin` / `mI18n.twin` | 端点配置与 DPAPI 密钥 / 多语言包 |
| `mHistoryStore.twin` | 历史 JSONL 与图片 sidecar |
| `mAttachments.twin` / `mFilePicker.twin` / `mMarkdownScript.twin` | 附件与文件选择、Markdown 渲染 |
| `FormBridge.js` / `ImageNormalize.js` / `ImageNormalizeBridge.js` / `PanePin.js` | 作者源 JS，分别生成 `mFormBridgeScript.twin` / `mImageNormalizeScript.twin` / `mPanePinScript.twin` / `mMarkdownScript.twin` **生成镜像**（镜像才进 DLL，改了 .js 必须重新生成） |

> ⚠️ 容器纪律：`tbbuild.mjs` 单独编译的是**旧容器**。改完 `Sources\*.twin` 必须经 `sync-build.ps1` 回灌再构建；改 `FormBridge.js` / `ImageNormalize.js` 等作者源也必须重新生成镜像，否则发布版跑的是旧桥（此坑在 0.4.11 / 0.4.12 各发生过一次）。

---

## 4. 构建与安装

```powershell
# 在项目根（D:\Desktop\TbAi）执行；会自动挑选最新的 twinBASIC_IDE_BETA_*
./sync-build.ps1                    # 双架构：同步 → 编译 → 安装
./sync-build.ps1 -Arch win32        # 单架构
./sync-build.ps1 -SkipInstall       # 只产出 Build\release-<版本>\ 下的 DLL
./sync-build.ps1 -Ide 'D:\Desktop\twinBASIC_IDE_BETA_1052\twinBASIC.exe'
```

产物安装到 `%APPDATA%\twinBASIC\addins\win32|win64\TbAi.dll`；**重启 IDE 后生效**。构建脚本自带门禁：生成镜像与作者源逐行比对、内嵌镜像检查、版本号与 CHANGELOG 条目核对。

构建依赖说明：脚本优先使用 `D:\tb\doc\scripts`（twinBASIC 官方文档仓库的 harness）；缺失时回退到 `.scratch\tbdoc-harness-af163e\scripts`。

---

## 5. 测试

两层验证互不替代：

| 层 | 内容 |
|---|---|
| 离线（Node VM / 静态） | FormBridge VM 回归、锚点逻辑、图片解码、协议往返、i18n 完整性、镜像一致性审计（`audit-mirror-sync-0415.mjs`、`check-embedded-044.mjs` 等） |
| 真实 IDE E2E | 隔离夹具 + 本机 mock 端点：read/replace/insert/delete、窗体增删改、保存与编译闭环、协议纠正、滚动跟随、源码异步读取等；运行前后逐字节恢复用户配置 |

清单与运行方式见 `.scratch/theme-probe/脚本说明.md`；每条 PASS 都必须有可判定 oracle，未运行的不计为通过。

---

## 6. 开发协作约定

- 改源码前备份、查编码、读调用方；版本按 SemVer 升 `project.versionRevision`，并同步 CHANGELOG（每步一条）。
- 关键改动交付前做独立对抗审查；审查疑点要可复现，误报也记录撤回。
- 「源码已改 / 已保存 / 编译零错误 / 链接 / 运行 / 功能通过」是六种不同事实，分别举证。
- 工程经验、踩坑与迁移方法沉淀在技能 **`ide-ai-assistant-engineering`**（`.dsh/skills/`），新任务开始前先读它的分册路由。

---

## 7. 已知边界

- 测试 mock 只替代模型决策，不保证每种真实模型/端点都按同样顺序调用工具；现场问题以实际请求诊断（面板活动区的事实行）为准。
- 思考模型的 opaque 签名块在多轮工具往返中的完整保留尚未全部覆盖。
- 部分宿主行为随 twinBASIC 版本变化，跨 BETA 版本需要重新验证，不能拿旧结论套新宿主。