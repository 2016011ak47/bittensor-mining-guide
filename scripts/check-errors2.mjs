const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const t = tabs.find((x) => x.type === "page" && x.url.includes("github.io"));
if (!t) { console.log("github.io 标签页未找到; 现有:", tabs.filter(x=>x.type==='page').map(x=>x.url.slice(0,60)).join(' | ')); process.exit(1); }
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const logs = [];
const send = (m, p = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 600));
  if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") logs.push("ERR: " + (d.params.args || []).map(a => a.value).join(" ").slice(0, 300));
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); }
};
await send("Runtime.enable");
await send("Page.enable");
await send("Page.reload", { ignoreCache: true });
await sleep(9000);
console.log("页面标题:", (await send("Runtime.evaluate", { expression: "document.title", returnByValue: true })).result?.value);
console.log("错误数:", logs.length);
console.log(logs.slice(0, 5).join("\n"));
ws.close();
