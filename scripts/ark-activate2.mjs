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
await sleep(1000);

// 找到 Seedance-2.5（非 flash）行的「开通服务」链接坐标
const box = await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')];
    for (const row of rows) {
      const txt = (row.innerText || '').replace(/\\s+/g, ' ');
      if (/Doubao-Seedance-2\\.5/.test(txt) && !/flash/.test(txt)) {
        // 在行内找文本为「开通服务」的可点击元素
        const els = [...row.querySelectorAll('*')].filter(e => (e.textContent || '').trim() === '开通服务' && e.children.length === 0 && e.offsetParent);
        if (!els.length) return { err: 'no-link', row: txt.slice(0, 100) };
        const el = els[0];
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, row: txt.slice(0, 80) };
      }
    }
    return { err: 'no-row' };
  })()
`);
console.log("目标:", JSON.stringify(box));
if (box && box.x) {
  for (const type of ["mousePressed", "mouseReleased"]) {
    await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: 1 });
  }
  await sleep(3500);
  console.log("=== 点击后弹窗文本 ===");
  console.log(await ev(`
    (() => {
      const dialogs = [...document.querySelectorAll('[role=dialog], .arco-modal, .semi-modal, .byte-modal, .volc-modal')].filter(e => e.offsetParent);
      if (dialogs.length) return dialogs.map(d => d.innerText).join('\\n---\\n').slice(0, 1500);
      return '无弹窗；页面文本片段: ' + document.body.innerText.slice(400, 1200);
    })()
  `));
  await shot("activate-dialog2");
}
ws.close();
