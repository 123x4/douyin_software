# Antigravity Memory — 多 AI 协同开发记忆库

协作入口：[Codex 记忆与进度](../codex_memory/README.md) · [共同约定](../AGENTS.md)

本目录用于记录 Antigravity 在 `123x4/douyin_software` 项目中的每一轮操作、关键决策、代码变更和当前进展，目的：
1. **防止长对话遗忘**：确保跨轮次、跨会话仍能快速恢复上下文。
2. **多 AI 透明协作**：让其他协同开发的 AI 能通过本目录和 Git 提交历史，准确了解项目状态与历史改动。

---

## 当前项目总览（持续更新）

- **项目目标**：面向 **抖音小站**（2026 年 12 月上线）的竖屏互动小游戏 / 互动内容（“短游戏”）开发。
- **当前阶段**：已调研明确抖音小站官方开发流程、CLI 入口与技术约束（必须用 Canvas 2D / Three.js，纯 DOM 不支持），待用户确认是否立即安装官方 CLI。
- **官方关键入口**：
  - 抖音小站门户：`https://creator.douyin.com/doubridge`
  - 官方创作指引：`https://creator.douyin.com/doubridge/portal/guide`
  - 官方 CLI 安装指南：`https://creator.douyin.com/doubridge/interact_bridge_cli/install.md`
- **代码仓库状态**：尚无业务代码（仅含 `LICENSE` 和本记忆目录）。
- **云端环境**：Ubuntu 24.04，预装 Python 3.12、Node.js 22（`npm`/`pnpm`/`yarn`）、Go、Rust、Java、Docker、`git`、`gh`。

### 待确认事项
- [x] 明确抖音小站正常开发与发布流程（无需单独申请 SDK，官方提供公开 CLI + Skill；只需申请账号的抖音小站体验/投稿资格）
- [ ] 确认用户是否已开通抖音小站投稿资格（可登录 `https://creator.douyin.com/doubridge` 检查）
- [ ] 在云端环境安装抖音小站官方 CLI（`interact_bridge_cli`）并配置环境持久化
- [ ] 确定第一款竖屏互动小游戏的玩法与设计方案（基于 Canvas 2D 或 Three.js）
- [x] 每次本地 `git commit` 后同步 `git push` 到远程仓库 `origin/main`

---

## 记录规范

### 1. 文件命名
每轮操作生成一个独立文件，按日期和轮次递增：
```
YYYY-MM-DD_round-NNN_<简短英文主题>.md
```
例如：`2026-12-31_round-001_env-check-and-memory-init.md`

### 2. 单轮记录模板
每份轮次记录包含：
- **时间与轮次**
- **用户意图 / 任务目标**
- **执行的操作**（命令、文件增删改）
- **关键结论 / 决策**
- **Git 提交记录**
- **下一步计划 / 交接给其他 AI 的注意事项**

### 3. Git 协作约定
- 每次对项目的有效修改均执行原子化的 `git commit`，并立即 `git push origin main` 推送到 GitHub 远程仓库，确保用户及其他协作 AI 实时可见。
- 同步更新本文件顶部的「当前项目总览」，确保其他 AI 只读 `README.md` 即可掌握最新进度。

---

## 历史轮次索引

| 轮次 | 日期 | 文件 | 摘要 |
| --- | --- | --- | --- |
| Round 001 | 2026-12-31 | [2026-12-31_round-001_env-check-and-memory-init.md](./2026-12-31_round-001_env-check-and-memory-init.md) | 检查仓库环境、明确抖音小站方向、初始化 `antigravity_memory/` 协作记忆库 |
| Round 002 | 2026-12-31 | [2026-12-31_round-002_push-to-github.md](./2026-12-31_round-002_push-to-github.md) | 确认并推送 `antigravity_memory/` 至 GitHub 远程仓库 `origin/main`，明确后续每轮自动 push |
| Round 003 | 2026-12-31 | [2026-12-31_round-003_douyin-xiaozhan-workflow-research.md](./2026-12-31_round-003_douyin-xiaozhan-workflow-research.md) | 调研抖音小站官方创作指引、CLI 安装入口、账号资格申请流程与核心技术避坑点 |
