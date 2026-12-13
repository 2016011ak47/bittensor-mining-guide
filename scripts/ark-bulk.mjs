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
console.log("① 视觉模型:", await ev(`(() => { const e=[...document.querySelectorAll('div,span,button,a')].filter(x=>(x.textContent||'').trim()==='视觉模型'&&x.offsetParent); if(e.length){e[0].click();return 'ok'} return 'no' })()`));
await sleep(3000);
console.log("② 一键开通:", await ev(`(() => { const e=[...document.querySelectorAll('button,a,span,div')].filter(x=>(x.textContent||'').trim()==='一键开通所有模型'&&x.offsetParent); if(e.length){e[0].click();return 'ok'} return 'no' })()`));
await sleep(4000);
console.log("③ 弹窗:", await ev(`document.body.innerText.includes('确定开通与授权') ? '已打开' : '未打开'`));
await shot("bulk-modal");
// 勾协议 + 全选
console.log("④ 全选+协议:", await ev(`
  (() => {
    const cbs = [...document.querySelectorAll('input[type=checkbox]')].filter(e => e.offsetParent);
    let out = [];
    for (const c of cbs) {
      const label = ((c.closest('label') || c.parentElement || {}).innerText || '').replace(/\\s+/g, ' ').slice(0, 30);
      if (!c.checked) { c.click(); out.push('checked:' + label); }
      else out.push('already:' + label);
    }
    return out.join(' | ');
  })()
`));
await sleep(1200);
console.log("⑤ 按钮:", await ev(`
  (() => {
    const b = [...document.querySelectorAll('button')].find(e => (e.textContent||'').includes('确定开通与授权') && e.offsetParent);
    return b ? ('disabled=' + b.disabled) : 'not found';
  })()
`));
await shot("bulk-modal-checked");
ws.close();
