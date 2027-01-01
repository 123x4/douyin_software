# Antigravity Memory — 多 AI 协同开发记忆库

协作入口：[Codex 记忆与进度](../codex_memory/README.md) · [共同约定](../AGENTS.md)

本目录用于记录 Antigravity 在 `123x4/douyin_software` 项目中的每一轮操作、关键决策、代码变更和当前进展，目的：
1. **防止长对话遗忘**：确保跨轮次、跨会话仍能快速恢复上下文。
2. **多 AI 透明协作**：让其他协同开发的 AI 能通过本目录和 Git 提交历史，准确了解项目状态与历史改动。

---

## 当前项目总览（持续更新）

- **项目目标**：面向 **抖音小站**（2026 年 12 月上线）的竖屏互动小游戏 / 互动内容（“短游戏”）开发。
- **首款立项作品**：**《超薄蜡 · 脆皮捏捏工坊》v3.0**（对标并升级抖音爆款「超薄蜡脆皮捏捏」；9:16 竖屏纯 Canvas 2D，暖色实木工作台 + 双层「脆蜡壳 / Metaball 流体泥团」物理引擎，支持横划连碎、碎蜡片散落与粘泥、动态双色大理石混色、弹性拉丝（泥丝）与泥尖回弹、桌面果胶飞溅、6 款手作脆皮、图鉴与 DIY 调馅工坊、装袋/蜡厚/手感/震动完整工具栏，配套 11 组多层次 ASMR 音效）。
- **视觉参考图**：`docs/assets/cyber_squishy_preview.jpg`（v1.0 历史参考）
- **当前阶段**：**《超薄蜡 · 脆皮捏捏工坊》v3.0 已完成开发、本地 9:16 实测与截图视觉精修并推送至 `main` 主干**！支持 GitHub Pages 手机在线试玩（`https://123x4.github.io/douyin_software/`）与抖音小站双音频路径兼容。等待用户手机真机试玩反馈及账号（**多彩叶子**）抖音小站资格审核通过后推进投稿。
- **核心代码与构建产物**：
  - 游戏主源码：`games/cyber-squishy/index.html`、`games/cyber-squishy/game.js`
  - ASMR 音效资产（11 个 WAV，共 96.5 KB）：`games/cyber-squishy/assets/audio/*.wav`
  - 手机在线试玩入口（GitHub Pages）：`https://123x4.github.io/douyin_software/`（根目录 `index.html` 自动跳转至 `games/cyber-squishy/index.html`）
  - 音效合成脚本：`scripts/generate_audio.py`
- **官方关键入口**：
  - 抖音小站门户：`https://creator.douyin.com/doubridge`
  - 官方创作指引：`https://creator.douyin.com/doubridge/portal/guide`
  - 官方 CLI 安装指南：`https://creator.douyin.com/doubridge/interact_bridge_cli/install.md`
- **给协作 AI（Codex）的环境同步说明**：
  - 仓库级环境配置 `.agents/environment.json` 已在 `main` 主干生效，新云端会话会自动执行；手动复现亦只需运行：
    `curl -fsSL https://creator.douyin.com/doubridge/interact_bridge_cli/install.sh | bash`
  - 安装路径：`~/.local/bin/douyin-interact-bridge-cli` 与 `~/.agents/skills/douyin-interact-bridge-skill`（同时需保证 `~/.local/bin` 在 `PATH` 中）。
  - 校验命令：`douyin-interact-bridge-cli version --json`（确认 `ok: true`、`channel: "release"`、`version: "1.3.4"`、`sdk_version: "3.2.0"`）与 `douyin-interact-bridge-cli upgrade --check --json`。
  - 沙箱注意事项：在有沙箱的 Agent（如 Codex）中，安装、登录和连平台命令需联网，并需写权限到 `~/.local/bin`、`~/.agents/skills`、`~/.claude/skills`、`~/.douyin-interact-bridge-cli`；所有正式版命令**不要加 `--lane`**。
  - 重新生成音频：`python3 scripts/generate_audio.py`。
  - **禁止把登录授权 URL、user_code、Token 或 Cookie 写入仓库或记忆文件**；账号资格未开通前不要反复轮询登录态。
- **代码仓库状态**：`main` 主干包含 `index.html`、`.nojekyll`、`games/cyber-squishy/`（纯源码 + 8 个 WAV 音频）、`scripts/generate_audio.py`、`docs/assets/cyber_squishy_preview.jpg`、`.agents/environment.json`、`AGENTS.md`、`antigravity_memory/`、`codex_memory/`。
- **云端环境**：Ubuntu 24.04，预装 Python 3.12、Node.js 22（`npm`/`pnpm`/`yarn`）、Go、Rust、Java、Docker、`git`、`gh`，已安装 `douyin-interact-bridge-cli 1.3.4` + `douyin-interact-bridge-skill 1.3.3`。

