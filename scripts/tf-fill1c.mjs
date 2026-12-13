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

// 用真实鼠标点击第一个输入框获得焦点，再输入
const boxes = await ev(`
  (() => {
    const els = [...document.querySelectorAll('input, textarea')].filter(e => {
      const r = e.getBoundingClientRect();
      return r.width > 20 && r.height > 10;
    });
    return els.map(e => {
      const r = e.getBoundingClientRect();
      return { tag: e.tagName, x: r.x + r.width / 2, y: r.y + r.height / 2, name: e.getAttribute('name') || '', ph: e.placeholder || '' };
    });
  })()
`);
console.log("可见输入框:", JSON.stringify(boxes));

const values = [
  "赖衡（个人）",
  "赖衡",
  "AI 工程实践者，DeepSeek Harness 深度用户。做过交互课件《古舟渡海》（游戏化+全景+档案分级）、造书引擎（书籍→互动阅读器，8 章上线）、衡 HealthLoop。本次把 Bittensor 挖矿机制做成 5 场景、20 张概念卡、1 次真假分类挑战的游戏化指南。"
];
if (boxes && boxes.length >= 3) {
  for (let i = 0; i < 3; i++) {
    const b = boxes[i];
    // 点击聚焦
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "left", clickCount: 1 });
    await sleep(300);
    // 用 execCommand 输入（Typeform 兼容性好）
    const ok = await ev(`
      (() => {
        const el = document.activeElement;
        if (!el) return 'no-active';
        el.focus();
        try {
          document.execCommand('selectAll', false, null);
          document.execCommand('insertText', false, ${JSON.stringify(values[i])});
        } catch (e) { return 'err:' + e.message; }
        return el.tagName + ' len=' + (el.value || '').length;
      })()
    `);
    console.log(`字段${i}:`, ok);
    await sleep(400);
  }
}
await shot("p1-filled2");
console.log("字段值:", await ev(`[...document.querySelectorAll('input,textarea')].map(e=>e.value).filter(Boolean).join(' || ')`));
ws.close();
