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
const fs = await import("node:fs");
const shot = async (name) => {
  const s = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(`D:/DeepSeekherners/bittensor-guide/docs/ark-${name}.png`, Buffer.from(s.data, "base64"));
};
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await send("Runtime.enable");
await sleep(500);
await shot("modal");
// 检查弹窗结构：checkbox 列表
console.log(await ev(`
  (() => {
    const cbs = [...document.querySelectorAll('input[type=checkbox]')].filter(e => e.offsetParent);
    return 'checkbox 数: ' + cbs.length + '\\n' + cbs.map((c, i) => i + ': checked=' + c.checked + ' label=' + ((c.closest('label') || c.parentElement || {}).innerText || '').replace(/\\s+/g, ' ').slice(0, 40)).join('\\n');
  })()
`));
console.log("=== 弹窗里的可点击文本节点 ===");
console.log(await ev(`
  (() => {
    const els = [...document.querySelectorAll('*')].filter(e => (e.textContent || '').trim().length > 0 && e.children.length === 0 && e.offsetParent);
    const texts = new Set();
    els.forEach(e => { const t = e.textContent.trim(); if (t.length < 30) texts.add(t); });
    return [...texts].filter(t => /Seedance|全选|自动|同意|确定|开通/.test(t)).join(' | ');
  })()
`));
ws.close();