### 待办事项
- [x] 明确抖音小站正常开发与发布流程（公开 CLI + Skill，账号需申请体验资格）
- [x] 确定第一款竖屏互动小游戏的玩法与设计方案：《赛博捏捏乐 / 解压泡泡工坊》（Canvas 2D）
- [x] 用户已提交抖音小站体验资格申请问卷（账号：多彩叶子，等待运营审核开通）
- [x] 在 Antigravity 云端环境安装并校验 `douyin-interact-bridge-cli` 与 `douyin-interact-bridge-skill`
- [x] 写入仓库级 `.agents/environment.json`、完成连续两次幂等验证并合入 `main` 主干
- [x] 明确 Git 协作模式：只在 `main` 主干直接开发提交并推送（不开分支/PR）
- [x] 完成《赛博捏捏乐》v1.0 纯 Canvas 2D 开发、8 组 ASMR 音效合成、9:16 浏览器实测审核，并精简移除单文件离线打包代码
- [ ] 同步通知 Codex 在其环境中按 `.agents/environment.json` 或上述步骤安装 `douyin-interact-bridge-cli`
- [ ] 账号资格开通后，完成 `douyin-interact-bridge-cli` 扫码授权与资格核验，读取 `douyin-interact-bridge-skill/SKILL.md` 并完成抖音小站真机预览与投稿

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
- **主干直推模式**：按用户要求，双方均直接在 `main` 分支上开发，不额外创建功能分支或 Pull Request；每次有效修改先拉取同步（`git pull --rebase origin main`），再原子化 `git commit` 并立即 `git push origin main`。
- 同步更新本文件顶部的「当前项目总览」，确保其他 AI 只读 `README.md` 即可掌握最新进度。

---

## 历史轮次索引

