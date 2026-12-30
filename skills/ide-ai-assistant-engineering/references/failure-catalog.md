# 故障速查与不应再走的捷径

先按症状定位证据，不按错误文字猜结论。本表只索引案例，具体安全流程见[主Skill](../SKILL.md)、[宿主分册](host-twinbasic.md)、[工具与网络](agent-network-safety.md)、[配置语义](configuration-ux.md)和[测试发布](testing-release.md)。版本来源见[sources.md](sources.md)。

## 1. 宿主、界面与构建

| ID / 症状 | 首查证据与根因 | 正确修法/断言 | 禁用捷径与来源 |
|---|---|---|---|
| F01 改源后报错行号完全不变 | 实际构建容器内嵌旧源 | Sources与Settings都import，导出反查 | 不反复改同一段语法猜；C-V0.1.1、0.2.2 |
| F02 日志版本新，DLL资源旧 | Settings没回灌进容器 | 核对内嵌Settings与FileVersion | 不只看脚本打印版本；C-V0.2.7 |
| F03 win32输出下一轮消失 | 两build共用槽位 | 每架构串行构建并立刻保存report.built | 不并行后再找最新文件；C-V0.1.1 |
| F04 安装后看不出变化 | 旧IDE仍加载旧DLL/装错目录/架构 | 本次产物与安装文件对应，重启后真加载 | 不杀全部用户IDE；C-V0.1.1 |
| F05 点击任一元素后native exception | 空处理器与工具栏job对照 | BETA1044页面委托+专用门铃/Timer | 不用业务catch掩盖宿主回调崩溃；C-V0.1.3 |
| F06 面板显示但全部按钮无反应 | Bridge初始化阶段错误/非法快捷键 | 分阶段debug，合法按键，确认script/邮箱/doorbell | 不吞BuildPane错误；C-V0.1.6 |
| F07 响铃反而隐藏pane | 调了所有addinKeys连带TogglePane | 只调桥专用键 | 不遍历全局回调；C-V0.1.3 |
| F08 控件id存在但输入框细线 | type被当成tag | 真input+type，检查矩形与交互 | 不仅加height遮问题；C-V0.2.3 |
| F09 data-action/list选择器无值 | 属性袋写JS property非attribute | 页面setAttribute或id动作表 | 不猜property自动转HTML attr；C-V0.1.3、0.2.20 |
| F10 输入条悬空、底部大空白 | IDE把Root flex改成block | 内层Shell flex、min-height0、滚动断言 | 不反复加margin补视觉；C-V0.1.7 |
| F11 附件总跑输入框下面 | 点击时追加Root末尾 | 构建期预建指定容器 | 不动态乱append；C-V0.1.8/9 |
| F12 右键只出现滚动条 | ShadowRoot当Element、坐标系/挂载点错 | fixed+body+视口钳制，查询作用域一致 | 不提高z-index当唯一修法；C-V0.2.1 |
| F13 菜单项执行后菜单不消失 | body挂载却root查找，异常阻止close | 先关后执行、统一menuEl | 不只改点外部处理；C-V0.2.42 |
| F14 点外部菜单不关或又打开 | ShadowDOM retarget、mousedown/click打架 | composedPath排除opener，读取真实display | 不依赖过时布尔标记；C-V0.2.19 |
| F15 深色主题白底浅灰字 | 猜了不存在CSS token | 读实际themeAddin变量、算对比度 | 不修改用户主题文件；C-V0.2.7 |
| F16 批量修颜色后字体/滚动坏 | 字体写颜色token、overflow漏style | 逐属性语义审查computedStyle | 不全局一刀切；C-V0.2.7 |
| F17 更新回答后复制按钮消失 | 父innerText删除子节点 | 独立text子元素与button | 不向结构容器写整段innerText；C-V0.2.44 |
| F18 关窗后Visible=True无错无显示 | IDE已移除原ToolWindow | OnClose释放，按钮按固定ID重建 | 不拿旧引用不断show；C-V0.1.2/3 |
| F19 重开或重启布局重置 | close移除布局记录，默认建议不是记忆 | 优先用宿主原生“另存面板布局”；自建须覆盖真实拖动路径 | 不删建议宽高冒充修复；0.2.62/63自建方案已撤销，见C-V0.2.64 |
| F20 adapter脚本存在但API标记无 | script.innerText换行被合并，//吃代码 | block comments；反解/去换行parse/真实标记 | 不只node --check原JS；C-V0.2.63 |
| F21 布局改完立刻关只记旧位置 | 原生读邮箱晚于宿主销毁 | own close等待保存ack，限时后原关闭继续 | 不无限延迟关闭；C-V0.2.63 |
| F22 自动化helper停靠全绿但用户真实拖动后仍浮动 | 用helper直接构造DOM分组，没走标题栏拖动柄 | 回归必须命中真实拖动柄+宿主drag事件+关闭重开+重启 | 不用helper等价操作代替用户路径；C-V0.2.64 |
| F23 拖动过程中插件停止记录布局 | 宿主搬运时把窗格临时移出页面，插件误判为已销毁 | 区分“搬运中”与“已关闭”，不因暂时脱离DOM就停监听 | 不把节点脱离当窗口关闭；C-V0.2.64 |

