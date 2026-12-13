const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const t = tabs.find((x) => x.type === "page" && x.url.includes("github.io"));
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const send = (m, p = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.value; };
await new Promise((r) => (ws.onopen = r));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); } };
await send("Runtime.enable");
await sleep(500);
console.log(await ev(`
  (() => {
    const img = document.querySelector('.panorama-fallback img');
    if (!img) return 'no img';
    const r = img.getBoundingClientRect();
    const cs = getComputedStyle(img);
    return 'src=' + img.currentSrc + '\\nnatural=' + img.naturalWidth + 'x' + img.naturalHeight +
      '\\nrect=' + Math.round(r.width) + 'x' + Math.round(r.height) +
      '\\ncss: display=' + cs.display + ' opacity=' + cs.opacity + ' objectFit=' + cs.objectFit + ' visibility=' + cs.visibility;
  })()
`));
console.log("样式:", await ev(`
  (() => {
    const out = [];
    for (const sh of document.styleSheets) {
      try { for (const r of sh.cssRules) { if (r.cssText && r.cssText.includes('panorama-fallback')) out.push(r.cssText.slice(0, 300)); } } catch (e) {}
    }
    return out.join('\\n') || '无相关样式';
  })()
`));
ws.close();
