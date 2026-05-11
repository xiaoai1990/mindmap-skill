#!/usr/bin/env node
/**
 * 从「汇报用脑图」类 Markdown 生成可离线打开的 HTML：
 * - 提取 ```text / ``` 大纲 → 树 JSON → **SVG 可编辑脑图**（中心+左右分支、曲线连线；编辑/预览、导出 PNG/JSON；无 CDN，file:// 可用）
 *
 * 用法：
 *   node tools/outline-mindmap/generate.mjs 组件岛需求方案/换装类与组件结合_脑图.md
 *   node tools/outline-mindmap/generate.mjs path/to/x.md -o path/out.html
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const INTERACTIVE_MM_PATH = path.join(__dirname, "interactive-mindmap-inline.js");

function parseArgs(argv) {
  let out = null;
  const files = [];
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "-o" || argv[i] === "--output") {
      out = argv[++i];
      continue;
    }
    if (argv[i].startsWith("-")) continue;
    files.push(argv[i]);
  }
  return { files, out };
}

function extractOutlineText(md) {
  const section = "## 二、大纲文本";
  const idx = md.indexOf(section);
  const slice = idx >= 0 ? md.slice(idx) : md;
  const re = /```(?:text|txt)\s*\n([\s\S]*?)```/;
  const m = re.exec(slice);
  if (!m) {
    const any = /```(?:text|txt)\s*\n([\s\S]*?)```/.exec(md);
    return any ? any[1].replace(/\r\n/g, "\n").trimEnd() : null;
  }
  return m[1].replace(/\r\n/g, "\n").trimEnd();
}

function outlineToTree(text) {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  const root = { title: "（空大纲）", children: [] };
  const stack = [{ node: root, depth: -1 }];

  for (const line of lines) {
    const tabMatch = line.match(/^\t*/);
    const depth = tabMatch ? tabMatch[0].length : 0;
    const title = line.slice(depth).trim();
    if (!title) continue;

    const item = { title, children: [] };
    while (stack.length > 1 && stack[stack.length - 1].depth >= depth) {
      stack.pop();
    }
    const parent = stack[stack.length - 1].node;
    if (parent === root && depth === 0 && root.title === "（空大纲）") {
      root.title = title;
      stack.push({ node: root, depth: 0 });
      continue;
    }
    parent.children.push(item);
    stack.push({ node: item, depth });
  }
  return root;
}

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 嵌入 `<script type="application/json">` 时防止 `</script>` 截断 */
function jsonForScriptTag(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

function addIdsToTree(node, seq) {
  if (!seq) seq = { n: 0 };
  if (!node.id) node.id = "n" + ++seq.n;
  if (!node.children) node.children = [];
  for (const c of node.children) addIdsToTree(c, seq);
}

function loadInteractiveMindmapJs() {
  const raw = fs.readFileSync(INTERACTIVE_MM_PATH, "utf8");
  return raw.replace(/<\/script/gi, "<\\/script");
}

function buildPage({ title, tree }) {
  const treeCopy = JSON.parse(JSON.stringify(tree));
  addIdsToTree(treeCopy);
  const treeJson = jsonForScriptTag(treeCopy);
  const editorJs = loadInteractiveMindmapJs();

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { height: 100%; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display",
        "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
      line-height: 1.45;
      min-height: 100%;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      background: var(--mm-canvas);
      color: var(--mm-text);
    }
    body[data-mm-theme="light"] {
      --mm-canvas: #f5f5f7;
      --mm-text: #1d1d1f;
      --mm-muted: #86868b;
      --mm-accent: #0071e3;
      --mm-hairline: rgba(0, 0, 0, 0.06);
      --mm-border: rgba(0, 0, 0, 0.08);
      --mm-toolbar-bg: rgba(255, 255, 255, 0.72);
      --mm-btn-surface: rgba(255, 255, 255, 0.94);
      --mm-seg-track: rgba(0, 0, 0, 0.05);
      --mm-seg-pill: #fff;
      --mm-svg-bg: #f5f5f7;
      --mm-edge: rgba(60, 60, 67, 0.34);
      --mm-edge-dot: rgba(60, 60, 67, 0.45);
      --mm-node-root: #3a3a3c;
      --mm-node-branch: #ffffff;
      --mm-node-branch-stroke: rgba(0, 0, 0, 0.09);
      --mm-title-on-root: #ffffff;
      --mm-title-on-branch: #1d1d1f;
      --mm-pill-add-bg: rgba(0, 113, 227, 0.1);
      --mm-pill-add-stroke: rgba(0, 113, 227, 0.28);
      --mm-pill-add-fg: #0071e3;
      --mm-pill-del-bg: rgba(255, 59, 48, 0.08);
      --mm-pill-del-stroke: rgba(255, 59, 48, 0.22);
      --mm-pill-del-fg: #d70015;
      --mm-fo-root-bg: #2d2d2f;
      --mm-fo-branch-bg: #fff;
      --mm-fo-root-fg: #fff;
      --mm-fo-branch-fg: #1d1d1f;
    }
    body[data-mm-theme="dark"] {
      --mm-canvas: #000000;
      --mm-text: #f5f5f7;
      --mm-muted: #98989d;
      --mm-accent: #0a84ff;
      --mm-hairline: rgba(255, 255, 255, 0.1);
      --mm-border: rgba(255, 255, 255, 0.12);
      --mm-toolbar-bg: rgba(44, 44, 46, 0.82);
      --mm-btn-surface: rgba(58, 58, 60, 0.95);
      --mm-seg-track: rgba(255, 255, 255, 0.08);
      --mm-seg-pill: rgba(72, 72, 74, 0.98);
      --mm-svg-bg: #000000;
      --mm-edge: rgba(235, 235, 245, 0.28);
      --mm-edge-dot: rgba(235, 235, 245, 0.42);
      --mm-node-root: #48484a;
      --mm-node-branch: #1c1c1e;
      --mm-node-branch-stroke: rgba(255, 255, 255, 0.14);
      --mm-title-on-root: #ffffff;
      --mm-title-on-branch: #f5f5f7;
      --mm-pill-add-bg: rgba(10, 132, 255, 0.18);
      --mm-pill-add-stroke: rgba(10, 132, 255, 0.4);
      --mm-pill-add-fg: #64b5ff;
      --mm-pill-del-bg: rgba(255, 69, 58, 0.15);
      --mm-pill-del-stroke: rgba(255, 69, 58, 0.35);
      --mm-pill-del-fg: #ff6961;
      --mm-fo-root-bg: #3a3a3c;
      --mm-fo-branch-bg: #2c2c2e;
      --mm-fo-root-fg: #fff;
      --mm-fo-branch-fg: #f5f5f7;
    }
    body[data-mm-theme="mist"] {
      --mm-canvas: #e8eef6;
      --mm-text: #1a2b45;
      --mm-muted: #5a6d85;
      --mm-accent: #147efb;
      --mm-hairline: rgba(20, 50, 90, 0.08);
      --mm-border: rgba(20, 50, 90, 0.1);
      --mm-toolbar-bg: rgba(255, 255, 255, 0.78);
      --mm-btn-surface: rgba(255, 255, 255, 0.95);
      --mm-seg-track: rgba(20, 60, 120, 0.07);
      --mm-seg-pill: #fff;
      --mm-svg-bg: #e8eef6;
      --mm-edge: rgba(40, 70, 110, 0.32);
      --mm-edge-dot: rgba(40, 70, 110, 0.45);
      --mm-node-root: #2c4a6e;
      --mm-node-branch: #ffffff;
      --mm-node-branch-stroke: rgba(20, 50, 90, 0.11);
      --mm-title-on-root: #ffffff;
      --mm-title-on-branch: #1a2b45;
      --mm-pill-add-bg: rgba(20, 126, 251, 0.12);
      --mm-pill-add-stroke: rgba(20, 126, 251, 0.3);
      --mm-pill-add-fg: #147efb;
      --mm-pill-del-bg: rgba(220, 60, 50, 0.1);
      --mm-pill-del-stroke: rgba(220, 60, 50, 0.28);
      --mm-pill-del-fg: #c62828;
      --mm-fo-root-bg: #243a56;
      --mm-fo-branch-bg: #fff;
      --mm-fo-root-fg: #fff;
      --mm-fo-branch-fg: #1a2b45;
    }
    body[data-mm-theme="parchment"] {
      --mm-canvas: #f7f4ef;
      --mm-text: #3d3830;
      --mm-muted: #7a7268;
      --mm-accent: #8b6914;
      --mm-hairline: rgba(61, 56, 48, 0.08);
      --mm-border: rgba(61, 56, 48, 0.1);
      --mm-toolbar-bg: rgba(255, 253, 248, 0.82);
      --mm-btn-surface: rgba(255, 252, 246, 0.96);
      --mm-seg-track: rgba(61, 56, 48, 0.07);
      --mm-seg-pill: #fffefb;
      --mm-svg-bg: #f7f4ef;
      --mm-edge: rgba(90, 80, 65, 0.32);
      --mm-edge-dot: rgba(90, 80, 65, 0.45);
      --mm-node-root: #5c5346;
      --mm-node-branch: #fffefb;
      --mm-node-branch-stroke: rgba(61, 56, 48, 0.12);
      --mm-title-on-root: #fffefb;
      --mm-title-on-branch: #3d3830;
      --mm-pill-add-bg: rgba(139, 105, 20, 0.12);
      --mm-pill-add-stroke: rgba(139, 105, 20, 0.32);
      --mm-pill-add-fg: #8b6914;
      --mm-pill-del-bg: rgba(180, 60, 45, 0.1);
      --mm-pill-del-stroke: rgba(180, 60, 45, 0.28);
      --mm-pill-del-fg: #a63c32;
      --mm-fo-root-bg: #4a4338;
      --mm-fo-branch-bg: #fffefb;
      --mm-fo-root-fg: #fffefb;
      --mm-fo-branch-fg: #3d3830;
    }
    main {
      margin: 0;
      padding: 0;
      max-width: none;
      width: 100%;
      min-height: 100%;
      display: flex;
      flex-direction: column;
    }
    .mm-page-title {
      margin: 0;
      padding: 16px 22px 14px;
      font-size: 1.28rem;
      font-weight: 600;
      letter-spacing: -0.035em;
      line-height: 1.2;
      color: var(--mm-text);
      flex-shrink: 0;
      border-bottom: 0.5px solid var(--mm-hairline);
      background: linear-gradient(180deg, var(--mm-toolbar-bg) 0%, transparent 100%);
    }
    .markmap-shell {
      position: relative;
      background: transparent;
      border: none;
      border-radius: 0;
      box-shadow: none;
      overflow: hidden;
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .mm-toolbar-inner {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      padding: 10px 18px 12px;
      flex-shrink: 0;
      background: var(--mm-toolbar-bg);
      -webkit-backdrop-filter: saturate(1.8) blur(22px);
      backdrop-filter: saturate(1.8) blur(22px);
      border-bottom: 0.5px solid var(--mm-hairline);
    }
    .mm-brand {
      font-size: 0.8125rem;
      font-weight: 500;
      color: var(--mm-muted);
      letter-spacing: -0.01em;
    }
    .mm-theme-seg {
      display: inline-flex;
      align-items: center;
      padding: 3px;
      border-radius: 10px;
      background: var(--mm-seg-track);
      gap: 2px;
      margin-right: 4px;
    }
    .mm-theme-btn {
      margin: 0;
      border: none;
      background: transparent;
      padding: 6px 12px;
      font-size: 0.75rem;
      font-weight: 500;
      letter-spacing: -0.015em;
      border-radius: 8px;
      color: var(--mm-muted);
      cursor: pointer;
      font-family: inherit;
      -webkit-tap-highlight-color: transparent;
      transition: color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
    }
    .mm-theme-btn:hover {
      color: var(--mm-text);
    }
    .mm-theme-btn.is-active {
      background: var(--mm-seg-pill);
      color: var(--mm-text);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06), 0 1px 3px rgba(0, 0, 0, 0.04);
    }
    body[data-mm-theme="dark"] .mm-theme-btn.is-active {
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
    }
    .mm-btn-tb {
      padding: 7px 14px;
      border-radius: 10px;
      border: 0.5px solid var(--mm-border);
      background: var(--mm-btn-surface);
      font-size: 0.8125rem;
      font-weight: 500;
      letter-spacing: -0.02em;
      color: var(--mm-text);
      cursor: pointer;
      font-family: inherit;
      -webkit-tap-highlight-color: transparent;
      transition: border-color 0.15s ease, color 0.15s ease, transform 0.1s ease;
    }
    .mm-btn-tb:hover {
      border-color: var(--mm-accent);
      color: var(--mm-accent);
    }
    .mm-btn-tb:active {
      transform: scale(0.98);
    }
    .mm-tree-root {
      padding: 0;
      flex: 1;
      min-height: 0;
      display: flex;
      justify-content: center;
      align-items: stretch;
    }
    .mm-pan-zoom {
      overflow: hidden;
      width: 100%;
      flex: 1;
      min-height: 0;
      touch-action: none;
      border-radius: 0;
      display: flex;
      flex-direction: column;
    }
    .mm-tree-root .mm-pan-zoom > svg.mm-svg-canvas {
      flex: 1;
      min-height: 0;
      width: 100%;
      height: 100%;
      max-width: none;
      background-color: var(--mm-svg-bg);
    }
    .mm-edge {
      fill: none;
      stroke: var(--mm-edge);
      stroke-width: 2;
      stroke-linecap: round;
    }
    .mm-edge-dot {
      fill: var(--mm-edge-dot);
    }
    .mm-node {
      stroke-linejoin: round;
    }
    .mm-node--root {
      fill: var(--mm-node-root);
      stroke: none;
    }
    .mm-node--branch {
      fill: var(--mm-node-branch);
      stroke: var(--mm-node-branch-stroke);
      stroke-width: 1;
    }
    .mm-node-title {
      font-size: 13px;
      font-family: inherit;
    }
    .mm-node-title--root {
      fill: var(--mm-title-on-root);
    }
    .mm-node-title--branch {
      fill: var(--mm-title-on-branch);
    }
    .mm-pill rect {
      stroke-width: 1;
    }
    .mm-pill--add rect {
      fill: var(--mm-pill-add-bg);
      stroke: var(--mm-pill-add-stroke);
    }
    .mm-pill--add text {
      fill: var(--mm-pill-add-fg);
    }
    .mm-pill--del rect {
      fill: var(--mm-pill-del-bg);
      stroke: var(--mm-pill-del-stroke);
    }
    .mm-pill--del text {
      fill: var(--mm-pill-del-fg);
    }
    .mm-pill text {
      font-size: 11px;
      font-weight: 600;
      font-family: inherit;
    }
    .mm-fo-input {
      width: 100%;
      box-sizing: border-box;
      border: none;
      border-radius: 8px;
      padding: 0 8px;
      font-size: 13px;
      font-family: inherit;
      outline: none;
    }
    .mm-fo-input--root {
      background: var(--mm-fo-root-bg);
      color: var(--mm-fo-root-fg);
    }
    .mm-fo-input--branch {
      background: var(--mm-fo-branch-bg);
      color: var(--mm-fo-branch-fg);
    }
    body.mm-preview .mm-edit-only {
      display: none !important;
    }
    @media print {
      body { background: #fff; }
      .mm-toolbar-inner {
        display: none;
      }
      .mm-page-title {
        padding: 0 0 10px;
        border: none;
        background: none;
      }
    }
  </style>
</head>
<body data-mm-theme="light">
  <main>
    <h1 class="mm-page-title">${escapeHtml(title)}</h1>
    <script type="application/json" id="mind-tree-json">${treeJson}</script>
    <div class="markmap-shell" id="mm-editor" aria-label="脑图">
      <div class="mm-toolbar-inner">
        <div class="mm-theme-seg" role="group" aria-label="配色风格">
          <button type="button" class="mm-theme-btn is-active" data-mm-theme-set="light" title="浅色">浅色</button>
          <button type="button" class="mm-theme-btn" data-mm-theme-set="dark" title="深色">深色</button>
          <button type="button" class="mm-theme-btn" data-mm-theme-set="mist" title="雾蓝">雾蓝</button>
          <button type="button" class="mm-theme-btn" data-mm-theme-set="parchment" title="暖纸">暖纸</button>
        </div>
        <span class="mm-brand mm-hint-toolbar" style="flex:1;min-width:6rem">滚轮缩放 · 连线拖移</span>
        <button type="button" class="mm-btn-tb" id="mm-toggle-preview">预览</button>
        <button type="button" class="mm-btn-tb" id="mm-zoom-in" title="放大">放大</button>
        <button type="button" class="mm-btn-tb" id="mm-zoom-out" title="缩小">缩小</button>
        <button type="button" class="mm-btn-tb" id="mm-zoom-fit" title="适应画布">适应</button>
        <button type="button" class="mm-btn-tb mm-edit-only" id="mm-reset">恢复初始</button>
        <button type="button" class="mm-btn-tb mm-edit-only" id="mm-export">导出 JSON</button>
        <button type="button" class="mm-btn-tb" id="mm-export-png" title="导出完整脑图为 PNG">导出 PNG</button>
      </div>
      <div id="mm-tree-root" class="mm-tree-root"></div>
    </div>
  </main>

  <script>
${editorJs}
  </script>
</body>
</html>`;
}

function main() {
  const { files, out } = parseArgs(process.argv);
  if (!files.length) {
    console.error(
      "用法: node tools/outline-mindmap/generate.mjs <脑图.md> [-o 输出.html]"
    );
    process.exit(1);
  }
  const inputRel = files[0];
  const inputAbs = path.isAbsolute(inputRel)
    ? inputRel
    : path.join(repoRoot, inputRel);

  if (!fs.existsSync(inputAbs)) {
    console.error("文件不存在:", inputAbs);
    process.exit(1);
  }

  const md = fs.readFileSync(inputAbs, "utf8");
  const outline = extractOutlineText(md);
  if (!outline) {
    console.error("未找到 ```text ... ``` 大纲块。请确认 Markdown 中包含大纲章节。");
    process.exit(1);
  }

  const tree = outlineToTree(outline);
  const h1 = md.match(/^#\s+(.+)$/m);
  const title = h1 ? h1[1].trim() : path.basename(inputAbs, path.extname(inputAbs));

  const html = buildPage({ title, tree });
  const defaultOut = path.join(
    path.dirname(inputAbs),
    path.basename(inputAbs, path.extname(inputAbs)) + ".mindmap.html"
  );
  const outputAbs = out
    ? path.isAbsolute(out)
      ? out
      : path.join(repoRoot, out)
    : defaultOut;

  fs.writeFileSync(outputAbs, html, "utf8");
  console.log("已生成:", outputAbs);
}

main();
