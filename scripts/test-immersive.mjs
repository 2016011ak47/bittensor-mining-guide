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
// 打开沉浸版
await send("Page.navigate", { url: "file:///D:/DeepSeekherners/bittensor-guide/docs/immersive.html" });
await sleep(4000);
console.log("标题:", await ev("document.title"));
console.log("开场:", await ev(`document.querySelector('#start')?.innerText.slice(0,150)`));
await shot("im-start");
// 开始
await ev(`document.getElementById('startBtn').click()`);
await sleep(2500);
console.log("第一幕:", await ev(`document.getElementById('actChip')?.textContent`));
console.log("旁白:", await ev(`document.getElementById('text')?.textContent.slice(0,80)`));
await shot("im-act1");
// 点击推进若干次，直到选择出现
for (let i = 0; i < 10; i++) {
  await ev(`document.body.click()`);
  await sleep(900);
  const hasChoices = await ev(`document.getElementById('choices')?.classList.contains('on')`);
  if (hasChoices) { console.log("选择出现:", await ev(`document.getElementById('choices')?.innerText.slice(0,150)`)); break; }
}
await shot("im-choice");
ws.close();
