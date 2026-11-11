import {
  archiveEvidenceIds,
  evidence,
  expectedCategories,
  getEvidence,
  getSource,
  occupations,
  routes,
  sources,
} from "../content";
import type {
  EvidenceDefinition,
  EvidenceKind,
  RouteId,
  SourceDefinition,
  StoryAction,
  StoryState,
} from "../content";
import { getJourneyEvidenceIds } from "../story/StoryEngine";

export type ArchiveState = Pick<
  StoryState,
  "evidence" | "categories" | "route" | "completedRoutes" | "choices"
>;

export type CategorizeAction = Extract<StoryAction, { type: "CATEGORIZE" }>;

export interface ArchivePanelCallbacks<TContext = unknown> {
  onAction: (action: CategorizeAction) => void;
  onClose: (context: TContext) => void;
}

export const evidenceKindLabels: Readonly<Record<EvidenceKind, string>> = Object.freeze({
  source: "文献记载·宗族记忆",
  context: "时代背景",
  inference: "合理推断",
});

const evidenceKinds: readonly EvidenceKind[] = ["source", "context", "inference"];
const evidenceRoute: Readonly<Record<string, RouteId>> = Object.freeze({
  "perak-tin": "malaysia",
  "tin-rubber-economy": "malaysia",
  "gu-australia": "australia",
  "gold-rush": "australia",
});
const routeNames: Readonly<Record<RouteId, string>> = Object.freeze({
  malaysia: "马来亚",
  australia: "澳大利亚",
});

export class ArchivePanel<TContext = unknown> {
  readonly element: HTMLElement;
  private readonly content: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly callbacks: ArchivePanelCallbacks<TContext>;
  private mode: "evidence" | "archive" = "evidence";
  private evidenceId: string | null = null;
  private state: ArchiveState | null = null;
  private context: TContext | undefined;
  private returnFocus: HTMLElement | null = null;

  constructor(container: HTMLElement, callbacks: ArchivePanelCallbacks<TContext>) {
    this.callbacks = callbacks;
    this.element = container.ownerDocument.createElement("section");
    this.element.className = "archive-panel";
    this.element.hidden = true;
    this.element.tabIndex = -1;
    this.element.setAttribute("role", "dialog");
    this.element.setAttribute("aria-modal", "true");
    this.element.setAttribute("aria-labelledby", "archive-panel-title");
    this.element.innerHTML = `
      <div class="archive-panel-dialog">
        <header class="archive-panel-header">
          <div>
            <p>古舟渡海 · 证据档案</p>
            <h2 id="archive-panel-title">档案与证据</h2>
          </div>
          <button type="button" data-action="close-archive" aria-label="关闭档案并返回原场景">关闭</button>
        </header>
        <div class="archive-panel-content" data-archive-content></div>
      </div>
    `;
    container.append(this.element);

    const content = this.element.querySelector<HTMLElement>("[data-archive-content]");
    const closeButton = this.element.querySelector<HTMLButtonElement>("[data-action=\"close-archive\"]");
    if (!content || !closeButton) throw new Error("Archive panel could not be initialized");
    this.content = content;
    this.closeButton = closeButton;
    this.element.addEventListener("click", this.handleClick);
    this.element.addEventListener("keydown", this.handleKeydown);
  }

  openEvidence(evidenceId: string | null | undefined, context: TContext): void {
    this.mode = "evidence";
    this.element.dataset.mode = this.mode;
    this.evidenceId = evidenceId ?? null;
    this.state = null;
    this.open(context);
  }

  openArchive(state: ArchiveState, context: TContext): void {
    this.mode = "archive";
    this.element.dataset.mode = this.mode;
    this.state = state;
    this.evidenceId = null;
    this.open(context);
  }

  update(state: ArchiveState): void {
    this.state = state;
    if (this.mode === "archive" && !this.element.hidden) this.render();
  }

  close(): void {
    if (this.element.hidden) return;
    this.element.hidden = true;
    const context = this.context as TContext;
    const returnFocus = this.returnFocus;
    this.returnFocus = null;
    returnFocus?.focus();
    this.callbacks.onClose(context);
  }

  private open(context: TContext): void {
    const wasClosed = this.element.hidden;
    if (wasClosed) {
      const activeElement = this.element.ownerDocument.activeElement;
      this.returnFocus = activeElement && "focus" in activeElement && typeof activeElement.focus === "function"
        ? activeElement as HTMLElement
        : null;
    }
    this.context = context;
    this.render();
    this.element.hidden = false;
    if (wasClosed) this.closeButton.focus();
  }

