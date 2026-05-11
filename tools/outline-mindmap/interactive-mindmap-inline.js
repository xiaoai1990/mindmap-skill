/**
 * 简易可编辑脑图 — 中心主题 + 左右分支 + 曲线（参考常见思维导图样式）。
 * 依赖：#mind-tree-json、#mm-editor、#mm-tree-root、#mm-reset、#mm-export
 * 可选：#mm-zoom-in、#mm-zoom-out、#mm-zoom-fit（缩放与适应画布）
 * 可选：#mm-toggle-preview（编辑/预览）、#mm-export-png（导出整图为 PNG）
 */
(function () {
  var NS = "http://www.w3.org/2000/svg";
  var shell = document.getElementById("mm-editor");
  var mount = document.getElementById("mm-tree-root");
  if (!shell || !mount) return;

  var THEME_KEY = "mindmap-mm-theme";
  var THEME_IDS = ["light", "dark", "mist", "parchment"];

  function syncThemeUi() {
    var cur = document.body.getAttribute("data-mm-theme") || "light";
    var btns = document.querySelectorAll(".mm-theme-btn");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.classList.toggle("is-active", b.getAttribute("data-mm-theme-set") === cur);
    }
  }

  function initThemeFromStorage() {
    try {
      var t = localStorage.getItem(THEME_KEY);
      if (t && THEME_IDS.indexOf(t) >= 0) {
        document.body.setAttribute("data-mm-theme", t);
      }
    } catch (e) {}
    syncThemeUi();
  }

  function bindThemeControls() {
    var btns = document.querySelectorAll("[data-mm-theme-set]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function () {
        var v = this.getAttribute("data-mm-theme-set");
        if (!v) return;
        document.body.setAttribute("data-mm-theme", v);
        syncThemeUi();
        try {
          localStorage.setItem(THEME_KEY, v);
        } catch (e2) {}
      });
    }
  }

  function svgExportDefsCss() {
    var cs = getComputedStyle(document.body);
    function v(n) {
      return cs.getPropertyValue(n).trim();
    }
    return (
      ".mm-svg-canvas{background-color:" +
      v("--mm-svg-bg") +
      "!important}" +
      ".mm-edge{fill:none!important;stroke:" +
      v("--mm-edge") +
      "!important;stroke-width:2;stroke-linecap:round}" +
      ".mm-edge-dot{fill:" +
      v("--mm-edge-dot") +
      "!important}" +
      ".mm-node--root{fill:" +
      v("--mm-node-root") +
      "!important;stroke:none!important}" +
      ".mm-node--branch{fill:" +
      v("--mm-node-branch") +
      "!important;stroke:" +
      v("--mm-node-branch-stroke") +
      "!important;stroke-width:1}" +
      ".mm-node-title--root{fill:" +
      v("--mm-title-on-root") +
      "!important}" +
      ".mm-node-title--branch{fill:" +
      v("--mm-title-on-branch") +
      "!important}" +
      ".mm-pill--add rect{fill:" +
      v("--mm-pill-add-bg") +
      "!important;stroke:" +
      v("--mm-pill-add-stroke") +
      "!important}" +
      ".mm-pill--add text{fill:" +
      v("--mm-pill-add-fg") +
      "!important}" +
      ".mm-pill--del rect{fill:" +
      v("--mm-pill-del-bg") +
      "!important;stroke:" +
      v("--mm-pill-del-stroke") +
      "!important}" +
      ".mm-pill--del text{fill:" +
      v("--mm-pill-del-fg") +
      "!important}"
    );
  }

  var NODE_H = 40;
  var GAP_X = 56;
  var MIN_GAP_Y = 10;
  var initialText = "";
  var data = null;
  var editingId = null;
  /** 预览模式：不显示 +/-，不可双击编辑 */
  var isPreview = false;

  /** 最近一次布局的内容框（用于适应画布与缩放范围） */
  var lastBaseVB = null;
  /** 当前视口 viewBox，与 lastBaseVB 同宽高比 */
  var viewBoxState = null;
  var panning = false;
  var panLast = null;
  var zoomUiBound = false;

  function uniq() {
    return (
      "id-" +
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function parseInitial() {
    var el = document.getElementById("mind-tree-json");
    if (!el || !el.textContent.trim()) {
      data = { id: uniq(), title: "中心主题", children: [] };
      initialText = JSON.stringify(data);
      return;
    }
    initialText = el.textContent;
    try {
      data = JSON.parse(initialText);
    } catch (e) {
      console.error(e);
      data = { id: uniq(), title: "中心主题", children: [] };
      initialText = JSON.stringify(data);
    }
    if (!data.children) data.children = [];
  }

  function findNode(root, id) {
    if (root.id === id) return root;
    var ch = root.children || [];
    for (var i = 0; i < ch.length; i++) {
      var n = findNode(ch[i], id);
      if (n) return n;
    }
    return null;
  }

  function removeNode(root, id) {
    if (root.id === id) return false;
    var ch = root.children || [];
    for (var i = 0; i < ch.length; i++) {
      if (ch[i].id === id) {
        ch.splice(i, 1);
        return true;
      }
      if (removeNode(ch[i], id)) return true;
    }
    return false;
  }

  function measureW(t) {
    return Math.max(96, Math.min(300, String(t).length * 13 + 28));
  }

  function weight(n) {
    var ch = n.children || [];
    if (!ch.length) return 1;
    var s = 0;
    for (var i = 0; i < ch.length; i++) s += weight(ch[i]);
    return Math.max(1, s);
  }

  function sumWeight(arr) {
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += weight(arr[i]);
    return s || 1;
  }

  function layoutNode(n, side, parent, y0, y1) {
    n._w = measureW(n.title);
    n._h = NODE_H;
    n._side = side;
    n._cy = (y0 + y1) / 2;
    n._cx =
      parent._cx + side * (parent._w / 2 + GAP_X + n._w / 2);
    var ch = n.children || [];
    if (!ch.length) return;
    var tot = sumWeight(ch);
    var cur = y0;
    for (var i = 0; i < ch.length; i++) {
      var c = ch[i];
      var wi = weight(c);
      var y1c = cur + (y1 - y0) * (wi / tot);
      layoutNode(c, side, n, cur, y1c);
      cur = y1c;
    }
  }

  function placeSide(list, side, root, y0, y1) {
    var tot = sumWeight(list);
    var cur = y0;
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      var wi = weight(n);
      var yn = cur + (y1 - y0) * (wi / tot);
      layoutNode(n, side, root, cur, yn);
      cur = yn;
    }
  }

  function layoutAll() {
    var ch = data.children || [];
    data._w = measureW(data.title);
    data._h = NODE_H;
    data._cx = 0;
    data._cy = 0;
    data._side = 0;
    var mid = Math.ceil(ch.length / 2);
    var left = ch.slice(0, mid);
    var right = ch.slice(mid);
    var span = Math.max(
      280,
      Math.max(sumWeight(left), sumWeight(right)) * (NODE_H + MIN_GAP_Y)
    );
    placeSide(left, -1, data, -span / 2, span / 2);
    placeSide(right, 1, data, -span / 2, span / 2);
  }

  function collect(n, arr) {
    arr.push(n);
    var ch = n.children || [];
    for (var i = 0; i < ch.length; i++) collect(ch[i], arr);
  }

  function bbox() {
    var nodes = [];
    collect(data, nodes);
    var minX = 1e9,
      maxX = -1e9,
      minY = 1e9,
      maxY = -1e9;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var pad = n._side === 0 ? 72 : 52;
      minX = Math.min(minX, n._cx - n._w / 2 - pad);
      maxX = Math.max(maxX, n._cx + n._w / 2 + pad);
      minY = Math.min(minY, n._cy - n._h / 2 - 12);
      maxY = Math.max(maxY, n._cy + n._h / 2 + 28);
    }
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function attachPointToChild(parent, child) {
    var s = child._side;
    if (s < 0) {
      return {
        ax: parent._cx - parent._w / 2,
        ay: parent._cy,
        bx: child._cx + child._w / 2,
        by: child._cy,
      };
    }
    return {
      ax: parent._cx + parent._w / 2,
      ay: parent._cy,
      bx: child._cx - child._w / 2,
      by: child._cy,
    };
  }

  function syncViewBox(svg) {
    if (!svg || !viewBoxState) return;
    svg.setAttribute(
      "viewBox",
      viewBoxState.x +
        " " +
        viewBoxState.y +
        " " +
        viewBoxState.w +
        " " +
        viewBoxState.h
    );
  }

  function clampViewBox() {
    if (!lastBaseVB || !viewBoxState) return;
    var minW = lastBaseVB.w * 0.025;
    var maxW = lastBaseVB.w * 120;
    var w = Math.min(maxW, Math.max(minW, viewBoxState.w));
    var h = w * (lastBaseVB.h / lastBaseVB.w);
    var cx = viewBoxState.x + viewBoxState.w / 2;
    var cy = viewBoxState.y + viewBoxState.h / 2;
    viewBoxState = { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
  }

  function svgClientToPoint(svg, clientX, clientY) {
    var pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    var m = svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    return pt.matrixTransform(m.inverse());
  }

  function zoomTowardPoint(svg, fx, fy, zfac) {
    if (!viewBoxState || !lastBaseVB) return;
    var nw = viewBoxState.w * zfac;
    var nh = viewBoxState.h * zfac;
    var nx = fx - (fx - viewBoxState.x) * (nw / viewBoxState.w);
    var ny = fy - (fy - viewBoxState.y) * (nh / viewBoxState.h);
    viewBoxState = { x: nx, y: ny, w: nw, h: nh };
    clampViewBox();
    syncViewBox(svg);
  }

  function zoomAtCenter(svg, factor) {
    if (!viewBoxState || !lastBaseVB) return;
    var cx = viewBoxState.x + viewBoxState.w / 2;
    var cy = viewBoxState.y + viewBoxState.h / 2;
    zoomTowardPoint(svg, cx, cy, factor);
  }

  function fitToContent(svg) {
    if (!lastBaseVB) return;
    viewBoxState = {
      x: lastBaseVB.x,
      y: lastBaseVB.y,
      w: lastBaseVB.w,
      h: lastBaseVB.h,
    };
    syncViewBox(svg);
  }

  function ensurePanZoomBindings() {
    if (ensurePanZoomBindings.done) return;
    ensurePanZoomBindings.done = true;

    mount.addEventListener(
      "wheel",
      function (ev) {
        var wrap = mount.querySelector(".mm-pan-zoom");
        var svg = document.getElementById("mm-svg");
        if (!wrap || !svg || !wrap.contains(ev.target)) return;
        if (!viewBoxState || !lastBaseVB) return;
        ev.preventDefault();
        ev.stopPropagation();
        var dy = ev.deltaY;
        if (ev.deltaMode === 1) dy *= 16;
        else if (ev.deltaMode === 2) dy *= wrap.clientHeight || 480;
        var zfac = Math.pow(1.00135, dy);
        var p = svgClientToPoint(svg, ev.clientX, ev.clientY);
        zoomTowardPoint(svg, p.x, p.y, zfac);
      },
      { passive: false }
    );

    mount.addEventListener("mousedown", function (ev) {
      var svg = document.getElementById("mm-svg");
      var wrap = mount.querySelector(".mm-pan-zoom");
      if (!svg || !wrap || !svg.contains(ev.target)) return;
      if (ev.button !== 0) return;
      var t = ev.target;
      if (t && typeof t.closest === "function" && t.closest("foreignObject")) return;
      if (t && t.tagName === "rect") return;
      panning = true;
      panLast = { x: ev.clientX, y: ev.clientY };
      wrap.style.cursor = "grabbing";
    });

    window.addEventListener("mousemove", function (ev) {
      if (!panning || !viewBoxState) return;
      var svg = document.getElementById("mm-svg");
      var wrap = mount.querySelector(".mm-pan-zoom");
      if (!svg || !wrap || !panLast) return;
      var dx = ev.clientX - panLast.x;
      var dy = ev.clientY - panLast.y;
      panLast = { x: ev.clientX, y: ev.clientY };
      var rw = wrap.clientWidth || 1;
      var rh = wrap.clientHeight || 1;
      viewBoxState.x -= (dx * viewBoxState.w) / rw;
      viewBoxState.y -= (dy * viewBoxState.h) / rh;
      syncViewBox(svg);
    });

    window.addEventListener("mouseup", function () {
      if (!panning) return;
      panning = false;
      panLast = null;
      var wrap = mount.querySelector(".mm-pan-zoom");
      if (wrap) wrap.style.cursor = "grab";
    });

    window.addEventListener("blur", function () {
      panning = false;
      panLast = null;
      var wrap = mount.querySelector(".mm-pan-zoom");
      if (wrap) wrap.style.cursor = "grab";
    });
  }

  function curvePath(ax, ay, bx, by) {
    var dir = bx < ax ? -1 : 1;
    var dx = Math.min(140, Math.max(48, Math.abs(bx - ax) * 0.42));
    return (
      "M" +
      ax +
      " " +
      ay +
      " C" +
      (ax + dir * dx) +
      " " +
      ay +
      " " +
      (bx - dir * dx) +
      " " +
      by +
      " " +
      bx +
      " " +
      by
    );
  }

  function render() {
    layoutAll();
    var box = bbox();
    var pad = 24;
    var vbX = box.minX - pad;
    var vbY = box.minY - pad;
    var vbW = box.maxX - box.minX + pad * 2;
    var vbH = box.maxY - box.minY + pad * 2;

    mount.innerHTML = "";
    lastBaseVB = { x: vbX, y: vbY, w: vbW, h: vbH };
    if (viewBoxState === null) {
      viewBoxState = {
        x: lastBaseVB.x,
        y: lastBaseVB.y,
        w: lastBaseVB.w,
        h: lastBaseVB.h,
      };
    }

    var wrap = document.createElement("div");
    wrap.className = "mm-pan-zoom";
    wrap.title =
      "\u6eda\u8f6e\u7f29\u653e\uff1b\u5728\u8fde\u7ebf\u6216\u7a7a\u767d\u533a\u57df\u62d6\u62fd\u5e73\u79fb";
    wrap.style.cursor = "grab";
    mount.appendChild(wrap);
    panning = false;
    panLast = null;

    var svg = document.createElementNS(NS, "svg");
    svg.id = "mm-svg";
    svg.setAttribute("class", "mm-svg-canvas");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("width", "100%");
    svg.style.flex = "1";
    svg.style.minHeight = "0";
    svg.style.height = "100%";
    svg.style.display = "block";
    syncViewBox(svg);
    wrap.appendChild(svg);

    var edges = document.createElementNS(NS, "g");
    edges.setAttribute("class", "mm-edges");
    var nodesG = document.createElementNS(NS, "g");
    nodesG.setAttribute("class", "mm-nodes");

    function walkEdges(n) {
      var ch = n.children || [];
      for (var i = 0; i < ch.length; i++) {
        var c = ch[i];
        var p = attachPointToChild(n, c);
        var path = document.createElementNS(NS, "path");
        path.setAttribute("class", "mm-edge");
        path.setAttribute("d", curvePath(p.ax, p.ay, p.bx, p.by));
        edges.appendChild(path);
        var dot = document.createElementNS(NS, "circle");
        dot.setAttribute("class", "mm-edge-dot");
        dot.setAttribute("cx", String(p.bx));
        dot.setAttribute("cy", String(p.by));
        dot.setAttribute("r", "4");
        edges.appendChild(dot);
        walkEdges(c);
      }
    }
    walkEdges(data);

    function drawNode(n) {
      var g = document.createElementNS(NS, "g");
      g.setAttribute("data-node-id", n.id);

      var x = n._cx - n._w / 2;
      var y = n._cy - n._h / 2;
      var isRoot = n._side === 0;

      var rect = document.createElementNS(NS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(n._w));
      rect.setAttribute("height", String(n._h));
      rect.setAttribute("rx", "12");
      rect.setAttribute(
        "class",
        isRoot ? "mm-node mm-node--root" : "mm-node mm-node--branch"
      );
      g.appendChild(rect);

      if (editingId === n.id) {
        var fo = document.createElementNS(NS, "foreignObject");
        fo.setAttribute("x", String(x + 6));
        fo.setAttribute("y", String(y + 4));
        fo.setAttribute("width", String(n._w - 12));
        fo.setAttribute("height", String(n._h - 8));
        var XHTML = "http://www.w3.org/1999/xhtml";
        var foWrap = document.createElementNS(XHTML, "div");
        foWrap.style.cssText =
          "height:100%;display:flex;align-items:center;box-sizing:border-box;";
        var inp = document.createElementNS(XHTML, "input");
        inp.setAttribute("type", "text");
        inp.setAttribute(
          "class",
          "mm-fo-input " +
            (isRoot ? "mm-fo-input--root" : "mm-fo-input--branch")
        );
        inp.value = n.title || "";
        inp.addEventListener("blur", function () {
          n.title = inp.value || (isRoot ? "中心主题" : "分支主题");
          editingId = null;
          render();
        });
        inp.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter") inp.blur();
        });
        foWrap.appendChild(inp);
        fo.appendChild(foWrap);
        g.appendChild(fo);
        setTimeout(function () {
          inp.focus();
          inp.select();
        }, 0);
      } else {
        var txt = document.createElementNS(NS, "text");
        txt.setAttribute("x", String(n._cx));
        txt.setAttribute("y", String(n._cy));
        txt.setAttribute("text-anchor", "middle");
        txt.setAttribute("dominant-baseline", "middle");
        txt.setAttribute(
          "class",
          "mm-node-title " +
            (isRoot ? "mm-node-title--root" : "mm-node-title--branch")
        );
        txt.setAttribute("font-size", "13");
        txt.setAttribute("pointer-events", "none");
        var display = String(n.title || "");
        if (display.length > 22) display = display.slice(0, 20) + "\u2026";
        txt.textContent = display;
        g.appendChild(txt);
      }

      var btnY = n._cy;
      var s = n._side;
      var addX = s <= 0 ? x - 56 : x + n._w + 8;
      var delX = s <= 0 ? x - 30 : x + n._w + 34;

      function pill(btnX, label, dataKey, kind) {
        var kindClass = kind === "add" ? "mm-pill--add" : "mm-pill--del";
        var bg = document.createElementNS(NS, "rect");
        bg.setAttribute("x", String(btnX));
        bg.setAttribute("y", String(btnY - 10));
        bg.setAttribute("width", "22");
        bg.setAttribute("height", "20");
        bg.setAttribute("rx", "6");
        bg.setAttribute("data-" + dataKey, n.id);
        bg.style.cursor = "pointer";
        var t = document.createElementNS(NS, "text");
        t.setAttribute("x", String(btnX + 11));
        t.setAttribute("y", String(btnY));
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("dominant-baseline", "middle");
        t.setAttribute("font-size", "11");
        t.setAttribute("pointer-events", "none");
        t.textContent = label;
        var gg = document.createElementNS(NS, "g");
        gg.setAttribute("class", "mm-pill " + kindClass);
        gg.appendChild(bg);
        gg.appendChild(t);
        return gg;
      }

      if (!isPreview) {
        g.appendChild(pill(addX, "+", "add", "add"));
        if (!isRoot) {
          g.appendChild(pill(delX, "\u00d7", "del", "del"));
        }
      }

      nodesG.appendChild(g);
    }

    var list = [];
    collect(data, list);
    for (var j = 0; j < list.length; j++) drawNode(list[j]);

    svg.appendChild(edges);
    svg.appendChild(nodesG);

    svg.addEventListener("click", function (ev) {
      if (isPreview) return;
      var el = ev.target;
      if (el.tagName === "rect" && el.getAttribute("data-add")) {
        var id = el.getAttribute("data-add");
        var p = findNode(data, id);
        if (p) {
          if (!p.children) p.children = [];
          p.children.push({
            id: uniq(),
            title: "\u5206\u652f\u4e3b\u9898",
            children: [],
          });
          render();
        }
        return;
      }
      if (el.tagName === "rect" && el.getAttribute("data-del")) {
        var idd = el.getAttribute("data-del");
        if (removeNode(data, idd)) render();
        return;
      }
    });

    svg.addEventListener("dblclick", function (ev) {
      if (isPreview) return;
      var el = ev.target;
      if (el.tagName === "rect" && !el.getAttribute("data-add") && !el.getAttribute("data-del")) {
        var g = el.parentNode;
        if (g && g.getAttribute("data-node-id")) {
          editingId = g.getAttribute("data-node-id");
          render();
        }
      }
    });
  }

  function updatePreviewChrome() {
    document.body.classList.toggle("mm-preview", isPreview);
    var btn = document.getElementById("mm-toggle-preview");
    if (btn) btn.textContent = isPreview ? "\u7f16\u8f91" : "\u9884\u89c8";
    var hint = document.querySelector(".mm-hint-toolbar");
    if (hint) {
      hint.textContent = isPreview
        ? "\u9884\u89c8\u6a21\u5f0f \u00b7 \u6eda\u8f6e\u7f29\u653e \u00b7 \u62d6\u79fb\u67e5\u770b"
        : "\u53cc\u51fb\u7f16\u8f91 \u00b7\u300c+\u300d\u300c\u00d7\u300d \u00b7 \u6eda\u8f6e\u7f29\u653e \u00b7 \u8fde\u7ebf\u62d6\u79fb";
    }
  }

  function setPreview(on) {
    isPreview = !!on;
    if (isPreview) editingId = null;
    updatePreviewChrome();
    render();
  }

  function exportMindmapPng() {
    editingId = null;
    render();
    var svg = document.getElementById("mm-svg");
    var vb = lastBaseVB;
    if (!svg || !vb) return;
    var clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", NS);
    clone.setAttribute("viewBox", vb.x + " " + vb.y + " " + vb.w + " " + vb.h);
    var scale = 2;
    var pw = Math.max(1, Math.ceil(vb.w * scale));
    var ph = Math.max(1, Math.ceil(vb.h * scale));
    clone.setAttribute("width", String(pw));
    clone.setAttribute("height", String(ph));
    clone.removeAttribute("style");
    var pills = clone.querySelectorAll("rect[data-add], rect[data-del]");
    for (var i = 0; i < pills.length; i++) {
      var r = pills[i];
      var gg = r.parentNode;
      if (gg && gg.parentNode) gg.parentNode.removeChild(gg);
    }
    var foList = clone.querySelectorAll("foreignObject");
    for (var j = 0; j < foList.length; j++) {
      var fo = foList[j];
      if (fo.parentNode) fo.parentNode.removeChild(fo);
    }
    var defs = document.createElementNS(NS, "defs");
    var stEl = document.createElementNS(NS, "style");
    stEl.setAttribute("type", "text/css");
    stEl.appendChild(document.createTextNode(svgExportDefsCss()));
    defs.appendChild(stEl);
    clone.insertBefore(defs, clone.firstChild);
    var ser =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      new XMLSerializer().serializeToString(clone);
    var svgUrl =
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(ser);
    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement("canvas");
      canvas.width = pw;
      canvas.height = ph;
      var ctx = canvas.getContext("2d");
      if (!ctx) return;
      var bg =
        getComputedStyle(document.body).getPropertyValue("--mm-svg-bg").trim() ||
        "#f5f5f7";
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, pw, ph);
      try {
        ctx.drawImage(img, 0, 0);
      } catch (err) {
        console.error(err);
        alert(
          "\u5bfc\u51fa PNG \u5931\u8d25\uff08\u6d4f\u89c8\u5668\u9650\u5236\u6216\u5b89\u5168\u7b56\u7565\uff09\u3002"
        );
        return;
      }
      canvas.toBlob(
        function (blob) {
          if (!blob) {
            alert("\u5bfc\u51fa PNG \u5931\u8d25\u3002");
            return;
          }
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "mindmap.png";
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(a.href);
        },
        "image/png",
        0.92
      );
    };
    img.onerror = function () {
      alert(
        "\u65e0\u6cd5\u751f\u6210 PNG\uff08\u5e38\u89c1\u4e8e\u5d4c\u5957\u5916\u90e8\u5b57\u4f53\u6216 SVG \u9650\u5236\uff09\u3002"
      );
    };
    img.src = svgUrl;
  }

  var resetBtn = document.getElementById("mm-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      try {
        data = JSON.parse(initialText);
      } catch (err) {
        data = { id: uniq(), title: "\u4e2d\u5fc3\u4e3b\u9898", children: [] };
      }
      if (!data.children) data.children = [];
      editingId = null;
      isPreview = false;
      updatePreviewChrome();
      viewBoxState = null;
      render();
    });
  }

  function bindZoomToolbar() {
    if (zoomUiBound) return;
    zoomUiBound = true;
    bindThemeControls();
    var zIn = document.getElementById("mm-zoom-in");
    var zOut = document.getElementById("mm-zoom-out");
    var zFit = document.getElementById("mm-zoom-fit");
    var prevBtn = document.getElementById("mm-toggle-preview");
    var pngBtn = document.getElementById("mm-export-png");
    function svgNow() {
      return document.getElementById("mm-svg");
    }
    if (zIn) {
      zIn.addEventListener("click", function () {
        zoomAtCenter(svgNow(), 1 / 1.22);
      });
    }
    if (zOut) {
      zOut.addEventListener("click", function () {
        zoomAtCenter(svgNow(), 1.22);
      });
    }
    if (zFit) {
      zFit.addEventListener("click", function () {
        fitToContent(svgNow());
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        setPreview(!isPreview);
      });
    }
    if (pngBtn) {
      pngBtn.addEventListener("click", function () {
        exportMindmapPng();
      });
    }
    updatePreviewChrome();
    syncThemeUi();
  }

  var exportBtn = document.getElementById("mm-export");
  if (exportBtn) {
    exportBtn.addEventListener("click", function () {
      function strip(n) {
        var o = { id: n.id, title: n.title, children: [] };
        var ch = n.children || [];
        for (var i = 0; i < ch.length; i++) o.children.push(strip(ch[i]));
        return o;
      }
      var clean = strip(data);
      var blob = new Blob([JSON.stringify(clean, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "mindmap.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
    });
  }

  parseInitial();
  initThemeFromStorage();
  ensurePanZoomBindings();
  render();
  bindZoomToolbar();
})();
