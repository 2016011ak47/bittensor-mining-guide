const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const t = tabs.find((x) => x.type === "page" && x.url.includes("typeform"));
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
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(`D:/DeepSeekherners/bittensor-guide/docs/tf-${n}.png`, Buffer.from(s.data, "base64")); };
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await send("Runtime.enable");
await sleep(500);
console.log("当前可见输入:", await ev(`
  [...document.querySelectorAll('input,textarea')].filter(e => { const r=e.getBoundingClientRect(); return r.width>20&&r.height>10; }).map(e=>e.tagName+'|'+(e.placeholder||'')).join(' || ')
`));
await shot("p2c");
console.log("选项文本:", await ev(`
  [...document.querySelectorAll('div,span,label,button')].filter(e => /赛道|Track|工具|基础设施|子网/i.test(e.textContent||'') && e.children.length<=2).map(e=>(e.textContent||'').trim().slice(0,50)).filter(Boolean).slice(0,10).join(' | ')
`));
ws.close();
