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
const click = async (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; })()`);
// 正确分类
const answer = {
  "claim-mining-easy": "context",
  "claim-emission-fixed": "context",
  "claim-validation-truth": "inference",
  "claim-cheap-subnet": "source",
  "claim-tao-mining": "context",
};
for (const [eid, cat] of Object.entries(answer)) {
  await click(`[data-action="classify"][data-evidence-id="${eid}"][data-category="${cat}"]`);
  await sleep(700);
}
await sleep(800);
console.log("分类状态:", await ev(`(document.querySelector('.archive-panel')?.innerText || '').slice(0, 300)`));
console.log("archive mode:", await ev(`document.querySelector('.archive-panel')?.dataset.mode`));
await shot("archive-done");
await click('[data-action="close-archive"]');
await sleep(1000);
// 预览当前任务是否完成
console.log("scene task:", await ev(`(document.querySelector('#scene-task')?.innerText || '').slice(0, 300)`));
// 点形成结论
await click('[data-action="show-finale"]');
await sleep(2000);
console.log("view:", await ev(`document.querySelector('#app')?.dataset.view`));
console.log("finale:", await ev(`(document.querySelector('#finale-content')?.innerText || '').slice(0, 600)`));
await shot("finale");
ws.close();
