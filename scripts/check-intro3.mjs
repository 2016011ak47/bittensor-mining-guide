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
    const iv = document.querySelector('#intro-view');
    const card = document.querySelector('.intro-card');
    const h1 = document.querySelector('#intro-title');
    if (!iv) return 'no intro-view';
    const cs = getComputedStyle(iv);
    const r = iv.getBoundingClientRect();
    const out = ['intro-view rect=' + Math.round(r.width) + 'x' + Math.round(r.height) + ' display=' + cs.display + ' opacity=' + cs.opacity + ' pos=' + cs.position];
    if (card) { const cr = card.getBoundingClientRect(); const ccs = getComputedStyle(card); out.push('card rect=' + Math.round(cr.width) + 'x' + Math.round(cr.height) + ' bg=' + ccs.backgroundColor + ' color=' + ccs.color + ' opacity=' + ccs.opacity + ' z=' + ccs.zIndex + ' vis=' + ccs.visibility); }
    if (h1) out.push('h1 text=' + h1.textContent + ' color=' + getComputedStyle(h1).color);
    return out.join('\\n');
  })()
`));
ws.close();