## 2. 对象、配置与编码

| ID / 症状 | 首查证据与根因 | 正确修法/断言 | 禁用捷径与来源 |
|---|---|---|---|
| F22 新端点把第一条覆盖、GUID全同 | AsNew引用复用 | 每次显式Set New；不同对象/ID内容断言 | 不靠重命名掩盖对象bug；C-V0.2.6/8 |
| F23 改/删第二行却动第一行 | 重复ID+ById首匹配 | 修数据身份、绑定正确选中行，active先读后回写 | 不按显示名合并供应商；C-V0.2.12 |
| F24 清单看似叠在一起 | 实际只渲染当前摘要行 | 对比数据count与DOM行数、坐标 | 不无证据归因CSS；C-V0.2.9 |
| F25 清单多一条同名但少按钮 | 新列表保留旧摘要UI | 去旧控件和死引用，断言行数=数据数 | 不再增加第三份显示；C-V0.2.14 |
| F26 新建点刷新不变绿/没请求 | 保存先要求未选的model | 列模型仅校验连接字段，不结束new草稿 | 不延长超时；C-V0.2.47 |
| F27 models抓到274个但只显示1个 | datalist按当前input过滤 | 自定义可搜索全量列表 | 不怀疑API只返一个；C-V0.2.21 |
| F28 刷新后列表仍空/旧值 | 打开只过滤旧缓存 | 打开时先render最新数据再filter | 不靠多Sleep掩时序；C-V0.2.40 |
| F29 新建没保存也残留默认行 | 立即持久化占位 | draft提交或取消清理，刷新不误结束new状态 | 不只在保存按钮校验；C-V0.2.29 |
| F30 配置落到bin/addins | add-in在编译器进程 | 实测Exe路径并归到明确IDE根 | 不把可见IDE进程路径当当前进程；C-V0.2.30 |
| F31 内存圆点正确重启变? | ANSI Print写损 | UTF-8或ASCII转义，保存重启读回 | 不只检查UI内存；C-V0.2.30 |
| F32 U+00B7变Â·或方块 | ResponseText错误解码 | ResponseBody原字节UTF-8；显示ID分离 | 不只replace圆点留下Â；C-V0.2.32/37 |
| F33 英文正常中文Overflow | Byte位运算中间类型溢出 | CLng扩宽再位乘，Unicode矩阵 | 不归因模型或额度；C-V0.2.37 |
| F34 中文请求到服务端乱码 | Send字符串依ANSI | UTF-8字节Send、JSON解析值断言 | 不要求裸hex一定含原中文字节；C-V0.2.35 |
| F35 留空重开又有数值且请求仍发 | 空白仅保留旧值 | enabled/optional状态持久化，wire缺字段 | 不只改placeholder；C-V0.2.60 |
| F36 超时输入秒后倍数错/溢出 | UI和内部单位混用 | 显式秒↔毫秒转换与上界，旧值往返不变 | 不改字段名就假定语义；C-V0.2.59 |
| F37 历史越多变慢/内存增长 | O(n)索引/扫描被误称O(1) | 分页/偏移索引、限渲染、保留策略 | 不把“只存摘要”称恒定内存；C-V0.2.38 |

