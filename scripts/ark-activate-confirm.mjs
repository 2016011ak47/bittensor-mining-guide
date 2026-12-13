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

// 1) 点开通服务（Seedance-2.5 非 flash）
console.log("① 点开通服务:", await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')];
    for (const row of rows) {
      const txt = (row.innerText || '').replace(/\\s+/g, ' ');
      if (/Doubao-Seedance-2\\.5/.test(txt) && !/flash/.test(txt) && /未开通/.test(txt)) {
        const els = [...row.querySelectorAll('*')].filter(e => (e.textContent || '').trim() === '开通服务' && e.children.length === 0);
        if (els.length) { els[0].click(); return 'ok'; }
      }
    }
    return 'not found';
  })()
`));
await sleep(3000);
console.log("② modal:", await ev(`document.body.innerText.includes('确定开通与授权') ? '已打开' : '未打开'`));
await shot("modal2");

// 2) 勾选协议（如果没勾）
console.log("③ 协议:", await ev(`
  (() => {
    const cbs = [...document.querySelectorAll('input[type=checkbox]')].filter(e => e.offsetParent);
    const agree = cbs.find(c => ((c.closest('label') || c.parentElement || {}).innerText || '').includes('已阅读并同意'));
    if (!agree) return 'no-agree-checkbox';
    if (!agree.checked) { agree.click(); return '已勾选'; }
    return '已勾选(原本)';
  })()
`));
await sleep(600);

// 3) 确认开通
console.log("④ 确认:", await ev(`
  (() => {
    const candidates = [...document.querySelectorAll('button, [role=button], div, span')].filter(e => {
      const t = (e.textContent || '').replace(/\\s+/g, '');
      return t === '确定开通与授权' && e.offsetParent;
    });
    if (!candidates.length) return 'no-button';
    // 取最深的（最可能是按钮本身）
    const el = candidates.sort((a, b) => (b.children.length - a.children.length))[0];
    el.click();
    return 'clicked ' + el.tagName + '.' + (typeof el.className === 'string' ? el.className.slice(0, 40) : '');
  })()
`));
await sleep(6000);
console.log("⑤ 结果:", await ev(`document.body.innerText.includes('确定开通与授权') ? '弹窗仍在' : '弹窗已关闭'`));
console.log("⑥ Seedance 状态:", await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')].map(r => (r.innerText || '').replace(/\\s+/g, ' ')).filter(t => /Doubao-Seedance-2\\.5/.test(t));
    return rows.slice(0, 2).join(' ||| ');
  })()
`));
await shot("after-confirm");
ws.close();