  private render(): void {
    if (this.mode === "evidence") {
      this.content.innerHTML = renderEvidence(this.evidenceId, this.context);
      return;
    }
    this.content.innerHTML = renderArchive(this.state ?? {
      evidence: [],
      categories: {},
      route: null,
      completedRoutes: [],
      choices: {},
    });
  }

  private readonly handleClick = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    const control = target?.closest<HTMLElement>("[data-action]");
    if (!control) return;

    if (control.dataset.action === "close-archive") {
      this.close();
      return;
    }
    if (control.dataset.action !== "classify") return;

    const evidenceId = control.dataset.evidenceId ?? "";
    const category = control.dataset.category as EvidenceKind;
    if (!archiveEvidenceIds.includes(evidenceId) || !evidenceKinds.includes(category)) return;
    this.callbacks.onAction({ type: "CATEGORIZE", evidenceId, category });
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    this.close();
  };
}

interface EvidenceContextHints {
  hotspotProgress?: { current: number; total: number };
  nextStep?: string;
}

function renderEvidence(evidenceId: string | null, context: unknown): string {
  const item = evidenceId ? getEvidence(evidenceId) : undefined;
  if (!item) {
    return `
      <section class="archive-empty" aria-live="polite">
        <h3>暂无可显示的档案</h3>
        <p>这条材料尚未形成可阅读的证据记录。可以关闭档案并返回原场景继续调查。</p>
      </section>
    `;
  }

  const hints = (context ?? {}) as EvidenceContextHints;
  const progress = hints.hotspotProgress?.total
    ? `<p class="evidence-progress">调查进度 ${hints.hotspotProgress.current}/${hints.hotspotProgress.total}</p>`
    : "";
  const nextStep = hints.nextStep
    ? `<p class="evidence-next-step"><strong>下一步</strong>${escapeHtml(hints.nextStep)}</p>`
    : "";
  const cannotProve = item.verificationNote
    ?? item.classificationRationale
    ?? defaultBoundary(item.kind);
  const sourceIds = item.sourceIds.length > 0 ? item.sourceIds.join("、") : "无直接来源";

  return `
    <article class="evidence-card" data-evidence-id="${escapeHtml(item.id)}">
      <div class="evidence-card-topline">
        <p class="evidence-kind ${item.kind}">${evidenceKindLabels[item.kind]}</p>
        <p>新线索 · 已收入档案</p>
      </div>
      <h3>${escapeHtml(item.title)}</h3>
      <p class="evidence-discovery-label">你发现了什么</p>
      <p class="evidence-summary">${escapeHtml(item.summary)}</p>
      <div class="evidence-boundary-grid">
        <section class="evidence-proves">
          <h4>它能说明</h4>
          <p>${escapeHtml(canUseDescription(item.kind))}</p>
        </section>
        <section class="evidence-caution">
          <h4>别急着下结论</h4>
          <p>${escapeHtml(cannotProve)}</p>
        </section>
      </div>
      <div class="evidence-continue">
        ${progress}
        ${nextStep}
        <button class="primary-button" type="button" data-action="close-archive">返回场景继续调查</button>
      </div>
      <details class="evidence-research">
        <summary>查看考证依据与来源 · ${escapeHtml(sourceIds)}</summary>
        <div class="evidence-research-body">
          <p>${escapeHtml(item.detail)}</p>
          ${item.classificationRationale ? `<p><strong>为什么这样分类：</strong>${escapeHtml(item.classificationRationale)}</p>` : ""}
          ${renderPersonNames(item)}
          <section aria-label="本档案来源">
            <h4>来源记录</h4>
            ${renderSources(item.sourceIds)}
          </section>
        </div>
      </details>
    </article>
  `;
}

function canUseDescription(kind: EvidenceKind): string {
  switch (kind) {
    case "source":
      return "这条叙述确实被族谱或文献记录下来，可以作为相关人物、地点或宗族记忆的文本依据。";
    case "context":
      return "它能还原当时的社会环境，帮助我们判断哪些经历在时代上是可能的。";
    case "inference":
      return "它能提供调查方向，但还不是已经复原的个体事实。";
  }
}

function defaultBoundary(kind: EvidenceKind): string {
  switch (kind) {
    case "source":
      return "被记录下来不等于每个细节都已独立核实。";
    case "context":
      return "它不能自动证明某位古姓人物亲历了同样的事情。";
    case "inference":
      return "目前还缺少直接原件或个体档案，不能当作既定事实。";
  }
}

