# Enterprise Hard-Slim 改造交接档案（Handoff & Execution Plan）

本文档用于在本地开发环境继续完成 `hard-slim` 分支的企业版物理瘦身（Wave 2 收尾 → Wave 3 → Wave 4.1–4.5）。

---

## 1. 当前分支与进度快照

- **仓库**：`guxianglab/onetox`
- **分支结构**：
  - `main` (`54e9d414`): 上游基线
  - `soft-trim` (`54ae6d70`): Step 1–2 完成（特性开关、默认配置层、UI/集成守卫、品牌与 Windows 打包配置）
  - `hard-slim` (基于 `soft-trim`): Step 3 物理瘦身分支
    - `31046585`: 物理清理多余平台资源、locales、可选依赖
    - `79e14769`: **Wave 1 完成**（`feat(enterprise): wave 1 – win32-x64 ripgrep, remove pet, trim shiki grammars`）
    - **当前 WIP 提交**：Wave 2 进行中（已删除大量轻量 Agent 与第三方集成文件，并更新了共享契约、Preload、部分 Main/Runtime；尚余 `tsconfig.node.json`、`tsconfig.tc.web.json` 收尾错误）

### Wave 2 当前类型检查基线（`config/tsconfig.node.json`）

- 上一次运行 `node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --project=config/tsconfig.node.json --checkers=2` 输出共 **1,077 行**（不含之后补充的 6 个小修复）。
- 主要剩余报错模块分布（非测试文件 Top 集群）：
  - `src/main/ai-vault/` & `src/main/ai-vault-search/`（`session-scanner-agent-parser.ts`, `session-resume-state-factories.ts`, `session-scope-cwd.ts`, `session-scanner-sidecar-enrichment.ts`, `session-scanner-graph-parsers.ts`, `session-search-schema.ts` 等）
  - `src/main/rate-limits/service/` & `src/main/providers/accounts/` & `src/main/usage/scan-worker/`
  - `src/main/runtime/terminal/` & `src/main/runtime/agent-session/` & `src/main/runtime/client/settings/runtime-client-settings.ts`
  - `src/main/ipc/pty/` & `src/main/persistence/` & `src/main/credentials/project-secrets/`
  - `src/main/native-chat/`（`transcript-decoding/`, `transcript-discovery/`, `agent-session-journal/`）
  - `src/shared/rpc-contract/rpc-params-catalog.generated.ts`（20 行，需用 `pnpm run generate:rpc-params-catalog` 重新生成）
  - 若干失效的单测/fixture 文件（`.test.ts` / `.test-support.ts` / `.test-fixture.ts`）

---

## 2. 受保护模块清单（全程必须保持可用且类型通过）

以下模块在 Wave 2–4 中**不得误删**，如引用了待删除模块，必须先剥离/抽离依赖再清理：

1. **Agents**：`opencode`、`opencode2`、`dsh`、`deepseek`（`src/main/opencode`、`src/main/opencode2`、`src/main/dsh`、`src/main/deepseek`、`src/main/acp` 中 `opencode-*` 与 `dsh-dialect*`）
2. **Git / 托管评审**：本地 `git`、`gitlab`、`gitea`，以及共享的 hosted-review / checks-panel / merge-request UI
3. **能力模块**：`lark`（`@larksuiteoapi/node-sdk`）、本地 `bots` & `automations`、`mcp-servers`、`skills`、`memory` / `notebook`、`plugins`、`embeddedBrowser`（`agent-browser` + `playwright-core`）、Windows `computerUse`、Monaco + workers、`@tiptap/*`、`docs/`（2026-12-14 主人决定内网版不做本地 Webhook 触发，本地 `webhooks` 已从需求里去掉）
4. **运行时与后端**：`src/main/daemon`（含 `src/main/daemon/*emulator*` 终端模拟器，注意与 Android/移动端 `emulator` 区分！）、`src/main/runtime`、桌面端 `src/main/backend` 与桌面端所需的 `src/main/orcad` 子集

---

## 3. 已知关键坑点（避坑必读）

1. **`src/main/ipc/pty/host-env/pi-agent.ts` 禁止整文件删除！**
   - 其中的 `resolveOpenCodeSourceConfigDir`、`readEnvWithProcessFallback`、`mergePtyEnvDeletions`、`getInheritedAgentHookEnvKeysToDelete` 等被受保护的 `opencode-config.ts`、`opencode-startup-prompt-installer.ts`、`spawn-env-deletions.ts` 引用。
   - 做法：仅删除文件内 Pi / OMP / Mimo 相关逻辑与环境变量 key，保留共享 PTY 辅助函数。
2. **不要误删终端模拟器 (`src/main/daemon/*emulator*` / `HeadlessEmulator`)**：
   - Wave 2 删除的是移动/Android 设备 `emulator`（如 `src/cli/emulator/`、`EmulatorBridge`、`emulatorViewers`），`src/main/daemon/emulation/headless-emulator.ts` 是核心 PTY 终端，必须保留。
