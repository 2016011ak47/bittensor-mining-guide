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
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await send("Runtime.enable");
console.log("app attrs:", await ev(`(() => { const a = document.querySelector('#app'); return [...a.attributes].map(x => x.name + '=' + x.value).join(' '); })()`));
console.log("intro hidden:", await ev(`document.querySelector('#intro-view')?.hidden`));
console.log("map hidden:", await ev(`document.querySelector('#map-view')?.hidden`));
console.log("scene hidden:", await ev(`document.querySelector('#scene-view')?.hidden`));
// 取 start 按钮坐标并真实点击
const box = await ev(`(() => { const b = document.querySelector('[data-action="start"]'); const r = b.getBoundingClientRect(); return { x: r.x + r.width/2, y: r.y + r.height/2 }; })()`);
console.log("start box:", JSON.stringify(box));
for (const type of ["mousePressed", "mouseReleased"]) {
  await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
}
await sleep(1500);
console.log("app attrs after click:", await ev(`(() => { const a = document.querySelector('#app'); return [...a.attributes].map(x => x.name + '=' + x.value).join(' '); })()`));
console.log("map hidden after:", await ev(`document.querySelector('#map-view')?.hidden`));
ws.close();