function renderPersonNames(item: EvidenceDefinition): string {
  if (item.personNames.length === 0) return "";
  return `
    <section class="evidence-people">
      <h4>材料中的人物姓名</h4>
      <p>${item.personNames.map(escapeHtml).join("、")}</p>
      <p>姓名锚点不等于完整履历；未记载的职业与经历不作补写。</p>
    </section>
  `;
}

function renderArchive(state: ArchiveState): string {
  return `
    <div class="archive-room">
      <p>把故事放回档案：直接记录、时代环境与合理推断各自回答不同的问题。</p>
      ${renderClassification(state)}
      ${renderPeopleBoundary()}
      ${renderRouteReview(state)}
      ${renderTimeline(state)}
      <section class="archive-sources" aria-labelledby="archive-sources-title">
        <h3 id="archive-sources-title">全部来源 S1—S7</h3>
        <p>外部来源仅以文本保留，阅读来源不是完成流程的条件。</p>
        ${renderSources(sources.map((source) => source.id))}
      </section>
    </div>
  `;
}

function renderClassification(state: ArchiveState): string {
  const correctCount = archiveEvidenceIds.filter(
    (id) => state.categories[id] === expectedCategories[id],
  ).length;

  return `
    <section class="archive-classification" aria-labelledby="archive-classification-title">
      <h3 id="archive-classification-title">六卡证据分类</h3>
      <p>本路线已收集 ${getJourneyEvidenceIds(state).length} 份档案。为便于比较两条海外分支，另附 2 份对照档案；对照卡不是本次复合人物已经走过的经历。</p>
      <p aria-live="polite">已正确判断 ${correctCount}/${archiveEvidenceIds.length}</p>
      <div class="category-definitions">
        <p><strong>文献记载·宗族记忆：</strong>材料明确写下人物、地点或宗族叙述，不等于每一项细节都已独立核实。</p>
        <p><strong>时代背景：</strong>说明制度、行业或社会环境，但不能证明某位古姓人物亲身经历。</p>
        <p><strong>合理推断：</strong>由材料提供方向，仍缺少直接原件或个体档案。</p>
      </div>
      <div class="archive-card-list">
        ${archiveEvidenceIds.map((id) => {
          const referenceRoute = evidenceRoute[id];
          const isReference = Boolean(
            referenceRoute
            && referenceRoute !== state.route
            && !state.completedRoutes.includes(referenceRoute),
          );
          return renderClassificationCard(id, state, isReference);
        }).join("")}
      </div>
    </section>
  `;
}

function renderClassificationCard(id: string, state: ArchiveState, isReference: boolean): string {
  const item = getEvidence(id);
  if (!item) return "";
  const choice = state.categories[id];
  const correct = choice === expectedCategories[id];
  const result = choice
    ? `<p class="category-result">当前判断：${evidenceKindLabels[choice]}。${correct ? "分类正确。" : "这张卡的判断不准确；错误不会扣分，可以调整。"}${item.classificationRationale ? ` 判断依据：${escapeHtml(item.classificationRationale)}` : ""}</p>`
    : "";

  return `
    <article class="archive-card ${isReference ? "reference-card" : ""} ${choice ? (correct ? "correct" : "wrong") : ""}" data-archive-card="${escapeHtml(id)}">
      ${isReference ? `<p class="evidence-kind reference">对照档案 · 本次路线未经过</p>` : ""}
      <h4>${escapeHtml(item.title)}</h4>
      <p>${escapeHtml(item.summary)}</p>
      ${item.verificationNote ? `<p class="verification-note">核实状态：${escapeHtml(item.verificationNote)}</p>` : ""}
      <p class="classification-sources">来源：${item.sourceIds.map(escapeHtml).join("、")}</p>
      <div class="category-grid" aria-label="选择 ${escapeHtml(item.title)} 的证据层级">
        ${evidenceKinds.map((category) => `
          <button
            type="button"
            data-action="classify"
            data-evidence-id="${escapeHtml(id)}"
            data-category="${category}"
            aria-pressed="${choice === category}"
          >${evidenceKindLabels[category]}</button>
        `).join("")}
      </div>
      ${result}
    </article>
  `;
}

