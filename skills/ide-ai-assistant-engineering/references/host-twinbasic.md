# 宿主集成、WebView与twinBASIC陷阱

本分册由主助手以完整变更记录、多个开发会话与当前关键源码核对后整合。历史观察覆盖 twinBASIC BETA1044/1045 并已适配 BETA1052+；未经目标宿主探测，不要外推为所有IDE、所有VB版本或长期稳定SDK契约。引用版本别名见[来源](sources.md)。

## 1. 先确认谁在加载、编译、保存

### 1.1 插件基本形态

TbAi案例是Standard DLL，入口`tbCreateCompilerAddin(Host) As AddIn`返回实现AddIn的对象，Host提供Toolbars、ToolWindows、ActiveEditors、CurrentProject、FileSystem、KeyboardShortcuts等能力。开发时应读目标SDK准确声明，不能猜枚举、事件签名或导出装饰后的名字。

- DLL分win32/win64安装；宿主编译器架构与插件架构应匹配。
- `.twinproj`内嵌Sources与Settings。改外部`.twin`后直接构建旧容器，会编出旧代码。
- 开发期`tbbuild.mjs`通过CDP驱动IDE；不等于可在客户端随便运行的原生CLI编译器。
- `GetModuleFileNameW(0)`在add-in中取得的是编译器进程，可能位于`<IDE_ROOT>/bin`，不一定是用户可见IDE exe。配置位置需根据实际进程验证。
- 模型路由、宿主IDE、开发Harness是三层不同系统；用户说“最新插件”时先问清被检查对象。

来源：C-V0.1.0、C-V0.1.1、C-V0.2.30；`Entry.twin`、`mConfig.ExeFolder`、项目根`sync-build.ps1`。

### 1.2 构建过程的正确证据链

```text
工作源与Settings
  → 导出工程容器
  → 回灌本次源与Settings
  → import回容器
  → 构建架构A
  → 检查exitCode、JSON报告、新产物
  → 立即复制/保存A产物
  → 构建架构B并重复检查
  → 核对安装路径、架构、版本、当前产物哈希
  → 重启对应IDE并验证真实加载
```

构建可能共用临时槽位，下次构建会清空前次输出。逐架构串行构建并及时复制；不能两次build并行后再去同一临时目录找产物。版本Settings也要回灌，否则日志版本正确而DLL资源仍旧。[C-V0.2.7]

### 1.3 「改了窗体，源码却没变」与「取不到工程列表」

两条都是**宿主语义**问题，不是插件 bug：

- **窗体改动与源码同步是两条路径**。设计器里的属性改动由宿主在**保存并编译**时回写 `.tbform`；`.twin` 源码（类声明、事件处理器）**不会**因为改了控件属性而自动变化。因此「改完窗体，Form1.twin 里没看到变化」是**预期行为**，不是失败——除非事件代码本身被写了。
  - 反过来：删控件后源码里的成员声明与事件处理器**仍会留着**（宿主没有清理逻辑，见 10.4），这是**需要处理**的残留。
  - 结论：**窗体属性 ≠ 源码文本**。两条路径要分开验证，不能拿源码不变来否定设计器改动。
- **工程列表要向宿主要，但先确认要的是哪个"工程列表"**：开发期构建脚本（`tbbuild.mjs`）的工程、IDE 当前打开的工程、以及某个目录里的 `.twinproj` 文件，是三个不同的集合。用户说「取不到工程列表」时先确认是哪一种。
  - 宿主侧可用 `host.CurrentProject` 取当前工程与 `host.FileSystem` 取文件系统；插件若要做「当前工程」相关功能，应以 `CurrentProject` 为准，而不是自己扫描目录。

构建哈希受时间戳/非确定元数据影响时，不同哈希不能单独证明源不同。安装验证使用**同一次实际report.built产物**与安装文件比对，而不是要求跨重建哈希永远相同。

保护用户：不要结束全部IDE实例；仅关闭自己启动且核对过PID/路径的测试实例。占用的用户DLL不能强行替换或杀进程释放；请求用户保存并关闭，或先完成构建、延后安装。

## 2. BETA1044元素事件崩溃与安全桥

### 2.1 已证实的故障指纹

