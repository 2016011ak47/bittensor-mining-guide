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
await sleep(5000);
// 点开始
console.log("开始:", await ev(`(() => { const b = document.querySelector('[data-action="start"]'); if (b) { b.click(); return true; } return false; })()`));
await sleep(2500);
console.log("地图视图:", await ev(`document.querySelector('#app').dataset.view`));
console.log("地图文本:", await ev(`(document.querySelector('#map-view')?.innerText || '').slice(0, 300)`));
await shot("map");
// 点第一个节点（core）
console.log("点节点:", await ev(`(() => { const n = document.querySelector('[data-node="core"]'); if (n) { n.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; } return 'no-node'; })()`));
await sleep(1500);
console.log("点进入:", await ev(`(() => { const b = document.querySelector('[data-action="enter-chapter"]'); if (b) { b.click(); return true; } return 'no-enter'; })()`));
await sleep(3000);
console.log("场景视图:", await ev(`document.querySelector('#app').dataset.view`));
console.log("场景标题:", await ev(`document.querySelector('#scene-title')?.textContent`));
console.log("场景侧栏:", await ev(`(document.querySelector('.scene-sidebar')?.innerText || '').slice(0, 400)`));
await shot("scene-core");
ws.close();
