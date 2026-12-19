# FolioAudio · 声阅

<p align="center">
  <strong>轻量、美观、本地优先（Local-first）的跨平台桌面端有声书播放器</strong><br />
  <sub>A lightweight, refined, local-first desktop audiobook player built with Electron, React, TypeScript &amp; SQLite.</sub>
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-45+-47848F.svg" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB.svg" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6.svg" />
</p>

---

## 简介 (Overview)

**FolioAudio（声阅）** 是一款专为本地有声书打造的桌面端播放软件。所有书库元数据、单书独立配置、播放进度、书签笔记与外观主题均存储在本地 SQLite 数据库中，**无需账号、完全离线、不上传任何个人文件**。

它针对有声书长音频收听痛点进行了深度打磨：支持文件夹自然排序导入、单文件 `.m4b` 内嵌章节零依赖解析、**单书/全局固定时长片头片尾跳过（含短章边界保护）**、跳过前置非正文音轨、暂停后自动回退衔接、10 秒音量渐弱睡眠定时器，以及 6 套精选护眼主题与自定义氛围背景图淡化融合效果。

---

## 核心功能 (Features)

### 1. 书库与多形态导入管理
- **文件夹即书籍**：选择一个本地文件夹作为一本有声书导入，自动递归扫描内部音频（支持 `MP3`、`M4B`、`M4A`、`FLAC`、`OGG`、`WAV`、`AAC`、`OPUS`、`WEBM`）。
- **智能自然排序（Natural Sort）**：同时支持阿拉伯数字与中文数字章节（确保 `第2章` 排在 `第10章` 前、`第二章` 排在 `第十章` 前，且支持多层级分卷目录如 `CD2/` 与 `CD10/`）。
- **单文件 M4B 内嵌章节解析**：内置纯 TypeScript 随机读取 MP4/M4B 解析器，同时支持 QuickTime `chap` 章节轨道（Apple Books / Audible / FFmpeg）与 Nero `chpl` 原子，无需安装 FFmpeg，同一 M4B 文件内切章零重载无缝跳转。
- **拖拽快速导入**：支持将本地文件夹或音频文件直接拖入窗口自动导入并播放。
- **元数据与封面自动识别**：读取音频内嵌标签与封面；若无内嵌封面，自动识别目录内的 `cover/folder/front.{jpg,png,webp}`；无图时自动生成精致的书脊质感封面。

### 2. 片头片尾跳过与非正文过滤
- **单书级 & 全局级固定时长跳过**：每本书可独立配置「跳过片头（秒）」与「跳过片尾（秒）」，亦可一键遵循全局默认值。切章时自动从片头跳过点起播，剩余时长 ≤ 片尾跳过秒数时自动无缝切换至下一章，进度条上同步高亮可视化跳过区间。
- **短章边界保护**：当某章节总时长 ≤（片头跳过 + 片尾跳过）之和时，自动忽略跳过规则并完整播放该章，防止死循环或误跳过整章。
- **人性化手动拖动**：手动将进度条拖回片头或片尾区域时允许正常试听，不会强行弹回或跳章。
- **跳过前置非正文内容**：章节列表支持一键「设为正文起始章节」（自动跳过其前方的预告、序言等非正文音轨），也支持对任意单章标记「跳过/恢复」及隐藏/显示筛选。
- **模块化架构预留**：跳过策略已抽离为独立纯函数引擎（`src/shared/skipEngine.ts`），并预留 `SkipDetectorProvider` 扩展接口，方便后续接入音频指纹或 ASR 自动片头片尾检测。

### 3. 有声书专属听书体验
- **变速不变调播放**：支持 `0.5x ~ 3.0x`（步长 `0.1x`）自由调速，启用 `preservesPitch` 保持人声自然音色。
- **自定义快进快退**：支持自定义后退/前进步长（默认 `-15s` / `+30s`）、进度条悬停时间预览、音量调节与静音。
- **断点续播 + 暂停自动回退（Smart Resume）**：精确到秒持久化每本书的播放章节与进度；暂停或重新打开软件超过设定时长（默认 60 秒）后恢复播放时，自动回退 5 秒衔接上下文。
- **睡眠定时器（Sleep Timer）**：支持 `15 / 30 / 45 / 60 分钟`、自定义分钟数及「播完当前章节后停止」；停止前最后 10 秒（可调）平滑音量渐弱（Fade-out），暂停后自动恢复原音量并轻柔回退数秒。
- **书签与笔记系统**：随时打点记录当前时间点（自动冻结按键瞬间进度）并附简短备注，支持按单书查看或在「全部书签」中跨书搜索、编辑与一键跳转播放。
- **倍速折算剩余时长**：书库列表与书籍详情页实时显示整书正文完成百分比，以及**按当前倍速折算后的实际剩余收听时间**。