点击任何add-in元素后，处理器效果可能已执行，但随后出现`NATIVE EXCEPTION: ACCESS_VIOLATION`、`$00000000`、`restarting from MEMORY`。空处理器仍崩，工具栏与快捷键不崩，这组对照把故障缩到宿主job回调收尾，而不是业务逻辑。

历史通道：

| 通道 | 宿主调用形状 | 当次观察 |
|---|---|---|
| 工具栏、快捷键、OnClose | `sendJobInfo(threadJobs,threadJob)` | 正常 |
| 元素AddEventListener | 额外带element/event信息的4参job | BETA1044崩溃 |
| 纯页面JS事件 | 不回插件原生元素事件 | 可用 |

不要把“处理器不抛异常”当没有宿主崩溃；监听完整DEBUG CONSOLE backing data，而非只抓可见几行。升级宿主后重新跑空处理器对照，规避层不能永久当稳定API。[C-V0.1.3]

### 2.2 规避模式

```text
页面委托click/keydown/change
  → 本pane隐藏input：action | argument | sequence
  → 只响桥专用快捷键回调（安全job）
  → 插件ReadBridge按seq去重后分发
  → AddinTimer 150ms轮询同一邮箱兜底
```

- 控件动作由唯一id映射，动态添加行自然被根委托监听覆盖。
- 门铃必须是合法真实按键，例如单个字母组合；`TBAI`不是按键。
- 只调用专用桥回调，不能遍历所有addinKeys，否则会意外执行TogglePane等动作。
- Timer与快捷键读取同一seq，避免双执行。
- 参数包含分隔符时要编码或换成有schema的结构化邮箱；不得把桥参数当代码eval。
- `BridgeBusy`要在异常路径清回；关闭Pane要停止Timer并释放元素引用。
- 数据通道与用户动作分开。0.2.63曾为布局另设邮箱；该方案已随0.2.64撤销，此条仅保留“不同用途不共用同一通道”的通用原则。
- 页面内部`addinKeys`属于兼容风险，Timer是兜底；新宿主如果两者都失效，应报能力缺失而非无限等待。

## 3. DOM属性、样式和ShadowRoot不是同一种东西

### H01：输入框全塌成细线

- **症状**：select正常，text/password/number都是细线。
- **根因**：把`type`值当成标签，创建了`<text>`等未知元素。
- **修法**：标签用`input`，再设置type；select单独创建。
- **断言**：真实tagName、input.type、宽高、可输入，而不只判断id存在。
- **来源**：C-V0.2.3。

### H02：Properties不是HTML attribute

`Properties.dataAction`会成为JS属性，不是`data-action`；`Properties.list`也不一定设置引用attribute。需要attribute时由页面`setAttribute`验证，不能仅从插件赋值语句推断落地成功。

CSS要经`.Properties.style.overflow`等路径；漏掉`.style`可能静默无效。`fontFamily`不能塞颜色token，批量替换需按属性语义核对。[C-V0.1.3、C-V0.2.7、C-V0.2.20]

### H03：Root布局被IDE覆盖

IDE显示工具窗时把Root display改为block，Root上的flex失效。使用：

```text
Root：block，height 100%（宿主拥有）
  Shell：flex column，height 100%，min-height 0（插件拥有）
    TopBar
    ChatView：flex 1，min-height 0
      Answer：flex 1，可滚动
      Composer：自然高度
    SettingsView：独立滚动
```

容器在构建期预建，后续附件chip插进指定容器，不临时追加到Root末尾。断言实际computed display/overflow、composer与附件行矩形、窄窗口可达性。[C-V0.1.7、C-V0.1.8]

### H04：菜单出现滚动条、内容却看不见

ShadowRoot不是Element，没有getBoundingClientRect；视口clientX/Y不能直接当局部absolute坐标。TbAi采用document.body中的fixed菜单，按视口钳制，再用document查询/关闭；挂载作用域和查找作用域一致。

页面点击外部用`composedPath()`，不能仅依赖retarget后的event.target。先关菜单再执行可能抛错的剪贴板动作，避免异常留下悬浮层。[C-V0.2.1、C-V0.2.19、C-V0.2.42]

### H05：改文字把按钮删掉