| 轮次 | 日期 | 文件 | 摘要 |
| --- | --- | --- | --- |
| Round 001 | 2026-12-31 | [2026-12-31_round-001_env-check-and-memory-init.md](./2026-12-31_round-001_env-check-and-memory-init.md) | 检查仓库环境、明确抖音小站方向、初始化 `antigravity_memory/` 协作记忆库 |
| Round 002 | 2026-12-31 | [2026-12-31_round-002_push-to-github.md](./2026-12-31_round-002_push-to-github.md) | 确认并推送 `antigravity_memory/` 至 GitHub 远程仓库 `origin/main`，明确后续每轮自动 push |
| Round 003 | 2026-12-31 | [2026-12-31_round-003_douyin-xiaozhan-workflow-research.md](./2026-12-31_round-003_douyin-xiaozhan-workflow-research.md) | 调研抖音小站官方创作指引、CLI 安装入口、账号资格申请流程与核心技术避坑点 |
| Round 004 | 2026-12-31 | [2026-12-31_round-004_game-concept-and-preview.md](./2026-12-31_round-004_game-concept-and-preview.md) | 确认账号待开通，定稿首款作品《赛博捏捏乐 / 解压泡泡工坊》并生成 9:16 视觉预览图 |
| Round 005 | 2026-12-31 | [2026-12-31_round-005_install-douyin-cli-and-sync.md](./2026-12-31_round-005_install-douyin-cli-and-sync.md) | 确认问卷已提交，安装并验证抖音小站官方 CLI 1.3.3 与 Skill 1.3.3，记录给 Codex 的可复现环境同步指南 |
| Round 006 | 2026-12-31 | [2026-12-31_round-006_persist-repo-env-json.md](./2026-12-31_round-006_persist-repo-env-json.md) | 持久化仓库级 `.agents/environment.json`，连续两次验证幂等性并通过 PR 提交 |
| Round 007 | 2026-12-31 | [2026-12-31_round-007_explain-pr-merge.md](./2026-12-31_round-007_explain-pr-merge.md) | 向用户解释“合并 PR”的含义与操作方式，并提供代为合并选项 |
| Round 008 | 2026-12-31 | [2026-12-31_round-008_merge-pr-and-main-only-workflow.md](./2026-12-31_round-008_merge-pr-and-main-only-workflow.md) | 合并 PR #1 到 `main` 并清理临时分支，确立后续仅在 `main` 主干直接提交推送的约定 |
| Round 009 | 2026-12-31 | [2026-12-31_round-009_explain-preview-methods.md](./2026-12-31_round-009_explain-preview-methods.md) | 说明作品开发期与发布前的多种预览方式（Antigravity 内置交互预览、GitHub Pages 手机网页预览、抖音小站真机二维码与门户模拟器） |
| Round 010 | 2026-12-31 | [2026-12-31_round-010_build-and-audit-cyber-squishy.md](./2026-12-31_round-010_build-and-audit-cyber-squishy.md) | 全网调研爆款解压玩法，一步到位完成《赛博捏捏乐》v1.0 纯 Canvas 2D 开发、ASMR 音效合成、9:16 浏览器试玩审核与单文件打包推送 |
| Round 011 | 2026-12-31 | [2026-12-31_round-011_enable-github-pages-mobile-play.md](./2026-12-31_round-011_enable-github-pages-mobile-play.md) | 添加根目录跳转页与 `.nojekyll` 并开启 GitHub Pages，实现手机浏览器直接在线试玩 |
| Round 012 | 2026-12-31 | [2026-12-31_round-012_fix-mobile-audio-sync.md](./2026-12-31_round-012_fix-mobile-audio-sync.md) | 定位并修复手机浏览器音效延迟/漏响问题：升级双引擎音频架构（手机/网页走 WebAudio AudioBuffer 零延迟解码，抖音小站容器走 `new Audio()`） |
| Round 013 | 2026-12-31 | [2026-12-31_round-013_explain-github-pages.md](./2026-12-31_round-013_explain-github-pages.md) | 向用户透明解释 GitHub Pages 在线试玩原理及已执行的 3 步仓库/设置操作 |
| Round 014 | 2026-12-31 | [2026-12-31_round-014_simplify-to-online-and-douyin.md](./2026-12-31_round-014_simplify-to-online-and-douyin.md) | 确认 HTTPS 在线试玩无本地 `file://` 限制，明确化繁为简：不再维护手机本地离线打开 HTML 兼容，只聚焦 GitHub Pages 在线试玩 + 抖音小站发布 |
| Round 015 | 2026-12-31 | [2026-12-31_round-015_remove-standalone-offline-code.md](./2026-12-31_round-015_remove-standalone-offline-code.md) | 删除单文件离线 HTML 打包产物、打包脚本及 `game.js` 中的 base64 data-URI 兼容代码，保留标准在线 WebAudio 与抖音小站 `new Audio()` 路径 |
| Round 016 | 2026-12-31 | [2026-12-31_round-016_repo-read-and-context-sync.md](./2026-12-31_round-016_repo-read-and-context-sync.md) | 新会话通读项目结构、核心代码与双方记忆，同步上下文并修正概览中已移除离线包的过时描述 |
| Round 017 | 2026-12-31 | [2026-12-31_round-017_repo-read-and-context-sync.md](./2026-12-31_round-017_repo-read-and-context-sync.md) | 通读全仓源码与最新双端记忆（含 Codex Round 003），完成上下文同步并向用户汇总项目现状 |
| Round 018 | 2026-12-31 | [2026-12-31_round-018_confirm-remote-push-status.md](./2026-12-31_round-018_confirm-remote-push-status.md) | 核对并向用户确认 `main` 分支（含 Round 017 与 Codex Round 003）已推送至 `origin/main` |
| Round 019 | 2026-12-31 | [2026-12-31_round-019_squishy-research-and-redesign-plan.md](./2026-12-31_round-019_squishy-research-and-redesign-plan.md) | 全网调研爆款电子捏捏（Taba 猫爪/脆皮/Super Slime/捏捏啵）核心解压机制，诊断 v1.0 痛点并提出重构方案供用户拍板 |
| Round 020 | 2026-12-31 | [2026-12-31_round-020_rebuild-volumetric-squishy-engine.md](./2026-12-31_round-020_rebuild-volumetric-squishy-engine.md) | 全面重构为《治愈捏捏乐》v2.0：2.5D 高度场+位移场软体物理、4 款治愈系捏捏、隔袋捏 PVC 袋、9 组动作驱动 ASMR 与轮廓抗锯齿优化 |
| Round 021 | 2026-12-31 | [2026-12-31_round-021_workflow-and-plugin-evaluation.md](./2026-12-31_round-021_workflow-and-plugin-evaluation.md) | 诊断与抖音爆款捏捏的 3 大核心差距，评估并推荐提升美术/3D/调试工作流的插件方案 |
| Round 022 | 2026-12-31 | [2026-12-31_round-022_douyin-reference-breakdown.md](./2026-12-31_round-022_douyin-reference-breakdown.md) | 成功访问并拆解抖音参考视频（超薄蜡·脆皮捏捏），形成 v3.0 流体拉丝+碎蜡片超越方案并确认无需新增插件 |
| Round 023 | 2026-12-31 | [2026-12-31_round-023_build-v3-crispy-wax-fluid-squishy.md](./2026-12-31_round-023_build-v3-crispy-wax-fluid-squishy.md) | 打造 v3.0《超薄蜡·脆皮捏捏工坊》：木纹台面、脆蜡连碎、Metaball 流体混色与拉丝、6 款手作、图鉴与工坊，实测并完成 3 项视觉精修 |
| Round 024 | 2026-12-31 | [2026-12-31_round-024_add-cache-busting-query.md](./2026-12-31_round-024_add-cache-busting-query.md) | 为入口跳转页与 `game.js` 引入添加 `?v=3.0` 防缓存参数，避免 GitHub Pages / 浏览器命中旧版 v2.0 缓存 |
| Round 025 | 2026-12-31 | [2026-12-31_round-025_explain-browser-login-isolation.md](./2026-12-31_round-025_explain-browser-login-isolation.md) | 解答内置浏览器与个人 Chrome 登录态隔离原因，说明可不解决及 2 种免装新插件的合规处理方式 |
| Round 026 | 2026-12-31 | [2026-12-31_round-026_chrome-remote-debugging-guidance.md](./2026-12-31_round-026_chrome-remote-debugging-guidance.md) | 说明通过已安装的 Chrome DevTools 插件（`chrome://inspect/#remote-debugging` + `--autoConnect`）合规复用个人 Chrome 登录态的步骤 |
| Round 027 | 2026-12-31 | [2026-12-31_round-027_locate-mcp-config-file.md](./2026-12-31_round-027_locate-mcp-config-file.md) | 定位本机 Antigravity 全局 MCP 配置文件 `C:\Users\yong\.gemini\config\mcp_config.json`，提供直接点击路径与极简操作步骤 |
| Round 028 | 2026-12-31 | [2026-12-31_round-028_write-mcp-config-and-check-node.md](./2026-12-31_round-028_write-mcp-config-and-check-node.md) | 应用户要求写入 `chrome-devtools` MCP `--autoConnect` 配置，并核实本机尚未安装 Node.js |
| Round 029 | 2026-12-31 | [2026-12-31_round-029_install-nodejs-lts.md](./2026-12-31_round-029_install-nodejs-lts.md) | 通过 `winget` 为本机自动安装并校验 Node.js LTS（v26.15.1），完成 Chrome DevTools MCP 运行环境准备 |
| Round 030 | 2026-12-31 | [2026-12-31_round-030_verify-chrome-devtools-autoconnect.md](./2026-12-31_round-030_verify-chrome-devtools-autoconnect.md) | 验证 `chrome-devtools` MCP `--autoConnect` 成功直连用户桌面 Chrome，并解答远程调试开关的使用方式 |
| Round 031 | 2027-01-01 | [2027-01-01_round-031_check-local-douyin-cli.md](./2027-01-01_round-031_check-local-douyin-cli.md) | 核查本机 Windows 尚未安装抖音小站 CLI 与 Skill，并拉取官方最新 `install.md` 确认一键安装与扫码授权步骤 |
| Round 032 | 2027-01-01 | [2027-01-01_round-032_install-local-douyin-cli.md](./2027-01-01_round-032_install-local-douyin-cli.md) | 本机 Windows 安装并校验 `douyin-interact-bridge-cli 1.3.4` 与 `douyin-interact-bridge-skill 1.3.4`，发起抖音创作者中心扫码授权 |
| Round 033 | 2027-01-01 | [2027-01-01_round-033_wait-for-douyin-access-approval.md](./2027-01-01_round-033_wait-for-douyin-access-approval.md) | 确认用户邀请码申请问卷已提交且处于待审核开通状态，按规范停在等待开通步骤不反复轮询 |
| Round 034 | 2027-01-01 | [2027-01-01_round-034_extract-douyin-survey-fields.md](./2027-01-01_round-034_extract-douyin-survey-fields.md) | 协助从抖音 App 调试信息中提取权限申请问卷常用字段，全程脱敏未写入仓库 |
| Round 035 | 2027-01-01 | [2027-01-01_round-035_explain-survey-uid-format.md](./2027-01-01_round-035_explain-survey-uid-format.md) | 解答权限申请问卷中单填 UserId 与整段粘贴调试信息的判断方式（已脱敏） |
| Round 036 | 2027-01-01 | [2027-01-01_round-036_draft-douyin-survey-pitch.md](./2027-01-01_round-036_draft-douyin-survey-pitch.md) | 为抖音小站权限申请问卷第 05–06 题撰写带在线可试玩 Demo 链接的作品介绍文案 |
| Round 037 | 2027-01-01 | [2027-01-01_round-037_draft-second-account-survey-pitch.md](./2027-01-01_round-037_draft-second-account-survey-pitch.md) | 为第二账号（对象抖音）撰写差异化的第 05–06 题抖音小站申请文案（治愈切皂与流沙手作方向） |
