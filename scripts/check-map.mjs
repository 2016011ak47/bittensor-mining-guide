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
console.log("map svg 内容:", await ev(`
  (() => {
    const svg = document.querySelector('.migration-map-canvas svg');
    if (!svg) return 'no svg';
    const kids = [...svg.children].map(c => c.tagName + '|' + (typeof c.className === 'string' ? c.className : (c.getAttribute('class')||'')) + '|fill=' + (c.getAttribute('fill')||'') + '|stroke=' + (c.getAttribute('stroke')||''));
    return kids.slice(0, 8).join('\\n');
  })()
`));
console.log("canvas bg:", await ev(`getComputedStyle(document.querySelector('.migration-map-canvas')).backgroundColor`));
ws.close();