父容器innerText会移除所有子节点；欢迎块、气泡复制按钮因此丢失。把文本与复制按钮分为兄弟节点，只更新文本子元素。折叠details内容核对textContent，不能因innerText为空就判数据未生成。[C-V0.1.6、C-V0.2.36、C-V0.2.44、C-V0.2.55]

### H06：主题深色下白底浅灰字

不猜`--background-color`等变量。读实际主题token与computed style；twinBASIC当次提供的是`--themeAddin*Color`。输入底、字、边框一起配对；字体继承宿主，不能用颜色token替代字体。

当次深色正文对比度8.35:1，输入框6.78:1；只是历史证据。新项目需分别测浅/深主题、禁用态、hover、选中态与滚动内容，不照抄固定RGB。[C-V0.2.7]

## 4. 三层字符串转义与脚本注入

层次必须逐层验证：`VB字面量 → 生成的JS源码 → JS运行时字符串/regex`。

- VB用双双引号表示一个双引号；反斜杠通常不是VB字符串转义。生成JS的`\n`不要凭JSON展示层再多转义一次。
- 0.2.9曾把端点多行文本当一行，根因是JS拿到字面反斜杠+n而非换行。
- 0.2.63实测宿主设置script.innerText会合并换行；首行`//`把后面整个IIFE注释掉。用block comment，再做移除全部CR/LF后的语法解析。
- 维护独立可读JS，再生成twin字符串模块。反解时只还原VB双引号，不用JS JSON parser重解释反斜杠。
- regex转义疑点必须直接用真实源执行。例如`30%`、`320px`分别测试；0.2.63审查曾把展示转义当源码问题，执行后撤回误报。
- 语法检查不证明脚本已运行。核对实际注入文本长度/开头/结尾、运行标记、捕获具体异常；id存在不代表脚本初始化成功。

## 5. twinBASIC/VB数值与对象陷阱

### L01：集合里所有对象变成最后一项

循环中的`Dim item As New T`不是“每次循环自动构造新实例”。先声明，每次构造时显式Set：

```vb
Dim item As AiToolCall
For i = 1 To count
    Set item = New AiToolCall
    item.Id = sourceId(i)
    calls.Add item
Next
```

断言至少两个不同输入保留不同Id/Name/Arguments，且不是同一引用。这个坑曾影响JSON pair、端点创建、工具调用、assistant/tool消息；不能只修第一次出现的位置。[C-V0.2.6、C-V0.2.8、C-V0.2.54]

### L02：空对象保护仍抛错误91

`And/Or`不短路。`If x Is Nothing Or x.Prop <> wanted`仍会访问空对象。拆开：

```vb
If x Is Nothing Then Exit Function
If x.Prop <> wanted Then Exit Function
```

对象赋值/函数返回在有疑点时用显式Set；不要把历史某个对象初始化触发91泛化为所有初始化语法一律不能用，应最小复现当前编译器行为。[C-V0.2.39]

### L03：ASCII过，中文Overflow

UTF-8字节位运算后可能仍是Byte类型；乘64/4096在中间结果就溢出。先`CLng(byte)`再运算，最后转换目标类型；检查码点和缓冲区边界。

必须覆盖ASCII、两/三/四字节、中文、U+00B7、补充平面、截断与非法序列。现有手写decoder不等于严格Unicode验证，移植时优先成熟解码器并明确错误策略。[C-V0.2.32、C-V0.2.37]

### L04：真实3 errors变0 errors

twinBASIC特定调用中，把类字段直接作为ByRef输出，临时值没有copy-back，结果对象保留默认0。先读到局部变量、检查字段存在与类型，再显式赋给结果字段；同时将原始错误数与最终对象反查一致。

缺失/解析失败不是0；不能以默认值表示“未知”。测试必须包含明确非零诊断，再修成0，而非只测健康工程。[C-V0.2.56]

### L05：变量作用域与结构

- 同一过程不同分支/循环也可能重复Dim，触发TB5134；名字必须按实际过程级作用域核对。
- 局部`Dim ModelChip`遮蔽类字段，后续更新字段永远Nothing。
- 类放文件级，不能嵌Public Module；模块内引用类用裸类名。
- 动态Byte数组采用声明后ReDim；句柄/指针用LongPtr核对双架构；不要靠Integer容纳大值。
- `LOF(f)`传文件号变量而非`#f`；不支持的Continue语法用明确控制流替代。
- Collection元素类型不匹配时先最小探针；TbAi附件字符串集合改为索引+CStr，不可据此宣称所有For Each都不可靠。

