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

console.log("填表:", await ev(`
  (() => {
    const setVal = (el, val) => {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
    };
    const inputs = [...document.querySelectorAll('input[type=text]')];
    const ta = document.querySelector('textarea');
    if (inputs.length < 2 || !ta) return 'missing fields';
    setVal(inputs[0], '赖衡（个人）');
    setVal(inputs[1], '赖衡');
    setVal(ta, 'AI 工程实践者，DeepSeek Harness 深度用户。做过交互课件《古舟渡海》（游戏化+全景+档案分级）、造书引擎（书籍→互动阅读器，8 章上线）、衡 HealthLoop。本次把 Bittensor 挖矿机制做成 5 场景、20 张概念卡、1 次真假分类挑战的游戏化指南。');
    return 'filled: ' + inputs[0].value + ' / ' + inputs[1].value + ' / ' + ta.value.length + ' chars';
  })()
`));
await sleep(800);
await shot("p1-filled");
// 点第一个可见的「確定」
console.log("前进:", await ev(`
  (() => {
    const btns = [...document.querySelectorAll('button')].filter(b => (b.textContent || '').trim() === '確定' && b.offsetParent !== null);
    if (!btns.length) return 'no-button';
    btns[0].click();
    return 'clicked, count=' + btns.length;
  })()
`));
await sleep(3000);
console.log("第2页:", await ev("document.body.innerText.slice(0, 600)"));
await shot("p2");
ws.close();
