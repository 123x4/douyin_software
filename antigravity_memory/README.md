# Antigravity Memory — 多 AI 协同开发记忆库

协作入口：[Codex 记忆与进度](../codex_memory/README.md) · [共同约定](../AGENTS.md)

本目录用于记录 Antigravity 在 `123x4/douyin_software` 项目中的每一轮操作、关键决策、代码变更和当前进展，目的：
1. **防止长对话遗忘**：确保跨轮次、跨会话仍能快速恢复上下文。
2. **多 AI 透明协作**：让其他协同开发的 AI 能通过本目录和 Git 提交历史，准确了解项目状态与历史改动。

---

## 当前项目总览（持续更新）

- **项目目标**：面向 **抖音小站**（2026 年 12 月上线）的竖屏互动小游戏 / 互动内容（“短游戏”）开发。
- **首款立项作品**：**《赛博捏捏乐 / 解压泡泡工坊》**（9:16 竖屏物理解压互动小游戏，HTML5 Canvas 2D + 程序合成音效；包含果冻、气泡、木鱼、史莱姆四种材质、30 秒解压挑战、连击暴击特效与“今日解压指数”结果卡片）。
- **视觉参考图**：`docs/assets/cyber_squishy_preview.jpg`
- **当前阶段**：用户正在提交抖音小站体验资格申请问卷（账号：**多彩叶子**），并已确认首款作品方向；待安装官方 CLI 并启动开发。
- **官方关键入口**：
  - 抖音小站门户：`https://creator.douyin.com/doubridge`
  - 官方创作指引：`https://creator.douyin.com/doubridge/portal/guide`
  - 官方 CLI 安装指南：`https://creator.douyin.com/doubridge/interact_bridge_cli/install.md`
- **代码仓库状态**：含 `LICENSE`、`antigravity_memory/` 和首款作品概念图 `docs/assets/cyber_squishy_preview.jpg`。
- **云端环境**：Ubuntu 24.04，预装 Python 3.12、Node.js 22（`npm`/`pnpm`/`yarn`）、Go、Rust、Java、Docker、`git`、`gh`。

### 待确认事项
- [x] 明确抖音小站正常开发与发布流程（无需单独申请 SDK，官方提供公开 CLI + Skill；只需申请账号的抖音小站体验/投稿资格）
- [x] 确定第一款竖屏互动小游戏的玩法与设计方案：《赛博捏捏乐 / 解压泡泡工坊》（Canvas 2D）
- [ ] 等待用户抖音账号（多彩叶子）通过抖音小站体验资格审核
- [ ] 在云端环境安装抖音小站官方 CLI（`interact_bridge_cli`）并配置环境持久化
- [ ] 搭建《赛博捏捏乐》项目脚手架并完成可玩原型与真机测试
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
| Round 004 | 2026-12-31 | [2026-12-31_round-004_game-concept-and-preview.md](./2026-12-31_round-004_game-concept-and-preview.md) | 确认账号待开通，定稿首款作品《赛博捏捏乐 / 解压泡泡工坊》并生成 9:16 视觉预览图 |