来源：C-V0.1.6、C-V0.1.8、C-V0.2.24、C-V0.2.32、C-V0.2.38。

## 6. 工具窗口的关闭、重建与持久化

### 6.1 关闭不是Visible=False

稳定ID可用于宿主持久化，但不保证关闭后原对象仍可复活。TbAi观察到关窗后旧ToolWindow的Visible=True无错也无显示，故OnClose清引用，工具栏在Pane为Nothing时重建；同ID重复Add又可能返回已清空的现存窗口，所以加载时只建一次。[C-V0.1.2、C-V0.1.3]

关闭前清理异步编译任务、Timer、隐藏字段；重建后引用与监听重新绑定。识别窗体设计器与CodeEditor，不能把ActiveEditors(0)一律当源码。[C-V0.2.41]

### 6.2 不复用失败的0.2.62方案

只删除suggestedWidth/Height后，真实鼠标改大再关窗重开，仍回200×100，还失去可用默认大小。这一版本实验未交付并回滚；不能拿“未改尺寸时重开大小相同”的测试当成功。[C-V0.2.62]

### 6.3 布局持久化：先用宿主原生能力，再考虑自建

TbAi依次试过三种做法，结论是**优先使用宿主的“将当前面板布局另存为…”**，不要自建pane布局记忆：

| 尝试 | 做法 | 实测结果 | 结论 |
|---|---|---|---|
| 0.2.62 | 只删suggestedWidth/Height | 真实拖大后关闭重开仍回200×100，且失去可用默认大小 | 未交付，已回滚 |
| 0.2.63 | 独立记录+局部dock恢复+关闭ack | 自动化helper构造的停靠用例全过，但**真实六点拖动后重开仍浮动** | 用户决定撤除 |
| 0.2.64 | 撤除全部专用布局代码 | 交由IDE原生布局另存 | 布局存储原则保留，0.4.1补面板固定与重绑定 |
| 0.4.1 | 自身×固定防护+同项目单次原生重绑定 | 原生保存/恢复与重启真机通过 | 不存布局；恢复会开始新聊天，单独卸载未测 |

可迁移教训：

1. **宿主通常已经提供布局保存/恢复**（twinBASIC：窗口 → 面板布局 → 将当前面板布局另存为…）。先查宿主能力，再决定是否自建；自建会同时承担宿主内部结构漂移、锚点消失和重排其他窗格的风险。
2. **测试oracle必须包含用户真实操作路径**。0.2.63的停靠用例用宿主helper直接构造DOM分组，等价于“自己把窗格放进窗格”，没有走标题栏六点拖动的真实路径；helper绿灯不能证明用户操作可用。真实路径必须包含：命中拖动柄 → 宿主drag事件 → 宿主完成停靠 → 关闭重开 → 重启。
3. **六点拖动期间宿主会临时把窗格移出页面**。此时插件若把“节点不在文档中”当作窗口已销毁并停止监听，就再也记录不到随后的停靠结果。监听生命周期要区分“宿主正在搬运”与“窗口已关闭”。
4. 自建布局至少要处理：浮动矩形、停靠轴与相邻锚点、同组兄弟比例、锚点消失的降级、写入失败重试、关闭时序与节点重建；若做不到这些，宁可交给宿主。
5. 宿主没有原生能力时，再评估自建，并把上述每一条写成独立回归断言。

### 6.4 原生布局保存不等于插件正文自动恢复

TbAi 0.4.1在BETA1045复现：关掉面板后加载保存布局，只恢复AddIn Panel / (currently unavailable)占位。固定开关只隐藏自身×、保留拖动缩放，布局恢复还需受限的原生同ID重绑定；不能依赖运行时ID稳定，也不能把卸载后残留注册当成插件活着。最终原生恢复会取消在途任务并开始新聊天；只在同项目、已固定时单次重建，退出与关工程须单独真机验收。完整失败方案、审查边界与55/0证据范围见[固定面板专项](pane-pin-native-layout.md)。不自建布局保存的原则未撤销。

## 7. 最小诊断顺序

