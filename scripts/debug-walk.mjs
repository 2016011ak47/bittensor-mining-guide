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
const logs = [];
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === "Runtime.consoleAPICalled") logs.push((d.params.args || []).map((a) => a.value).join(" "));
  if (d.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(d.params.exceptionDetails.text));
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); }
};
await send("Runtime.enable");
await send("Page.enable");
await send("Page.reload", { ignoreCache: true });
await sleep(6000);
console.log("view:", await ev(`document.querySelector('#app')?.dataset.view`));
console.log("startBtn:", await ev(`!!document.querySelector('[data-action="start"]')`));
console.log("clickStart:", await ev(`(() => { const b = document.querySelector('[data-action="start"]'); b?.click(); return true; })()`));
await sleep(2000);
console.log("view after start:", await ev(`document.querySelector('#app')?.dataset.view`));
console.log("node count:", await ev(`document.querySelectorAll('[data-node]').length`));
console.log("node ids:", await ev(`[...document.querySelectorAll('[data-node]')].map(n => n.getAttribute('data-node')).join(',')`));
console.log("click node:", await ev(`(() => { const n = document.querySelector('[data-node="core"]'); n?.dispatchEvent(new MouseEvent('click', { bubbles: true })); return !!n; })()`));
await sleep(1500);
console.log("preview html:", await ev(`(document.querySelector('.migration-map-preview')?.innerHTML || '').slice(0, 600)`));
console.log("enter btn:", await ev(`!!document.querySelector('[data-action="enter-chapter"]')`));
console.log("logs:", logs.slice(0, 10).join(" | "));
ws.close();