3. **`core-runtime-activation.ts` 中的 `emulatorsBusy`**：
   - `orcad-managed-idle-exit-host.ts` 依赖该回调，保留 `emulatorsBusy: async () => false` 即可。
4. **Build 插件与 Worker 入口必须同步更新**：
   - 删除任何 worker/entry 文件时，必须同步清理：
     - `config/build-plugins/main-build-entry-points.ts`
     - `config/build-plugins/worker-thread-entry-names.ts`
     - `config/build-plugins/plain-node-entry-guard.ts`
     - `config/build-plugins/main-chunk-entry-groups.ts`
     - `config/build-plugins/main-chunk-groups.ts`（注意其引用了 `src/main/backend/usage-service.ts`）
     - `config/electron-builder.config.cjs`
     - `electron.vite.config.ts`
5. **Telemetry 常量校验**：
   - Wave 3 删除 `telemetry` 模块时，需保留 `TELEMETRY_ENABLED = false` 及 `verify-telemetry-constants.mjs` 检查所需的最小常量定义。

---

## 4. 后续分步执行计划

### Wave 2 收尾（移除其余轻量 Agent 与第三方集成）

目标 commit：`feat(enterprise): wave 2 – remove unused light agents and third-party integrations`

1. **清理零散残留报错**：
   - `src/main/runtime/client/settings/runtime-client-settings.ts`：移除 `hermesLaunchNeedsPlugin` 导入、`minimax*`/`zcodePlanSite` 字段、以及无参调用 `reconcileManagedAgentHooks()`。
   - `src/main/runtime/construction/orca-runtime-agent-transitions.ts`：对齐 `LeaveLinesCloud`（`src/main/external-conversations/external-conversation-leave-lines.ts`）与 `ConnectorCloud` 的 `turnEndPending` 类型。
   - 清理 `src/main/acp/session/acp-child-relay-open-work.ts`（残留 `ompHasUnknownBackgroundWork` / `isAcpReadySession`）、`acp-text-task.ts`、`server-ingest-normalization.ts`、`server-status-retries.ts`、`terminal-mcp-adapters.ts`、`desktop-core-composition.ts`、`bot-background-completion-wakeup.ts`、`bots-create-offer.ts`、`local-pty-windows-spawn-environment.ts`、`rate-limits-bridge.ts`、`agent-cli-product-names.ts`、`agent-session-availability-sentences.ts`。
2. **分模块清理 `src/main/`**：
   - `ipc/pty/`、`persistence/`、`credentials/project-secrets/`：删除 `omp-launch-environment.ts`、`spawn-qoder-command.ts`、`bitbucket-binding-fold.ts`、`bitbucket-ssh-project-id-migration.ts` 并更新调用方（`host-project-secret-binding-store.ts` 等）；修剪 `pi-agent.ts`。
   - `usage/scan-worker/`、`providers/accounts/`、`rate-limits/service/`：移除 `kimi`、`minimax`、`zcode`、`grok`、`cursor`、`copilot`、`gemini`、`muse`（保留 `claude`、`codex`、`opencode-go`、`antigravity`、`deepseek` 到 Wave 3/4.1）。
   - `runtime/terminal/*` & `runtime/agent-session/*`：删除 `qoder-terminal-command-resolution.ts`、`freebuff-terminal-status.ts`、`terminal-command-code-completion.ts` 及失效分支。
   - `native-chat/`、`ai-vault/`、`ai-vault-search/`：删除 Wave 2 单 Agent 解码器/导入器（`copilot`/`droid`/`grok`/`kimi`/`omp`/`hermes`/`cursor`），修剪共享扫描/解析逻辑。
   - 清理失效 `.test.ts` / `.test-support.ts` / `.test-fixture.ts`（含 `src/shared/enterprise/enterprise-policy.test.ts` 中的 `'cursor'`/`'gemini'` 断言）。
3. **重新生成 RPC 参数目录并验证 `cli` + `node`**：
   - `pnpm run generate:rpc-params-catalog && pnpm run verify:rpc-params-catalog`
   - 顺序跑通 `config/tsconfig.cli.json` 和 `config/tsconfig.node.json`。
4. **清理 `config/tsconfig.tc.web.json`**：
   - 将 `connector-bot-slack-contract` 引用替换为 `connector-cloud-result`。
   - 移除 `agent-completion-notification-controller.ts` 中的 `isPiCompatibleAgentType` 及渲染层已删集成/轻量 Agent UI、测试、fixture。
5. **Wave 2 完整验证并提交**。

---

### Wave 3 — 移除 `claude`、`antigravity`、`rate-limits`、`usage`、`google`、`linear`、`jira`、`updater`、遥测/云端中继