1. 看确切模块/阶段/原始错误，不用UI“没反应”直接归因模型。
2. 做最小对照：空事件处理器与工具栏；ASCII与中文；设计器与代码编辑器；静态id与实际节点。
3. 读取计算样式/矩形/实际请求/原始诊断，不只看截图或状态行。
4. 生成源解码回真实JS，验证注释/换行/regex，再看宿主执行标记。
5. 找上一版能跑的副本做局部diff，编码差异先识别后再语义比较。
6. 修复后验证真实后置条件和资源清理；清理失败不宣称通过。

## 8. 宿主迁移门禁

| 能力 | 新版本必须重测 |
|---|---|
| AddIn入口/SDK | 导出、接口签名、平台位数与加载结果 |
| 元素事件 | 空回调是否仍崩、桥门铃是否仍有效 |
| DOM | Root被改哪些style，属性袋是否仍为property语义 |
| 脚本 | 实际注入文本是否保留换行，加载时序/重复安装 |
| 代码编辑 | 活动编辑器类型、虚拟路径、Text/SelectedText与实际buffer一致 |
| 诊断 | request id、docVersion（含0兼容性）、compile generation、进度条状态与部分源增量稳定 |
| 窗口 | close/hide、内部header/container、浮动位置、dock helper |
| 部署 | 最终容器、Settings、各架构产物与真正加载路径、最高可用BETA版本自动探测 |
| 设计器 | 最低版本号（如`>= 1045`）、`customControlsArray`动态工具箱、`addControl`等页面函数签名、提交路径、保存命令、CLSID表 |

测试与交付细则见[测试与发布](testing-release.md)，通用安全边界见[主Skill](../SKILL.md)。

## 9. 设计器对象模型：AI 自动创建窗体控件

**历史范围提示**：本节保留0.3.0最初三类实现与证据，不能用作当前能力清单。0.3.1–0.4.0已扩到顶层20类、Frame与标量编辑；schema/实现差异、Text未测及新旧产物证据边界见[原生窗体工具专项](native-form-tools.md)。

宿主页面把窗体设计器暴露成JS函数时，**优先调用宿主自己的API**，不要逆向窗体
文件的二进制/JSON格式，也不要依赖运行时控件创建API。

### 9.1 twinBASIC BETA 1045 的实测结论

| 路线 | 判定 | 证据 |
|---|---|---|
| 运行时 `Controls.Add(ProgId, Name, Container)` | **未验证可用；0.3.0 不支持此路线** | 早期记录有运行时 `0x80004005`、回调未完整完成，同时多次记录进程 `alive=True`；原始 proof 未保留，不能证明进程终止或“硬崩溃”。集合属性只读也不代表没有 Add 方法 |
| 手工改 `.tbform` JSON | 可行但绕远 | SDK 的 `File.Text`/`File.Data` 写入是 `[Unimplemented]`；`.tbform` 在IDE里是图形设计器、不是 `CodeEditor`，工具链够不着 |
| `toggleFormDesign()` | 拿不到JSON | 它切到的是窗体的 `.twin` 代码伴生文件 |
| **宿主原生批量创建 → `undoPoint`** | **0.3.0 已端到端验证** | `deserializeControls` 内部调用 `addControl` 并维护 fullForm 同步，三类控件经保存/重开及独立运行验证；见下 |

### 9.2 完整链路

```text
read_form → 独立请求/状态邮箱 → AddinTimer 异步轮询（不在插件回调中等待）
  → 当前工程 Sources 下准确的同名 .twin / .tbform，拒绝只读目标
  → 设计器实例 e = node.openEditorNode.domContainer.globalVars
  → 等 fullForm、idle、独立 state/live 快照与版本稳定至少 750ms
  → 读取伴生源码和控件；宿主持有一次性 token
add_form_control（一次一个根 Form 直接子控件）
  → 重查 token/工程/root/路径/编辑器/版本/源码/双快照/action baseline
  → deserializeControls(e, JSON.stringify([props]), e.designer, true, false, false)
  → undoPoint(e)，等待原生批量回包和 pendingUndoPoint 完成
  → 校验 state/live 和新增控件；去掉新项后与读取时 live 快照比较
  → 插件 Project.Save → 表单保存/version + 新鲜源码编译诊断
```

