# 企业版 ADE 改造上下文背景与演进路线（Enterprise Context & Roadmap）

> 本文档记录将开源项目 `onetox`（Orca 桌面端）改造为**公司内部使用的 AI 开发环境（ADE）**的完整背景、设计决策、保留/裁剪原则与分阶段路线。  
> 具体到文件级的操作清单、当前报错基线与验证命令，请配合阅读 [enterprise-hard-slim-handoff.md](./enterprise-hard-slim-handoff.md)。

---

## 1. 改造起因与核心目标

原版 `onetox` 是一个面向个人开发者与多端云服务的全功能 AI 工作台，内置了大量面向公网/个人场景的模块：

- 数十种外部商业/轻量 AI Agent 适配与配额监控（`rate-limits`、`usage`）
- 公网云端中继、账号体系、自动更新与遥测上报（`orca-account`、`connector-cloud`、`updater`、`telemetry`）
- 消费级 IM 与外部 SaaS 集成（Slack、Discord、Telegram、Composio、Google、Linear、Jira、GitHub、Bitbucket、Azure DevOps）
- 多平台二进制与冗余资源（macOS / Linux / Android 模拟器 / WSL / SSH 远程宿主等）

**公司内部 ADE 的核心诉求**：

1. **安全与合规**：彻底去除遥测上报、公网云中继、外部商业账号绑定与不必要的外网依赖，确保内网可用、可控。
2. **聚焦目标平台与核心链路**：以 **Windows (win32-x64)** 桌面端为主交付形态，保留本地工作区、Git、内网代码托管（GitLab / Gitea）、飞书（Lark）及本地自动化能力。
3. **物理瘦身与长期可维护性**：先通过软开关验证功能边界（`soft-trim`），再通过分波次物理删减（`hard-slim`），显著降低包体积、构建耗时与后续二次开发的心智负担。

---

## 2. 整体改造三阶段（Step 1 → Step 2 → Step 3）

### Step 1：`soft-trim` 特性开关与默认策略层（Commit `690cb182`）

- **思路**：在不直接删除业务源码的前提下，先建立集中式的企业版策略层（位于 `src/shared/enterprise/`），通过开关与白名单控制功能显隐、默认配置与品牌信息：
  - `enterprise-edition.ts` / `enterprise-feature-flags.ts`：定义企业版特性开关
  - `enterprise-agent-allowlist.ts`：约束允许启用的 Agent 集合
  - `enterprise-default-config.ts` / `enterprise-settings-overrides.ts`：覆盖默认设置与策略
  - `enterprise-brand-config.ts`：企业版品牌与标识配置
  - `enterprise-policy.test.ts`：策略层单元测试

### Step 2：`soft-trim` UI/集成守卫与企业版打包配置（Commit `54ae6d70`）

- **思路**：将 Step 1 的策略开关接入主进程、Preload 与渲染层 UI 守卫，确保不需要的入口在界面与运行时被屏蔽；同时新增独立的 Windows 企业版打包配置：
  - `packaging/electron-builder.enterprise.cjs` & `packaging/README.md`
  - 至此形成稳定的 **`soft-trim`** 分支（作为可随时回退的软裁剪基线）。

### Step 3：`hard-slim` 物理瘦身分支（基于 `soft-trim`）

在确认裁剪边界后，从 `soft-trim` 拉出 `hard-slim` 分支，按风险从低到高分波次物理移除代码与依赖：

1. **前置物理清理（Commit `31046585`）**：移除多平台冗余资源、无用 locales 与可选依赖。
2. **Wave 1（Commit `79e14769`）**：收敛为 `win32-x64` ripgrep、移除 `pet` 模块、精简 `shiki` 语法高亮语言包。
3. **Wave 2（Commit `0a4bd0d8` WIP，待收尾）**：移除未使用的轻量 Agent（Cursor、Copilot、Grok、Kimi、Droid、Pi/OMP、Hermes、Qoder、Muse、Mimo、Zcode、Minimax、Devin、Kilo、Gemini、Auggie、Cline、CodeBuddy 等）以及第三方消费级集成（Slack、Discord、Telegram、Composio、Bitbucket、Azure DevOps、Android/移动设备 Emulator）。
4. **Wave 3（待执行）**：移除重度商业 Agent（`claude`、`antigravity`）、配额与用量统计（`rate-limits`、`usage`、`opencode-usage`、`codex-usage`）、外部 SaaS（`google`、`linear`、`jira`）及公网组件（`updater` 公网更新源、`telemetry`、`orca-account`、`connector-cloud`、`orcad` 云端中继部分）。注：2026-12-14 主人决定企业版保留内网自更新——公网更新源移除后，`updater` 以“从内网 HTTP 目录检查并安装更新”的形式回到核心保留模块。
5. **Wave 4（待执行，拆分为 5 个独立子阶段）**：
   - **Wave 4.1**：移除 `codex` 与 `codex-accounts`
   - **Wave 4.2**：移除 `ai-vault` 与 `ai-vault-search`（先将 OpenCode/Orca-journal SQLite 读取器、DSH 辅助函数与日志读取工具抽离到受保护目录）
   - **Wave 4.3**：移除 `ssh` 远程宿主支持与 `ssh2` 类型垫片
   - **Wave 4.4**：移除 `wsl` 宿主支持
   - **Wave 4.5**：抽离共享 hosted-review UI（供 GitLab / Gitea 继续使用）后，移除 `github`

