# IDE AI助手插件开发 Skill

**版本1.5.0 · 中文 · 原案例TbAi 0.1.0–0.2.64，增量整合0.2.65–0.4.52工程演进与验证边界**（0.4.25 无发布段，是一条被实测否定的中间路线）

这是供AI编码助手和开发者使用的可迁移工程技能，不是TbAi插件安装包，也不是未经验证的整段源码模板。它把多个开发会话、非开发会话和完整变更记录交叉整理，保留失败方案与适用边界。

## 先读哪个文件

- [SKILL.md](SKILL.md)：技能入口、触发条件、硬约束和最小执行流程。
- [阶段路线](references/development-playbook.md)：从空插件到有界自动修复/持久化的开发顺序。
- [宿主与twinBASIC陷阱](references/host-twinbasic.md)：SDK、BETA事件桥、ShadowDOM、语言语义、布局（优先用宿主原生布局保存）、宿主内部机制实测。
- [原生窗体工具](references/native-form-tools.md)：20类创建、Frame结构、标量编辑、schema漂移与实际未测范围。
- [窗体工具演进](references/form-tools-evolution.md)：0.4.1–0.4.26——宿主控件清单、枚举名、派生属性、删除与源码残留、布局语义、快照与预算。
- [面板交互教训](references/panel-interaction-lessons.md)：端点列表绑定错误、三段式回合、附件发送取证、UTF-8、布局持久化。
- [多版本证据与隔离恢复](references/evidence-isolation.md)：最终产物哈希、夹具擦除、仅内存备份的中断风险。
- [固定面板与原生布局恢复](references/pane-pin-native-layout.md)：0.4.1案例、占位恢复、真实拖动、退出验收及未测边界。
- [工具循环与网络安全](references/agent-network-safety.md)：协议、受控编辑、Undo、新鲜诊断、timeout与cancel（含`0.4.44–0.4.50`状态机制更新指引）。
- [异步流式、防误停与交互演进](references/streaming-resilience-ux.md)：`0.4.28–0.4.52`——只读探索、STA异步SSE流式、编译桥`docVersion=0`/`settledFresh`、非致命软恢复、纯DOM Markdown、动态发送/停止与中途插队。
- [配置与产品语义](references/configuration-ux.md)：端点身份、密钥加密与目录迁移、留空/0、模型参数、历史/附件与插队同步。
- [测试与发布](references/testing-release.md)：真实oracle、离线VM门禁与实机界限、mock、用户数据保护、构建安装与回滚。
- [84类故障索引](references/failure-catalog.md)：症状快速定位与明确弃用的捷径（F01–F84）。
- [来源与证据](references/sources.md)：会话范围、版本别名（含0.4.28–0.4.52）、证据等级与当前限制。
- [工作项模板](templates/work-items.md)、[52项测试矩阵](templates/test-matrix.csv)：可复制但不会自动执行。

## 在DSH中使用

技能名称：`ide-ai-assistant-engineering`。

用户技能安装目录应为 `<DSH_HOME>/skills/ide-ai-assistant-engineering/SKILL.md`；项目级可放 `<PROJECT_ROOT>/.dsh/skills/ide-ai-assistant-engineering/SKILL.md`。本包支持直接复制到其他兼容SKILL.md技能加载器；发现规则以目标助手为准。

调用示例：

> 使用 ide-ai-assistant-engineering，帮我为当前IDE开发一个只读AI助手。先核对SDK、加载路径和安全测试方案，不开放自动写入。

> 使用 ide-ai-assistant-engineering，检查工具循环为什么重复read_file；按状态相位、call id与对象身份、文件版本去重定位，不先提高轮数。

> 使用 ide-ai-assistant-engineering，为我的AI编程助手设计保存后实时诊断闭环，不能运行用户程序，先写可判定验收矩阵。

> 使用 ide-ai-assistant-engineering，将同步HTTP改为非阻塞SSE流式并支持任务运行中点停止或输入文字中途插队，同时规避编译桥30秒诊断超时与自动修复误停。

若目标助手没有技能加载器，可先把SKILL.md作为指引提供，再按其中路由加载分册；不要一次把全部引用强塞进每个请求。

## 安全说明

- 不包含真实API key、live端点配置、原始会话、私有源码或用户目录；环境路径用占位符。
- 没有随包自动执行IDE、网络、修改注册表或发布安装的脚本。
- 工具调用、编辑、保存、执行、安装仍受目标环境权限及用户授权约束。
- 宿主内部API仅有版本限定的案例证据，不能直接当新版/其他IDE的公共契约。
- 历史通过数是原项目证据，不是你的新助手已通过；本技能制作没有重跑原项目全部回归。

## 分发与更新

复制整个目录，不能只复制SKILL.md而丢失references/templates。移植时先填目标宿主/路径/版本与权限契约；把新验证追加到技能变更记录，更新metadata版本，保留失败实验的状态与替代方案。

制作来源和本次检查见[来源](references/sources.md)及[技能变更记录](CHANGELOG.md)。