原生 `executeIdeCommand('tbProject_SaveAllChanges')` 是早期探针采用的保存入口；0.3.0 页面桥
不保存、不编译、不运行用户程序，保存由插件现有闭环负责。
固定设计器 CLSID：CommandButton `{33AD4EF0-6699-11CF-B70C-00AA0060D393}`、
TextBox `{33AD4EE0-6699-11CF-B70C-00AA0060D393}`、ListBox `{33AD4F10-6699-11CF-B70C-00AA0060D393}`；
支持的根 Form 为 `{33AD4F38-6699-11CF-B70C-00AA0060D393}`，不是新增工具类型。
旧稿 TextBox/ListBox 标识错误；不要泛化“运行时 CLSID 减1”或据此推导其它类型。Frame在0.3.0未开放，后续已加入受限支持，当前边界见新专项。
原项目回查路径（不随技能分发）：`TbAiAddin/Sources/FormBridge.js`、`TbAiAddin/Sources/mFormTools.twin`。

### 9.3 必须记住的提交与序列化陷阱

1. **`state.item.form` 存在不是完整 ready 条件**。初始化反序列化可冲掉过早新增的控件；
   0.3.0 等 fullForm、idle 和快照/版本稳定至少 750ms，并用原生批量入口，不改 IDE 选项强行继续。
2. **提交区别在接收处理器，不是有没有 form 参数**。`onSignificantChange(e)` 确实携带
   `form:serializeForm(e)`，但接收端不更新 `state.item.form` / 撤销栈，不能代替
   `undoPoint(e)` 的原生 `onChanged`。fullForm 中还有批量回包与 `pendingUndoPoint`，调用返回不等于提交完成。
3. **独立绑定 state/live，不抹掉默认值差异**。live 可补齐读取前 persisted 中省略的原生默认值，
   每个显式字段仍须相同；读取时保存两份快照，写前分别重查，写后去新项与原 live 比较。
   只归一化 `Picture` / `DisabledPicture` / `DownPicture` / `MouseIcon` / `DragIcon` / `Icon` / `Palette`
   的空 `[]` 与 `""`，不能把非空媒体、几何、顺序或任意属性当默认值忽略。
4. **创建、提交、落盘不同**。`e.allControls` 只反映 live 内存；提交还需 state，保存还需 dirty/version
   和工程保存完成，编译还需新鲜诊断。
5. **ListBox 默认整数行高会调整像素高度**。实测请求72px可变69px；0.3.0 给新建 ListBox 设置
   `IntegralHeight=False` 实现精确像素，不改变既有控件。设计器使用 px，运行时按宿主 ScaleMode 转为 twips。

### 9.4 插件能否够到宿主页面函数

**能。** Shadow DOM 不创建新的JS realm，插件注入到工具窗口影子树里的脚本与宿主
主页面共享全局作用域。已实测：在TbAi面板影子树内注入的脚本可直接调用
`addControl` / `undoPoint` / `serializeForm` / `fs.tree`，并成功创建控件。
因此插件现有的"页面脚本 ↔ 插件"桥（如TbAi的 `mCompile.BridgeScript` 双input
通道）可以直接复用，不必新增宿主侧通道。

### 9.5 0.3.0 落地的安全约束与证据边界

- 仅支持 BETA1045 普通 Windows 根 Form 的直接子控件：CommandButton、TextBox、ListBox。
  固定 CLSID，不接受模型指定 CLSID、任意JS/HTML或其他命令；Frame、嵌套容器及其他类型未开放。
- `read_form` 真读准确同名源码/设计器并创建宿主 token；只读目标、跨工程、包/引用、遍历路径拒绝。
  `read_file` 只读源码不能授予表单创建权限。GUID须验证 source 无括号与表单有括号的规范化一致性。
- 一次性 token 绑定工程/root/节点/编辑器/模型身份、版本、源码和独立 state/live 快照。
  模型HTTP前捕获 action baseline，投递、页面副作用和自动保存前检查；取消/换操作不能在模型返回后偷跑。
- 表单工具每次单独调用；混合/并行批次整批拒绝、逐 call-id 反馈；request-id终态去重。
  取消/超时后不自动重试或盲Undo，已修改/结果未知必须明确。表单走IDE原生撤销，不复用源码专用AI撤销按钮。
