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
await send("Page.enable");

// 1) 回到开通管理
await send("Page.navigate", { url: "https://console.volcengine.com/ark/region:cn-beijing/openManagement" });
await sleep(9000);
// 2) 切视觉模型
console.log("① 视觉模型 tab:", await ev(`
  (() => {
    const els = [...document.querySelectorAll('div, span, button, a')].filter(e => (e.textContent||'').trim() === '视觉模型' && e.offsetParent);
    if (!els.length) return 'not found';
    els[0].click(); return 'ok';
  })()
`));
await sleep(3500);
// 3) 点 Seedance-2.5 的开通服务
console.log("② 点开通服务:", await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')];
    for (const row of rows) {
      const txt = (row.innerText || '').replace(/\\s+/g, ' ');
      if (/Doubao-Seedance-2\\.5/.test(txt) && !/flash/.test(txt) && /未开通/.test(txt)) {
        const el = [...row.querySelectorAll('*')].find(e => (e.textContent || '').trim() === '开通服务' && e.children.length === 0);
        if (el) { el.click(); return 'ok'; }
      }
    }
    return 'not found';
  })()
`));
await sleep(3000);
console.log("③ 弹窗:", await ev(`document.body.innerText.includes('确定开通与授权') ? '已打开' : '未打开'`));
// 4) 勾协议
console.log("④ 协议:", await ev(`
  (() => {
    const cbs = [...document.querySelectorAll('input[type=checkbox]')].filter(e => e.offsetParent);
    const agree = cbs.find(c => ((c.closest('label') || c.parentElement || {}).innerText || '').includes('已阅读并同意'));
    if (!agree) return 'no-checkbox';
    if (!agree.checked) { agree.click(); return '勾选'; }
    return '已勾';
  })()
`));
await sleep(700);
// 5) 点确认（文本包含匹配，取可见）
console.log("⑤ 确认按钮:", await ev(`
  (() => {
    const all = [...document.querySelectorAll('button, [role=button], div, span')].filter(e => e.offsetParent);
    const byText = all.filter(e => (e.textContent || '').replace(/\\s+/g, '').includes('确定开通与授权'));
    if (!byText.length) return 'not found';
    // 取最深的（children 最少）
    byText.sort((a, b) => a.children.length - b.children.length);
    const el = byText[0];
    el.click();
    return 'clicked(' + el.tagName + ',children=' + el.children.length + ')';
  })()
`));
await sleep(7000);
console.log("⑥ 弹窗状态:", await ev(`document.body.innerText.includes('确定开通与授权') ? '仍在' : '已关闭'`));
console.log("⑦ Seedance 状态:", await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')].map(r => (r.innerText || '').replace(/\\s+/g, ' ')).filter(t => /Doubao-Seedance-2\\.5/.test(t));
    return rows.slice(0, 2).join(' ||| ') || '(no rows)';
  })()
`));
ws.close();