目标 commit：`feat(enterprise): wave 3 – remove claude, antigravity, rate-limits, cloud/telemetry/updater`

- **删除范围**：`src/main/{claude,claude-accounts,claude-usage,antigravity,rate-limits,usage,opencode-usage,codex-usage,google,linear,jira,updater,telemetry,orca-account,connector-cloud}` 及其 `shared`/`preload`/`renderer` 对应模块，以及 `orcad` 中仅用于远程/云端中继/移动配对的部分。
- **保留**：`backend/`、桌面端 `orcad/`、`lark`、本地 `bots` & `automations`、`codex`（Wave 4.1 再删）、`opencode`、`opencode2`、`dsh`、`deepseek`、`ai-vault`（4.2）、`ssh`（4.3）、`wsl`（4.4）、`github`（4.5）、`gitlab`、`gitea`。
- **Build 配置**：从 `config/build-plugins/*` 与 `config/electron-builder.config.cjs` 中移除 `claude-conversation-fork-worker-entry`、`claude-profile-setup-worker-entry`、`usage-scan-worker-entry`、`google-pdf-text-worker-entry` 等；保留 `TELEMETRY_ENABLED = false` 最小桩。

---

### Wave 4 — 按子阶段逐个提交

1. **Wave 4.1 — 移除 `codex` 与 `codex-accounts`**
   - Commit：`feat(enterprise): wave 4.1 – remove codex and codex-accounts`
   - 清理 `src/main/{codex,codex-accounts}` 及对应 `shared`/`preload`/`renderer`，并从 build plugins 移除 4 个 codex worker 入口；保留 `opencode`/`opencode2`/`dsh`/`deepseek`。
2. **Wave 4.2 — 移除 `ai-vault` 与 `ai-vault-search`**
   - Commit：`feat(enterprise): wave 4.2 – remove ai-vault and session search`
   - **先抽离再删除**：grep 所有从 `ai-vault/` 导入的外部模块，把受保护功能仍依赖的工具（OpenCode/Orca-journal SQLite 读取器、DSH 辅助函数、`localLogFileIdentity` 等）提升到 `src/main/native-chat/` 或 `src/main/dsh/`。
   - 移除 `session-scanner-service-entry` 与 `session-search-worker-entry`。
3. **Wave 4.3 — 移除 `ssh` 支持与 `ssh2` 类型垫片**
   - Commit：`feat(enterprise): wave 4.3 – remove ssh support and ssh2 type shim`
   - 清理前先在 `OrcaRuntime` mixin 链中拼接/跳过 `OrcaRuntimeWithNotifySshStateChanged`。
4. **Wave 4.4 — 移除 `wsl` 宿主支持**
   - Commit：`feat(enterprise): wave 4.4 – remove wsl host support`
   - 清理 `src/main/wsl`、`moving-wsl-projects`、`wsl-*` transcript/hook-relay/skills 模块及 `wsl-transcript-fs-process-entry`。
5. **Wave 4.5 — 抽离共享 hosted-review UI 并移除 `github`**
   - Commit：`feat(enterprise): wave 4.5 – lift shared hosted-review UI and remove github`
   - **先抽离再删除**：将 `gitlab`、`gitea`、`source-control` 与 `src/renderer/` 共用的 PR/MR review、diff 评论、checks-panel 等组件与类型移至 `source-control/hosted-review/`，确保 GitLab 和 Gitea 完整可用。
   - 移除 `github-cache` 与 `github-cache-writer-worker-entry`。

---

## 5. 本地验证命令参考

> 注意：每次运行桌面构建/测试请设置 `ORCA_BACKGROUND_LAUNCH=1`（防止抢占桌面焦点）。低内存机器建议 `tsrs` 顺序执行并限制 `--checkers=2`。

```bash
# 1. 格式化与 Lint
pnpm exec oxfmt --write <files>
pnpm exec oxlint <files>
pnpm exec oxlint --config config/oxlint-js-plugins.json <files>
pnpm exec oxlint --config config/oxlint-react-doctor.json <files>

# 2. RPC 参数目录同步与校验
pnpm run generate:rpc-params-catalog
pnpm run verify:rpc-params-catalog

# 3. 顺序执行三个项目的类型检查
node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --project=config/tsconfig.cli.json --checkers=2
node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --project=config/tsconfig.node.json --checkers=2
node config/scripts/typecheck/project-execution/run-typecheck-projects-in-parallel.mjs --project=config/tsconfig.tc.web.json --checkers=2

# 4. 打包验证（需看到 [main-chunk-budget-guard] OK）
ORCA_BACKGROUND_LAUNCH=1 pnpm exec electron-vite build

# 5. 核心策略测试
ORCA_BACKGROUND_LAUNCH=1 pnpm test src/shared/enterprise/enterprise-policy.test.ts --maxWorkers=2
```