### 4. 外观主题与自定义氛围背景
- **6 套精选护眼主题**：默认深色主题 **静夜靛蓝 (`Midnight Indigo`)**，并内置 **松烟墨绿 (`Pine & Sage`)**、**暖咖书房 (`Warm Espresso`)**、**暮色梅影 (`Velvet Dusk`)**、**素笺暖纸 (`Warm Paper`)**、**晴岚浅灰 (`Nordic Mist`)**，支持侧栏一键切换。
- **自定义背景图与淡化融合**：支持导入本地图片或「跟随当前播放书籍封面」作为氛围背景，内置 **顶部渐隐**、**全局柔和淡化**、**边缘暗角融合** 3 种主题自适应渐变淡化模式，并可自由调节背景可见度、模糊度与面板毛玻璃通透感。

---

## 键盘快捷键 (Keyboard Shortcuts)

| 快捷键 | 功能说明 |
| :--- | :--- |
| `Space` | 播放 / 暂停 |
| `←` / `→` | 快退 / 快进（按设置步长，默认 -15s / +30s） |
| `Shift + ←` / `→` | 切换上一章 / 下一章 |
| `↑` / `↓` | 音量 +5% / -5% |
| `M` | 静音 / 取消静音 |
| `[` / `]` | 降低 / 提高倍速（步长 0.1x） |
| `B` | 在当前进度快速添加书签（自动冻结打点时刻） |
| `S` | 打开 / 关闭睡眠定时器 |

> 在任何输入框内键入文字或处于中文输入法组合态时，全局快捷键会自动避让。

---

## 技术栈与架构 (Tech Stack)

- **桌面端框架**：Electron + `electron-vite` + `electron-builder`
- **前端界面**：React 19 + TypeScript + Tailwind CSS v4 + Zustand + Lucide Icons
- **本地存储**：SQLite（`sql.js` WebAssembly，零 C++ 原生编译依赖，原子写盘防损坏）
- **媒体流协议**：自定义 `audiobook-media://` 协议，实现 HTTP `206 Partial Content` 分片流式读取与本地路径白名单校验
- **音频元数据**：`music-metadata` + 自研纯 TS MP4/M4B 章节解析器（`src/main/scanner/m4bChapters.ts`）
- **单元测试**：Vitest

```text
src/
├── main/           # Electron 主进程（SQLite 数据库、媒体流协议、书籍扫描与 M4B 章节解析、IPC）
├── preload/        # contextBridge 安全桥接（严格开启 contextIsolation & sandbox）
├── shared/         # 共享领域模型与纯函数（自然排序、跳过引擎与边界保护、倍速时长计算、主题配置）
└── renderer/       # React 渲染进程（音频控制器、睡眠定时器、Zustand 状态库、桌面端 UI 组件）
tests/              # Vitest 单元测试与集成测试
```

---

## 本地开发与打包运行 (Development & Build)

### 环境要求
- **Node.js** `>= 20`（推荐 LTS）
- **npm** `>= 10`

### 1. 克隆项目并安装依赖

```bash
git clone https://github.com/fuliez/folio-audio.git
cd folio-audio
npm install
```

> **提示**：如因网络或 npm 脚本策略导致 Electron 二进制未自动下载，可手动执行一次 `node node_modules/electron/install.js`。

### 2. 开发模式运行

```bash
npm run dev
```

### 3. 类型检查与单元测试

```bash
npm run typecheck
npm test
```

### 4. 生产构建与桌面端打包

```bash
# 构建主进程、预加载脚本与渲染进程产物
npm run build

# 打包当前平台未压缩目录（快速预览）
npm run package

# 按平台生成安装包（Windows NSIS / macOS DMG / Linux AppImage）
npm run package:win
npm run package:mac
npm run package:linux
```

---

## 后续可选 Roadmap

- [ ] **自动片头片尾检测**：基于已预留的 `SkipDetectorProvider` 接口，接入音频声纹比对（Chromaprint / MFCC）或本地 ASR 自动识别跨章节重复片头片尾。
- [ ] **人声增强与静音跳过**：基于 Web Audio API 提供均衡器（EQ）、人声响度均衡与长静音智能加速。
- [ ] **系统媒体键与托盘控制**：接入操作系统 Media Session / 全局媒体快捷键及最小化到托盘。
- [ ] **文件夹监听与增量刷新**：自动检测有声书目录新增章节并无损增量同步。
- [ ] **多端局域网同步 / OPDS 支持**：保持本地优先前提下的可选局域网进度同步。

---

## 开源协议 (License)

本项目基于 [MIT License](./LICENSE) 开源。
