const CDP = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const pages = tabs.filter(x => x.type === "page");
const t = pages.find(x => x.url.includes("github.io")) || pages[0];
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
    const c = document.querySelector('.migration-map-canvas');
    if (!c) return 'no canvas';
    const cs = getComputedStyle(c);
    return 'class=' + c.className + '\\ninlineStyle=' + c.getAttribute('style') + '\\nbg=' + cs.backgroundColor + '\\nbgimg=' + cs.backgroundImage.slice(0,80);
  })()
`));
console.log("style 块存在:", await ev(`[...document.querySelectorAll('style')].some(s => s.textContent.includes('概念地图：深色科技风'))`));
ws.close();
