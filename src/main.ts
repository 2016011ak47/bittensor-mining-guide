import {
  Archive,
  BookMarked,
  Check,
  ChevronRight,
  FileText,
  Landmark,
  Music2,
  Pickaxe,
  Play,
  RotateCcw,
  ScrollText,
  Ship,
  Speech,
  Type,
  X,
  createIcons,
} from "lucide";
import "./styles.css";
import { AudioDirector } from "./audio/AudioDirector";
import {
  archiveEvidenceIds,
  expectedCategories,
  getHotspot,
  getSceneHotspots,
  getSource,
  occupations,
  scenes,
  sources,
  type EvidenceCategory,
  type Hotspot,
  type Route,
  type SceneId,
} from "./game/content";
import {
  categorizeEvidence,
  chooseOccupation,
  createGameState,
  goToScene,
  inspect,
  resetGame,
  selectRoute,
  setSequence,
  startGame,
} from "./game/state";
import { World } from "./three/World";

const iconSet = {
  Archive,
  BookMarked,
  Check,
  ChevronRight,
  FileText,
  Landmark,
  Music2,
  Pickaxe,
  Play,
  RotateCcw,
  ScrollText,
  Ship,
  Speech,
  Type,
  X,
};

const SEQUENCE_ORDER = [
  "origin-legend",
  "yunying-chain",
  "yanshou-meizhou",
  "chengzhi-jinshi",
] as const;

const CATEGORY_LABELS: Record<EvidenceCategory, string> = {
  source: "族谱直证",
  context: "时代背景",
  inference: "合理推断",
};

const HOTSPOT_ICONS: Record<Hotspot["icon"], string> = {
  scroll: "scroll-text",
  home: "landmark",
  ship: "ship",
  pickaxe: "pickaxe",
  landmark: "landmark",
  file: "file-text",
};

const stateRefs = {
  intro: byId<HTMLElement>("intro-screen"),
  stageEyebrow: byId<HTMLElement>("stage-eyebrow"),
  stageTitle: byId<HTMLElement>("stage-title"),
  stagePeriod: byId<HTMLElement>("stage-period"),
  panelEyebrow: byId<HTMLElement>("panel-eyebrow"),
  panelTitle: byId<HTMLElement>("panel-title"),
  panelNarration: byId<HTMLElement>("panel-narration"),
  panelPrompt: byId<HTMLElement>("panel-prompt"),
  interaction: byId<HTMLElement>("interaction-area"),
  routeStatus: byId<HTMLElement>("route-status"),
  progressStatus: byId<HTMLElement>("progress-status"),
  evidenceCount: byId<HTMLElement>("evidence-count"),
  musicToggle: byId<HTMLButtonElement>("music-toggle"),
  narrationToggle: byId<HTMLButtonElement>("narration-toggle"),
  textSizeToggle: byId<HTMLButtonElement>("text-size-toggle"),
  volumeRange: byId<HTMLInputElement>("volume-range"),
  hotspotModal: byId<HTMLElement>("hotspot-modal"),
  hotspotKind: byId<HTMLElement>("hotspot-kind"),
  hotspotLabel: byId<HTMLElement>("hotspot-label"),
  hotspotTitle: byId<HTMLElement>("hotspot-title"),
  hotspotSummary: byId<HTMLElement>("hotspot-summary"),
  hotspotDetail: byId<HTMLElement>("hotspot-detail"),
  hotspotSources: byId<HTMLElement>("hotspot-sources"),
  saveHotspot: byId<HTMLButtonElement>("save-hotspot"),
  sourcesDrawer: byId<HTMLElement>("sources-drawer"),
  sourceList: byId<HTMLElement>("source-list"),
  toast: byId<HTMLElement>("toast"),
};

let state = createGameState();
let currentHotspotId: string | null = null;
let lastWorldScene: SceneId | null = null;
let lastNarratedScene: SceneId | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

const audio = new AudioDirector();
const world = new World(byId<HTMLElement>("three-stage"), {
  onHotspot: (id) => openHotspot(id),
});
world.setScene("intro", [], true);

