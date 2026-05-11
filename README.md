# mindmap-skill

面向 **Cursor、Claude Code、OpenClaw** 等支持 [Agent Skills](https://agentskills.io/) 的工具：把带制表符大纲的 Markdown（`*_脑图.md`）转成 **可离线打开的 SVG 脑图 HTML**（编辑/预览、缩放拖移、多套配色、导出 PNG/JSON）。与本仓库 [`tools/outline-mindmap/`](tools/outline-mindmap/) 下的 Node 生成器配套使用。

仓库地址：<https://github.com/xiaoai1990/mindmap-skill>

每个子目录为独立 Skill（根目录含 `SKILL.md` + YAML frontmatter），三端格式一致；差异主要在 **安装路径** 与 **OpenClaw** 的符号链接/配置项（见下表）。

---

## 多工具对照

| 项目 | Cursor | Claude Code | OpenClaw |
|------|--------|--------------|----------|
| 典型安装位置 | 项目内 `.cursor/skills/<技能目录>/` | 项目内 `.claude/skills/<技能目录>/` 或用户级 `~/.claude/skills/` | `~/.agents/skills/`、`~/.openclaw/skills/`、工作区 `/skills`，或 `~/.openclaw/openclaw.json` 里 `skills.load.extraDirs` |
| 发现方式 | Agent 附加 Skill / 扫描 skills 目录 | 同上（[官方说明](https://docs.anthropic.com/en/docs/claude-code/skills)） | 多根目录优先级 + 可选 `extraDirs`；详见 [Skills](https://docs.openclaw.ai/tools/skills) 与 [Skills config](https://docs.openclaw.ai/tools/skills-config) |
| 符号链接 | 支持（推荐链到本仓库子目录） | 支持 | 若技能根内为链到仓库外目录，需在配置中加 `skills.load.allowSymlinkTargets`（[说明](https://docs.openclaw.ai/tools/skills-config#symlinked-sibling-repos)） |
| 目录名与 `name` | 建议一致；本仓库 `outline-mindmap-html` 目录对应 frontmatter `name: outline-to-mindmap-html` | 同上 | **建议一致**：OpenClaw 文档推荐目录名与 frontmatter `name` 对齐；可用 **符号链接** 安装为 `outline-to-mindmap-html` → 指向 `outline-mindmap-html`（见下文） |

---

## 功能概览

| 能力 | 说明 |
|------|------|
| 对话工作流 | 何时问清内容/风格、如何交付 `file://` 路径 → [`mindmap-html-workflow`](mindmap-html-workflow/SKILL.md) |
| 技术约定 | `*_脑图.md` 结构、`generate.mjs` 用法、实现文件位置 → [`outline-to-mindmap-html`（源码目录 `outline-mindmap-html`）](outline-mindmap-html/SKILL.md) |
| 离线 HTML | 无 CDN 依赖，浏览器直接打开 `.mindmap.html` 即可 |

---

## 环境要求

| 依赖 | 版本 / 说明 |
|------|----------------|
| [Node.js](https://nodejs.org/) | **v18+**（推荐当前 LTS；需支持 `import` / ES Module） |
| [Cursor](https://cursor.com/) | 使用 Agent 并 **附加 Skill**，或安装到 `.cursor/skills/` |
| [Claude Code](https://docs.anthropic.com/en/docs/claude-code/skills) | 将本仓库根下两个技能子文件夹放入 `.claude/skills/` 或 `~/.claude/skills/` |
| [OpenClaw](https://docs.openclaw.ai/tools/skills) | 将技能目录放入任一技能根，或通过 `skills.load.extraDirs` 指向 **本仓库根目录**（与下文 `extraDirs` 示例一致） |
| 仓库布局 | 使用生成器时，在 **本仓库根目录** 执行 `node tools/outline-mindmap/generate.mjs …`；或将本仓库整体作为子目录放入你的业务项目后，从该业务项目根调整命令中的相对路径 |

---

## 安装规则

以下假设：你已克隆本仓库到本地（例如 `~/Projects/mindmap-skill`），路径请按实际替换。

### 0. Claude Code（与 Cursor 二选一或并存）

在业务项目根创建 `.claude/skills`（或复制到用户级 `~/.claude/skills/`），然后 **符号链接** 或 **复制** 两个子目录，目标结构示例：

```text
.claude/skills/mindmap-html-workflow/SKILL.md
.claude/skills/outline-to-mindmap-html/SKILL.md   # 推荐用下方「别名链接」满足 name 与目录一致
```

**目录名与 `name` 对齐（推荐）**：`outline-mindmap-html` 文件夹内 frontmatter 为 `name: outline-to-mindmap-html`。对 Claude Code / OpenClaw 建议安装时目录名为 `outline-to-mindmap-html`：

```bash
# 在业务项目根执行；将 MINDMAP_SKILL_ROOT 换成本仓库克隆路径
export MINDMAP_SKILL_ROOT="$HOME/Projects/mindmap-skill"
mkdir -p .claude/skills
ln -sf "$MINDMAP_SKILL_ROOT/mindmap-html-workflow" .claude/skills/mindmap-html-workflow
ln -sf "$MINDMAP_SKILL_ROOT/outline-mindmap-html" .claude/skills/outline-to-mindmap-html
```

安装后可用 `/mindmap-html-workflow` 等（以 Claude Code 当前版本为准）或依赖模型自动选用 Skill。

### 0b. OpenClaw

1. **整包目录加入扫描**（最低优先级）：编辑 `~/.openclaw/openclaw.json`，在 `skills.load.extraDirs` 中加入 **本仓库根目录** 绝对路径，例如：

```json5
{
  skills: {
    load: {
      extraDirs: ["/你的路径/mindmap-skill"],
    },
  },
}
```

OpenClaw 会扫描该根下的一级子目录（如 `mindmap-html-workflow/`、`outline-mindmap-html/`）。子目录名可与 frontmatter `name` 不同（本仓库为 `outline-mindmap-html` + `name: outline-to-mindmap-html`）；若某版本校验较严，可在 `~/.agents/skills` 下单独建 **`outline-to-mindmap-html` → `…/outline-mindmap-html`** 的符号链接。若从技能根用 **符号链接** 指到仓库外目录，请同时配置 `allowSymlinkTargets` 指向真实目录（见 [Skills config — Symlinked sibling repos](https://docs.openclaw.ai/tools/skills-config)）。

2. **新会话 / 重启 Gateway** 后验证：`openclaw skills list`（以你本机 CLI 为准）。

3. **可选**：在 `agents.defaults.skills` 或 `agents.list[].skills` 中显式加入 `mindmap-html-workflow` 与 `outline-to-mindmap-html`（见 [Agent skill allowlists](https://docs.openclaw.ai/tools/skills-config)）。

子 Skill 的 `SKILL.md` 已含 OpenClaw 可用的 `metadata`（要求 `node` 在 PATH）；沙箱环境需自行保证容器内也有 `node`。

### 1. 安装 Cursor Skills（二选一）

#### 方式 A：符号链接（推荐，便于随本仓库更新）

在 **业务项目仓库根目录** 执行（将 `MINDMAP_SKILL_ROOT` 换成本仓库路径）：

```bash
export MINDMAP_SKILL_ROOT="$HOME/Projects/mindmap-skill"
mkdir -p .cursor/skills

ln -sf "$MINDMAP_SKILL_ROOT/mindmap-html-workflow" .cursor/skills/mindmap-html-workflow
ln -sf "$MINDMAP_SKILL_ROOT/outline-mindmap-html" .cursor/skills/outline-to-mindmap-html
```

若业务项目与本仓库的相对位置固定，也可写相对路径；链接名 **`outline-to-mindmap-html`** 指向 `outline-mindmap-html` 目录即可。

**Windows（PowerShell 管理员或开发者模式）** 可使用：

```powershell
$root = "C:\path\to\mindmap-skill"
New-Item -ItemType Directory -Force -Path .cursor/skills
cmd /c mklink /J .cursor\skills\mindmap-html-workflow "$root\mindmap-html-workflow"
cmd /c mklink /J .cursor\skills\outline-to-mindmap-html "$root\outline-mindmap-html"
```

若 `mklink` 不可用，请改用 **方式 B**。

#### 方式 B：复制目录

```bash
mkdir -p .cursor/skills
cp -R /path/to/mindmap-skill/mindmap-html-workflow .cursor/skills/
cp -R /path/to/mindmap-skill/outline-mindmap-html .cursor/skills/outline-to-mindmap-html
```

安装完成后：

```text
.cursor/skills/mindmap-html-workflow/SKILL.md
.cursor/skills/outline-to-mindmap-html/SKILL.md
```

### 2. 不写入 skills 目录时（仅手动附加）

在 Cursor 等编辑器中 **Attach / 附加** 本仓库内文件：

- `mindmap-html-workflow/SKILL.md`
- `outline-mindmap-html/SKILL.md`（安装到 skills 根时建议文件夹名为 `outline-to-mindmap-html`，与 frontmatter `name` 一致）

### 3. 生成器（必须，用于产出 HTML）

Skill **只描述流程与约定**；实际生成依赖 Node 脚本：

| 路径 | 作用 |
|------|------|
| `tools/outline-mindmap/generate.mjs` | 读取 `*_脑图.md`，写出 `.mindmap.html` |
| `tools/outline-mindmap/interactive-mindmap-inline.js` | 内联进 HTML 的交互逻辑 |

在 **本仓库根目录** 执行：

```bash
node tools/outline-mindmap/generate.mjs path/to/your-outline.md
```

若本仓库作为子目录放在业务项目中，请在业务项目根执行，并把第一个参数改为相对业务项目根的路径（或绝对路径）。

---

## 使用说明

1. 在 Cursor / Claude Code / OpenClaw 中触发脑图任务时，让 Agent **读取** `mindmap-html-workflow`（对话顺序）与/或 `outline-to-mindmap-html`（技术细节；目录名与此 `name` 一致时最易被各端解析）。
2. 按 Skill 要求维护 `*_脑图.md`（首行 `# 标题`、`## 二、大纲文本`、制表符缩进的 ` ```text ` 块）。
3. 在合适的仓库根执行 `node tools/outline-mindmap/generate.mjs …`，将生成的 **`.mindmap.html` 绝对路径** 与 **`file://`** 链接交给使用方用浏览器打开。

更多命令与字段说明见各子目录内的 `SKILL.md`。

---

## 目录结构

```text
mindmap-skill/
├── README.md
├── LICENSE
├── mindmap-html-workflow/
│   └── SKILL.md
├── outline-mindmap-html/
│   └── SKILL.md
└── tools/
    └── outline-mindmap/
        ├── generate.mjs
        └── interactive-mindmap-inline.js
```

---

## 开源与许可

以仓库根目录 [LICENSE](LICENSE) 为准。

---

## 相关链接

- 本仓库：<https://github.com/xiaoai1990/mindmap-skill>
- Agent Skills 概览：<https://agentskills.io/>
- Cursor 文档：<https://cursor.com/docs>
- Claude Code Skills：<https://docs.anthropic.com/en/docs/claude-code/skills>
- OpenClaw Skills / 配置：<https://docs.openclaw.ai/tools/skills> · <https://docs.openclaw.ai/tools/skills-config> · <https://docs.openclaw.ai/tools/creating-skills>