## 3. Agent、代码安全与网络

| ID / 症状 | 首查证据与根因 | 正确修法/断言 | 禁用捷径与来源 |
|---|---|---|---|
| F38 AI说读不到却UI有文件名 | 设计器不是CodeEditor/请求无源码 | 类型验证，捕获实际request与tool结果 | 不用VB6记忆捏当前源；C-V0.2.41 |
| F39 回答含伪XML工具标签且写坏源 | 没发tools、普通问答仍全文写入 | 结构化调用+宿主权限+纯回答不写 | 不继续扩关键词猜测；C-V0.2.50/51 |
| F40 连续read不写、结果全变最后工具 | AsNew alias+相位/去重错误 | 独立对象，read→write→read，状态版本签名 | 不只提高轮数或骂模型；C-V0.2.54 |
| F41 写工具未读就基于假内容编辑 | 缺read capability | ReadOk+path+text校验，再开放写工具 | 提示词不是安全边界；C-V0.2.52 |
| F42 撤销把A写入B | 当前编辑器与UndoPath未比 | path/AfterText双保护+独立有效标志 | 不盲恢复整段BeforeText；C-V0.2.53 |
| F43 真3 errors反馈却是0 | ByRef类字段copy-back丢失 | 局部解析+显式赋值+原快照反查 | 不把缺字段/默认0当成功；C-V0.2.56 |
| F44 保存后立即0 errors但代码仍错 | 旧diagnostic generation | request/project/version/allsource新鲜度 | 不只等稳定或固定秒数；C-V0.2.56 |
| F45 Save/Compile校验误拒当前源 | 虚拟路径prefix不统一/IDE格式化 | ResolvePath、精确白名单、窄格式容忍 | 不任意去空白“等价”；C-V0.2.56 |
| F46 新问题后旧修复继续写 | Enter绕过取消/旧Timer持有状态 | 所有发送入口统一取消旧会话，generation隔离 | 不只改发送按钮；C-V0.2.56 |
| F47 无修改也保存了用户dirty工程 | no-op被记Wrote | 结果实际before/after比较，无变更不setter/save | 不把工具调用=副作用成功；C-V0.2.56 |
| F48 HTTP0只剩笼统失败 | 原native错误被JSON解析路径丢弃 | 保留stage/code/脱敏detail，状态不改answered | 不称服务器返回HTTP0；C-V0.2.57 |
| F49 401文本含tool触发降级重发 | 错误关键词启发式太宽 | 400/422且明确tools原因，其他不降级 | 不用tool字样单独判断；C-V0.2.57 |
| F50 短提示200完整源码超时 | 路由/上游对完整请求等待 | 同body跨transport/代理日志有界对照 | 不用短请求证明全链可用；C-V0.2.57 |
| F51 超时被报连接失败/反向误报 | 只猜消息文本 | native12002/408504/typed timeout分类 | 不把所有status0称超时；C-V0.2.58 |
| F52 1秒设置却等约5秒 | 分阶段+底层重连非总deadline | 说明每阶段与应用总预算不同 | 不强称严格墙钟上限；C-V0.2.58 |
| F53 cancel按钮没立即中止HTTP | 当前同步Post阻塞 | 明确取消后续轮次，异步transport另设计 | 不杀IDE/原生线程充取消；当前源 |
| F54 看见思考档位却无推理文本 | provider不返可见reasoning | 只显示实际字段，能力按模型验证 | 不承诺完整思维链；C-V0.2.55 |
| F55 四协议builder存在但工具回合失败 | RawJson是OpenAI形状直接透传 | 每协议序列化assistant/result并往返测 | 不把UI协议下拉=全兼容；当前源 |
| F56 多轮气泡正常模型却不记得 | Send新建messages未加历史 | 验证实际messages，设计历史剪裁 | 不以UI回放证明模型记忆；当前源 |
| F57 read_form报invalid source path | 模型给了path但没被使用，空路径仍下发 | 优先级链：模型path→活动代码编辑器→已打开设计器的.twin→上次路径；解析失败给明确中文错误 | 不把空路径发给页面再让页面报错；C-V0.4.9 |
| F58 停在设计器标签时找不到源码 | COM `host.ActiveEditors` 不暴露窗体设计器的Path | 用工程树判：`.tbform`节点有 `openEditorNode.domContainer.globalVars` 即已打开；页面readiness发布openDesigners | 不靠COM枚举反查设计器路径；C-V0.4.11 |
| F59 target control node is not unique | 插件按数组顺序解析，宿主按名索引取第一个 | 三级匹配（类+几何→类→名字），优先宿主 `allControlsByLowercaseName[name][0]` | 不假定同名非法；C-V0.4.12 |
| F60 窗体工具被拒且回合死掉 | 提供条件与接受条件不一致；预算耗尽时撤下工具并结束回合 | 被提供就接受；预算耗尽则SaveOnly后继续循环 | 不用"未offered"当拒绝依据；C-V0.4.18–0.4.20 |
| F61 改动没保存就丢了 | 跳过编译检查时也跳过了保存 | SaveOnly（保存不索取诊断）后继续循环 | 不用跳过检查=丢弃工作；C-V0.4.20 |
| F62 本次请求没有可写的工具 | 读阶段不含窗体写工具；表单写使源码读失效而撤下工具 | 读阶段提供窗体工具；表单写与源码读解耦 | 不把"读过源码"当"写过的许可"；C-V0.4.21 |
| F63 模型不知道宿主有哪些控件 | 只按自己的白名单想控件 | 请求时读宿主 `customControlsArray` 注入系统提示 | 不用IDE源码里的工具箱排序表当控件清单；C-V0.4.22 |
| F64 写了Alignment/BorderStyle没反应 | 宿主按枚举**名字**存（"vbLeftJustify"），且不声明该属性的控件会静默忽略 | 用枚举名；逐控件校验属性存在性（问实时节点） | 不按数字枚举写、不全局放行；C-V0.4.23 |
| F65 字体刚写完读不到 | 属性写入是异步的，值要等编译回写 | 等编译完成再断言；不要立刻读状态树 | 不用"立即读到旧值"判定属性无效；C-V0.4.23 |
| F66 删了控件源码仍引用它 | 宿主删除只打标记，无源码成员清理 | 工具结果逐条列出残留源码行，由代码工具清理 | 不静默改源码；C-V0.4.24 |
| F67 设置页改一项另一个跟着变 | 先取证：重复id（按id命中第一条，C-V0.2.12）或 `As New` 别名（同一对象，C-V0.2.8）；也可能是遗留重复渲染行（C-V0.2.14） | 按**位置/对象身份**定位被点的那一行；写入侧保证id唯一，读取侧检测重复即自愈 | 不要笼统归因为"共享对象"；面板交互教训 |
| F68 Dock/Anchors写了没效果 | Dock改不动；Anchors是宿主按位置派生的 | 改为语义定位（align/row）+插件按真实窗体尺寸算坐标 | 不指望宿主写派生属性；C-V0.4.26 |
| F69 语义定位后验证失败 | 算出的坐标没回填进请求参数 | 计算结果回填，验证用同一组数 | 不用模型请求里的原始（缺失的）坐标比对；C-V0.4.26 |
| F70 改了FormBridge.js但DLL没变 | 作者源与生成镜像不同步 | 构建前重生成镜像并逐行比对，不一致即失败 | 不只改.js就跑旧DLL；C-V0.4.15（0.4.11 已先记录） |
| F71 注入页面的JS整段失效 | 注入的`//`行注释被换行压平后吃掉后续代码 | 注入脚本只用`/* */` | 不用`//`注释；宿主分册第4节 |
| F72 模型输出文本伪工具调用却被当回答结束 | 仅查结构化`tool_calls`而忽略正文中DSML/XML调用块 | 结构化优先→识别9种纯文本调用块→有界纠正1次并禁写历史 | 不解析不可信文本当工具执行；C-V0.4.28、0.4.32 |
| F73 冷打开源码或空文件触发误判空读 | 同步读取早于Monaco编辑器完成加载 | `BeginSourceRead`+`SourceReadTimer`有界轮询核验编辑器就绪 | 不拿未就绪空串当真正空文件；C-V0.4.33 |
| F74 `FindAnchor`误改第一处重复锚点或模型抄入行号 | 仅`InStr`首匹配，或展示行号`N: `混入内存底座 | `PopulateMatchMultiplicity`（>1处原子拒绝并报行号），底座保持无行号，`AnchorHint`纠偏 | 不靠提高轮数掩盖模糊锚点；C-V0.4.44 |
| F75 IDE升级小版本（如BETA 1052）后窗体桥拒载 | readiness正则精确锁死旧版本号（如`1045`） | 提取版本号检查`>= 最低版本`，并探测实际DOM/设计器对象 | 不把开发期固定BETA号写死为等号；C-V0.4.47 |
| F76 工具报错`unsupported control type`找不到`ProgressBar`/`Slider` | `add_form_control`沿用硬编码20类枚举且未读工具箱 | 扩至31类常用CLSID并优先从实时`customControlsArray`解析，缺包返回启用指引 | 不手工编`.tbform`绕过；C-V0.4.48 |
| F77 保存后编译检查稳定30秒超时死锁 | 桥严格要求`p.docVersion===ideVersionId`（拒`0`）且强制全工程所有`.twin`重推诊断 | 接受`docVersion===0`，叠加`directFresh`+`settledFresh>=900ms`（需`servicesOK`+进度条隐藏+无未决FS事务） | 不用无限放宽超时掩盖协议失配；C-V0.4.50 |
| F78 连续第2次编译检查立刻跳过稳定期（假新鲜） | 新请求复用上一请求遗留的`__tbaiIdleSince`时间戳 | `!request.value`清空计时，且`idleKey`拼接当前请求`q.id`强制隔离 | 不跨请求复用全局空闲时间戳；C-V0.4.50 |
| F79 批量并行调用1轮就被连续重复检查误杀，或无害点面板中断窗体工具 | `repeatStreak`按call而非按轮累加；非取消UI操作未更新`ActionBaseline` | 每批`BatchCalls`最多加`1`次`repeatStreak`（`BumpRepeatStreakOncePerBatch`）；非取消动作同步刷新`ActionBaseline` | 不对安全/防篡改失败做软恢复；C-V0.4.50 |
| F80 非致命诊断超时/同签名报错直接终止自动修复 | 把瞬态桥超时混同致命错误，或首次同签名直接硬停 | `IsFatalCompileFailure`分层→非致命`SaveOnly`+实时诊断软恢复（<=3次）；同签名递增并追加纠偏提示 | 不放松安全模式/只读/换工程/篡改拦截；C-V0.4.50 |
| F81 Markdown直接显示`**`/`#`符号、点复制丢符号或误伤`Form_Load` | 原样纯文本展示，或用`innerHTML`注入破坏VB标识符与XSS防护 | 纯DOM渲染（护词边界）+双子节点：`tbaiRaw_`存原文供复制、`tbaiText_`存排版DOM | 不用`innerHTML`拼模型输出；C-V0.4.49 |
| F82 任务执行中点停止反而发出草稿，或打字不能切换回发送按钮 | 按钮未区分运行态与草稿状态，或仅靠VB轮询滞后 | `SendButton.value="running"`+页面`syncSendButton()`监听`input/change/compositionend/pasteInto`；无草稿即停、有草稿才插入 | 不让停止按钮在无草稿时再触发发送；C-V0.4.51–0.4.52 |
| F83 任务中途插入消息引发API 400或被旧流覆盖进度气泡 | 在未完`tool_calls`批中间插`user`，或旧轮`UpdateLiveStreamUi`写新气泡 | 仅在批排空/新轮前/`noToolCalls`收尾前刷入`QueuedUserMessages`；队列非空时屏蔽旧流覆盖 | 不在未返回`tool_result`前插入`user`；C-V0.4.52 |
| F84 测试时同步HTTP无法中止或单次网络抖动即整任务失败 | 旧同步Post阻塞STA主线程，且`MaxRetries=0`只试1次 | `HttpTimer(80ms)`+stdin管道SSE（<=512KB）与WinHTTP异步回退；停止调`TerminateProcess`/`Abort`；`mMaxAttempts>=2` | 不再用同步阻塞或杀所有IDE充取消；C-V0.4.45、0.4.50 |