const previewScene = new URLSearchParams(window.location.search).get("scene");
const previewScenes = new Set<SceneId>([
  "ancestral",
  "dock",
  "malaysia",
  "australia",
  "archive",
  "finale",
]);
if (previewScene && previewScenes.has(previewScene as SceneId)) {
  state = startGame(state);
  stateRefs.intro.hidden = true;
  if (previewScene === "malaysia" || previewScene === "australia") {
    state = selectRoute(state, previewScene);
  } else {
    state = goToScene(state, previewScene as SceneId);
  }
}

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
world.setReducedMotion(reduceMotion.matches);
reduceMotion.addEventListener("change", (event) => {
  world.setReducedMotion(event.matches);
});

renderSources();
render();

document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) {
    return;
  }
  const actionTarget = target.closest<HTMLElement>("[data-action]");
  if (!actionTarget) {
    return;
  }
  const action = actionTarget.dataset.action;
  switch (action) {
    case "open-hotspot":
      if (actionTarget.dataset.id) {
        openHotspot(actionTarget.dataset.id);
      }
      break;
    case "close-hotspot":
      closeHotspot();
      break;
    case "save-hotspot":
      saveCurrentHotspot();
      break;
    case "sequence":
      if (actionTarget.dataset.id) {
        placeSequence(actionTarget.dataset.id);
      }
      break;
    case "go-dock":
      switchScene("dock");
      break;
    case "choose-route":
      if (actionTarget.dataset.route === "malaysia" || actionTarget.dataset.route === "australia") {
        enterRoute(actionTarget.dataset.route);
      }
      break;
    case "choose-occupation":
      if (state.route && actionTarget.dataset.id) {
        const route = state.route;
        const occupationId = actionTarget.dataset.id;
        state = chooseOccupation(state, route, occupationId);
        render();
        audio.speak(
          occupations[route].find((item) => item.id === occupationId)?.outcome ?? "",
        );
      }
      break;
    case "go-archive":
      state = goToScene(state, "archive");
      render();
      break;
    case "classify":
      classifyCard(actionTarget.dataset.id ?? "", actionTarget.dataset.category as EvidenceCategory);
      break;
    case "go-finale":
      state = goToScene(state, "finale");
      render();
      break;
    case "return-dock":
      state = goToScene(state, "dock");
      render();
      break;
    case "restart":
      restart();
      break;
    case "open-sources":
      openSources();
      break;
    case "close-sources":
      closeSources();
      break;
  }
});

byId<HTMLButtonElement>("start-game").addEventListener("click", async () => {
  state = startGame(state);
  stateRefs.intro.hidden = true;
  render();
  void startAudio();
});

byId<HTMLButtonElement>("intro-sources").addEventListener("click", openSources);
byId<HTMLButtonElement>("sources-open").addEventListener("click", openSources);
byId<HTMLButtonElement>("reset-game").addEventListener("click", restart);
stateRefs.musicToggle.addEventListener("click", async () => {
  await startAudio();
  const next = !audio.values.musicEnabled;
  audio.setMusicEnabled(next);
  syncAudioControls();
  showToast(next ? "程序音乐已开启" : "程序音乐已静音，字幕与旁白不受影响");
});

stateRefs.narrationToggle.addEventListener("click", async () => {
  await startAudio();
  const next = !audio.values.narrationEnabled;
  audio.setNarrationEnabled(next);
  syncAudioControls();
  if (next) {
    audio.speak(scenes[state.scene].narration);
  }
  showToast(next ? "旁白已开启，音乐会在旁白期间自动降低" : "旁白已关闭");
});

stateRefs.textSizeToggle.addEventListener("click", () => {
  const large = !document.body.classList.contains("large-text");
  document.body.classList.toggle("large-text", large);
  stateRefs.textSizeToggle.setAttribute("aria-pressed", String(large));
  stateRefs.textSizeToggle.setAttribute(
    "aria-label",
    large ? "关闭课堂大字模式" : "开启课堂大字模式",
  );
  showToast(large ? "课堂大字模式已开启" : "已恢复标准字号");
});

stateRefs.volumeRange.addEventListener("input", () => {
  audio.setVolume(Number(stateRefs.volumeRange.value));
});

stateRefs.hotspotModal.addEventListener("click", (event) => {
  if (event.target === stateRefs.hotspotModal) {
    closeHotspot();
  }
});

