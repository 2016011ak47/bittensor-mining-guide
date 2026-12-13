const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const t = tabs.find((x) => x.type === "page" && x.url.includes("github.io"));
if (!t) { console.log("no tab"); process.exit(1); }
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const send = (m, p = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.value; };
const fs = await import("node:fs");
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await send("Runtime.enable");
await send("Page.enable");
await ev(`localStorage.clear()`);
await send("Page.navigate", { url: "https://2016011ak47.github.io/bittensor-mining-guide/?v=" + Date.now() });
await sleep(12000);
const waitFor = async (expr, timeout = 15000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await ev(expr)) return true;
    await sleep(500);
  }
  return false;
};
console.log("app ready:", await waitFor(`!!document.querySelector('#app')`, 15000));
console.log("view:", await ev(`document.querySelector('#app')?.dataset.view`));
await ev(`document.querySelector('[data-action="start"]')?.click()`);
await waitFor(`document.querySelector('#app')?.dataset.view === 'map'`, 10000);
console.log("map:", await ev(`document.querySelector('#app')?.dataset.view`));
await ev(`document.querySelector('[data-node="core"]')?.dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
await waitFor(`!!document.querySelector('[data-action="enter-chapter"]')`, 10000);
await ev(`document.querySelector('[data-action="enter-chapter"]')?.click()`);
await waitFor(`document.querySelector('#app')?.dataset.view === 'scene'`, 10000);
await sleep(2500);
console.log("scene:", await ev(`document.querySelector('#app')?.dataset.view`));
console.log("img natural:", await ev(`document.querySelector('.panorama-fallback img')?.naturalWidth`));
const s = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync("D:/DeepSeekherners/bittensor-guide/docs/live-scene-final4.png", Buffer.from(s.data, "base64"));
console.log("截图完成");
ws.close();
