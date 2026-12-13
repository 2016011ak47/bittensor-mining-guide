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
// 找按钮结构
console.log(await ev(`
  (() => {
    const el = [...document.querySelectorAll('*')].find(e => (e.textContent||'').replace(/\\s+/g,'') === '确定开通与授权' && e.offsetParent && (e.tagName === 'BUTTON' || e.className.includes('btn')));
    if (el) return 'BUTTON: ' + el.outerHTML.slice(0, 300);
    // 找父级
    const leaf = [...document.querySelectorAll('*')].find(e => (e.textContent||'').replace(/\\s+/g,'') === '确定开通与授权' && e.offsetParent && e.children.length === 0);
    if (!leaf) return 'not found';
    let p = leaf, chain = [];
    for (let i = 0; i < 5 && p; i++) { chain.push(p.tagName + '.' + (typeof p.className === 'string' ? p.className.slice(0,50) : '')); p = p.parentElement; }
    return chain.join(' <- ');
  })()
`));
await shot("modal-btn");
ws.close();
