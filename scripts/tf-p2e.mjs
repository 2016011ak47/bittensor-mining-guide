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
await sleep(300);
// 点选项
console.log("选项点击:", await ev(`
  (() => {
    const el = [...document.querySelectorAll('[role=option], [class*=option], li, div')].find(e => (e.textContent||'').trim() === '工具与基础设施（Tools and Infrastructure）' && e.getBoundingClientRect().height > 0);
    if (!el) return 'not found';
    el.click();
    return 'ok';
  })()
`));
await sleep(1200);
console.log("combobox 值:", await ev(`[...document.querySelectorAll('input[role=combobox]')].map(e=>e.value).join('')`));
await shot("p2-chosen");
// 前进
console.log("確定:", await ev(`
  (() => {
    const b = [...document.querySelectorAll('button')].filter(x => (x.textContent||'').trim() === '確定' && x.getBoundingClientRect().width > 0);
    if (!b.length) return 'none';
    b[0].click(); return 'clicked';
  })()
`));
await sleep(3000);
console.log("第3页可见输入:", await ev(`
  [...document.querySelectorAll('input,textarea')].filter(e => e.getBoundingClientRect().width > 20).map(e => (e.type||'') + '|' + (e.placeholder||'')).join(' || ')
`));
await shot("p3");
ws.close();
