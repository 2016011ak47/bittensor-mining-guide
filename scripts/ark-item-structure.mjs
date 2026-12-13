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
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await send("Runtime.enable");
await sleep(500);

// 定位弹窗：找包含「确定开通与授权」的最小容器
console.log("=== 弹窗内列表结构 ===");
console.log(await ev(`
  (() => {
    const modals = [...document.querySelectorAll('div')].filter(e => e.offsetParent && (e.innerText || '').includes('确定开通与授权'));
    modals.sort((a, b) => a.innerText.length - b.innerText.length);
    const modal = modals[0];
    if (!modal) return 'no modal';
    // 找 Seedance 2.5 条目（不含 flash）
    const items = [...modal.querySelectorAll('*')].filter(e => {
      const t = (e.textContent || '').trim();
      return t === 'Doubao-Seedance-2.5' && e.offsetParent && e.children.length === 0;
    });
    if (!items.length) return 'no item; modal text: ' + modal.innerText.slice(0, 300);
    const it = items[0];
    // 打印其祖先链与 class，判断可点击元素
    let p = it, chain = [];
    for (let i = 0; i < 5 && p; i++) {
      chain.push(p.tagName + '|' + (typeof p.className === 'string' ? p.className.slice(0, 70) : ''));
      p = p.parentElement;
    }
    // 同条目的 input/checkbox
    const box = it.parentElement ? it.parentElement.querySelector('input, [role=checkbox], .aml-arco-checkbox, svg') : null;
    return 'leaf class=' + (typeof it.className === 'string' ? it.className : '') + '\\nchain: ' + chain.join('\\n  <- ') + '\\nsibling input: ' + (box ? box.outerHTML.slice(0, 120) : 'none');
  })()
`));
ws.close();