stateRefs.sourcesDrawer.addEventListener("click", (event) => {
  if (event.target === stateRefs.sourcesDrawer) {
    closeSources();
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }
  if (!stateRefs.hotspotModal.hidden) {
    closeHotspot();
  } else if (!stateRefs.sourcesDrawer.hidden) {
    closeSources();
  }
});

window.addEventListener("beforeunload", () => {
  audio.dispose();
});

function render(): void {
  const scene = scenes[state.scene];
  const sceneHotspots = getSceneHotspots(state.scene);
  const inspectedHere = sceneHotspots.filter((hotspot) =>
    state.evidence.includes(hotspot.id),
  ).length;

  stateRefs.stageEyebrow.textContent = scene.eyebrow;
  stateRefs.stageTitle.textContent = scene.title;
  stateRefs.stagePeriod.textContent = scene.period;
  stateRefs.panelEyebrow.textContent = scene.eyebrow;
  stateRefs.panelTitle.textContent = scene.title;
  stateRefs.panelNarration.textContent = scene.narration;
  stateRefs.panelPrompt.textContent = scene.prompt;
  stateRefs.evidenceCount.textContent = String(state.evidence.length);
  stateRefs.routeStatus.textContent =
    state.route === "malaysia"
      ? "路线：马来亚"
      : state.route === "australia"
        ? "路线：澳大利亚"
        : "尚未选择路线";
  stateRefs.progressStatus.textContent = sceneHotspots.length
    ? `本轮调查 ${inspectedHere}/${sceneHotspots.length}`
    : state.scene === "archive"
      ? "证据分类"
      : state.scene === "finale"
        ? "形成结论"
        : "阅读导言";

  updateSteps();
  stateRefs.interaction.innerHTML = renderInteraction();
  syncWorld();
  syncAudioControls();
  createIcons({ icons: iconSet });

  if (
    state.scene !== "intro" &&
    state.scene !== lastNarratedScene &&
    audio.values.narrationEnabled
  ) {
    audio.speak(scene.narration);
  }
  lastNarratedScene = state.scene;
}

function syncWorld(): void {
  if (state.scene === lastWorldScene) {
    return;
  }
  world.setScene(state.scene, getSceneHotspots(state.scene), state.scene === "intro");
  audio.setScene(state.scene);
  lastWorldScene = state.scene;
}

function updateSteps(): void {
  const activeIndex =
    state.scene === "ancestral"
      ? 0
      : state.scene === "dock"
        ? 1
        : state.scene === "malaysia" || state.scene === "australia"
          ? 2
          : state.scene === "archive"
            ? 3
            : state.scene === "finale"
              ? 4
              : -1;
  document.querySelectorAll<HTMLButtonElement>(".chapter-steps button").forEach((button, index) => {
    button.classList.toggle("active", index === activeIndex);
    button.classList.toggle("complete", index < activeIndex || state.scene === "finale");
    button.setAttribute("aria-current", index === activeIndex ? "step" : "false");
  });
}

function renderInteraction(): string {
  switch (state.scene) {
    case "intro":
      return "";
    case "ancestral":
      return renderAncestral();
    case "dock":
      return renderDock();
    case "malaysia":
      return renderBranch("malaysia");
    case "australia":
      return renderBranch("australia");
    case "archive":
      return renderArchive();
    case "finale":
      return renderFinale();
  }
}

