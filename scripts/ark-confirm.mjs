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
const clicked = await ev(`
  (() => {
    const btns = [...document.querySelectorAll('button, span, div')].filter(e => (e.textContent || '').trim() === '确定开通与授权' && e.offsetParent);
    if (!btns.length) return 'no-btn';
    const b = btns[0];
    b.click();
    return 'clicked ' + b.tagName + '.' + (b.className || '');
  })()
`);
console.log("点击:", clicked);
await sleep(5000);
console.log("=== 结果 ===");
console.log(await ev("document.body.innerText.slice(0, 600)"));
await shot("after-activate");
ws.close();
