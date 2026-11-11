import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import process from "node:process";
import { verifyOfflineRelease } from "./offline-smoke.mjs";

const endpoint = process.argv[2] ?? "http://127.0.0.1:9333";
const targetPath = resolve(process.argv[3] ?? "古舟渡海_交互课件.html");
const targetUrl = targetPath.startsWith("file:") ? targetPath : pathToFileURL(targetPath).href;
const artifactsDirectory = resolve("artifacts");
const pause = (ms = 60) => new Promise((resolvePause) => setTimeout(resolvePause, ms));

await mkdir(artifactsDirectory, { recursive: true });
const staticResult = await verifyOfflineRelease(targetPath);
const tabs = await fetch(`${endpoint}/json`, { signal: AbortSignal.timeout(5_000) }).then((response) => response.json());
const tab = tabs.find((item) => item.type === "page");
if (!tab?.webSocketDebuggerUrl) throw new Error("No debuggable Chrome page found");

const commandTimeout = Number(process.env.SMOKE_CDP_TIMEOUT_MS ?? 10_000);
if (!Number.isFinite(commandTimeout) || commandTimeout <= 0) throw new Error("SMOKE_CDP_TIMEOUT_MS must be positive");
const socket = new WebSocket(tab.webSocketDebuggerUrl);
const pending = new Map();
const networkRequests = [];
const exceptions = [];
const consoleErrors = [];
const scenarios = [];
let messageId = 0;
let activeScenario = "setup";
let transportFailure = null;
let rejectSocketOpen = null;

function rejectPending(error) {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
}

function failTransport(message, cause) {
  if (transportFailure) return;
  transportFailure = new Error(message, cause ? { cause } : undefined);
  rejectSocketOpen?.(transportFailure);
  rejectSocketOpen = null;
  rejectPending(transportFailure);
}

socket.addEventListener("error", (event) => {
  failTransport(`CDP WebSocket error: ${event.message ?? "unknown transport error"}`);
});
socket.addEventListener("close", (event) => {
  failTransport(`CDP WebSocket closed unexpectedly (code=${event.code}, reason=${event.reason || "none"})`);
});
socket.addEventListener("message", (event) => {
  let message;
  try {
    message = JSON.parse(event.data);
  } catch (error) {
    failTransport("Invalid JSON from CDP WebSocket", error);
    return;
  }
  if (message.method === "Network.requestWillBeSent") {
    const url = message.params.request.url;
    networkRequests.push({ scenario: activeScenario, url, scheme: new URL(url).protocol });
  }
  if (message.method === "Runtime.exceptionThrown") {
    const details = message.params.exceptionDetails;
    exceptions.push({ scenario: activeScenario, message: details.exception?.description ?? details.text });
  }
  if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
    consoleErrors.push({
      scenario: activeScenario,
      message: message.params.args.map((argument) => argument.value ?? argument.description ?? "").join(" "),
    });
  }
  if (message.id && pending.has(message.id)) {
    const entry = pending.get(message.id);
    clearTimeout(entry.timer);
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(`${message.error.message}: ${JSON.stringify(message.error.data ?? {})}`));
    else entry.resolve(message.result);
  }
});

await new Promise((resolveOpen, reject) => {
  rejectSocketOpen = reject;
  const timer = setTimeout(() => {
    failTransport(`CDP WebSocket did not open within ${commandTimeout} ms`);
    socket.close();
  }, commandTimeout);
  socket.addEventListener("open", () => {
    clearTimeout(timer);
    rejectSocketOpen = null;
    resolveOpen();
  }, { once: true });
});

function send(method, params = {}) {
  if (transportFailure) return Promise.reject(transportFailure);
  if (socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error(`Cannot send ${method}: CDP socket is not open`));
  messageId += 1;
  const id = messageId;
  return new Promise((resolveSend, reject) => {
    const timer = setTimeout(() => {
      failTransport(`CDP command ${method} did not respond within ${commandTimeout} ms`);
      socket.close();
    }, commandTimeout);
    pending.set(id, { resolve: resolveSend, reject, timer });
    try {
      socket.send(JSON.stringify({ id, method, params }));
    } catch (error) {
      clearTimeout(timer);
      pending.delete(id);
      failTransport(`Failed to send CDP command ${method}`, error);
      reject(transportFailure);
    }
  });
}