function renderAncestral(): string {
  const sceneHotspots = getSceneHotspots("ancestral");
  const collected = sceneHotspots.filter((hotspot) => state.evidence.includes(hotspot.id));
  const sequenceComplete = state.order.length === SEQUENCE_ORDER.length;
  const sequenceItems = [...SEQUENCE_ORDER]
    .sort((a, b) => SEQUENCE_ORDER.indexOf(b as typeof SEQUENCE_ORDER[number]) - SEQUENCE_ORDER.indexOf(a as typeof SEQUENCE_ORDER[number]));

  return `
    ${renderHotspotBlock("调查宗祠中的五处线索", sceneHotspots)}
    ${
      collected.length < sceneHotspots.length
        ? `<div class="callout warning">还差 ${sceneHotspots.length - collected.length} 处线索。发光标记和右侧清单对应同一批档案。</div>`
        : `
          <div class="task-block">
            <div class="task-heading">
              <h3>把迁徙叙事排成时间线</h3>
              <span>${state.order.length}/4</span>
            </div>
            <div class="sequence-board">
              <p>按时间先后点击四项。错了会退回重排，不扣分。</p>
              <div class="sequence-list">
                ${sequenceItems
                  .map((id) => {
                    const hotspot = getHotspot(id);
                    const placed = state.order.includes(id);
                    const placedIndex = state.order.indexOf(id);
                    return `
                      <button
                        class="sequence-item ${placed ? "placed" : ""}"
                        type="button"
                        data-action="sequence"
                        data-id="${id}"
                        ${placed ? "disabled" : ""}
                      >
                        <span class="sequence-index">${placed ? placedIndex + 1 : "·"}</span>
                        <strong>${escapeHtml(hotspot?.title ?? "")}</strong>
                        <small>${escapeHtml(hotspot?.label ?? "")}</small>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
            </div>
            ${
              sequenceComplete
                ? `
                  <div class="callout">
                    从宗族起源传统、唐末南迁、宋代入梅到 988 年登进士，一条证据分层的时间线已经形成。
                    下一步，从梅江走向海外。
                  </div>
                  <div class="button-row">
                    <button class="primary-button" type="button" data-action="go-dock">
                      前往松口码头
                      <i data-lucide="chevron-right" aria-hidden="true"></i>
                    </button>
                  </div>
                `
                : ""
            }
          </div>
        `
    }
  `;
}

function renderDock(): string {
  const sceneHotspots = getSceneHotspots("dock");
  const collected = sceneHotspots.filter((hotspot) => state.evidence.includes(hotspot.id));
  const unlocked = collected.length === sceneHotspots.length;

  return `
    ${renderHotspotBlock("调查行李、家书与水路", sceneHotspots)}
    ${
      unlocked
        ? `
          <div class="task-block">
            <div class="task-heading">
              <h3>选择第一站</h3>
              <span>两条路线都可体验</span>
            </div>
            <div class="route-grid">
              <button class="route-card ${state.route === "malaysia" ? "selected" : ""}" type="button" data-action="choose-route" data-route="malaysia">
                <i data-lucide="pickaxe" aria-hidden="true"></i>
                <strong>马来亚</strong>
                <span>锡矿、种植园、宗亲会与华文教育网络。族谱中可见吉打、霹雳、芙蓉、柔佛、吉隆坡等落点。</span>
                <em>进入南洋篇章</em>
              </button>
              <button class="route-card ${state.route === "australia" ? "selected" : ""}" type="button" data-action="choose-route" data-route="australia">
                <i data-lucide="landmark" aria-hidden="true"></i>
                <strong>澳大利亚</strong>
                <span>淘金、农牧劳动、唐人街商业与严格的移民检查。族谱留下古淡权、古宝铮、古泽瀛等姓名。</span>
                <em>进入澳洲篇章</em>
              </button>
            </div>
          </div>
        `
        : `<div class="callout warning">先收齐三份出洋档案，才能判断两条路线各自意味着什么。</div>`
    }
  `;
}

function renderBranch(route: Route): string {
  const sceneHotspots = getSceneHotspots(route);
  const collected = sceneHotspots.filter((hotspot) => state.evidence.includes(hotspot.id));
  const occupationKey = `occupation-${route}`;
  const selectedOccupation = state.choices[occupationKey];
  const chosen = occupations[route].find((item) => item.id === selectedOccupation);
  const ready = collected.length === sceneHotspots.length && Boolean(selectedOccupation);

  return `
    <div class="task-block">
      <div class="task-heading">
        <h3>选择一份初到时的工作</h3>
        <span>复合人物分支</span>
      </div>
      <div class="occupation-grid">
        ${occupations[route]
          .map(
            (occupation) => `
              <button
                class="occupation-card ${selectedOccupation === occupation.id ? "selected" : ""}"
                type="button"
                data-action="choose-occupation"
                data-id="${occupation.id}"
              >
                <i data-lucide="${route === "australia" ? (occupation.id === "workshop" ? "archive" : occupation.id === "herbalist" ? "book-marked" : "landmark") : occupation.id === "mine" ? "pickaxe" : occupation.id === "plantation" ? "landmark" : "archive"}" aria-hidden="true"></i>
                <strong>${escapeHtml(occupation.title)}</strong>
                <span>${escapeHtml(occupation.description)}</span>
                <em>${selectedOccupation === occupation.id ? "已选择" : "选择这一起点"}</em>
              </button>
            `,
          )
          .join("")}
      </div>
      ${
        chosen
          ? `<div class="callout">${escapeHtml(chosen.outcome)}</div>`
          : `<div class="callout warning">工作选择只开启游戏分支，不代表任何真实姓名者的职业。</div>`
      }
    </div>
    ${renderHotspotBlock("在落脚地调查五处线索", sceneHotspots)}
    <div class="callout ${ready ? "" : "warning"}">
      ${
        ready
          ? "你已经形成一段有界限的个人叙事，可以把材料带去档案室核验。"
          : `还需调查 ${sceneHotspots.length - collected.length} 处${selectedOccupation ? "" : "，并选择一份营生"}。`
      }
    </div>
    ${
      ready
        ? `
          <div class="button-row">
            <button class="primary-button" type="button" data-action="go-archive">
              进入档案室
              <i data-lucide="chevron-right" aria-hidden="true"></i>
            </button>
          </div>
        `
        : ""
    }
  `;
}

function renderArchive(): string {
  const correctCount = archiveEvidenceIds.filter(
    (id) => state.categories[id] === expectedCategories[id],
  ).length;
  const complete = correctCount === archiveEvidenceIds.length;

  return `
    <div class="archive-intro">
      <span>请判断每张材料卡的证据层级</span>
      <strong>${correctCount}/${archiveEvidenceIds.length}</strong>
    </div>
    <div class="archive-list">
      ${archiveEvidenceIds
        .map((id) => {
          const hotspot = getHotspot(id);
          const choice = state.categories[id];
          const correct = choice === expectedCategories[id];
          return `
            <article class="archive-card ${choice ? (correct ? "correct" : "wrong") : ""}">
              <h3>${escapeHtml(hotspot?.title ?? "")}</h3>
              <p>${escapeHtml(hotspot?.summary ?? "")}</p>
              <div class="category-grid">
                ${(["source", "context", "inference"] as EvidenceCategory[])
                  .map(
                    (category) => `
                      <button
                        class="category-button ${choice === category ? (correct ? "choice-correct" : "choice-wrong") : ""}"
                        type="button"
                        data-action="classify"
                        data-id="${id}"
                        data-category="${category}"
                      >
                        ${CATEGORY_LABELS[category]}
                      </button>
                    `,
                  )
                  .join("")}
              </div>
              ${
                choice
                  ? `<p class="category-result">${
                      correct
                        ? "判断正确：这类材料回答的正是这个问题。"
                        : "暂不对：这张卡仍然重要，但它属于另一种证据层级。"
                    }</p>`
                  : ""
              }
            </article>
          `;
        })
        .join("")}
    </div>
    ${
      complete
        ? `
          <div class="task-block">
            <div class="callout">
              分类完成。族谱直接记录人名与目的地；官方档案和时代报道解释制度、行业与迁徙环境；
              合理推断只能补足可能的生活路径，不能包装成事实。
            </div>
            <div class="button-row">
              <button class="primary-button" type="button" data-action="go-finale">
                形成迁徙结论
                <i data-lucide="chevron-right" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        `
        : ""
    }
  `;
}

function renderFinale(): string {
  const routes =
    state.completedRoutes.length > 0
      ? state.completedRoutes
      : state.route
        ? [state.route]
        : [];
  const routeNames = routes
    .map((route) => (route === "malaysia" ? "马来亚" : "澳大利亚"))
    .join("、");
  const sourcesCount = new Set(
    state.evidence.flatMap((id) => getHotspot(id)?.sourceIds ?? []),
  ).size;

  return `
    <article class="finale-card">
      <h3>一张单程票，讲不完两个家庭的选择</h3>
      <p>
        梅州古氏的族谱留下了姓名、村落和海外地名；澳大利亚国家档案馆与马来西亚华人史资料，
        让我们理解这些地名背后的行业、制度与风险。两者相遇，才形成一段不虚构真人履历、
        却能被感知的迁徙故事。
      </p>
      <div class="timeline">
        <div class="timeline-item">
          <time>806—820</time>
          <div><strong>唐末南迁</strong><span>古云应由河东平阳向江西、岭南迁徙的族谱叙事。</span></div>
        </div>
        <div class="timeline-item">
          <time>10世纪</time>
          <div><strong>古延绶入梅</strong><span>梅州古氏把古延绶视为开基祖，族裔由此向外分房。</span></div>
        </div>
        <div class="timeline-item">
          <time>近现代</time>
          <div><strong>下南洋与赴澳洲</strong><span>迁移与侨批、宗亲网络、劳动市场和移民制度交织。</span></div>
        </div>
        <div class="timeline-item">
          <time>现在</time>
          <div><strong>把空白留在空白处</strong><span>${escapeHtml(routeNames || "尚未完成路线")}的体验是复合叙事；真实姓名仍需族谱、档案与口述史互证。</span></div>
        </div>
      </div>
    </article>
    <div class="callout">
      本轮收入 ${state.evidence.length} 份档案，引用 ${sourcesCount} 组主要来源。
      迁徙不是一张单程票：汇款、探亲、再入境、战争与家庭选择，让故乡和海外长期同时存在。
    </div>
    <div class="button-row">
      <button class="secondary-button" type="button" data-action="return-dock">
        回到码头走另一条路
        <i data-lucide="ship" aria-hidden="true"></i>
      </button>
      <button class="text-button" type="button" data-action="restart">
        从宗祠重新开始
        <i data-lucide="rotate-ccw" aria-hidden="true"></i>
      </button>
    </div>
  `;
}

function renderHotspotBlock(title: string, sceneHotspots: Hotspot[]): string {
  const collected = sceneHotspots.filter((hotspot) => state.evidence.includes(hotspot.id)).length;
  return `
    <div class="task-block">
      <div class="task-heading">
        <h3>${escapeHtml(title)}</h3>
        <span>${collected}/${sceneHotspots.length}</span>
      </div>
      <div class="hotspot-list">
        ${sceneHotspots
          .map((hotspot) => {
            const done = state.evidence.includes(hotspot.id);
            return `
              <button
                class="hotspot-row ${done ? "done" : ""}"
                type="button"
                data-action="open-hotspot"
                data-id="${hotspot.id}"
              >
                <span class="hotspot-row-icon">
                  <i data-lucide="${HOTSPOT_ICONS[hotspot.icon]}" aria-hidden="true"></i>
                </span>
                <span class="hotspot-row-copy">
                  <span class="hotspot-row-label">${escapeHtml(hotspot.label)}</span>
                  <span class="hotspot-row-summary">${escapeHtml(hotspot.summary)}</span>
                </span>
                <i data-lucide="chevron-right" aria-hidden="true"></i>
              </button>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function openHotspot(id: string): void {
  const hotspot = getHotspot(id);
  if (!hotspot) {
    return;
  }
  currentHotspotId = id;
  const collected = state.evidence.includes(id);
  stateRefs.hotspotKind.className = `kind-badge ${hotspot.kind}`;
  stateRefs.hotspotKind.textContent = CATEGORY_LABELS[hotspot.kind];
  stateRefs.hotspotLabel.textContent = hotspot.label;
  stateRefs.hotspotTitle.textContent = hotspot.title;
  stateRefs.hotspotSummary.textContent = hotspot.summary;
  stateRefs.hotspotDetail.textContent = hotspot.detail;
  stateRefs.hotspotSources.innerHTML = hotspot.sourceIds
    .map((sourceId) => {
      const source = getSource(sourceId);
      if (!source) {
        return "";
      }
      return `
        <a class="source-pill" href="${source.url}" target="_blank" rel="noopener noreferrer">
          <i data-lucide="file-text" aria-hidden="true"></i>
          ${escapeHtml(source.short)} · ${escapeHtml(source.date)}
        </a>
      `;
    })
    .join("");
  stateRefs.saveHotspot.disabled = collected;
  stateRefs.saveHotspot.innerHTML = collected
    ? `<i data-lucide="check" aria-hidden="true"></i>已在档案中`
    : `<i data-lucide="book-marked" aria-hidden="true"></i>收入档案`;
  stateRefs.hotspotModal.hidden = false;
  createIcons({ icons: iconSet });
  stateRefs.saveHotspot.focus();
  if (audio.values.narrationEnabled) {
    audio.speak(`${hotspot.title}。${hotspot.summary} ${hotspot.detail}`);
  }
}

function saveCurrentHotspot(): void {
  if (!currentHotspotId) {
    return;
  }
  const before = state.evidence.length;
  state = inspect(state, currentHotspotId);
  if (state.evidence.length > before) {
    const hotspot = getHotspot(currentHotspotId);
    showToast(`已收入：${hotspot?.title ?? "档案"}`);
  }
  closeHotspot();
  render();
}

function closeHotspot(): void {
  stateRefs.hotspotModal.hidden = true;
  currentHotspotId = null;
}

function placeSequence(id: string): void {
  const expected = SEQUENCE_ORDER[state.order.length];
  if (id !== expected) {
    state = setSequence(state, []);
    showToast("时间顺序不对，已经退回重排。");
    render();
    const board = document.querySelector(".sequence-board");
    board?.classList.add("shake");
    window.setTimeout(() => board?.classList.remove("shake"), 320);
    return;
  }
  state = setSequence(state, [...state.order, id]);
  if (state.order.length === SEQUENCE_ORDER.length) {
    showToast("迁徙时间线完成。");
  }
  render();
}

function enterRoute(route: Route): void {
  state = selectRoute(state, route);
  render();
  audio.setScene(route);
}

function classifyCard(id: string, category: EvidenceCategory): void {
  if (!id || !category || !archiveEvidenceIds.includes(id as typeof archiveEvidenceIds[number])) {
    return;
  }
  state = categorizeEvidence(state, id, category);
  render();
  if (state.categories[id] !== expectedCategories[id as typeof archiveEvidenceIds[number]]) {
    showToast("这张卡属于另一种证据层级，可以继续调整。");
  }
}

function switchScene(scene: SceneId): void {
  state = goToScene(state, scene);
  render();
}

async function startAudio(): Promise<void> {
  try {
    await audio.initialize();
    audio.setScene(state.scene);
    syncAudioControls();
  } catch {
    showToast("浏览器未能启动音频。字幕和交互仍可正常使用。");
  }
}

function syncAudioControls(): void {
  stateRefs.musicToggle.setAttribute("aria-pressed", String(audio.values.musicEnabled));
  stateRefs.musicToggle.setAttribute(
    "aria-label",
    audio.values.musicEnabled ? "关闭音乐" : "开启音乐",
  );
  stateRefs.narrationToggle.setAttribute("aria-pressed", String(audio.values.narrationEnabled));
  stateRefs.narrationToggle.setAttribute(
    "aria-label",
    audio.values.narrationEnabled ? "关闭旁白" : "开启旁白",
  );
  stateRefs.volumeRange.value = String(audio.values.volume);
}

function openSources(): void {
  stateRefs.sourcesDrawer.hidden = false;
  const close = stateRefs.sourcesDrawer.querySelector<HTMLButtonElement>(".modal-close");
  close?.focus();
}

function closeSources(): void {
  stateRefs.sourcesDrawer.hidden = true;
}

function renderSources(): void {
  stateRefs.sourceList.innerHTML = sources
    .map(
      (source) => `
        <article class="source-entry">
          <span class="source-entry-id">${source.id}</span>
          <div>
            <h3>${escapeHtml(source.title)}</h3>
            <p>${escapeHtml(source.publisher)} · ${escapeHtml(source.date)}。${escapeHtml(source.note)}</p>
            <a href="${source.url}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.url)}</a>
          </div>
        </article>
      `,
    )
    .join("");
}

function restart(): void {
  state = resetGame();
  lastWorldScene = null;
  lastNarratedScene = null;
  closeHotspot();
  closeSources();
  stateRefs.intro.hidden = false;
  render();
  audio.setScene("intro");
  showToast("已回到旅程起点。");
}

function showToast(message: string): void {
  stateRefs.toast.textContent = message;
  stateRefs.toast.classList.add("show");
  if (toastTimer) {
    clearTimeout(toastTimer);
  }
  toastTimer = setTimeout(() => {
    stateRefs.toast.classList.remove("show");
  }, 2600);
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
