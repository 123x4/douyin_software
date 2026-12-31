# Round 026 — 说明复用个人 Chrome 登录态的官方合规配置路径

- **时间**：2026-12-31
- **执行者**：Antigravity（本地 Windows 会话）
- **关联分支**：`main`

## 1. 用户意图 / 任务目标
用户明确表示不希望每次被独立沙箱浏览器挡在登录墙外，询问如何把个人已登录的 Chrome 浏览器访问权限授予 AI。

## 2. 执行的操作
1. 检查 Git 状态（注意到工作区存在其他未提交的游戏改动与截图文件，本轮严格只暂存记忆文件，避免干扰并行开发）并阅读 `codex_memory/README.md`。
2. 查阅已安装插件 `chrome-devtools-plugin` 的 `troubleshooting/SKILL.md` 官方文档，核实 `--autoConnect` 与 `--browser-url` 的官方配置方式。

## 3. 关键结论
- **Antigravity 内置浏览器**：底层强制沙箱隔离，不支持直接挂载日常 Chrome Profile。
- **官方合规连接你已登录 Chrome 的正确方式**：使用已安装的 **Chrome DevTools** 插件（`chrome-devtools-mcp`）：
  1. 在日常运行的 Chrome（144+）中打开 `chrome://inspect/#remote-debugging`，勾选启用远程调试；
  2. 在 `chrome-devtools` MCP 配置参数中添加 `--autoConnect`（或以 `--remote-debugging-port=9222` 启动 Chrome 并配置 `--browser-url=http://127.0.0.1:9222`）；
  3. 首次连接时在 Chrome 弹窗点允许即可直接复用所有已登录标签页，不需要时可随时取消勾选关闭。

## 4. 验证结果
- 已核对插件官方技能文档，仅提交并推送本轮 `antigravity_memory` 记录，未改动工作区其他文件。

## 5. 下一步计划 / 待办
- 若用户开启了 Chrome 远程调试并希望验证连接，可随时配合测试。
