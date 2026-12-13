const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const t = tabs.find((x) => x.type === "page");
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const send = (m, p = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return "JSERR: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};
const fs = await import("node:fs");
const shot = async (name) => {
  const s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(`D:/DeepSeekherners/bittensor-guide/docs/shot-${name}.png`, Buffer.from(s.data, "base64"));
};
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await send("Runtime.enable");
await send("Page.enable");
await send("Page.navigate", { url: "file:///D:/DeepSeekherners/bittensor-guide/dist/index.html" });
await sleep(2500);
await ev("localStorage.clear()");
await send("Page.reload", { ignoreCache: true });
await sleep(5000);
await ev(`document.querySelector('[data-action="start"]')?.click()`);
await sleep(1500);

const view = async () => ev(`document.querySelector('#app')?.dataset.view`);
const click = async (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; })()`);
const enterNode = async (nodeId) => {
  await click(`[data-node="${nodeId}"]`);
  await sleep(600);
  await click('[data-action="enter-chapter"]');
  await sleep(1800);
};
const openAllHotspots = async () => {
  const n = await ev(`document.querySelectorAll('[data-action="open-evidence"]').length`);
  for (let i = 0; i < n; i++) {
    await ev(`(() => { const els = [...document.querySelectorAll('[data-action="open-evidence"]')]; els[${i}]?.click(); return true; })()`);
    await sleep(700);
    await ev(`document.querySelector('[data-action="close-archive"]')?.click()`);
    await sleep(500);
  }
  return n;
};
const backToMap = async () => { await click('[data-action="return-map"]'); await sleep(1200); };

// 1. core
await enterNode("core");
console.log("view:", await view(), "| title:", await ev(`document.querySelector('#scene-title')?.textContent`));
let n = await openAllHotspots();
console.log("core hotspots:", n, "| progress:", await ev(`document.querySelector('#scene-progress')?.textContent`));
await backToMap();
// 2. subnet
await enterNode("subnet");
await openAllHotspots();
console.log("subnet progress:", await ev(`document.querySelector('#scene-progress')?.textContent`));
// 选路线
await click('[data-action="choose-route"][data-route="miner"]');
await sleep(1200);
console.log("route chosen:", await ev(`document.querySelector('#scene-title')?.textContent`));
await shot("route");
await openAllHotspots();
// 选角色
await click('[data-action="choose-occupation"]');
await sleep(800);
await backToMap();
// 3. emission
await enterNode("emission");
await openAllHotspots();
console.log("emission progress:", await ev(`document.querySelector('#scene-progress')?.textContent`));
await backToMap();
// 4. archive classify
await enterNode("archive");
await click('[data-action="open-archive"]');
await sleep(1500);
console.log("archive mode:", await ev(`document.querySelector('.archive-panel')?.dataset.mode`));
console.log("classify buttons:", await ev(`document.querySelectorAll('[data-action="classify"]').length`));
await shot("archive-classify");
// 分类：按正确类别点击
const cats = await ev(`[...document.querySelectorAll('[data-action="classify"]')].map(b => b.dataset.evidenceId + ':' + b.dataset.category).join(',')`);
console.log("classify options:", cats);
ws.close();