function renderPeopleBoundary(): string {
  const people = [...new Set(evidence.flatMap((item) => item.personNames))];
  return `
    <section class="archive-people" aria-labelledby="archive-people-title">
      <h3 id="archive-people-title">真实人物与宗族名录</h3>
      <p>以下姓名来自证据卡所引材料；只保留材料明确记载的姓名与事件。</p>
      <ul>
        ${people.map((name) => {
          const records = evidence.filter((item) => item.personNames.includes(name));
          return `<li><strong>${escapeHtml(name)}</strong><span>${records.map((item) => escapeHtml(item.title)).join("；")}</span></li>`;
        }).join("")}
      </ul>
      <div class="composite-boundary">
        <h4>古远舟（复合人物）</h4>
        <p>古远舟是课堂叙事中的复合人物。路线选择、职业与对白不代表上述真实人物的经历。</p>
        <p>场景示意/艺术复原用于帮助理解空间与时代，不属于史料，不参与三级证据分类。</p>
      </div>
    </section>
  `;
}

function renderRouteReview(state: ArchiveState): string {
  const selectedRoutes = [...new Set([
    ...state.completedRoutes,
    ...(state.route ? [state.route] : []),
  ])];
  if (selectedRoutes.length === 0) {
    return `
      <section class="route-review">
        <h3>路线回顾</h3>
        <p>尚未完成海外路线。返回场景后仍可体验马来亚与澳大利亚两条分支。</p>
      </section>
    `;
  }

  return `
    <section class="route-review" aria-labelledby="route-review-title">
      <h3 id="route-review-title">路线回顾</h3>
      ${selectedRoutes.map((id) => {
        const route = routes.find((item) => item.id === id);
        if (!route) return "";
        return `
          <article data-route-id="${id}">
            <h4>松口 → ${routeNames[id]}</h4>
            <p>${evidenceKindLabels[route.evidenceStatus]}：族谱提供海外地名，具体路线为基于时代通道的叙事连接。</p>
            <p>来源：${route.sourceIds.map(escapeHtml).join("、")}</p>
          </article>
        `;
      }).join("")}
    </section>
  `;
}

function renderTimeline(state: ArchiveState): string {
  const selectedRoutes = [...new Set([
    ...state.completedRoutes,
    ...(state.route ? [state.route] : []),
  ])];
  const routeSummary = selectedRoutes.length > 0
    ? selectedRoutes.map((id) => routeNames[id]).join("、")
    : "尚未选择海外路线";
  const occupationSummary = selectedRoutes.map((route) => {
    const selected = state.choices[`occupation-${route}`];
    return occupations[route].find((item) => item.id === selected)?.title;
  }).filter((title): title is string => Boolean(title)).join("、") || "职业选择尚未完成";

  return `
    <section class="migration-timeline" aria-labelledby="migration-timeline-title">
      <h3 id="migration-timeline-title">个人迁徙年表</h3>
      <ol>
        <li><time>806—820</time><div><strong>古云应官任洪州</strong><span>族谱中的中唐活动节点；其后裔在唐末继续南迁。</span></div></li>
        <li><time>930—宋初</time><div><strong>古延绶入梅</strong><span>据族谱载，古延绶生于930年，后来被尊为梅州古氏开基祖。</span></div></li>
        <li><time>988</time><div><strong>古成之登进士</strong><span>宋初科举记录成为梅州古氏的文化记忆。</span></div></li>
        <li><time>近现代</time><div><strong>${escapeHtml(routeSummary)}</strong><span>复合人物路线：${escapeHtml(occupationSummary)}。这些是课堂分支，不是真实人物履历。</span></div></li>
        <li><time>现在</time><div><strong>把空白留在空白处</strong><span>本次体验是复合叙事；真实姓名仍需族谱、档案与口述史互证。</span></div></li>
      </ol>
    </section>
  `;
}

function renderSources(sourceIds: readonly string[]): string {
  const records = sourceIds.map(getSource).filter((source): source is SourceDefinition => Boolean(source));
  if (records.length === 0) return "<p>本材料没有可显示的来源记录。</p>";
  return records.map((source) => `
    <article class="source-entry" data-source-id="${escapeHtml(source.id)}">
      <h4>${escapeHtml(source.id)} · ${escapeHtml(source.title)}</h4>
      <p>${escapeHtml(source.short)} · ${escapeHtml(source.publisher)} · ${escapeHtml(source.date)}</p>
      <p>${escapeHtml(source.note)}</p>
      <p>外部地址（文本）：<span class="source-url">${escapeHtml(source.url)}</span></p>
    </article>
  `).join("");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
