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
await sleep(400);
// 找 combobox 输入
console.log("候选输入:", await ev(`
  [...document.querySelectorAll('input')].map(e => e.tagName + '|ph=' + (e.placeholder||'') + '|role=' + (e.getAttribute('role')||'') + '|vis=' + (e.getBoundingClientRect().width>10)).join('\\n')
`));
const box = await ev(`
  (() => {
    const el = [...document.querySelectorAll('input')].find(e => (e.placeholder || '').includes('請鍵入或選擇') && e.getBoundingClientRect().width > 10);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()
`);
console.log("combobox:", JSON.stringify(box));
if (box) {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await sleep(600);
  await send("Input.insertText", { text: "工具" });
  await sleep(1800);
  console.log("过滤后选项:", await ev(`
    [...document.querySelectorAll('[role=option], [class*=option], li')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 30 && r.height > 8; }).map(e => (e.textContent||'').trim().slice(0,60)).filter(Boolean).slice(0,8).join(' | ')
  `));
  await shot("p2-typed2");
}
ws.close();
