# Round 015 — 删除手机离线打开 HTML 相关冗余代码与打包产物

- **时间**：2026-12-31
- **执行者**：Antigravity
- **关联分支**：`main`

## 1. 任务目标
按用户要求删除此前为“安卓手机直接打开本地静态 HTML（`file://`）”而加入的冗余代码和单文件打包产物，保持仓库简洁干净。

## 2. 执行的操作
1. 删除单文件离线打包产物与脚本：
   - 删除 `games/cyber-squishy/dist/cyber_squishy_standalone.html`（及 `dist/` 目录）
   - 删除 `scripts/build_standalone.py`
2. 精简 `games/cyber-squishy/game.js` 中的 `SoundManager`：
   - 移除 `window.__EMBEDDED_AUDIO__` 与 `_dataUriToArrayBuffer()`（仅用于离线单文件 base64 解码的逻辑）；
   - 保留在线 HTTPS 浏览器的零延迟 WebAudio（`fetch('./assets/audio/*.wav')` + `decodeAudioData`）与抖音小站宿主容器的 `new Audio(relPath)` 路径。
3. 执行 `node --check games/cyber-squishy/game.js` 语法检查通过。
4. 更新 `antigravity_memory/README.md` 并记录本轮日志，提交并推送到 `main`。