---

## 3. 保留 vs 裁剪决策矩阵

### 核心保留模块（公司内网 ADE 基座）

| 领域                 | 保留模块                                                                                                       | 保留原因                                                                                                                                                             |
| :------------------- | :------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Agent 引擎**       | `opencode`、`opencode2`、`dsh`、`deepseek`                                                                     | 作为公司内部主用及自研/私有化接入的 Agent 运行时与协议方言（`opencode-*`、`dsh-dialect*`）；deepseek 的 API key 管理（存取与设置入口）已恢复（2026-12-15）           |
| **代码托管与评审**   | 本地 `git`、`gitlab`、`gitea`、共享 hosted-review UI                                                           | 适配公司内网 GitLab / Gitea 代码仓与 MR/评审工作流                                                                                                                   |
| **协同与自动化**     | `lark`（`@larksuiteoapi/node-sdk`）、本地 `bots` & `automations`                                               | 满足内网飞书机器人通知与自动化编排（2026-12-14 主人决定内网版不做本地 Webhook 触发，已从需求里去掉）                                                                 |
| **扩展与上下文**     | `mcp-servers`、`skills`、`memory` / `notebook`、`plugins`                                                      | 支撑企业内部工具链接入（MCP）、技能沉淀（Skills）与记忆系统                                                                                                          |
| **内嵌交互与编辑器** | `embeddedBrowser`（`agent-browser` + `playwright-core`）、Windows `computerUse`、Monaco + workers、`@tiptap/*` | 支撑桌面端代码编辑、文档交互、内嵌浏览器及 Windows 桌面自动化                                                                                                        |
| **底层运行时**       | `src/main/daemon`（含终端模拟 `*emulator*`）、`src/main/runtime`、桌面端 `backend` 与 `orcad` 子集             | 核心 PTY 终端、进程托管与本地桌面后端通信基座                                                                                                                        |
| **内网自更新**       | `updater`（内网自更新：从内网的 HTTP 目录检查并安装更新）                                                      | 2026-12-14 主人决定企业版保留内网自更新；公网更新源已去除，更新目录地址用 `ONETOX_UPDATE_FEED_URL` / `enterprise-config.json` 配置（发布方法见 packaging/README.md） |

### 裁剪目标模块（分 Wave 移除）

- **外部商业/长尾 Agent**：除 `opencode`、`opencode2`、`dsh`、`deepseek` 外的全部内置 Agent。
- **公网云端与监测**：`telemetry`（仅留 `TELEMETRY_ENABLED = false` 最小编译桩）、`orca-account`、`connector-cloud`、`rate-limits`、`usage`。其中公网更新源已随 `updater` 公网部分移除；内网自更新保留（2026-12-14 主人决定，见“核心保留模块”的内网自更新一行）。
- **外部公网集成**：`github`、`bitbucket`、`azure-devops`、`google`、`linear`、`jira`、`slack`、`discord`、`telegram`、`composio`、移动设备 `emulator`。
- **非目标环境**：`ssh` 远程宿主、`wsl` 宿主、`ai-vault` 全量跨端会话扫描与索引。
- **内嵌浏览器的密码保存和导入**：已裁（2026-12-15 主人定）；内嵌浏览器本体（`embeddedBrowser`）保留，只去掉密码保存/导入及其企业旗标。
- **`orca serve` 的 websocket 网络接入面**：保持关掉（2026-12-15 主人定）；serve 只答本地 IPC，websocket/配对旗标已清，命令行对网络选项如实拒绝或（orcad 侧为兼容旧服务单元）忽略并警告。

---

## 4. 仓库分支与交接文档导航

- **`main`** (`54e9d414`)：上游原始基线
- **`soft-trim`** (`54ae6d70`)：软裁剪基线（含企业版开关、UI 守卫、Windows 打包配置）
- **`hard-slim`** (`0a4bd0d8`)：当前物理瘦身开发分支（Wave 1 已完成，Wave 2 收尾中）
- **下一步操作指南**：请直接查看 [enterprise-hard-slim-handoff.md](./enterprise-hard-slim-handoff.md)，按其中的 Wave 2 收尾 → Wave 3 → Wave 4.1–4.5 步骤在本地环境继续推进即可。