- 名称为1–64字符ASCII标识符并检查控件/源码重名；`left/top` 0–8192px、`width/height` 1–4096px整数，
  文本最多2048字符（ListBox不支持标量text）；最多512控件、源码128K字符、表单1Mi字符，结果缓存与请求ID有上限。
- 原项目真实工具E2E路径：`.scratch/theme-probe/results-form-030/form-030-1795700187614-17700/summary.json`，
  记录六次调用、三次保存/新鲜零错误反馈、三类控件落盘与重开保持；那一轮不运行用户程序。
  独立运行证据路径：`.scratch/theme-probe/runtime-030/runtime-030-20261126T134151874Z-d952f546/summary.json`，
  则新鲜链接并运行隔离副本，验证中文UTF-16、几何、列表AddItem，再对自有PID按钮发
  `SendMessageTimeout BM_CLICK`，得到 `CLICK_OK=1` / `clickVerified=true`，确实触发事件。
  两类证据不能混为工具自动运行用户程序，也不外推为所有版本/异常路径都已通过。

## 10. 宿主内部机制实测（BETA1045，0.4.9–0.4.26 期间）

> **§10 是 §9 的事实补充**：§9 讲设计器对象模型怎么用，§10 记宿主内部「哪些属性写得进去、哪些是派生的、控件清单从哪来」——后者是扩展工具能力前的必读项。对应的产品侧做法与踩坑见[窗体工具演进](form-tools-evolution.md)。

本节记录**宿主内部的事实**，不是插件的做法。它们容易被「看起来应该这样」误导，每条都经过真机探针。

### 10.1 控件清单是运行时推送的，按工程而变

- 实时清单在运行中设计器的 `customControlsArray`（项：`{clsid,name,package,nameSort,isWindowsControl}`），由 IDE 通过 `formDesigner_updateControlsList` 推送；主页面保留 `latestCustomControls`。
- **随工程引用的包变化**：真机工程实测 **33 项**（其中 **25 项来自 VB 包、8 项是宿主提供的 Windows 公共控件**：ImageList/MonthView/DTPicker/TreeView/ProgressBar/Slider/UpDown/ListView），另一个只含 VB 包的工程夹具为 **25 项**。
- 打开设计器约 2 秒后清单完整，不随时间增长。
- **别用 IDE 源码里的工具箱排序表当清单**：那是 VB 包的硬编码投影，会让你误判「宿主没有 Slider/ProgressBar」。

### 10.2 Anchors 是派生属性；Dock 写不进去

- 宿主按控件**当前位置**算锚点：控件在左上角 ⇒ `Anchors.Left/Top` 为真、`Right/Bottom` 为假。写入 Anchors 对象会被覆盖。
- `changeProperty(ctl,'Dock',…)` 无效（仍是 `vbDockNone`）；走宿主自己的三步路径（`changeProperty` + `syncDesignerControlToProperties` + `doAnchoringAdjustments`）**仍无效**。
- 宿主自己设置 Dock 的代码在属性面板提交路径里，并且 Dock≠None 时会触发 `doAnchoringAdjustments(e,t.parentElement,true)`。
- 结论：**布局只能靠位置**；而位置应由插件按语义算，不要指望模型算像素。

### 10.3 枚举属性存的是名字

- 真实窗体 JSON 里：`"Alignment": "vbLeftJustify"`、`"BorderStyle": "vbNoBorder"`、`"VerticalAlignment": "vbVerticalAlignTop"`。
- 数值枚举（`Enum BorderStyles` 的 `BDR_RAISEDOUTER=1` 等）是**另一处定义**，与窗体里存的字符串不是一回事。
- IDE 源码里 `changeSelectedControlsProperty(e,"Alignment",0)` 用的是数字，但那是**宿主内部按钮路径**，不是可写的属性格式。

### 10.4 删除路径与源码残留

