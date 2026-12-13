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

const TEXT = "AI 工程实践者，DeepSeek Harness 深度用户。做过交互课件《古舟渡海》（游戏化+全景+档案分级）、造书引擎（书籍→互动阅读器，8 章上线）、衡 HealthLoop。本次把 Bittensor 挖矿机制做成 5 场景、20 张概念卡、1 次真假分类挑战的游戏化指南。";
console.log("填 textarea:", await ev(`
  (() => {
    const ta = document.querySelector('textarea');
    if (!ta) return 'no-textarea';
    ta.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(ta, ${JSON.stringify(TEXT)});
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    return 'len=' + ta.value.length;
  })()
`));
await sleep(800);
await shot("p1-filled3");
console.log("当前值:", await ev(`[...document.querySelectorAll('input,textarea')].map(e=>e.value).filter(Boolean).join(' || ')`));
// 前进
console.log("前进:", await ev(`
  (() => {
    const btns = [...document.querySelectorAll('button')].filter(b => (b.textContent || '').trim() === '確定' && b.getBoundingClientRect().width > 0);
    if (!btns.length) return 'no-button';
    btns[0].click(); return 'clicked';
  })()
`));
await sleep(3000);
console.log("第2页:", await ev("document.body.innerText.slice(0, 500)"));
await shot("p2b");
ws.close();
