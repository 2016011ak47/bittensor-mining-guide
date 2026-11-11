(() => {
  const TARGET_TITLE = "“未有梅州，先有杨古卜”";
  let enhanceGeneration = 0;

  const style = document.createElement("style");
  style.textContent = `
    .classic-task-subtitle {
      position: fixed;
      z-index: 35;
      left: 50%;
      bottom: 64px;
      width: min(760px, calc(100vw - 40px));
      padding: 11px 16px;
      transform: translateX(-50%);
      color: #fff8e9;
      background: rgba(12, 28, 23, .92);
      border-left: 3px solid #c79b56;
      font: 14px/1.6 "Noto Serif SC", "Songti SC", serif;
      pointer-events: none;
    }
    .classic-investigation {
      display: grid;
      gap: 12px;
      margin: 18px 0 8px;
      padding: 16px;
      background: #f4ead7;
      border: 1px solid rgba(93, 67, 43, .25);
    }
    .classic-step,
    .classic-feedback,
    .classic-result p { margin: 0; }
    .classic-step { color: #9d3f28; font-size: 12px; font-weight: 700; letter-spacing: .08em; }
    .classic-instruction { margin: 0; color: #4d4033; }
    .classic-paper {
      display: grid;
      gap: 8px;
      justify-items: center;
      padding: 18px;
      text-align: center;
      background: #e7d4b1;
      border: 1px solid #b69363;
      box-shadow: inset 0 0 22px rgba(85, 52, 27, .12);
    }
    .classic-paper-kicker { color: #775d3d; font-size: 12px; }
    .classic-quote {
      padding: 6px 10px;
      color: #2c342d;
      background: transparent;
      border: 1px dashed transparent;
      font: 700 22px/1.5 "Noto Serif SC", "Songti SC", serif;
    }
    .classic-quote:hover,
    .classic-quote:focus-visible { border-color: #a8442f; background: rgba(255, 248, 225, .7); }
    .classic-quote.marked { color: #8e2f24; background: rgba(255, 248, 225, .82); border-color: #a8442f; }
    .classic-feedback { min-height: 1.6em; padding: 9px 11px; color: #4d4033; background: rgba(255,255,255,.42); }
    .classic-feedback.correct { color: #245d49; background: rgba(62, 118, 91, .12); }
    .classic-feedback.retry { color: #8e2f24; background: rgba(166, 63, 42, .1); }
    .classic-decision { display: grid; gap: 8px; }
    .classic-decision[hidden], .classic-result[hidden] { display: none; }
    .classic-decision h4 { margin: 4px 0 0; color: #2f5045; }
    .classic-decision-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .classic-decision-actions button {
      flex: 1 1 180px;
      padding: 10px 12px;
      text-align: left;
      color: #3d342a;
      background: #fff9eb;
      border: 1px solid #c9ad82;
    }
    .classic-decision-actions button:hover { border-color: #a8442f; }
    .classic-result { display: grid; gap: 8px; padding: 12px; border-left: 3px solid #3e765b; background: rgba(255,255,255,.55); }
    .classic-result strong { color: #2f5045; }
    .classic-legacy-details { margin-top: 10px; }
    .classic-legacy-details summary { cursor: pointer; color: #315c50; font-weight: 700; }
    @media (max-width: 800px) {
      .classic-task-subtitle { bottom: 58px; font-size: 12px; }
      .classic-quote { font-size: 18px; }
    }
  `;
  document.head.append(style);

  function taskSubtitle() {
    let element = document.getElementById("classic-task-subtitle");
    if (!element) {
      element = document.createElement("div");
      element.id = "classic-task-subtitle";
      element.className = "classic-task-subtitle";
      element.setAttribute("role", "status");
      element.setAttribute("aria-live", "polite");
      document.body.append(element);
    }
    return element;
  }

  function updateTaskSubtitle() {
    const subtitle = taskSubtitle();
    const intro = document.getElementById("intro-screen");
    const progress = document.getElementById("progress-status")?.textContent?.trim() ?? "";
    const prompt = document.getElementById("panel-prompt")?.textContent?.trim() ?? "";
    const visible = Boolean(intro && intro.hidden && progress);
    const text = visible ? `当前任务：${prompt}${progress ? ` · ${progress}` : ""}` : "";
    if (subtitle.hidden === visible) subtitle.hidden = !visible;
    if (subtitle.textContent !== text) subtitle.textContent = text;
  }

  function enhancedElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function enhanceEvidenceModal() {
    const modal = document.getElementById("hotspot-modal");
    const title = document.getElementById("hotspot-title")?.textContent?.trim();
    if (!modal || modal.hidden || title !== TARGET_TITLE) return;

    const article = modal.querySelector(".detail-modal");
    const summary = document.getElementById("hotspot-summary");
    const detail = document.getElementById("hotspot-detail");
    const sources = document.getElementById("hotspot-sources");
    const save = document.getElementById("save-hotspot");
    if (!article || !summary || !detail || !sources || !save || article.dataset.enhanced === "true") return;

    article.dataset.enhanced = "true";
    const generation = ++enhanceGeneration;
    save.disabled = true;
    save.textContent = "先完成观察与判断";

    const panel = enhancedElement("section", "classic-investigation");
    panel.setAttribute("aria-label", "地方志调查");
    panel.innerHTML = `
      <p class="classic-step">调查动作 1/2 · 找出关键句</p>
      <p class="classic-instruction">在方志抄本中，点出可以作为线索的那句俗谚。</p>
      <div class="classic-paper">
        <span class="classic-paper-kicker">清光绪《嘉应州志》 · 南方+转引</span>
        <button class="classic-quote" type="button" data-classic-mark>“未有梅州，先有杨古卜”</button>
        <span>地方俗谚</span>
      </div>
      <p class="classic-feedback" aria-live="polite">先观察抄本，再点击关键句。</p>
      <div class="classic-decision" hidden>
        <p class="classic-step">调查动作 2/2 · 判断证据效力</p>
        <h4>这句俗谚能证明古氏具体迁入梅州的年份吗？</h4>
        <div class="classic-decision-actions">
          <button type="button" data-classic-answer="yes">能，可以确定具体年份</button>
          <button type="button" data-classic-answer="no">不能，只能说明地方记忆很早</button>
        </div>
      </div>
      <div class="classic-result" hidden aria-live="polite"></div>
    `;

    const legacy = enhancedElement("details", "classic-legacy-details");
    legacy.innerHTML = "<summary>查看原始说明与来源</summary>";
    const legacyBody = enhancedElement("div");
    legacyBody.append(summary, detail, sources);
    legacy.append(legacyBody);
    article.insertBefore(panel, article.querySelector(".modal-actions"));
    article.insertBefore(legacy, article.querySelector(".modal-actions"));

    const feedback = panel.querySelector(".classic-feedback");
    const decision = panel.querySelector(".classic-decision");
    const result = panel.querySelector(".classic-result");
    const quote = panel.querySelector("[data-classic-mark]");

    const showResult = () => {
      if (generation !== enhanceGeneration) return;
      feedback.className = "classic-feedback correct";
      feedback.textContent = "判断正确。你发现了地方记忆，也看见了它的证据边界。";
      result.hidden = false;
      result.innerHTML = `
        <p><strong>发现：</strong>梅州地方流传“未有梅州，先有杨古卜”的俗谚。</p>
        <p><strong>依据：</strong>南方+报道转引清光绪《嘉应州志》，说明相关地方记忆存在。</p>
        <p><strong>限制：</strong>俗谚没有具体迁入年份，不能单独作为古姓迁入时间的直接证据。</p>
        <p><strong>接下来：</strong>它不参与年代排序；继续寻找带有朝代或年份的三条迁徙叙事。</p>
      `;
      save.disabled = false;
      save.textContent = "调查完成 · 收入档案";
      window.setTimeout(() => {
        if (generation === enhanceGeneration && !modal.hidden) save.click();
      }, 2400);
    };

    panel.addEventListener("click", (event) => {
      const target = event.target.closest("button");
      if (!target) return;
      if (target.matches("[data-classic-mark]")) {
        quote.classList.add("marked");
        quote.setAttribute("aria-pressed", "true");
        feedback.className = "classic-feedback";
        feedback.textContent = "你标出了俗谚。再看一步：它有没有告诉你具体年份？";
        decision.hidden = false;
        target.focus();
        return;
      }
      if (target.dataset.classicAnswer === "yes") {
        feedback.className = "classic-feedback retry";
        feedback.textContent = "还不能得出这个结论。俗谚没有具体年份，不能证明迁入年代。再读一次证据边界。";
        return;
      }
      if (target.dataset.classicAnswer === "no") showResult();
    });
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest?.("[data-action]");
    if (target?.dataset.action === "open-hotspot") {
      window.setTimeout(enhanceEvidenceModal, 0);
    }
  });

  updateTaskSubtitle();
  window.setInterval(updateTaskSubtitle, 250);
})();
