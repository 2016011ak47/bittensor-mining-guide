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
await send("Page.enable");
await send("Page.navigate", { url: "https://console.volcengine.com/ark/region:cn-beijing/openManagement" });
await sleep(9000);
await ev(`(() => { const e=[...document.querySelectorAll('div,span,button,a')].filter(x=>(x.textContent||'').trim()==='视觉模型'&&x.offsetParent); if(e.length)e[0].click(); return true })()`);
await sleep(3000);
// 点 Seedance 2.5 的开通服务
console.log("① 开通服务:", await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')];
    for (const row of rows) {
      const txt = (row.innerText || '').replace(/\\s+/g, ' ');
      if (/Doubao-Seedance-2\\.5/.test(txt) && !/flash/.test(txt) && /未开通/.test(txt)) {
        const el = [...row.querySelectorAll('*')].find(e => (e.textContent || '').trim() === '开通服务' && e.children.length === 0);
        if (el) { el.click(); return 'ok'; }
      }
    }
    return 'not found';
  })()
`));
await sleep(3500);
// 用 role=dialog / class*=modal 找弹窗
console.log("② 弹窗检测:", await ev(`
  (() => {
    const cands = [...document.querySelectorAll('[role=dialog], [class*=modal], [class*=Modal], [class*=dialog], [class*=Dialog]')].filter(e => e.offsetParent);
    if (!cands.length) return 'none';
    return cands.map(e => e.tagName + '|' + (typeof e.className === 'string' ? e.className.slice(0, 60) : '') + '|len=' + (e.innerText || '').length).join('\\n');
  })()
`));
console.log("③ 全选 checkbox:", await ev(`
  (() => {
    const cbs = [...document.querySelectorAll('input[type=checkbox]')].filter(e => e.offsetParent);
    if (!cbs.length) return 'no checkbox';
    const out = [];
    for (const c of cbs) {
      const label = ((c.closest('label') || c.parentElement || {}).innerText || '').replace(/\\s+/g, ' ').slice(0, 20);
      out.push(label + '=' + c.checked);
    }
    return out.join(' | ');
  })()
`));
await shot("modal-detect");
ws.close();
