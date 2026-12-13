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
await sleep(800);

const before = await ev("document.body.innerText.length");
console.log("点击前文本长度:", before);

// 直接 JS click 叶子元素 + scrollIntoView
const res = await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')];
    for (const row of rows) {
      const txt = (row.innerText || '').replace(/\\s+/g, ' ');
      if (/Doubao-Seedance-2\\.5/.test(txt) && !/flash/.test(txt)) {
        const els = [...row.querySelectorAll('*')].filter(e => (e.textContent || '').trim() === '开通服务' && e.children.length === 0);
        if (!els.length) return 'no-leaf';
        const el = els[0];
        el.scrollIntoView({ block: 'center' });
        el.click();
        return 'clicked ' + el.tagName + '.' + (el.className || '') + ' text=' + el.textContent.trim();
      }
    }
    return 'no-row';
  })()
`);
console.log("结果:", res);
await sleep(3500);
const after = await ev("document.body.innerText.length");
console.log("点击后文本长度:", after);
// 查找任何新增的固定定位层
console.log("=== 覆盖层 ===");
console.log(await ev(`
  (() => {
    const overlays = [...document.querySelectorAll('body > div, body > section')].filter(e => {
      const cs = getComputedStyle(e);
      return (cs.position === 'fixed' || cs.position === 'absolute') && e.offsetParent !== null && (e.innerText || '').trim().length > 20;
    });
    return overlays.slice(-3).map(e => e.className + ' :: ' + (e.innerText || '').slice(0, 400)).join('\\n---\\n') || '无';
  })()
`));
await shot("activate-dialog3");
ws.close();
