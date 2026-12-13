const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const t = tabs.find((x) => x.type === "page" && x.url.includes("console.volcengine.com"));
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
await sleep(500);
// 滚到授权管理
await ev(`(() => { const els = [...document.querySelectorAll('*')].filter(e => (e.textContent||'').trim() === '授权管理'); els[0] && els[0].scrollIntoView({block:'start'}); return true; })()`);
await sleep(1200);
console.log("=== 授权管理区文本 ===");
console.log(await ev(`document.body.innerText.slice(0, 3000)`));
console.log("\n=== 是否包含 Seedance/Seedream ===");
console.log(await ev(`['Seedance','Seedream','视频'].map(k => k + ': ' + document.body.innerText.includes(k)).join(' | ')`));
ws.close();