## 4. 历史结论的显式更正

1. **“插件无法取得编译结果”**：旧0.2.52说法后来被0.2.56页面实时诊断桥取代；公开SDK没有Diagnostics不等于不能适配当前IDE后端。
2. **“请求在独立线程/同步Post不可取消”**：`0.2.x–0.4.44` 旧头注释称后台线程而实现同步 Post 确实不可即时取消；但 **`0.4.45` 已切换为 `HttpTimer(80ms)` + `curl.exe --config -` stdin 管道流式 SSE + WinHTTP 异步回退，支持 `TerminateProcess`/`Abort` 秒级取消**，不能再拿旧 0.2.x 结论否定新异步传输。
3. **“JSON解析失败全文回退安全”**：错误，后续改为受约束工具；不传播此建议。
4. **“历史只留索引所以内存与条数无关”**：错误，索引仍O(n)；仅避免加载全文。
5. **“有图片缩略图=支持多模态 / 同步等固定毫秒就能编译完成”**：图片缩略图仅证明浏览器解码；编译完成判定现已更新为 `directFresh` + 受控 `settledFresh`（`0.4.50`），两者均须以独立 wire/宿主状态取证，不能猜超时。
6. **“所有主流Agent每轮带全套工具 / 原版mTools只做首匹配”**：权限阶段由宿主执行（非允许模式自 `0.4.29` 起暴露只读探索集；`0.4.43` 起读后可保持固定 toolset 提升 cache，同时分发层继续强校验）；`mTools` 自 `0.4.44` 起已将 `FindAnchor` 升级为多重匹配原子拒绝。
7. **“不同哈希一定装了不同代码”**：非确定性构建可能改变元数据；以同一次具体产物与安装文件对应。
8. **“Migration计划写了安全验证所以已安全”**：须看当前源；写失败后删旧数据的风险应单列，不能照搬。
9. **“2次/4次通过就证明所有边界”**：只覆盖对应oracle，真实模型、跨协议、极端并发和新宿主仍未自动被证明。
10. **“用shell绕过文件工具拒绝/杀所有IDE更快”**：历史中出现不代表允许；新流程明确禁止。

## 5. 新问题的最小记录模板

```text
症状：用户看到什么？
目标身份：宿主/插件/版本/架构/活动工程/端点（脱敏）
复现：最少动作、输入、是否稳定
观测：真实request/native错误/源码版本/诊断/DOM矩形
假设：已证实与待证实分别列出
对照：只改变一个变量，保留失败样本
修复：最小变更，不加无证据旁路
oracle：可判定结果与拒绝副作用
范围：覆盖与未覆盖
恢复：原文件/配置/IDE设置、进程端口状态
```