async function evaluate(expression) {
  const response = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
  }
  return response.result?.value;
}

async function waitFor(expression, description, timeout = 15_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await evaluate(`Boolean(${expression})`)) return;
    await pause(100);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function click(selector) {
  await evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) throw new Error(${JSON.stringify(`Missing selector: ${selector}`)});
    if (element.disabled) throw new Error(${JSON.stringify(`Disabled selector: ${selector}`)});
    if (element.getClientRects().length === 0) throw new Error(${JSON.stringify(`Hidden selector: ${selector}`)});
    element.click();
  })()`);
  await pause();
}

async function setViewport(width, height) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 800,
  });
}

async function navigate() {
  await send("Page.navigate", { url: targetUrl });
  await waitFor(`document.readyState === "complete" && document.querySelector('[data-action="start"]')`, "offline app entry");
}

async function resetJourney() {
  await click('[data-action="restart"]');
  await click('[data-action="confirm-restart"]');
  await waitFor(`document.querySelector("#app")?.dataset.view === "intro"`, "reset intro");
}

async function enterChapter(chapterId) {
  await click(`[data-list-node="${chapterId}"]`);
  await click(`[data-preview-node="${chapterId}"] [data-action="enter-chapter"]`);
  await waitFor(`document.querySelector("#app")?.dataset.view === "scene"`, `${chapterId} scene`);
  await waitFor(`document.querySelector("#panorama-root canvas") || document.querySelector("#panorama-root .panorama-fallback")`, `${chapterId} panorama or fallback`);
}

async function openHotspot(hotspotId) {
  await click(`[data-action="open-evidence"][data-hotspot-id="${hotspotId}"]`);
  await waitFor(`document.querySelector("#archive-root .evidence-card")`, `${hotspotId} evidence`);
  await click('#archive-root [data-action="close-archive"]');
}

async function investigate(hotspotIds) {
  for (const hotspotId of hotspotIds) await openHotspot(hotspotId);
}

async function returnToMap() {
  await click('.global-controls [data-action="return-map"]');
  await waitFor(`document.querySelector("#app")?.dataset.view === "map"`, "migration map");
}

async function chooseRoute(route, occupationId) {
  await click(`[data-action="choose-route"][data-route="${route}"]`);
  await waitFor(`document.querySelector("#app")?.dataset.currentChapter === "${route}" || document.querySelector("#scene-title")?.textContent`, `${route} route`);
  await click(`[data-action="choose-occupation"][data-route="${route}"][data-occupation-id="${occupationId}"]`);
}

async function classifyArchive() {
  await click('#scene-task [data-action="open-archive"]');
  const categories = {
    "yunying-chain": "source",
    "perak-tin": "source",
    "gu-australia": "source",
    "tin-rubber-economy": "context",
    "gold-rush": "context",
    "qiaopi-letter": "inference",
  };
  for (const [evidenceId, category] of Object.entries(categories)) {
    await click(`[data-action="classify"][data-evidence-id="${evidenceId}"][data-category="${category}"]`);
  }
  await evaluate(`(() => {
    const text = document.querySelector(".archive-classification")?.textContent ?? "";
    if (!text.includes("已正确判断 6/6")) throw new Error("Archive classification incomplete: " + text);
    if (!text.includes("另附 2 份对照档案")) throw new Error("Cross-route reference cards are not explained: " + text);
  })()`);
  await click('#archive-root [data-action="close-archive"]');
}

async function showFinale() {
  await click('[data-action="show-finale"]');
  await waitFor(`document.querySelector("#app")?.dataset.view === "finale" && document.querySelector(".finale-card")`, "finale");
}

async function assertLayout(width) {
  const layout = await evaluate(`({
    viewport: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    evidence: document.querySelector("#evidence-count")?.textContent,
    title: document.querySelector(".finale-card h2")?.textContent ?? document.querySelector("#scene-title")?.textContent
  })`);
  if (layout.viewport !== width || layout.documentWidth > width || layout.bodyWidth > width) {
    throw new Error(`Horizontal overflow at ${width}px: ${JSON.stringify(layout)}`);
  }
  return layout;
}

async function screenshot(name) {
  const capture = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const path = resolve(artifactsDirectory, name);
  await writeFile(path, Buffer.from(capture.data, "base64"));
  return path;
}

async function addInitScript(source) {
  const result = await send("Page.addScriptToEvaluateOnNewDocument", { source });
  return result.identifier;
}

async function removeInitScript(identifier) {
  if (identifier) await send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
}

const ancestralHotspots = ["meizhou-gazetteer", "origin-legend", "yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"];
const dockHotspots = ["songkou-route", "qiaopi-letter", "passage-ticket"];
const malaysiaHotspots = ["kedah-branch", "perak-tin", "seremban-war", "tin-rubber-economy", "clan-network"];
const australiaHotspots = ["gu-australia", "gold-rush", "customs-file", "little-bourke", "transnational-life"];

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");

  activeScenario = "desktop-both-routes-refresh";
  await setViewport(1440, 900);
  await navigate();
  await resetJourney();
  await click('[data-action="start"]');
  await enterChapter("ancestral");
  await investigate(ancestralHotspots);
  for (const hotspotId of ["yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"]) {
    await click(`[data-action="sequence"][data-hotspot-id="${hotspotId}"]`);
  }
  await returnToMap();
  await enterChapter("dock");
  await investigate(dockHotspots.slice(0, 2));
  await send("Page.reload", { ignoreCache: true });
  await waitFor(`document.readyState === "complete" && !document.querySelector('[data-action="continue"]')?.hidden`, "saved journey after refresh");
  await click('[data-action="continue"]');
  await waitFor(`document.querySelector("#app")?.dataset.view === "scene" && document.querySelector("#scene-title")?.textContent === "松口码头的水路"`, "restored Songkou scene");
  await evaluate(`(() => {
    const investigated = document.querySelectorAll('#scene-task [data-action="open-evidence"][aria-pressed="true"]').length;
    if (investigated !== 2) throw new Error("Songkou refresh lost progress: " + investigated);
  })()`);
  await openHotspot("passage-ticket");
  await chooseRoute("malaysia", "mine");
  await investigate(malaysiaHotspots);
  await returnToMap();
  await enterChapter("australia");
  await click('[data-action="choose-occupation"][data-route="australia"][data-occupation-id="workshop"]');
  await investigate(australiaHotspots);
  await returnToMap();
  await evaluate(`(() => {
    for (const id of ["malaysia", "australia"]) {
      if (document.querySelector('[data-list-node="' + id + '"]')?.dataset.status !== "complete") throw new Error("Route not complete: " + id);
    }
  })()`);
  await enterChapter("archive");
  await classifyArchive();
  await showFinale();
  const desktopLayout = await assertLayout(1440);
  await evaluate(`(() => {
    const text = document.querySelector(".finale-card")?.textContent ?? "";
    if (!text.includes("你的复合人物路线：澳大利亚")) throw new Error("Finale does not show the current route");
    if (!text.includes("未并入本次个人年表的对照路线：马来亚")) throw new Error("Finale does not separate the comparison route");
  })()`);
  scenarios.push({ name: activeScenario, layout: desktopLayout, screenshot: await screenshot("release-desktop-finale-1440x900.png") });

  activeScenario = "mobile-australia-finale";
  await setViewport(390, 844);
  await navigate();
  await resetJourney();
  await click('[data-action="start"]');
  await enterChapter("dock");
  await investigate(dockHotspots);
  await chooseRoute("australia", "garden");
  await investigate(australiaHotspots);
  await returnToMap();
  await enterChapter("archive");
  await classifyArchive();
  await showFinale();
  const mobileLayout = await assertLayout(390);
  await pause(3_700);
  scenarios.push({ name: activeScenario, layout: mobileLayout, screenshot: await screenshot("release-mobile-finale-390x844.png") });

  activeScenario = "webgl-fallback";
  await setViewport(1440, 900);
  const webglScript = await addInitScript(`(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      if (["webgl", "webgl2", "experimental-webgl"].includes(String(type))) return null;
      return original.call(this, type, ...args);
    };
  })();`);
  await navigate();
  await resetJourney();
  await click('[data-action="start"]');
  await enterChapter("dock");
  await waitFor(`document.querySelector("#panorama-root .panorama-fallback")`, "WebGL static fallback");
  await openHotspot("songkou-route");
  const webglLayout = await assertLayout(1440);
  scenarios.push({ name: activeScenario, layout: webglLayout, screenshot: await screenshot("release-webgl-fallback.png") });
  await removeInitScript(webglScript);

  activeScenario = "audio-fallback";
  const audioScript = await addInitScript(`HTMLMediaElement.prototype.play = function() { return Promise.reject(new DOMException("Forced offline audio failure", "NotAllowedError")); };`);
  await navigate();
  await resetJourney();
  await click('[data-action="start"]');
  await waitFor(`document.querySelector("#toast")?.textContent.includes("音频未能播放")`, "audio fallback notice");
  await enterChapter("dock");
  await evaluate(`(() => {
    const subtitle = document.querySelector("#subtitle");
    if (!subtitle || subtitle.hidden || !subtitle.textContent.includes("本章调查进度")) throw new Error("Task-progress subtitle missing after audio failure");
    if (!document.querySelector("#scene-narration")?.textContent?.includes("梅江水面")) throw new Error("Narration text missing after audio failure");
  })()`);
  await openHotspot("songkou-route");
  scenarios.push({ name: activeScenario, layout: await assertLayout(1440), screenshot: await screenshot("release-audio-fallback.png") });
  await removeInitScript(audioScript);

  activeScenario = "storage-fallback";
  const storageScript = await addInitScript(`Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("Forced offline storage failure", "SecurityError"); } });`);
  await navigate();
  await resetJourney();
  await evaluate(`(() => {
    const status = document.querySelector("#storage-status");
    if (!status?.textContent.includes("存储不可用，进度仅保留在本次会话")) throw new Error("Storage fallback status missing");
    if (status.getClientRects().length === 0) throw new Error("Storage fallback status is not visible");
  })()`);
  const storageScreenshot = await screenshot("release-storage-fallback.png");
  await click('[data-action="start"]');
  await enterChapter("dock");
  await openHotspot("songkou-route");
  scenarios.push({ name: activeScenario, layout: await assertLayout(1440), screenshot: storageScreenshot });
  await removeInitScript(storageScript);

  const disallowedRequests = networkRequests.filter((request) => {
    if (request.scheme === "data:" || request.scheme === "blob:") return false;
    return request.scheme !== "file:" || request.url !== targetUrl;
  });
  if (disallowedRequests.length > 0) throw new Error(`Unexpected runtime requests: ${JSON.stringify(disallowedRequests)}`);
  if (exceptions.length > 0) throw new Error(`Unhandled browser exceptions: ${JSON.stringify(exceptions)}`);
  if (consoleErrors.length > 0) throw new Error(`Browser console errors: ${JSON.stringify(consoleErrors)}`);
  if (transportFailure) throw transportFailure;

  console.log(JSON.stringify({
    targetUrl,
    staticResult,
    scenarios,
    requests: {
      total: networkRequests.length,
      byScheme: Object.fromEntries([...new Set(networkRequests.map((request) => request.scheme))].map((scheme) => [scheme, networkRequests.filter((request) => request.scheme === scheme).length])),
      disallowed: disallowedRequests,
    },
    unhandledExceptions: exceptions,
    consoleErrors,
  }, null, 2));
} catch (error) {
  console.error(JSON.stringify({ scenario: activeScenario, error: error.stack, exceptions, consoleErrors }, null, 2));
  process.exitCode = 1;
  if (transportFailure) process.exit(1);
} finally {
  socket.close();
}
