import { writeFile } from "node:fs/promises";
import process from "node:process";

const endpoint = process.argv[2] ?? "http://127.0.0.1:9333";
const targetUrl = process.argv[3];
const screenshotPath = process.argv[4];
const viewportWidth = Number(process.argv[5] ?? 0);
const viewportHeight = Number(process.argv[6] ?? 0);
const branch = process.argv[7] === "australia" ? "australia" : "malaysia";
const occupationId = branch === "australia" ? "workshop" : "mine";

const tabs = await fetch(`${endpoint}/json`).then((response) => response.json());
const tab = tabs.find((item) => item.type === "page");
if (!tab?.webSocketDebuggerUrl) {
  throw new Error("No debuggable Chrome page found");
}

const socket = new WebSocket(tab.webSocketDebuggerUrl);
const pending = new Map();
const errors = [];
const networkErrors = [];
let messageId = 0;

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.method === "Runtime.exceptionThrown") {
    errors.push(message.params.exceptionDetails.text);
  }
  if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
    errors.push(message.params.entry.text);
  }
  if (
    message.method === "Network.responseReceived" &&
    message.params.response.status >= 400
  ) {
    networkErrors.push({
      status: message.params.response.status,
      url: message.params.response.url,
    });
  }
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) {
      reject(new Error(message.error.message));
    } else {
      resolve(message.result);
    }
  }
});

await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

function send(method, params = {}) {
  messageId += 1;
  socket.send(JSON.stringify({ id: messageId, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(messageId, { resolve, reject });
  });
}

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await send("Network.enable");
if (viewportWidth > 0 && viewportHeight > 0) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: viewportWidth,
    height: viewportHeight,
    deviceScaleFactor: 1,
    mobile: viewportWidth < 800,
  });
}
await send("Page.navigate", { url: targetUrl });
await new Promise((resolve) => setTimeout(resolve, 3500));

const accessGate = await send("Runtime.evaluate", {
  expression: `(() => {
    const candidates = [...document.querySelectorAll("button, a")];
    const target = candidates.find((element) => /确定访问|继续访问|确认访问/.test(element.textContent || ""));
    if (!target) return null;
    const rect = target.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`,
  returnByValue: true,
});
const gatePoint = accessGate.result?.value;
if (gatePoint?.x && gatePoint?.y) {
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: gatePoint.x,
    y: gatePoint.y,
    button: "left",
    clickCount: 1,
  });
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: gatePoint.x,
    y: gatePoint.y,
    button: "left",
    clickCount: 1,
  });
  await new Promise((resolve) => setTimeout(resolve, 2200));
}

const result = await send("Runtime.evaluate", {
  expression: `(async () => {
    const pause = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms));
    const debug = [];
    const click = async (selector) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error("Missing selector " + selector + " | debug=" + JSON.stringify(debug));
      element.click();
      await pause();
    };
    const collectVisibleHotspots = async () => {
      const ids = [...document.querySelectorAll('[data-action="open-hotspot"]')]
        .map((element) => element.dataset.id);
      for (const id of ids) {
        await click('[data-action="open-hotspot"][data-id="' + id + '"]');
        await click("#save-hotspot");
        debug.push({
          id,
          evidence: document.querySelector("#evidence-count")?.textContent,
          saved: document.querySelector("#hotspot-modal")?.hasAttribute("hidden"),
        });
      }
    };

    await click("#start-game");
    debug.push({
      started: document.querySelector("#intro-screen")?.hasAttribute("hidden"),
      panel: document.querySelector("#panel-title")?.textContent,
      visibleRows: document.querySelectorAll('[data-action="open-hotspot"]').length,
    });
    await collectVisibleHotspots();
    debug.push({
      sequenceButtons: document.querySelectorAll('[data-action="sequence"]').length,
      evidence: document.querySelector("#evidence-count")?.textContent,
    });
    for (const id of ["origin-legend", "yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"]) {
      await click('[data-action="sequence"][data-id="' + id + '"]');
    }
    await click('[data-action="go-dock"]');
    await collectVisibleHotspots();
    await click('[data-action="choose-route"][data-route="${branch}"]');
    await click('[data-action="choose-occupation"][data-id="${occupationId}"]');
    await collectVisibleHotspots();
    await click('[data-action="go-archive"]');
    const categories = {
      "yunying-chain": "source",
      "perak-tin": "source",
      "gu-australia": "source",
      "tin-rubber-economy": "context",
      "gold-rush": "context",
      "qiaopi-letter": "inference",
    };
    for (const [id, category] of Object.entries(categories)) {
      await click('[data-action="classify"][data-id="' + id + '"][data-category="' + category + '"]');
    }
    await click('[data-action="go-finale"]');
    const finalTitle = document.querySelector("#panel-title")?.textContent;
    if (finalTitle !== "迁徙不是一张单程票") {
      throw new Error("Expected finale, received " + finalTitle);
    }
    return {
      title: document.querySelector("#panel-title")?.textContent,
      evidence: document.querySelector("#evidence-count")?.textContent,
      finale: document.querySelector(".finale-card")?.textContent?.replace(/\\s+/g, " ").trim(),
      bodyWidth: document.body.scrollWidth,
      viewportWidth: window.innerWidth,
    };
  })()`,
  awaitPromise: true,
  returnByValue: true,
});

if (result.exceptionDetails) {
  errors.push(result.exceptionDetails.text);
}

if (screenshotPath) {
  const capture = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  await writeFile(screenshotPath, Buffer.from(capture.data, "base64"));
}

await send("Browser.close").catch(() => undefined);
socket.close();

const smoke = result.result?.value;
const actionableErrors = errors.filter(
  (message) => !message.includes("the server responded with a status of 404"),
);
const unexpectedNetworkErrors = networkErrors.filter(
  (entry) =>
    !entry.url.endsWith("/hakka-guzhou/index.html") &&
    !entry.url.endsWith("/favicon.ico"),
);
if (actionableErrors.length > 0 || unexpectedNetworkErrors.length > 0) {
  console.error(
    JSON.stringify(
      {
        errors: actionableErrors,
        networkErrors,
        smoke,
      },
      null,
      2,
    ),
  );
  process.exitCode = 1;
} else if (smoke?.title !== "迁徙不是一张单程票") {
  console.error(JSON.stringify({ error: "Finale did not load", smoke }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ smoke, expectedGate404: networkErrors }, null, 2));
}
