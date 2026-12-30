# 原生设计器工具：控件创建、容器与标量编辑

本分册补充TbAi 0.3.0–0.4.0，现场复核基于0.4.1源码。**宿主实际提供的控件清单（33 项，随工程引用的包变化）与插件白名单不是一回事**，见[窗体工具演进](form-tools-evolution.md) 第1节。只提炼本会话已保留记录与当前文件，不声称重新读取全部原始历史或重跑IDE。0.3.0三类型链路见[宿主分册第9节](host-twinbasic.md#9-设计器对象模型ai-自动创建窗体控件)；该节是历史快照，本分册给出后续扩展和实际缺口。

## 1. 能力边界：注册、创建、可配置、运行是四件事

当前顶层创建白名单20类：CommandButton、TextBox、ListBox、Label、CheckBox、ComboBox、OptionButton、Frame、PictureBox、Image、Shape、Line、HScrollBar、VScrollBar、Timer、FileListBox、DirListBox、DriveListBox、Data、OLE。

这不等于“所有已知控件”：窗体根/新窗体、Menu/MDIForm等no_designer对象、Report/PropertyPage、第三方ActiveX/OCX、UserControl和自定义包不由该工具创建。OLE创建空容器不等于嵌入对象可用；PictureBox/Image创建空控件不等于支持图片资源。控件在工具箱出现、工具能创建、所有属性可编辑及运行行为已测，不可混称。

CLSID必须来自安装版VB包中设计期WindowsControl与ClassId配对，并尽量用真实tbform样例交叉确认；不能以运行时COM类GUID或“减1”规则推导。工具箱是编译器custom/provideCustomControls投影，不是随意向DOM追加图标便完成新控件集成。自定义控件路线需要工程包/引用/设计期信息及运行验证，不能用普通白名单扩展冒充。

## 2. 三个安全工具与独立快照

- read_form读取当前工程准确同名.twin/.tbform；开源文件不等于打开可写设计器。确认FormDesignerId规范化匹配、普通Windows Form、非只读、非包/跨工程/路径遍历。
- state.item.form是已提交状态，serializeForm是live状态；fullForm=true、pending/图像初始化空闲且稳定750ms才授权。live可补默认值，但每个显式已保存字段必须保留；分别绑定两份签名，不粗暴要求读时字节一致。
- 一次性token绑定工程树根、节点、设计器/Monaco身份、源码文本及版本、epoch和崩溃基线；模型同步HTTP之前再捕获action baseline，返回后重新验证，防止延迟结果越过取消/换工程/用户修改。
- 写工具只能单独调用，混批整批拒绝；写后撤销授权并重新读。request-id终态缓存防止副作用重放；token不能由模型自签。
- JS页面桥只改设计器和验证；结果“not saved or compiled”不是最终成功。VB层随后保存项目并等待绑定本次源码/表单的新鲜诊断；不自动运行用户EXE。
- 所有限制由宿主检查：源码128K字符、表单1Mi字符、最多512控件、名称ASCII标识符1–64字符、字符串2048字符，deadline/缓存/request-id都有界。数值是案例配置，不是通用API标准。

## 3. 创建和验证不能照抄单一模板

原生入口：deserializeControls(e, JSON.stringify([props]), e.designer, true, false, false)，再undoPoint并等待fullForm回包、pendingUndoPoint等完成。它走原生批量粘贴/提交，不是运行时Controls.Add，也不是只调用addControl后立即判成功。

验证：新子树身份、CLSID、显式属性、位置/顺序和源码保持；从after移除本次子树后，与before的live基线比较。先确认原生默认补齐，不能把所有差异当“宿主正常变化”。

| 类型语义 | 已知口径 |
|---|---|
| Caption | CommandButton/Label/CheckBox/OptionButton/Frame的创建text映射 |
| Text | TextBox/ComboBox的创建text映射 |
| 无标量text | ListBox及其余图形/计时/数据等类型，明确拒绝text |
| Line | X1/Y1/X2/Y2，不用矩形；当前仅x1<x2且y1<=y2，不能宣称任意方向/竖线 |
| ListBox | 新增时IntegralHeight=false保证请求像素高度，不改既有控件 |
| ComboBox | 原生单行高度可钳到约21px，不能宣称请求高度精确保留 |
| Timer/文件列表/滚动条 | Timer强制27×27；文件列表按行吸附（60→56）；滚动条系统厚度 |

当前nativeSize验证只要求相关宽高为正，严格检查身份与位置；这是较宽的接受条件，不是精确尺寸证明。扩类型时应缩小到有证据的派生变化，而非继续泛化“正值即正确”。

归一化仅忽略__lastUpdateMarker，以及指定媒体Picture/DisabledPicture/DownPicture/MouseIcon/DragIcon/Icon/Palette的空[]与空字符串等价。非空媒体、几何、顺序及任意未知字段不可忽略。

## 4. Frame：树结构必须贯穿schema、构造和oracle

产品最初只开放深度1、1–8个直接子控件、不嵌套Frame，坐标相对父Frame，父子名称全树及源码成员去重。整棵子树提交，验证后整棵移除与before比较，不能只检查父Frame便宣布子控件正确。

**现场存在必须保留的schema/实现不一致**：mFormTools.WriteToolDef的children.type只广告七种（CommandButton/TextBox/ListBox/Label/CheckBox/ComboBox/OptionButton），且children几何required为矩形；FormBridge.CHILD_TYPES却含19种非Frame类型，包括Line等。模型按公开schema仅能依赖七种；不能因为JS放行就宣称19种子控件完整支持，尤其Line子项端点schema并未广告。此项是待修产品缺口，本次只整理技能，不修改产品。

扩展树结构前，必须同时更新：tool schema、服务端/JS验证、构造、默认值处理、递归verify、提示词、离线测试、原生提交/保存/重开测试和文档。对同名数组/已有容器搬移另立契约。

## 5. set_form_property：最小标量子集

参数严格为{name, property, value}；允许Caption/Text字符串<=2048、Visible/Enabled精确布尔、BackColor/ForeColor有符号32位整数。颜色范围合法不等于颜色语义或视觉效果已验证。白名单外的Name/Index/TabIndex/几何/媒体/字体/_clsid/_children等拒绝；改名/删除需要伴生源码成员及事件引用同步，编译通过也可能静默断开事件，不能仅靠零错误兜底。

现场按名称不区分大小写递归查唯一目标，再找e.allControls中真正含.properties的节点；changeProperty必须接真实节点，不能传序列化JSON。prepareForMultipleChangeProperties→changeProperty→handleMultipleChangeProperties→undoPoint，等待native pending清空。verify把before目标属性替换为期望值，再比较全表签名，确保无关内容不变。

**实际边界/未闭环项，不应包装为最佳实践**：

- property支持性目前只用own(target, property)判断，未实现Caption/Text逐类型编辑门禁；不要沿用会话中“已有类型白名单覆盖Text编辑”的过强说法。存在键不一定证明原生消费该属性，省略默认键也可能假拒绝。
- model schema的value只有description、没有联合type；JS严格校验有效，但不代表所有provider的严格schema兼容。
- 数组同名多Index会因唯一性拒绝；窗体根不是承诺支持目标，但校验没有统一显式排除根/Index；Frame子控件编辑未真机覆盖，不能说代码完全不支持或一定安全拒绝（查找递归包含根及子控件）。
- native changeProperty写入_propertyChanged_*单下划线标记，原生replacer只过滤双下划线；editSignature过滤比对标记。保存后packed tbform检查marker=0是本次真机证据，不能推断所有控件/版本都不落盘。
- editSignature尚未复用创建路径的空媒体归一化；BackColor等可能有原生连带字段，严格全表对比会安全报错但写入可能已发生。失败应报告possible partial，不自动全局Undo或盲重试。
- job.applied改用editSignature只修了标记触发的变化判断；verifyEdit成功仍固定返回wrote:true，不能宣称同值no-op已经完整实现“无写入/不保存”。
- changeProperty抛错时handleMultipleChangeProperties未置于finally，批处理收尾在异常路径的可靠性仍需专项验证。

## 6. 实际测试边界与发布门禁

0.4.0离线77/0是VM，不是原生API实测。真机Caption最终DLL闭环通过；Caption/Visible/Enabled、BackColor/ForeColor批次也通过，但在最后applied判断补丁前执行，不能统称“六个属性均在最终DLL真机验证”。Text未作真机验证（fixture只有CommandButton），普通Text编辑成功不能从创建TextBox间接推导。

0.3.4新增12类分4批，每批3次保存/编译；不得把生产MAX_COMPILE_ATTEMPTS=5或MAX_TOOL_ROUNDS=16加大来迁就测试。四批证据的前两批早于后续nativeSize重建，旧runtime0.3.0只证明当时三类路径和隔离程序点击，不代表后续20类/0.4.0运行行为。每份报告应写清最终DLL哈希、批次、版本、是否运行EXE及重开后的packed状态。

源JS不是运行时代码：必须重生成mFormBridgeScript.twin→导入内嵌twinproj→双架构顺序构建/暂存→安装哈希核对；只改FormBridge.js再跑旧DLL是无效验收。同步检查源码、schema、提示、生成物及模型实际请求工具列表；新增工具后旧测试expected工具表也要更新，不能删掉新工具绕过断言。

## 7. 来源与可回查工件

本次整理仅记录路径，不打包原始日志/用户工程/凭据：
- 当前产品Sources下FormBridge.js、mFormTools.twin、mFormBridgeScript.twin、TbAiAddin.twin与CHANGELOG 0.3.0–0.4.0。
- `.scratch/form-ext-probe/label-playbook.md`是演进过程记录，部分“全部支持/已覆盖”描述须以当前schema与原始证据纠正。
- `.scratch/theme-probe/test-form-bridge-030.mjs`；Caption最终DLL证据`results-form-030/form-030-1795754782997-1700/summary.json`；布尔批`form-030-1795754566429-11352`、颜色批`form-030-1795754625899-4992`（后两者非最后补丁DLL）。
- runtime0.3.0独立证据`runtime-030/runtime-030-20261126T134151874Z-d952f546/summary.json`。

制作方法：用现有ide-ai-assistant-engineering skill先定义安全边界，按“设计期CLSID取证→schema/桥/原生节点→before/after状态机→确定性模型+真实IDE→保存重开→独立对抗审查”分段提示与检查。本分册不分发原始提示全文、私有会话或工程数据；未重跑测试，不把整理等同代码修复。
