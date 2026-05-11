---
name: mindmap-html-workflow
description: 通过对话澄清脑图内容与风格，维护或撰写带制表符大纲的 `*_脑图.md`，运行生成器产出可离线打开的 SVG 脑图 HTML，并向用户提供可打开的本地文件路径（含 file://）。在用户要求生成脑图、汇报用脑图、大纲转网页、脑图预览、iodraw 式脑图、排查材料并出脑图、导出脑图 HTML 时使用。
metadata: { "openclaw": { "requires": { "bins": ["node"] } } }
---

# 脑图 HTML 生成工作流（对话侧）

**适用宿主**：Cursor、Claude Code、OpenClaw 等兼容 [Agent Skills](https://agentskills.io/) 的 Agent；安装路径因产品而异，见同目录 [README](../README.md)。

本 Skill 约束 **Agent 与用户协作的顺序与交付物**；生成器参数、SVG 交互与主题实现见 [outline-to-mindmap-html](../outline-mindmap-html/SKILL.md) 与仓库 `tools/outline-mindmap/`。

## 何时使用

用户提到：生成脑图、脑图 HTML、汇报用脑图、大纲转网页、可预览脑图、离线脑图、把讨论整理成脑图、排查/归纳材料并出脑图等。

## 三条原则（必须遵守）

### 1. 先弄清「要生成什么内容的脑图」

在动笔写 md 或跑命令之前，向用户确认其一：

- **用户自备完整内容**：用户已给出中心主题与分支要点（可粘贴大纲、列表或脑图草稿）。
- **由 Agent 排查并生成**：用户只给材料（讨论稿、PRD、会议纪要等），由 Agent 阅读、归纳、补全缺口后再写大纲。

若材料不足，**明确列出**还需要的输入（例如：目标听众、汇报场景、必须保留的论点），避免凭空杜撰关键事实。

### 2. 风格：给用户可选方案并让其选定

在对话中列出 **风格选项**，请用户选一项（或确认默认）后再生成。

**与当前实现对齐的说明**：生成页支持 **四套页面配色**（浅色 / 深色 / 雾蓝 / 暖纸），用户在浏览器打开 `.mindmap.html` 后，可通过顶栏 **分段控件** 随时切换；**配色不写入 Markdown**，也不在 `generate.mjs` 命令行里区分。

若用户期望「打开文件即默认某配色」，属产品增强：可通过 URL 参数或 md frontmatter 驱动 `body[data-mm-theme]`（需在 `generate.mjs` / `interactive-mindmap-inline.js` 中扩展），本工作流 Skill 不强制实现。

### 3. 生成后交付可查看的 HTML 路径

运行生成器成功后，**必须**向用户给出：

1. **生成文件的绝对路径**（便于复制到访达或终端）。
2. **可点击或复制的 `file://` URL**（单一路径时写成 `file:///完整路径/xxx.mindmap.html`，注意 macOS 上路径空格等需编码则提示用户复制路径后「右键 → 打开方式 → 浏览器」亦可）。

并 **一句话** 说明：用浏览器打开即可；页内支持预览/编辑、缩放拖移、导出 PNG/JSON 等（细节见 outline-to-mindmap-html Skill）。

## 标题显示规则

- 页面 **`<title>`** 与 **`<h1>`** 来自 Markdown **第一行一级标题**：`# 标题`。
- Agent 应根据用户提供的汇报主题 / 脑图主题 **撰写或核对这一行**。
- 若用户只提供正文大纲而没有 `#`，Agent 应先补上一行合适的 `# …`，再写 `## 二、大纲文本` 与正文。

## 源文档结构（与生成器一致）

目标文件建议命名：`*_脑图.md`，且包含：

1. 首行 `# 标题`（即页面标题）。
2. 章节 `## 二、大纲文本`。
3. 其下 ` ```text ` 代码块，内为 **制表符缩进** 的树状大纲（一级一条、子级多一个 `\t`，与 XMind 文本导入习惯一致）。

## 生成命令（在仓库根目录执行）

```bash
node tools/outline-mindmap/generate.mjs path/to/your-outline.md
```

- 默认输出：与源文件同目录下的 **`原名.mindmap.html`**（扩展名 `.mindmap.html`）。
- 自定义输出：`node tools/outline-mindmap/generate.mjs path/to/x.md -o path/out.html`

## Agent 推荐步骤（ checklist ）

1. 询问：内容是 **自备** 还是 **代整理**；代整理则收集/阅读用户材料。
2. 列出 **风格/配色** 选项（四套名称 + 说明打开后仍可切换），请用户选择或确认默认。
3. 撰写或更新 `*_脑图.md`（含正确 `#` 与 `## 二、大纲文本` + tab 大纲）。
4. 运行 `generate.mjs`，确认命令退出成功、文件已写出。
5. 回复用户：**绝对路径** + **`file://` 链接** + 一句打开与能力说明。

## 实现与维护（技术侧）

- 对话流程：本 Skill（`mindmap-html-workflow`）。
- 模板字段、内联脚本、主题与导出：**[outline-to-mindmap-html](../outline-mindmap-html/SKILL.md)**。
- 代码：`tools/outline-mindmap/generate.mjs`、`tools/outline-mindmap/interactive-mindmap-inline.js`。
