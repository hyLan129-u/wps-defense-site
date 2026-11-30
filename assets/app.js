/* 答辩学习站 · 原生 JS，无依赖，无学习记录持久化（仅主题偏好） */
(function () {
  "use strict";

  const DATA = window.SITE_DATA || {};
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rootPath = document.body.dataset.root || "";

  /* ---------------------------------------------------------- 主题 */
  const themeBtn = $("[data-theme-toggle]");
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    if (themeBtn) themeBtn.setAttribute("aria-label", theme === "dark" ? "切换到浅色主题" : "切换到深色主题");
    try { localStorage.setItem("wps-learn-theme", theme); } catch (e) { /* 隐私模式忽略 */ }
  }
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    });
  }

  /* ---------------------------------------------------------- 侧栏 */
  const sidebar = $("#sidebar");
  const scrim = $("[data-nav-close]");
  const navToggle = $("[data-nav-toggle]");
  function setNav(open) {
    if (!sidebar) return;
    sidebar.classList.toggle("is-open", open);
    if (scrim) scrim.hidden = !open;
    if (navToggle) navToggle.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open && window.innerWidth <= 980 ? "hidden" : "";
  }
  if (navToggle) navToggle.addEventListener("click", () => setNav(!sidebar.classList.contains("is-open")));
  if (scrim) scrim.addEventListener("click", () => setNav(false));
  $$(".nav-link").forEach((a) => a.addEventListener("click", () => setNav(false)));
  window.addEventListener("resize", () => { if (window.innerWidth > 980) setNav(false); });

  /* 零基础页只展开「零基础」一组，其余收进「展开全部章节」 */
  const navMore = $("[data-nav-more]");
  const focusPages = ["home", "start", "walk"];
  if (navMore && focusPages.includes(document.body.dataset.page) && $$(".nav-group.is-extra").length) {
    document.body.classList.add("nav-focus");
    navMore.hidden = false;
    navMore.addEventListener("click", () => {
      const expanded = document.body.classList.toggle("nav-expanded");
      navMore.textContent = expanded ? "收起章节" : "展开全部章节";
      navMore.setAttribute("aria-expanded", String(expanded));
    });
  }

  /* ---------------------------------------------------------- 阅读进度 */
  const progress = $("#read-progress");
  if (progress) {
    let raf = 0;
    const tick = () => {
      raf = 0;
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      progress.style.width = (max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0) + "%";
    };
    window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
    tick();
  }

  /* ---------------------------------------------------------- 目录滚动高亮 */
  const tocLinks = $$(".toc-link");
  if (tocLinks.length) {
    const heads = tocLinks.map((a) => {
      const id = decodeURIComponent(a.hash.slice(1));
      return document.getElementById(id);
    });
    let raf = 0;
    const sync = () => {
      raf = 0;
      let active = 0;
      heads.forEach((h, i) => {
        if (h && h.getBoundingClientRect().top <= 130) active = i;
      });
      tocLinks.forEach((a, i) => a.classList.toggle("is-active", i === active));
    };
    window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
    sync();
  }

  /* ---------------------------------------------------------- 通用复制 */
  function copyText(text, button) {
    const done = () => {
      if (!button) return;
      const old = button.textContent;
      button.textContent = "已复制";
      button.disabled = true;
      setTimeout(() => { button.textContent = old; button.disabled = false; }, 1300);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallback());
    } else {
      fallback();
    }
    function fallback() {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { /* 忽略 */ }
      ta.remove();
    }
  }

  $$("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".code-card");
      copyText(card ? card.dataset.code : "", btn);
    });
  });

  /* ---------------------------------------------------------- 源码弹窗 */
  const refModal = $("#ref-modal");
  const refBody = $("#ref-body");
  const refTitle = $("#ref-title");
  const refMeta = $("#ref-meta");
  let lastFocus = null;

  function openRef(spec) {
    const data = DATA.snippets && DATA.snippets[spec];
    if (!refModal || !data) return;
    lastFocus = document.activeElement;
    refTitle.textContent = data.path;
    refMeta.textContent = `第 ${data.start}–${data.end} 行 · 构建时校验`;
    const lines = data.code.split("\n").map((line, i) =>
      `<span class="ln">${data.start + i}</span><span class="lc">${esc(line) || " "}</span>`
    ).join("\n");
    refBody.innerHTML = `<pre><code>${lines}</code></pre>`;
    refModal.hidden = false;
    document.body.style.overflow = "hidden";
    const close = $("[data-ref-close]", refModal);
    if (close) close.focus();
  }
  function closeRef() {
    if (!refModal || refModal.hidden) return;
    refModal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  $$("[data-ref]").forEach((btn) => {
    btn.addEventListener("click", () => openRef(btn.dataset.ref));
  });
  if (refModal) {
    $("[data-ref-close]", refModal).addEventListener("click", closeRef);
    refModal.addEventListener("click", (e) => { if (e.target === refModal) closeRef(); });
    const copyBtn = $("[data-copy-ref]", refModal);
    if (copyBtn) copyBtn.addEventListener("click", () => copyText(refBody.innerText.replace(/^\s*\d+\s?/gm, ""), copyBtn));
  }

  /* ---------------------------------------------------------- 图片大图 */
  const lightbox = $("#lightbox");
  if (lightbox) {
    $$("a.shot-link").forEach((a) => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const img = $("img", lightbox);
        img.src = a.getAttribute("href");
        img.alt = $("img", a) ? $("img", a).alt : "";
        lightbox.hidden = false;
        document.body.style.overflow = "hidden";
      });
    });
    const closeLight = () => { lightbox.hidden = true; document.body.style.overflow = ""; };
    $("[data-lightbox-close]", lightbox).addEventListener("click", closeLight);
    lightbox.addEventListener("click", (e) => { if (e.target === lightbox) closeLight(); });
  }

  /* ---------------------------------------------------------- 搜索 */
  const searchModal = $("#search-modal");
  const searchInput = $("#search-input");
  const searchResults = $("#search-results");
  const SEARCH = DATA.search || [];
  let activeResult = -1;
  let currentResults = [];

  function scoreEntry(entry, terms) {
    const title = (entry.title || "").toLowerCase();
    const sub = (entry.sub || "").toLowerCase();
    const text = (entry.text || "").toLowerCase();
    let score = 0;
    for (const term of terms) {
      let hit = 0;
      if (title === term) hit += 120;
      else if (title.startsWith(term)) hit += 80;
      else if (title.includes(term)) hit += 55;
      if (sub.includes(term)) hit += 22;
      if (text.includes(term)) hit += 10;
      if (!hit) return 0;
      score += hit;
    }
    if (entry.type === "chapter") score += 10;
    return score;
  }

  function mark(text, terms) {
    let out = esc(text);
    terms.forEach((term) => {
      if (!term) return;
      const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      out = out.replace(re, (m) => `<mark>${m}</mark>`);
    });
    return out;
  }

  function typeLabel(type) {
    return { chapter: "章节", section: "小节", qa: "答辩", page: "页面", code: "代码" }[type] || "页面";
  }

  function renderSearch(query) {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) {
      currentResults = SEARCH.filter((e) => e.type === "chapter").slice(0, 8);
    } else {
      currentResults = SEARCH
        .map((e) => ({ e, s: scoreEntry(e, terms) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 18)
        .map((x) => x.e);
    }
    activeResult = currentResults.length ? 0 : -1;
    searchResults.innerHTML = currentResults.length
      ? currentResults.map((e, i) =>
        `<a class="search-result${i === 0 ? " is-active" : ""}" href="${rootPath}${e.url}" data-i="${i}">
          <span class="sr-type">${typeLabel(e.type)}</span>
          <span class="sr-title">${mark(e.title, terms)}</span>
          <span class="sr-sub">${mark(e.sub || "", terms)}</span>
        </a>`).join("")
      : `<p class="empty-state">没有找到。试试“加权”“OOXML”“复核”或文件路径。</p>`;
  }

  function moveActive(delta) {
    if (!currentResults.length) return;
    activeResult = (activeResult + delta + currentResults.length) % currentResults.length;
    $$(".search-result", searchResults).forEach((el, i) => el.classList.toggle("is-active", i === activeResult));
    const active = $(`.search-result[data-i="${activeResult}"]`, searchResults);
    if (active) active.scrollIntoView({ block: "nearest" });
  }

  function openSearch() {
    if (!searchModal) return;
    lastFocus = document.activeElement;
    searchModal.hidden = false;
    document.body.style.overflow = "hidden";
    searchInput.value = "";
    renderSearch("");
    searchInput.focus();
  }
  function closeSearch() {
    if (!searchModal || searchModal.hidden) return;
    searchModal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  $$("[data-search-open]").forEach((b) => b.addEventListener("click", openSearch));
  if (searchModal) {
    searchModal.addEventListener("click", (e) => { if (e.target === searchModal) closeSearch(); });
    searchInput.addEventListener("input", () => renderSearch(searchInput.value));
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); moveActive(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); moveActive(-1); }
      else if (e.key === "Enter") {
        const target = currentResults[activeResult];
        if (target) { window.location.href = rootPath + target.url; }
      }
    });
  }

  /* ---------------------------------------------------------- 自测 */
  const quizMap = new Map((DATA.quiz || []).map((q) => [String(q.id), q]));
  function updateQuizScore() {
    const score = $(".quiz-score");
    if (!score) return;
    const cards = $$(".quiz-card.is-answered");
    const total = $$(".quiz-card").length;
    const right = cards.filter((c) => c.dataset.result === "right").length;
    score.innerHTML = `已答 <b>${cards.length}</b> / ${total} · 正确 <b>${right}</b>`;
  }
  $$(".quiz-card[data-quiz-id]").forEach((card) => {
    const q = quizMap.get(String(card.dataset.quizId));
    if (!q) return;
    $$(".quiz-opt", card).forEach((btn) => {
      btn.addEventListener("click", () => {
        if (card.classList.contains("is-answered")) return;
        card.classList.add("is-answered");
        const chosen = Number(btn.dataset.opt);
        card.dataset.result = chosen === Number(q.answer) ? "right" : "wrong";
        $$(".quiz-opt", card).forEach((b, i) => {
          b.disabled = true;
          if (i === Number(q.answer)) b.classList.add("is-correct");
          else if (i === chosen) b.classList.add("is-wrong");
        });
        const why = $(".quiz-why", card);
        if (why) {
          why.hidden = false;
          why.innerHTML = (q.why_html || `<p>${esc(q.why || "")}</p>`) +
            (q.ref ? `<p class="small muted">对应源码：<button class="ref" type="button" data-ref="${esc(q.ref)}">${esc(q.ref)}</button></p>` : "");
          const refBtn = $("[data-ref]", why);
          if (refBtn) refBtn.addEventListener("click", () => openRef(refBtn.dataset.ref));
        }
        updateQuizScore();
      });
    });
  });
  updateQuizScore();

  /* ---------------------------------------------------------- 代码过滤 */
  const codeFilter = $("#code-filter");
  if (codeFilter) {
    const rows = $$(".file-row");
    const groups = $$(".module-group");
    const count = $("#code-count");
    codeFilter.addEventListener("input", () => {
      const q = codeFilter.value.trim().toLowerCase();
      let visible = 0;
      rows.forEach((row) => {
        const text = row.dataset.search || "";
        const show = !q || text.includes(q);
        row.hidden = !show;
        if (show) visible += 1;
      });
      groups.forEach((g) => {
        const any = $$(".file-row", g).some((r) => !r.hidden);
        g.hidden = !any;
        if (q && any) g.open = true;
      });
      if (count) count.textContent = q ? `${visible} 个文件匹配` : `${rows.length} 个 Python 文件`;
    });
  }

  /* ---------------------------------------------------------- 5 分钟演示 */
  const demoRoot = $("#demo");
  if (demoRoot && DATA.demo && DATA.demo.segments && DATA.demo.segments.length) {
    const segments = DATA.demo.segments;
    const TOTAL = Number(DATA.demo.total) || 300;
    let index = 0;
    let elapsed = 0;
    let running = false;
    let timerId = null;
    const timerEl = $("#demo-timer");
    const progressEl = $("#demo-progress > i");
    const cueEl = $("#cue-card");
    const navEls = $$(".demo-seg");
    const startBtn = $("#demo-start");

    function fmt(seconds) {
      const s = Math.max(0, seconds);
      return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    }
    function renderCue() {
      const seg = segments[index];
      if (!seg || !cueEl) return;
      cueEl.innerHTML = `
        <div class="cue-head">
          <div>
            <p class="eyebrow">第 ${index + 1} / ${segments.length} 段 · ${esc(seg.duration || "")}</p>
            <h2>${esc(seg.title)}</h2>
          </div>
        </div>
        <p class="cue-goal">${esc(seg.goal || "")}</p>
        <div class="cue-script">${seg.script_html || esc(seg.script || "")}</div>
        ${seg.cue_html ? `<div class="cue-cue"><p class="callout-title">Cue</p>${seg.cue_html}</div>` : ""}
        ${(seg.evidence || []).length ? `<div class="cue-evidence">${seg.evidence.map((r) => `<button class="ref" type="button" data-ref="${esc(r)}">${esc(r)}</button>`).join("")}</div>` : ""}
      `;
      $$("[data-ref]", cueEl).forEach((b) => b.addEventListener("click", () => openRef(b.dataset.ref)));
      navEls.forEach((n, i) => n.classList.toggle("is-active", i === index));
    }
    function renderTimer() {
      if (timerEl) timerEl.textContent = fmt(TOTAL - elapsed);
      if (progressEl) progressEl.style.width = `${Math.min(100, (elapsed / TOTAL) * 100)}%`;
      if (timerEl) timerEl.classList.toggle("is-low", TOTAL - elapsed <= 60);
    }
    function tick() {
      elapsed += 1;
      if (elapsed >= TOTAL) { elapsed = TOTAL; stop(); }
      renderTimer();
    }
    function start() {
      if (running) return;
      running = true;
      timerId = setInterval(tick, 1000);
      if (startBtn) startBtn.textContent = "暂停";
      demoRoot.classList.add("is-running");
    }
    function stop() {
      running = false;
      if (timerId) clearInterval(timerId);
      timerId = null;
      if (startBtn) startBtn.textContent = elapsed >= TOTAL ? "已结束" : "继续";
    }
    function reset() {
      stop();
      elapsed = 0;
      index = 0;
      if (startBtn) startBtn.textContent = "开始计时";
      renderTimer();
      renderCue();
    }
    function move(delta) {
      index = Math.max(0, Math.min(segments.length - 1, index + delta));
      renderCue();
    }
    navEls.forEach((n, i) => n.addEventListener("click", () => { index = i; renderCue(); }));
    if (startBtn) startBtn.addEventListener("click", () => (running ? stop() : (elapsed >= TOTAL ? reset() : start())));
    const resetBtn = $("#demo-reset");
    if (resetBtn) resetBtn.addEventListener("click", reset);
    const prevBtn = $("#demo-prev");
    const nextBtn = $("#demo-next");
    if (prevBtn) prevBtn.addEventListener("click", () => move(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => move(1));
    const presentBtn = $("#demo-present");
    if (presentBtn) {
      presentBtn.addEventListener("click", () => {
        document.body.classList.toggle("presenter");
        presentBtn.textContent = document.body.classList.contains("presenter") ? "退出演示模式" : "演示模式";
      });
    }
    const exitBtn = $("#presenter-exit");
    if (exitBtn) exitBtn.addEventListener("click", () => {
      document.body.classList.remove("presenter");
      if (presentBtn) presentBtn.textContent = "演示模式";
    });
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("input, textarea, select")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
      else if (e.key.toLowerCase() === "p") { e.preventDefault(); if (presentBtn) presentBtn.click(); }
      else if (e.key === " ") { e.preventDefault(); if (startBtn) startBtn.click(); }
    });
    renderCue();
    renderTimer();
  }

  /* ---------------------------------------------------------- 闪卡 */
  const flashRoot = $("#flashcards");
  if (flashRoot && DATA.flashcards && DATA.flashcards.length) {
    const cards = DATA.flashcards.slice();
    let deck = cards.slice();
    let index = 0;
    let flipped = false;
    const cardEl = $("#flashcard");
    const catEl = $("#flash-cat");
    const termEl = $("#flash-term");
    const defEl = $("#flash-def");
    const progressEl = $("#flash-progress");
    const dotsEl = $("#flash-dots");
    const filterEl = $("#flash-filter");

    function render() {
      const card = deck[index];
      if (!card) return;
      cardEl.classList.remove("is-flipped");
      flipped = false;
      catEl.textContent = card.cat || "概念";
      termEl.textContent = card.term || "";
      defEl.innerHTML = card.back_html || esc(card.back || "");
      $$("[data-ref]", defEl).forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); openRef(b.dataset.ref); }));
      progressEl.textContent = `${index + 1} / ${deck.length}`;
      dotsEl.innerHTML = deck.map((_, i) => `<i class="${i === index ? "is-on" : ""}"></i>`).join("");
    }
    function flip() { flipped = !flipped; cardEl.classList.toggle("is-flipped", flipped); }
    function move(delta) { index = (index + delta + deck.length) % deck.length; render(); }
    if (cardEl) cardEl.addEventListener("click", flip);
    cardEl.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } });
    $("#flash-prev").addEventListener("click", (e) => { e.stopPropagation(); move(-1); });
    $("#flash-next").addEventListener("click", (e) => { e.stopPropagation(); move(1); });
    $("#flash-shuffle").addEventListener("click", () => {
      deck = deck.slice().sort(() => Math.random() - 0.5);
      index = 0;
      render();
    });
    if (filterEl) {
      filterEl.addEventListener("change", () => {
        const cat = filterEl.value;
        deck = cat === "all" ? cards.slice() : cards.filter((c) => (c.cat || "") === cat);
        index = 0;
        render();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("input, textarea, select")) return;
      if (e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowLeft") move(-1);
    });
    render();
  }

  /* ---------------------------------------------------------- 模拟答辩 */
  const mockRoot = $("#mock");
  if (mockRoot && DATA.qa && DATA.qa.length) {
    const setup = $("#mock-setup");
    const stage = $("#mock-stage");
    const summary = $("#mock-summary");
    const timerEl = $("#mock-timer");
    const barEl = $("#mock-progress > i");
    const qEl = $("#mock-q");
    const badges = $("#mock-badges");
    const answerEl = $("#mock-answer");
    const answerBody = $("#mock-answer-body");
    const revealBtn = $("#mock-reveal");
    const rateEl = $("#mock-rate");
    const nextBtn = $("#mock-next");
    let pool = [];
    let index = 0;
    let seconds = 60;
    let limit = 60;
    let timerId = null;
    let running = false;
    let answered = 0;
    let got = 0;
    let missed = [];
    let rated = false;

    function shuffle(list) {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    function fmt(s) { return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }
    function renderPlan() {
      const plan = $("#mock-plan");
      if (!plan) return;
      const count = Number($("#mock-count").value) || 0;
      const secs = Number($("#mock-time").value) || 60;
      plan.textContent = count > 0
        ? `本轮 ${count} 题 × ${secs} 秒 ≈ ${fmt(count * secs)}`
        : `本轮全部题 × ${secs} 秒`;
    }
    ["mock-count", "mock-time"].forEach((id) => {
      const el = $(`#${id}`);
      if (el) el.addEventListener("change", renderPlan);
    });
    renderPlan();
    function stopTimer() { running = false; if (timerId) clearInterval(timerId); timerId = null; }
    function tick() {
      seconds -= 1;
      if (seconds <= 0) { seconds = 0; stopTimer(); }
      timerEl.textContent = fmt(seconds);
      timerEl.classList.toggle("is-low", seconds <= 10);
      if (barEl) barEl.style.width = `${(seconds / limit) * 100}%`;
      if (seconds === 0) reveal();
    }
    function startTimer() {
      stopTimer();
      seconds = limit;
      timerEl.textContent = fmt(seconds);
      timerEl.classList.remove("is-low");
      if (barEl) barEl.style.width = "100%";
      running = true;
      timerId = setInterval(tick, 1000);
    }
    function renderQuestion() {
      const q = pool[index];
      if (!q) { finish(); return; }
      qEl.textContent = q.q;
      badges.innerHTML = `<span class="badge aud-${esc(q.audience)}">${esc(q.audience)}老师</span><span class="badge tier-${esc(q.tier)}">${esc(q.tier)}</span>`;
      answerEl.classList.remove("is-on");
      answerBody.innerHTML = "";
      rateEl.hidden = true;
      revealBtn.hidden = false;
      nextBtn.hidden = true;
      nextBtn.textContent = index === pool.length - 1 ? "看结果 →" : "下一题 →";
      rated = false;
      $$("[data-rate]", rateEl).forEach((btn) => { btn.disabled = false; });
      startTimer();
    }
    function reveal() {
      stopTimer();
      const q = pool[index];
      if (!q) return;
      answerBody.innerHTML = `<p>${esc(q.a)}</p>` + (q.followup ? `<div class="qa-followup"><p class="qa-label">可能的追问</p><p>${esc(q.followup)}</p></div>` : "");
      answerEl.classList.add("is-on");
      revealBtn.hidden = true;
      rateEl.hidden = false;
      nextBtn.hidden = false;
    }
    function next() {
      index += 1;
      if (index >= pool.length) finish();
      else renderQuestion();
    }
    function finish() {
      stopTimer();
      stage.classList.remove("is-on");
      summary.hidden = false;
      const rate = answered ? Math.round((got / answered) * 100) : 0;
      $("#mock-score").textContent = `${rate}%`;
      $("#mock-detail").textContent = `已答 ${answered} 题，自评会 ${got} 题，卡住 ${missed.length} 题。`;
      $("#mock-missed").innerHTML = missed.length
        ? missed.map((q) => `<li>${esc(q.q)}</li>`).join("")
        : "<li>没有卡住的题。可以换个老师类型再来一轮。</li>";
    }
    function start() {
      const audience = $("#mock-audience").value;
      const tier = $("#mock-tier").value;
      const count = Number($("#mock-count").value) || 0;
      limit = Number($("#mock-time").value) || 60;
      pool = shuffle(DATA.qa.filter((q) => (audience === "all" || q.audience === audience) && (tier === "all" || q.tier === tier)));
      if (count > 0) pool = pool.slice(0, count);
      if (!pool.length) return;
      index = 0; answered = 0; got = 0; missed = [];
      setup.hidden = true;
      summary.hidden = true;
      stage.classList.add("is-on");
      renderQuestion();
    }
    $("#mock-start").addEventListener("click", start);
    revealBtn.addEventListener("click", reveal);
    nextBtn.addEventListener("click", next);
    $$("[data-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (rated) return;
        rated = true;
        const q = pool[index];
        answered += 1;
        if (btn.dataset.rate === "got") got += 1;
        else missed.push(q);
        $$("[data-rate]", rateEl).forEach((b) => { b.disabled = true; });
      });
    });
    $("#mock-again").addEventListener("click", () => {
      summary.hidden = true;
      setup.hidden = false;
      stage.classList.remove("is-on");
      stopTimer();
    });
  }

  /* ---------------------------------------------------------- 问答筛选 */
  const qaItems = $$(".qa-item");
  if (qaItems.length) {
    let aud = "all";
    let tier = "all";
    const qaSearch = $("#qa-search");
    const qaCount = $("#qa-count");
    const qaEmpty = $("#qa-empty");
    function applyQa() {
      const q = qaSearch ? qaSearch.value.trim().toLowerCase() : "";
      let n = 0;
      qaItems.forEach((item) => {
        const show = (aud === "all" || item.dataset.audience === aud) &&
          (tier === "all" || item.dataset.tier === tier) &&
          (!q || item.dataset.text.includes(q));
        item.hidden = !show;
        if (show) n += 1;
      });
      $$(".qa-group").forEach((group) => {
        group.hidden = !$$(".qa-item", group).some((i) => !i.hidden);
      });
      if (qaCount) qaCount.textContent = `${n} 题`;
      if (qaEmpty) qaEmpty.hidden = n > 0;
    }
    $$("[data-qa-aud]").forEach((btn) => btn.addEventListener("click", () => {
      aud = btn.dataset.qaAud;
      $$("[data-qa-aud]").forEach((b) => b.classList.toggle("is-active", b === btn));
      applyQa();
    }));
    $$("[data-qa-tier]").forEach((btn) => btn.addEventListener("click", () => {
      tier = btn.dataset.qaTier;
      $$("[data-qa-tier]").forEach((b) => b.classList.toggle("is-active", b === btn));
      applyQa();
    }));
    if (qaSearch) qaSearch.addEventListener("input", applyQa);
    const openHashQa = () => {
      if (!location.hash.startsWith("#qa-")) return;
      let qaId = location.hash.slice(1);
      try { qaId = decodeURIComponent(qaId); } catch (_) {}
      const target = document.getElementById(qaId);
      if (!target || !target.matches("details")) return;
      target.open = true;
      target.scrollIntoView({ block: "center" });
    };
    openHashQa();
    window.addEventListener("hashchange", openHashQa);
  }

  /* ---------------------------------------------------------- 全局键盘 */
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (searchModal && searchModal.hidden) openSearch();
      else closeSearch();
    }
    if (e.key === "Escape") {
      closeSearch();
      closeRef();
      setNav(false);
      if (lightbox && !lightbox.hidden) { lightbox.hidden = true; document.body.style.overflow = ""; }
      if (document.body.classList.contains("presenter")) document.body.classList.remove("presenter");
    }
    if (e.key === "/" && !e.target.matches("input, textarea, select") && searchModal && searchModal.hidden) {
      e.preventDefault();
      openSearch();
    }
  });
})();
