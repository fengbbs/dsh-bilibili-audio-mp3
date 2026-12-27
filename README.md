# dsh-bilibili-audio-mp3

[中文](#中文) | [English](#english)

一个用于 [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) 的插件：从 B 站公开视频链接或 BV 号提取背景音乐 / 音频轨道，导出为带 ID3 信息的 MP3（默认 192 kbps）或无损复制的 M4A。

> 仅提取音频，不下载视频画面。请仅用于你有权使用的公开视频内容，并遵守相关版权与平台条款。

## 中文

### 功能

- 向 DSH Agent 注册工具 `export_bilibili_audio`
- 支持完整分享链接（自动忽略跟踪参数）或裸 BV 号
- 自动选择最高码率音频流，输出 MP3（带标题、UP 主、来源 BV 号 ID3 元数据）或 M4A
- 可选输出目录、码率、分 P 页码；零第三方 npm 运行时依赖

### 前置依赖

- Node.js >= 22
- `ffmpeg` 与 `ffprobe` 已在 PATH 中

### 安装

```sh
# 从 npm 安装（发布后）
dsh plugin --profile desktop add dsh-bilibili-audio-mp3

# 从本地检出的源码安装
dsh plugin --profile demo add ./dsh-bilibili-audio-mp3

# 验证配置层是否挂载
dsh --profile demo --dump-config
```

卸载：

```sh
dsh plugin --profile demo remove dsh-bilibili-audio-mp3
```

### 使用

在 DSH 对话中直接说：

- 「把这个 B 站视频的背景音乐导出成 MP3：https://www.bilibili.com/video/BV...」
- 「提取 BV1GoeQ6RExH 的音频，保存到 ~/Music」

Agent 会调用 `export_bilibili_audio` 工具并返回输出文件路径、时长与大小。

也可独立运行命令行：

```sh
node scripts/export_audio.mjs "https://www.bilibili.com/video/BV..." --output-dir ./audio --format mp3 --bitrate 192k
```

### 权限与范围说明

- 网络：仅请求 `api.bilibili.com` 与 B 站返回的音频 CDN 地址
- 本地：写入用户指定目录（默认为当前工作目录），临时文件写入系统临时目录并自动删除
- 执行：通过 `execFile` 调用本机 `ffmpeg` / `ffprobe`，不执行 shell 拼接
- 不包含任何账号凭据、Cookie 或令牌

### 发布到社区市场

1. `npm publish` 发布带 `dsh-plugin` / `deepseek-harness` 关键词的包
2. 将源码推送到公开 GitHub 仓库，添加 topic `dsh-plugin` 与 `deepseek-harness`
3. 在 `dshopen.org` 提交收录申请（需公开源码 + 可安装 npm 版本 + MIT 许可证）

---

## English

A [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) plugin that extracts the background music or audio track from a public Bilibili video URL or BV ID and exports it as an ID3-tagged MP3 (192 kbps by default) or a lossless M4A copy.

> Audio only, no video stream. Use only with content you are entitled to access, and respect applicable copyright and platform terms.

### Features

- Registers the `export_bilibili_audio` agent tool into DSH
- Accepts full share URLs (tracking parameters ignored) or plain BV IDs
- Picks the highest-bitrate audio stream; writes MP3 with title, uploader and source BV ID metadata, or streams the original AAC into an M4A container
- Optional output directory, bitrate and page number; no third-party runtime dependencies

### Requirements

- Node.js >= 22
- `ffmpeg` and `ffprobe` available on PATH

### Install

```sh
dsh plugin --profile desktop add dsh-bilibili-audio-mp3
dsh --profile desktop --dump-config
```

### Usage

Ask the DSH agent:

- "Extract the background music from this Bilibili video as MP3: https://www.bilibili.com/video/BV..."
- "Export the audio of BV1GoeQ6RExH to ~/Music"

### Permissions

- Network: `api.bilibili.com` and the audio CDN URL returned by the API only
- Filesystem: writes to the chosen output directory and cleans up its temporary file
- Execution: invokes local `ffmpeg` / `ffprobe` via `execFile` (no shell interpolation)
- No credentials, cookies or tokens are bundled

## License

MIT © fengbbs
