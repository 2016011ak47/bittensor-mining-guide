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

// 找到当前可见的文本输入（赛道）
const box = await ev(`
  (() => {
    const el = [...document.querySelectorAll('input[type=text]')].find(e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 10; });
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()
`);
console.log("输入框:", JSON.stringify(box));
if (box) {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
  await sleep(300);
  // 输入「工具」
  await send("Input.insertText", { text: "工具" });
  await sleep(1500);
  console.log("下拉选项:", await ev(`
    [...document.querySelectorAll('div,span,li')].filter(e => { const r=e.getBoundingClientRect(); return r.width>20 && r.height>8 && /赛道|工具|infra|Tools/i.test(e.textContent||''); }).map(e=>(e.textContent||'').trim().slice(0,60)).filter(Boolean).slice(0,8).join(' | ')
  `));
  await shot("p2-typed");
}
ws.close();