- `deleteControl(designer, node)`：拒绝删设计器/容器本身；打 `isDeleted`；移除拖拽点；`changeProperty(e,t,"_removeControl","true")`；从 DOM 移除；`doAnchoringAdjustments`；更新选择器与 `selectedControls`。
- 宿主批量删除：`doLayoutChanges(()=>{prepareForMultipleChangeProperties(e); e.selectedControls.forEach(t=>deleteControl(e,t)); handleMultipleChangeProperties(e);})`，随后 `refreshPendingControls(e)` 与 `undoPoint(e)`。
- `_removeControl` 在 IDE bundle 里**只有一处**（删除时的标记）——**没有任何源码成员清理逻辑**。

### 10.5 按名索引的规则

- 宿主 `getControlByName(e,t)` 取 `e.allControlsByLowercaseName[t.toLowerCase()][0]`：**同名合法，宿主取第一个**。
- `allControlsByLowercaseName` 在删除后可能**残留过期项**（按名索引与控件表不一致）。

### 10.6 设计器网格的真实位置

- 开关与尺寸在**窗体自己的** `__IDEOptions`（`alignToGrid` / `gridWidth` / `gridHeight` / `showGrid`），随工程保存。
- 从 designer 对象读该开关**不可靠**（不同上下文拿不到）；从已捕获的状态树读才稳。
- 开启后宿主会把位置吸附到网格线（实测 27 → 50，网格 10）。

### 10.7 宿主不暴露设计器路径（COM 侧）

- `host.ActiveEditors` 在 BETA1045 **不暴露窗体设计器的 `Path`**；页面侧 `openEditors.getOpenEditors()` 返回无 path/text 的**空壳对象**。
- 可用判据是工程树：`.tbform` 节点存在 `openEditorNode.domContainer.globalVars` 即该设计器已打开。

### 10.8 页面注入的两条硬约束

1. 注入脚本**不能用 `//` 行注释**——注入时换行被压平，行注释会吃掉后续代码。用 `/* */`。
2. 注入到影子树的脚本与宿主主页面**共享全局作用域**（见 9.4），因此宿主的内部函数（`deleteControl`、`doAnchoringAdjustments`、`controlSnapToGrid` 等）都可以直接调用——但**能不能调用 ≠ 会不会生效**，仍须实测。

来源：0.4.9–0.4.26 的真机探针与 E2E（`.scratch/theme-probe/probe-*.mjs`、`verify-*.mjs`）；证据位置与逐条结论见产品变更记录。

## 11. 0.4.45–0.4.52 宿主集成与交互增补（BETA 1045/1052+）

1. **宿主版本门控下限与工具箱动态解析（`0.4.47–0.4.48`）**：
   - `FormBridge.js` `readiness()` 不再用精确正则锁死 `1045`，改为提取 BETA 版本号检查 `>= 1045`（兼容 `BETA 1052+`）；构建流水线同步按最高 BETA 目录自动探测。
   - 内置常用控件从 20 类扩充到 **31 类**（含 Common Controls 与 `WebView2`），优先从实时 `designer.customControlsArray` 按名动态解析；未启用 Common Controls 包时返回明确引用引导。
2. **编译诊断协议对 `docVersion = 0` 与增量静默的兼容（`0.4.50`）**：
   - 核实 IDE `event_textDocument_publishDiagnostics` 会下发 `docVersion === 0`，且多文件局部编译或纯窗体编辑不会重推未改动文件；编译桥须结合 `servicesOK`、`statusProgressBar` 隐藏、无 `g_SessionFilesystemTransactions` 及跨请求 `q.id` 隔离的稳定计时（详见[异步流式、防误停与交互演进](streaming-resilience-ux.md#3-编译桥-30-秒死锁修复与自动修复防误停0450)）。
3. **数据目录统一与纯 DOM UI 控制（`0.4.46, 0.4.49, 0.4.51–0.4.52`）**：
   - `TbAi.ini`、`TbAiHistory.json`、`TbAiHistory.attachments` 迁至 `%APPDATA%\twinBASIC\`（替代编译器或安装目录 addins 根）。
   - 流式推理 `<details>` 默认折叠且防滚动抖动；Markdown 改用纯 DOM 节点渲染并保留隐藏 `tbaiRaw_` 供原样复制（保护 VB 下划线标识符）；主按钮借 `SendButton.Properties.value = "running" | "idle"` 与页面端 `syncSendButton()` 协同，支持无草稿点停止、有草稿输入即时切回蓝发送并通过 `ActionBaseline` 同步避免误触 `FormActionChanged` 中断。


