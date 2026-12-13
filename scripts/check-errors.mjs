const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const t = tabs.find((x) => x.type === "page");
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const logs = [];
const send = (m, p = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === "Runtime.exceptionThrown") logs.push("EXC: " + JSON.stringify(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 500));
  if (d.method === "Runtime.consoleAPICalled") logs.push((d.params.args || []).map(a => a.value).join(" ").slice(0, 300));
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); }
};
await send("Runtime.enable");
await send("Page.enable");
await send("Page.navigate", { url: "https://2016011ak47.github.io/bittensor-mining-guide/" });
await sleep(8000);
console.log("日志:", logs.slice(0, 8).join(" | ") || "(无)");
ws.close();
