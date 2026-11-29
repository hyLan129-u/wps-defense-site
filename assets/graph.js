(() => {
  "use strict";

  const app = document.getElementById("graph-app");
  if (!app) return;
  const svg = document.getElementById("graph-svg");
  const list = document.getElementById("graph-list");
  const stage = document.getElementById("graph-stage");
  const panel = document.getElementById("graph-panel");
  const back = document.getElementById("graph-back");
  const payload = document.getElementById("graph-data");
  if (!svg || !list || !stage || !panel || !back || !payload) return;

  let data;
  try {
    data = JSON.parse(payload.textContent);
  } catch (error) {
    console.error("graph data parse failed", error);
    return;
  }

  const chapters = data.chapters || [];
  const questions = data.questions || [];
  const edges = data.edges || [];
  const byId = new Map([...chapters, ...questions].map((node) => [node.id, node]));
  const chapterByRef = new Map(chapters.map((node) => [node.ref, node]));
  const memberEdges = edges.filter((edge) => edge.kind === "member");
  const followEdges = edges.filter((edge) => edge.kind === "follow");
  const byChapter = new Map();
  questions.forEach((node) => {
    if (!byChapter.has(node.chapter)) byChapter.set(node.chapter, []);
    byChapter.get(node.chapter).push(node);
  });

  const media = window.matchMedia("(max-width: 980px)");
  let mobile = media.matches;
  let focus = "";
  let selected = "";

  const NS = "http://www.w3.org/2000/svg";
  const FULL = { w: 960, h: 800, cx: 480, cy: 395, rx: 300, ry: 235 };
  const FOCUS = { w: 400, h: 400, cx: 200, cy: 200, radius: 132 };
  const position = new Map();

  const make = (name, attrs = {}) => {
    const element = document.createElementNS(NS, name);
    Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, String(value)));
    return element;
  };

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));

  const clip = (text, limit = 7) => (text.length > limit ? text.slice(0, limit) + "…" : text);

  function layoutFull() {
    position.clear();
    chapters.forEach((chapter, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / chapters.length;
      position.set(chapter.id, {
        x: FULL.cx + FULL.rx * Math.cos(angle),
        y: FULL.cy + FULL.ry * Math.sin(angle),
        angle,
      });
    });
    chapters.forEach((chapter) => {
      const hub = position.get(chapter.id);
      const items = byChapter.get(chapter.ref) || [];
      items.forEach((node, index) => {
        let angle;
        let radius;
        if (items.length === 1) {
          angle = hub.angle;
          radius = 64;
        } else if (items.length === 2) {
          angle = hub.angle + (index === 0 ? -0.38 : 0.38);
          radius = 60;
        } else {
          angle = -Math.PI / 2 + ((index + 0.25) * 2 * Math.PI) / items.length;
          radius = 52;
        }
        position.set(node.id, {
          x: hub.x + radius * Math.cos(angle),
          y: hub.y + radius * Math.sin(angle),
          angle,
        });
      });
    });
  }

  function layoutFocus(ref) {
    position.clear();
    if (!chapterByRef.has(ref)) return;
    const hub = chapterByRef.get(ref);
    position.set(hub.id, { x: FOCUS.cx, y: FOCUS.cy });
    const items = byChapter.get(ref) || [];
    items.forEach((node, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(items.length, 1);
      position.set(node.id, {
        x: FOCUS.cx + FOCUS.radius * Math.cos(angle),
        y: FOCUS.cy + FOCUS.radius * Math.sin(angle),
      });
    });
  }

  function clear() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function drawArrowDefs() {
    const defs = make("defs");
    const marker = make("marker", {
      id: "graph-arrow", viewBox: "0 0 8 8", refX: "6.5", refY: "4",
      markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse",
    });
    marker.appendChild(make("path", { d: "M0,0 L8,4 L0,8 z", class: "graph-arrow" }));
    defs.appendChild(marker);
    svg.appendChild(defs);
  }

  function drawEdges(collection) {
    collection.forEach((edge) => {
      const from = position.get(edge.from);
      const to = position.get(edge.to);
      if (!from || !to) return;
      let element;
      if (edge.kind === "follow") {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const mx = (from.x + to.x) / 2 - dy * 0.05;
        const my = (from.y + to.y) / 2 + dx * 0.05;
        element = make("path", {
          d: `M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}`,
          class: "graph-edge graph-edge--follow",
          "marker-end": "url(#graph-arrow)",
        });
      } else {
        element = make("line", {
          x1: from.x, y1: from.y, x2: to.x, y2: to.y,
          class: "graph-edge graph-edge--member",
        });
      }
      element.dataset.from = edge.from;
      element.dataset.to = edge.to;
      svg.appendChild(element);
    });
  }

  function drawNodes(nodes) {
    nodes.forEach((node) => {
      const point = position.get(node.id);
      if (!point) return;
      const isChapter = node.kind === "chapter";
      const group = make("g", {
        class: `graph-node graph-node--${isChapter ? "chapter" : "qa"}${isChapter ? "" : ` aud-${node.audience}`}`,
        "data-id": node.id,
        tabindex: "0",
        role: "button",
        "aria-label": isChapter
          ? `第 ${node.ref} 章 ${node.title}，${node.count} 道题`
          : `${node.id}，${node.audience}，${node.tier}：${node.title}`,
      });
      group.appendChild(make("circle", {
        cx: point.x, cy: point.y, r: isChapter ? (focus ? 40 : 28) : (focus ? 22 : 12), class: "graph-hit",
      }));
      group.appendChild(make("circle", {
        cx: point.x, cy: point.y, r: isChapter ? (focus ? 30 : 28) : (focus ? 12 : 10),
      }));
      if (isChapter) {
        const number = make("text", {
          x: point.x, y: point.y - 4, "text-anchor": "middle", class: "graph-ch-num",
        });
        number.textContent = node.ref;
        const label = make("text", {
          x: point.x, y: point.y + 12, "text-anchor": "middle", class: "graph-ch-label",
        });
        label.textContent = clip(node.short || node.title, 4);
        group.append(number, label);
      } else {
        const label = make("text", {
          x: point.x, y: point.y + 25, "text-anchor": "middle", class: "graph-label",
        });
        label.textContent = node.id;
        group.appendChild(label);
      }
      const title = make("title");
      title.textContent = isChapter ? `${node.ref} ${node.title}` : `${node.id} ${node.title}`;
      group.appendChild(title);
      svg.appendChild(group);
    });
  }

  function markSelected() {
    svg.querySelectorAll(".graph-node").forEach((node) => {
      node.classList.toggle("is-selected", node.dataset.id === selected);
    });
  }

  function renderFull() {
    clear();
    svg.setAttribute("viewBox", `0 0 ${FULL.w} ${FULL.h}`);
    layoutFull();
    drawArrowDefs();
    drawEdges(memberEdges);
    drawEdges(followEdges);
    drawNodes([...chapters, ...questions]);
    markSelected();
    paintHot(selected);
  }

  function renderFocus(ref) {
    clear();
    svg.setAttribute("viewBox", `0 0 ${FOCUS.w} ${FOCUS.h}`);
    layoutFocus(ref);
    drawArrowDefs();
    const local = new Set([`ch-${ref}`, ...(byChapter.get(ref) || []).map((node) => node.id)]);
    drawEdges(memberEdges.filter((edge) => local.has(edge.from) && local.has(edge.to)));
    drawEdges(followEdges.filter((edge) => local.has(edge.from) && local.has(edge.to)));
    const hub = chapterByRef.get(ref);
    drawNodes([...(hub ? [hub] : []), ...(byChapter.get(ref) || [])]);
    markSelected();
    paintHot(selected);
  }

  function related(id) {
    const set = new Set([id]);
    edges.forEach((edge) => {
      if (edge.from === id) set.add(edge.to);
      if (edge.to === id) set.add(edge.from);
    });
    return set;
  }

  function paintHot(id) {
    const active = id ? related(id) : new Set();
    svg.classList.toggle("is-focusing", Boolean(id));
    svg.querySelectorAll(".graph-node").forEach((node) => {
      const current = node.dataset.id;
      node.classList.toggle("is-hot", current === id);
      node.classList.toggle("is-near", current !== id && active.has(current));
    });
    svg.querySelectorAll(".graph-edge").forEach((edge) => {
      edge.classList.toggle("is-hot", Boolean(id) && (edge.dataset.from === id || edge.dataset.to === id));
    });
  }

  function panelMarkup(node) {
    if (node.kind === "chapter") {
      const items = byChapter.get(node.ref) || [];
      return `
        <div class="graph-panel-head">
          <span class="badge">${escapeHtml(node.ref)} 章</span>
          <button class="icon-btn" type="button" data-panel-close aria-label="关闭">✕</button>
        </div>
        <p class="graph-panel-id">${node.count} 道题</p>
        <h2>${escapeHtml(node.title)}</h2>
        <ul class="graph-chapter-questions">
          ${items.map((item) => `<li><button class="graph-next" type="button" data-goto="${escapeHtml(item.id)}"><b>${escapeHtml(item.id)}</b><span>${escapeHtml(item.title)}</span></button></li>`).join("")}
        </ul>
        <a class="card-link" href="${escapeHtml(node.url)}">读这一章 →</a>`;
    }
    const chapter = chapterByRef.get(node.chapter);
    const next = followEdges
      .filter((edge) => edge.from === node.id)
      .map((edge) => byId.get(edge.to))
      .filter(Boolean);
    return `
      <div class="graph-panel-head">
        <span class="badge aud-${escapeHtml(node.audience)}">${escapeHtml(node.audience)}</span>
        <span class="badge tier-${escapeHtml(node.tier)}">${escapeHtml(node.tier)}</span>
        <button class="icon-btn" type="button" data-panel-close aria-label="关闭">✕</button>
      </div>
      <p class="graph-panel-id">${escapeHtml(node.id)}${chapter ? ` · ${escapeHtml(chapter.ref)} 章` : ""}</p>
      <h2>${escapeHtml(node.title)}</h2>
      <div class="qa-answer">${node.answer || ""}</div>
      ${next.length ? `<div class="qa-block"><p class="qa-label">可能的追问</p>${next.map((item) => `<button class="graph-next" type="button" data-goto="${escapeHtml(item.id)}"><b>${escapeHtml(item.id)}</b><span>${escapeHtml(item.title)}</span></button>`).join("")}</div>` : ""}
      ${chapter ? `<a class="card-link" href="${escapeHtml(node.chapter_url || chapter.url)}">回到 ${escapeHtml(chapter.ref)} 章 →</a>` : ""}`;
  }

  function openPanel(id) {
    const node = byId.get(id);
    if (!node) return;
    panel.innerHTML = panelMarkup(node);
    panel.hidden = false;
    app.classList.add("has-panel");
    panel.querySelectorAll("[data-panel-close]").forEach((button) => {
      button.addEventListener("click", closePanel);
    });
    panel.querySelectorAll("[data-goto]").forEach((button) => {
      button.addEventListener("click", () => goTo(button.dataset.goto));
    });
    panel.scrollTop = 0;
  }

  function syncHash(id) {
    const params = new URLSearchParams();
    const node = id ? byId.get(id) : null;
    if (node && node.kind === "qa") params.set("q", node.id);
    else if (node) params.set("ch", node.ref);
    else if (focus) params.set("ch", focus.slice(3));
    const next = params.toString();
    const base = location.pathname + location.search;
    try {
      history.replaceState(null, "", next ? `${base}#${next}` : base);
    } catch (error) {
      /* file:// 下个别浏览器禁止改历史，不影响当前交互 */
    }
  }

  function closePanel() {
    panel.hidden = true;
    app.classList.remove("has-panel");
    if (!selected) return;
    selected = "";
    markSelected();
    paintHot("");
    syncHash(focus || "");
  }

  function goTo(id) {
    const node = byId.get(id);
    if (!node) return;
    if (mobile) {
      const target = `ch-${node.chapter}`;
      if (focus !== target) focusChapter(node.chapter);
    }
    selectNode(id);
  }

  function selectNode(id) {
    if (!byId.has(id)) return;
    selected = id;
    markSelected();
    paintHot(id);
    openPanel(id);
    syncHash(id);
  }

  function focusChapter(ref) {
    if (!chapterByRef.has(ref)) return;
    focus = `ch-${ref}`;
    if (mobile) {
      list.hidden = true;
      stage.hidden = false;
      back.hidden = false;
    }
    closePanel();
    renderFocus(ref);
    syncHash(focus);
  }

  function showList() {
    focus = "";
    selected = "";
    list.hidden = false;
    stage.hidden = true;
    back.hidden = true;
    panel.hidden = true;
    app.classList.remove("has-panel");
    syncHash("");
  }

  function start() {
    const params = new URLSearchParams(location.hash.replace(/^#/, ""));
    const qid = params.get("q");
    const cref = params.get("ch");
    if (mobile) {
      list.hidden = false;
      stage.hidden = true;
      back.hidden = true;
      if (qid && byId.has(qid)) {
        focusChapter(byId.get(qid).chapter);
        selectNode(qid);
      } else if (cref && chapterByRef.has(cref)) {
        focusChapter(cref);
      }
      return;
    }
    list.hidden = true;
    stage.hidden = false;
    back.hidden = true;
    renderFull();
    if (qid && byId.has(qid)) selectNode(qid);
    else if (cref && chapterByRef.has(cref)) selectNode(`ch-${cref}`);
    else closePanel();
  }

  list.addEventListener("click", (event) => {
    const card = event.target.closest("[data-chapter]");
    if (card) focusChapter(card.dataset.chapter);
  });

  back.addEventListener("click", showList);

  svg.addEventListener("click", (event) => {
    const group = event.target.closest(".graph-node");
    if (!group) {
      closePanel();
      return;
    }
    selectNode(group.dataset.id);
  });

  svg.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const group = event.target.closest(".graph-node");
    if (!group) return;
    event.preventDefault();
    selectNode(group.dataset.id);
  });

  svg.addEventListener("pointerover", (event) => {
    const group = event.target.closest(".graph-node");
    if (group) paintHot(group.dataset.id);
  });

  svg.addEventListener("pointerout", (event) => {
    if (event.target.closest(".graph-node")) paintHot(selected);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!panel.hidden) {
      closePanel();
      return;
    }
    if (mobile && focus) showList();
  });

  media.addEventListener("change", (event) => {
    mobile = event.matches;
    if (mobile) {
      if (focus) focusChapter(focus.slice(3));
      else showList();
      return;
    }
    const keep = selected;
    focus = "";
    list.hidden = true;
    stage.hidden = false;
    back.hidden = true;
    closePanel();
    renderFull();
    if (keep && byId.has(keep)) selectNode(keep);
  });

  window.addEventListener("hashchange", start);
  start();
})();
