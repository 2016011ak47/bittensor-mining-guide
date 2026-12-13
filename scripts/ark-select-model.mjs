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

// 找到弹窗容器
console.log("① 弹窗容器:", await ev(`
  (() => {
    const cands = [...document.querySelectorAll('div')].filter(e => {
      const cs = getComputedStyle(e);
      return (cs.position === 'fixed' || cs.position === 'absolute') && e.offsetParent && (e.innerText || '').includes('确定开通与授权');
    });
    return cands.length ? '找到 ' + cands.length + ' 个，最小: ' + (cands.sort((a,b)=>a.innerText.length-b.innerText.length)[0].className || '').slice(0,60) : '无';
  })()
`));

// 点击 Seedance-2.5 条目（弹窗列表里）
console.log("② 点选 Seedance-2.5:", await ev(`
  (() => {
    // 在弹窗内找「Doubao-Seedance-2.5」条目（排除 flash）
    const modal = [...document.querySelectorAll('div')].filter(e => e.offsetParent && (e.innerText || '').includes('确定开通与授权')).sort((a,b)=>a.innerText.length-b.innerText.length)[0];
    if (!modal) return 'no-modal';
    const items = [...modal.querySelectorAll('*')].filter(e => {
      const t = (e.textContent || '').trim();
      return t === 'Doubao-Seedance-2.5' && e.offsetParent && e.children.length === 0;
    });
    if (!items.length) return 'no-item';
    // 点击条目的最外层可点击容器
    let el = items[0];
    for (let i = 0; i < 4 && el; i++) {
      if (el.tagName === 'LABEL' || el.getAttribute('role') === 'checkbox' || (typeof el.className === 'string' && /item|option|row|card/.test(el.className))) break;
      el = el.parentElement;
    }
    el.click();
    return 'clicked ' + el.tagName + '.' + (typeof el.className === 'string' ? el.className.slice(0,50) : '');
  })()
`));
await sleep(1500);
await shot("modal-selected");
// 检查按钮是否启用
console.log("③ 按钮状态:", await ev(`
  (() => {
    const b = [...document.querySelectorAll('button')].find(e => (e.textContent||'').includes('确定开通与授权') && e.offsetParent);
    return b ? ('disabled=' + b.disabled) : 'button not found';
  })()
`));
console.log("④ 协议勾选:", await ev(`
  (() => {
    const cbs = [...document.querySelectorAll('input[type=checkbox]')].filter(e => e.offsetParent);
    const agree = cbs.find(c => ((c.closest('label') || c.parentElement || {}).innerText || '').includes('已阅读并同意'));
    return agree ? ('checked=' + agree.checked) : 'no-checkbox';
  })()
`));
ws.close();
