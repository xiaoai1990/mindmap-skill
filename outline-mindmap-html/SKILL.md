---
name: outline-to-mindmap-html
description: 把梳理好的大纲（或《汇报用脑图》模板 md）转成可离线打开的 SVG 脑图 HTML：中心+左右分支、曲线连线；编辑/预览、滚轮缩放与拖移、导出 PNG 与 JSON。用户提到脑图 HTML、iodraw 类思维导图、大纲转网页、梳理内容变脑图时使用。
metadata: { "openclaw": { "requires": { "bins": ["node"] } } }
---

**适用宿主**：Cursor、Claude Code、OpenClaw 等；本目录在仓库中名为 `outline-mindmap-html`，安装到 skills 根时建议目录名为 `outline-to-mindmap-html` 与上文 `name` 一致（可用符号链接），说明见 [README](../README.md)。

> **对话流程**（先问内容与风格、再交付 HTML 路径）：见同目录 [mindmap-html-workflow](../mindmap-html-workflow/SKILL.md)。

# 梳理内容 → SVG 脑图 HTML

交互与视觉参考常见思维导图（如 [iodraw 思维导图](https://www.iodraw.com/mind)）的简化版：**中心主题、左右分支、圆角框、贝塞尔连线、端点小圆点**。**编辑**模式：双击改字、「+」「×」增删、恢复初始、导出 JSON。**预览**模式：隐藏增删按钮，不可编辑。**导出 PNG**：整图位图（2× 分辨率）。无 Mermaid 区块、无 CDN。

## 产出

- **页面**：全宽；**四套配色**（浅色 / 深色 / 雾蓝 / 暖纸）通过顶栏 **分段控件** 切换，写入 `localStorage`；Apple 式排版（SF 系字体、负字距、毛玻璃工具栏、细分割线）。画布与节点颜色由 **CSS 变量** 驱动；**导出 PNG** 时把当前主题的计算色写入 SVG 内联样式以保证位图一致。
- **脑图区**：内联 `interactive-mindmap-inline.js`，**不依赖 CDN**；顶栏 **预览 / 编辑** 切换、**放大 / 缩小 / 适应**、**导出 PNG**；编辑态另有 **恢复初始**、**导出 JSON**。

## 源文档（`*_脑图.md`）

1. `# 标题` → 页面主标题（`<h1>` 与 `<title>`）。
2. `## 二、大纲文本` 下，` ```text ` + **制表符缩进** 大纲（与 XMind 文本导入一致）。

## 生成命令（仓库根目录）

```bash
node tools/outline-mindmap/generate.mjs path/to/your-outline.md
```

默认输出：同目录 `原名.mindmap.html`。

## 实现位置

- 布局与交互：`tools/outline-mindmap/interactive-mindmap-inline.js`
- 打包与页面 CSS：`tools/outline-mindmap/generate.mjs`（含 `addIdsToTree`）

## Agent 行为

1. 从 PRD/讨论稿整理出 tab 大纲，写入或更新 `*_脑图.md`。
2. 运行 `generate.mjs`，把生成的 `.mindmap.html` 路径告诉用户。
3. 用户要改交互或样式：改 `interactive-mindmap-inline.js` 或 `generate.mjs` 内 CSS。
