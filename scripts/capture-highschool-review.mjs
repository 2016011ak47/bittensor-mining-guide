import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import process from "node:process";

const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe";
const immersivePath = resolve(process.argv[2] ?? "古舟渡海_交互课件.html");
const classicPath = resolve(process.argv[3] ?? join(tmpdir(), "hakka-guzhou-classic.html"));
const outputDirectory = resolve("artifacts");
const profile = await mkdtemp(join(tmpdir(), "guzhou-review-capture-"));
const pause = (ms = 100) => new Promise((resolvePause) => setTimeout(resolvePause, ms));

const chrome = spawn(chromePath, [
  "--headless=new",
  "--no-sandbox",
  "--no-first-run",
  "--remote-debugging-address=127.0.0.1",
  "--remote-debugging-port=0",
  `--user-data-dir=${profile}`,
  "about:blank",
], { stdio: "ignore", windowsHide: true });

async function waitForChrome() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const [port] = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).trim().split(/\r?\n/);
      if (/^\d+$/.test(port)) return `http://127.0.0.1:${port}`;
    } catch {
      // Chrome has not written its debugging port yet.
    }
    await pause(200);
  }
  throw new Error("Chrome did not expose a debugging port");
}

const endpoint = await waitForChrome();
const tabs = await fetch(`${endpoint}/json`).then((response) => response.json());
const tab = tabs.find((item) => item.type === "page");
if (!tab?.webSocketDebuggerUrl) throw new Error("No debuggable page found");

const socket = new WebSocket(tab.webSocketDebuggerUrl);
const pending = new Map();
let messageId = 0;
socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const entry = pending.get(message.id);
  pending.delete(message.id);
  clearTimeout(entry.timer);
  if (message.error) entry.reject(new Error(message.error.message));
  else entry.resolve(message.result);
});
await new Promise((resolveOpen, reject) => {
  socket.addEventListener("open", resolveOpen, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

function send(method, params = {}) {
  messageId += 1;
  const id = messageId;
  return new Promise((resolveSend, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP command timed out: ${method}`));
    }, 15_000);
    pending.set(id, { resolve: resolveSend, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result?.value;
}

async function waitFor(expression, description, timeout = 20_000) {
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
    if (!element) throw new Error("Missing selector: " + ${JSON.stringify(selector)});
    element.click();
  })()`);
  await pause(200);
}

async function navigate(url) {
  await send("Page.navigate", { url });
  await waitFor('document.readyState === "complete"', `page load: ${url}`);
  await pause(800);
}

async function screenshot(name) {
  const capture = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  const path = join(outputDirectory, name);
  await writeFile(path, Buffer.from(capture.data, "base64"));
  return path;
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  const immersiveUrl = pathToFileURL(immersivePath).href;
  await navigate(immersiveUrl);
  await click('[data-action="start"]');
  await click('[data-list-node="ancestral"]');
  await click('[data-preview-node="ancestral"] [data-action="enter-chapter"]');
  await waitFor('document.querySelector("#app")?.dataset.view === "scene"', "immersive scene");
  await pause(1_000);
  const immersiveScene = await screenshot("review-highschool-immersive-scene.png");
  await click('[data-action="open-evidence"][data-hotspot-id="meizhou-gazetteer"]');
  await waitFor('document.querySelector("#archive-root .evidence-card")', "immersive evidence card");
  const immersiveEvidence = await screenshot("review-highschool-immersive-evidence.png");
  await click('#archive-root [data-action="close-archive"]');
  await click('[data-action="open-evidence"][data-hotspot-id="yanshou-meizhou"]');
  await waitFor('document.querySelector("#archive-root .evidence-card")', "immersive date-anchor evidence card");
  const immersiveDateAnchor = await screenshot("review-highschool-immersive-date-anchor.png");

  const classicUrl = `${pathToFileURL(classicPath).href}?scene=ancestral`;
  await navigate(classicUrl);
  await waitFor('document.querySelector("#three-stage canvas")', "classic stage");
  await pause(1_500);
  const classicScene = await screenshot("review-highschool-classic-scene.png");
  await click('[data-action="open-hotspot"]');
  await waitFor('!document.querySelector("#hotspot-modal")?.hidden', "classic evidence modal");
  const classicEvidence = await screenshot("review-highschool-classic-evidence.png");
  const classicTaskSubtitle = await evaluate('document.querySelector("#classic-task-subtitle")?.textContent ?? ""');
  if (!classicTaskSubtitle.includes("当前任务") || !classicTaskSubtitle.includes("0/5")) {
    throw new Error(`Classic task subtitle is not actionable: ${classicTaskSubtitle}`);
  }
  await click('[data-classic-mark]');
  await waitFor('!document.querySelector(".classic-decision")?.hidden', "classic evidence decision");
  const classicMarked = await screenshot("review-highschool-classic-marked.png");
  await click('[data-classic-answer="no"]');
  await waitFor('!document.querySelector(".classic-result")?.hidden', "classic evidence result");
  const classicResult = await screenshot("review-highschool-classic-result.png");
  await pause(2_700);
  const classicAfterCollect = await screenshot("review-highschool-classic-after-collect.png");
  await evaluate(`(() => {
    const modal = document.querySelector("#hotspot-modal");
    const progress = document.querySelector("#progress-status")?.textContent ?? "";
    const subtitle = document.querySelector("#classic-task-subtitle")?.textContent ?? "";
    if (!modal?.hidden) throw new Error("Classic evidence did not close after collection");
    if (!progress.includes("1/5")) throw new Error("Classic investigation progress did not advance: " + progress);
    if (!subtitle.includes("1/5")) throw new Error("Classic bottom task subtitle did not update: " + subtitle);
  })()`);

  console.log(JSON.stringify({
    immersiveScene,
    immersiveEvidence,
    immersiveDateAnchor,
    classicScene,
    classicEvidence,
    classicMarked,
    classicResult,
    classicAfterCollect,
    classicTaskSubtitle,
  }, null, 2));
} finally {
  socket.close();
  chrome.kill();
  await pause(500);
  await rm(profile, { recursive: true, force: true }).catch(() => undefined);
}
