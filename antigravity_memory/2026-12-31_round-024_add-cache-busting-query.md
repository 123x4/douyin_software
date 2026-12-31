# Round 024 — 添加版本号防缓存参数解决 GitHub Pages 旧版缓存问题

- **时间**：2026-12-31
- **执行者**：Antigravity（本地 Windows 会话）
- **关联分支**：`main`

## 1. 用户意图 / 任务目标
用户截图反馈打开 GitHub Pages 链接时画面仍显示旧版 v2.0（《治愈捏捏乐》猫爪/大福/脆皮/布丁）。

## 2. 执行的操作
1. 定位原因：GitHub Pages 推送后部署有约 1–2 分钟构建延迟，且浏览器强缓存了未带版本参数的 `index.html` 与 `game.js`。
2. 在 [games/cyber-squishy/index.html](../games/cyber-squishy/index.html) 中为脚本引入添加 `?v=3.0` 防缓存参数（`./game.js?v=3.0`），并在根目录 [index.html](../index.html) 跳转链接中同步带上 `?v=3.0`。

## 3. 关键结论
- 带版本号查询串后，刷新页面即可绕过浏览器对旧版 `game.js` 的缓存，确保看到最新的 v3.0《超薄蜡 · 脆皮捏捏工坊》。

## 4. 验证结果
- 已修改并推送至 `origin/main`，提醒用户等待约 1 分钟后强制刷新（`Ctrl + F5` 或带 `?v=3.0` 访问）。

## 5. 下一步计划 / 待办
- 等待用户看到新版 v3.0 并给出试玩手感反馈。
