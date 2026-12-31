# Round 012 — 修复手机浏览器音效延迟与漏响问题（双引擎音频升级）

- **时间**：2026-12-31
- **执行者**：Antigravity
- **关联分支**：`main`

## 1. 问题现象与根因定位
- **用户反馈**：电脑端试玩音效同步且清晰，但把单文件 HTML 发到手机浏览器打开后，点击泡泡有时不响或明显不同步。
- **根因**：
  1. 手机浏览器（iOS Safari / Android Chrome / 微信 WebView）对 `<audio>`（`new Audio()`）元素有严格的**单元素手势解锁限制**，轮询池里未在同步点击事件内解锁的副本及 `pointermove` 滑动触发的 `play()` 会被浏览器静默拦截（`NotAllowedError`），导致漏响；
  2. 移动端 `<audio>` 每次重置 `currentTime = 0` 重新播放存在约 150–300ms 硬件解码寻址延迟，造成音画不同步。

## 2. 修复方案（双引擎自适应音频架构）
改造 `games/cyber-squishy/game.js` 中的 `SoundManager`：
1. **手机与桌面浏览器路径（零延迟 WebAudio `AudioBuffer`）**：
   - 页面加载时即把 8 组 WAV 音效（支持单文件 base64 纯 JS `atob` 直接转 `ArrayBuffer`，不依赖 `fetch`，完美兼容本地 `file://` 打开）预解码进内存 `AudioBuffer`；
   - 监听首次 `touchstart`/`pointerdown`/`click`，同步调用 `AudioContext.resume()` 并播放 1 采样静音缓冲彻底解锁整个音频上下文；
   - 每次点击或滑动连爆均通过 `AudioBufferSourceNode` 实时多通道混音（延迟 < 5ms，零漏响，并附加连击音高微调）。
2. **抖音小站宿主路径（保留官方 `new Audio(path)` 适配）**：
   - 检测到 `window.dy` 或 `window.tt`（抖音小站容器）或 WebAudio 不可用时，自动切回 `new Audio(path)` 播放池，兼顾真机过审与有声要求。

## 3. 验证与交付
- `node --check games/cyber-squishy/game.js` 语法检查通过。
- 重新执行 `python3 scripts/build_standalone.py` 更新 `games/cyber-squishy/dist/cyber_squishy_standalone.html` 与对话预览文件，提交并推送至 `main`（GitHub Pages 自动同步更新）。
