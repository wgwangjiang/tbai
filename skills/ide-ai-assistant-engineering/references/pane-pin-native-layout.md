# 固定插件面板与原生布局恢复（TbAi 0.4.1 / BETA1045）

## 1. 契约先于实现

用户需要的是：布局完成后避免误关AI面板，并在恢复宿主布局时得到真实界面，而不是一个 unavailable 占位。不是自建布局保存器，也不是禁止退出IDE。

采用默认关闭的可解除“固定”偏好：仅隐藏自身标题栏×并阻止其click；保留六点拖动/缩放；固定时快捷键只激活，工具栏仍显示；解除后还原原生关闭。只存 General/PanePinned，不存坐标、停靠树或兄弟比例。[C-V0.4.1]

## 2. 已核实的宿主机制（版本限定）

- SDK ToolWindow公开Visible/Resizable/Close/OnClose，但无Closable或可取消BeforeClose；OnClose发生时不能靠取消参数阻止删除。
- 原生标题栏×通过onclick调用toolWindowClose；该路径删除运行时注册并通知插件。关闭停靠区域后其它窗口扩展是宿主正常重排。
- 布局按持久ID（案例为TbAi.Pane）恢复占位，但可能重新分配运行时toolWindowId；默认标题AddIn Panel、正文(currently unavailable)。注册对象存在不等于插件已加载/正文可用。
- ToolWindows.Add相同持久ID可填充已有占位；也可能清空现存正文，不能在无条件轮询里反复Add。
- 拖动会暂时移出DOM，不能以isConnected=false单独判定已销毁。

这些是BETA1045源码与真机观察，不是其它IDE通用API保证。

## 3. 最终实现分层

### 页面关闭防护

在现有安全页面桥内定位**当前注册的本面板及其sectionHeader**；只处理该header内.codicon-close。保存display原值/priority，解除或标题栏更换时精确还原；document capture click阻止同一header的关闭目标，不拦截gripper、其它窗口或全局close函数。周期检查注册身份；替换/销毁释放监听和Timer。空正文占位不保持关闭防护，避免把卸载后的不可用面板锁死。

隐藏×不是宿主授权边界，也不声称覆盖所有脚本/键盘/卸载关闭入口。

### 原生重绑定

实际验证推翻了“只隐藏×即可解决布局恢复”：原生切换会销毁旧实例并创建新运行时ID。TbAi在固定模式的OnClose清理后安排500ms单次AddinTimer；回调先停Timer，要求仍固定、Pane为空、捕获及当前CurrentProject均非空且对象相同，再用同一持久ID调用BuildPane。所有结束路径释放捕获项目；捕获CurrentProject失败不能中断关窗清理。

这只是本版本已验证的受限兼容方案：500ms不是布局完成信号，同项目不证明单独插件卸载安全。不能推广为无条件“关闭就重开”。没有项目/换项目不强行重建；单插件卸载在所查菜单为未实现操作，未测试，必须保留边界。

**产品副作用**：重绑定沿用原OnClose语义，取消在途工具任务、开始新聊天；不能宣称保留聊天/编辑会话。

### 配置保存

新偏好不得因调用旧的整文件覆盖写而增加端点丢失风险。案例改为同目录临时文件完整写完关闭，再ReplaceFileW替换现有INI；新目标用不覆盖已有文件的move。失败保持旧偏好，UI不显示成功，明确报错；真实只读INI注入验证旧字节不变。此项不能夸大为所有文件系统/ReplaceFile异常都绝对保原路径。

## 4. 已否定的捷径

- 仅Visible=True：旧对象可能已脱离页面，无错但不显示。
- Visible=False当“占位收起”：停靠时可能显示unavailable而不是可靠保留界面。
- 无条件OnClose立即重开：宿主停靠事务未完成，且可能干扰退出。
- 缓存正文DOM并按注册存在复活：卸载仍可能保留注册，之后恢复布局会复活死UI。
- 清空后等原生心跳再挂回旧节点：实验未解决运行时ID被替换；最终实现已移除，不作为推荐代码。
- 按固定toolWindowId/工具栏DOM ID断言：持久ID和运行时ID必须区分；标题栏/图标定位以实际宿主属性核对。

## 5. 可迁移验收矩阵

1. 未设置偏好默认不固定；pin/unpin精确恢复自身×原样式/优先级；其它窗口×可用。
2. 固定前后原生身份/布局/兄弟几何不变；自己的隐藏×即使程序.click也被capture拦截；快捷键只激活。
3. 真六点按下命中→宿主临时detach→native dragover/drop/dragend→实际停靠。用helper直接构造DOM不算用户路径。
4. 本版宿主configureDockElementContainer2把dragover/drop绑定内层toolWindowContainer，dragend绑定外层拖动容器；自动化应投给实际事件所有者，在mouseReleased取消拖动前完成dragend。证据包含事件后置状态与真实停靠，不能只记录“事件已发”。这里混合真实CDP指针与DOM DragEvent，不声称全程物理鼠标拖放。
5. 原生Save-As对话框→保存到原生配置→切换→恢复：真实body可交互、持久ID一致、保存布局与其它面板几何匹配；不要求运行时ID不变。
6. 重启等实际插件加载及编译器WebSocket连接，不把占位注册或CONNECTING误判为已就绪；本地化状态文字不能用英文常量判断。
7. 固定时原生关闭IDE：要求拥有的PID在fallback/taskkill之前自行退出；重启后原生关闭工程，静默窗口后无正文复活且插件列表空。单插件卸载未实现则明确未测。
8. 只读INI保存失败明确报错、偏好不变、原字节不变；清理读写属性。测试只能用假配置，finally先停自有IDE再逐字节恢复配置和注册表。原测试仅内存持有恢复快照，不能抵抗强制中断；后续live测试应遵循[持久恢复日志规范](evidence-isolation.md)，不把这条建议冒充原框架已实现。
9. 跨窗口测试选明确非工具栏窗口（案例Problems），避免测试关闭快捷图标所在工具栏后误报“图标丢失”。

## 6. 实际证据与范围

2026-11-27本项目最终构建：完整E2E 55 passed / 0 failed（包含清理断言）；关闭防护离线8/0；原生表单桥回归77/0；源码/内嵌/生成JS/双架构安装一致性25项。没有在本次整理技能时重跑这些IDE测试。

原项目回查路径（不包含在技能分发包中）：
- `.scratch/theme-probe/results-pane-pin-041/tbai-pane-pin-041-KoVyng/summary.json`
- `.scratch/theme-probe/results-final-pin-041/summary.json`
- `.scratch/theme-probe/verify-pane-pin-041.mjs`、`test-pane-pin-041.mjs`及同目录脚本说明
- `TbAiAddin/Sources/PanePin.js`、生成的`mPanePinScript.twin`、`TbAiAddin.twin`、`mConfig.twin`与CHANGELOG 0.4.1段

来源是用户报告“恢复布局变为AddIn Panel/unavailable”、确认固定方案、逐轮源码/真实测试及独立对抗审查；不是重新读取三份原始会话。使用技能：ide-ai-assistant-engineering。审查提示聚焦自身×作用域、临时detach、卸载死UI复活、配置写失败和退出资源释放；验收提示要求真实指针起拖、宿主事件链、实际body及几何后置条件。技能只收录脱敏结论与可复用方法，不捆绑真实INI/历史/注册表或原始会话。
