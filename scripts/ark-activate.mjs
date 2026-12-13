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
await sleep(1000);

// 找到 「Doubao-Seedance-2.5」行的开通服务按钮（排除 2.5-flash / 2.0-mini）
const clicked = await ev(`
  (() => {
    const rows = [...document.querySelectorAll('tr')];
    // 先尝试 table 行
    for (const row of rows) {
      const txt = (row.innerText || '').replace(/\\s+/g, ' ');
      if (/Doubao-Seedance-2\\.5(?!-)/.test(txt) && /未开通/.test(txt)) {
        const btn = [...row.querySelectorAll('button, a, span')].find(e => (e.textContent || '').trim() === '开通服务');
        if (btn) { btn.click(); return 'table-row: ' + txt.slice(0, 80); }
      }
    }
    // 兜底：找所有「开通服务」里第一个位于 Seedance 2.5 附近的
    const all = [...document.querySelectorAll('button, a, span')].filter(e => (e.textContent || '').trim() === '开通服务' && e.offsetParent);
    if (!all.length) return 'no-button';
    // 找到文本包含 Seedance-2.5 的最近祖先容器
    let target = null;
    for (const b of all) {
      let p = b;
      for (let i = 0; i < 8 && p; i++) {
        const txt = (p.innerText || '').replace(/\\s+/g, ' ');
        if (/Doubao-Seedance-2\\.5/.test(txt) && !/2\\.5-flash/.test(txt)) { target = b; break; }
        p = p.parentElement;
      }
      if (target) break;
    }
    if (!target) return 'not-found (buttons=' + all.length + ')';
    target.click();
    return 'clicked fallback';
  })()
`);
console.log("点击开通:", clicked);
await sleep(4000);
console.log("=== 弹窗/页面状态 ===");
console.log(await ev("document.body.innerText.slice(0, 1800)"));
await shot("activate-dialog");
ws.close();
