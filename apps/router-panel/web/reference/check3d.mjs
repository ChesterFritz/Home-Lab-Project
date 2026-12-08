// Runs the brief's checks against the live panel and screenshots the hero in each state.
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
const [,, outDir, width] = process.argv;
const ud = mkdtempSync(outDir + "/ud-");
const chrome = spawn("chromium", ["--headless=new", "--remote-debugging-port=9336", `--user-data-dir=${ud}`, "--no-first-run", "--hide-scrollbars", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
await new Promise(r => setTimeout(r, 2500));
const targets = await (await fetch("http://127.0.0.1:9336/json")).json();
const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = {}; const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending[d.id]) { pending[d.id](d.result); delete pending[d.id]; }
  if (d.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(d.params.exceptionDetails).slice(0, 300));
  if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type)) errors.push(d.params.type + " " + JSON.stringify(d.params.args.map(a => a.value ?? a.description)).slice(0, 300)); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
await send("Runtime.enable");
await send("Network.setCookie", { name: "rp_session", value: process.env.TOK, domain: "192.168.18.28", path: "/" });
const mobile = +width < 600;
await send("Emulation.setDeviceMetricsOverride", { width: +width, height: 1000, deviceScaleFactor: mobile ? 2 : 1.25, mobile });
await send("Page.navigate", { url: "http://192.168.18.28:8095/#overview" });
await sleep(9000);
const shot = async (name) => {
  const r = await ev(`(() => { const b = document.querySelector('figure[aria-label="The router in 3D"]').getBoundingClientRect(); return [b.x, b.y + scrollY, b.width, b.height]; })()`);
  const { data } = await send("Page.captureScreenshot", { format: "png", clip: { x: r[0], y: r[1], width: r[2], height: r[3], scale: 1 } });
  writeFileSync(`${outDir}/c-${width}-${name}.png`, Buffer.from(data, "base64"));
};
const S = `document.querySelector('canvas[role=img]').routerScene`;
const results = [];
const check = (name, ok, info = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  (" + info + ")" : ""}`);
const setRange = (i, v) => ev(`(() => { const r = document.querySelectorAll('input.range')[${i}]; r.value = ${v}; r.dispatchEvent(new Event('input', { bubbles: true })); })()`);
const click = (text) => ev(`[...document.querySelectorAll('figure button')].find(b => b.textContent.trim() === ${JSON.stringify(text)}).click()`);
const snap = () => ev(`(() => { const s = ${S}; const v = (o) => { o.updateWorldMatrix(true, false); const p = o.getWorldPosition(new o.position.constructor()); return [p.x, p.y, p.z].map(n => +n.toFixed(3)); };
  return { state: s.getState(), body: v(s.parts.body), cover: v(s.parts.cover), hinges: s.parts.antennas.map(v), rot: s.parts.antennas.map(a => +a.rotation.x.toFixed(3)), cam: v(document.querySelector('canvas[role=img]').routerScene && s.parts.body.parent.parent.children.find(c => c.isCamera) || s.parts.body) }; })()`);

check("scene loaded", await ev(`!!${S}`));
await shot("1-start");
const s0 = await snap();
for (const deg of [0, 45, 90]) {
  await setRange(0, deg); await sleep(2500);
  const s = await snap();
  check(`antenna ${deg}°: hinges stay on their pivots`, JSON.stringify(s.hinges) === JSON.stringify(s0.hinges));
  check(`antenna ${deg}°: body and cover don't move`, JSON.stringify(s.body) === JSON.stringify(s0.body) && JSON.stringify(s.cover) === JSON.stringify(s0.cover));
  check(`antenna ${deg}°: rotation matches`, Math.abs(s.rot[0] + (90 - deg) * Math.PI / 180) < 0.01, `rot ${s.rot[0]}`);
  if (deg === 45) await shot("2-antenna45");
}
await setRange(0, 999); await sleep(300);
check("antenna slider clamps to 90", (await snap()).state.antennaDeg === 90);
check("out-of-range applyState is refused", await ev(`${S}.applyState({ antennaDeg: 400 }) === false && ${S}.getState().antennaDeg === 90`));
check("bad schema is refused", await ev(`${S}.applyState({ schemaVersion: 2 }) === false`));
await setRange(1, 1); await sleep(1400);
let s = await snap();
check("look inside: antennas stay on the body", JSON.stringify(s.hinges) === JSON.stringify(s0.hinges));
check("look inside: cover lifted", s.cover[1] > s0.cover[1] + 3, `cover y ${s.cover[1]}`);
await shot("3-inside");
await setRange(0, 30); await sleep(1200);
check("antenna change keeps cover open", (await snap()).state.inside === 1);
await click("Ports"); await sleep(1200); await shot("4-ports");
check("Ports view sets state", (await snap()).state.view === "back");
await click("Top"); await sleep(1200); await shot("5-top");
// persistence: reload and expect the same settings
await send("Page.reload"); await sleep(9000);
s = await snap();
check("settings survive a reload", s.state.antennaDeg === 30 && s.state.inside === 1 && s.state.view === "top", JSON.stringify(s.state));
await click("Reset"); await sleep(1400);
s = await snap();
check("Reset restores defaults", s.state.antennaDeg === 90 && s.state.inside === 0 && s.state.view === "hero", JSON.stringify(s.state));
await shot("6-reset");
// a corrupt saved value is ignored
await ev(`localStorage.setItem('router-panel:3d', '{"schemaVersion":1,"antennaDeg":-5}')`);
await send("Page.reload"); await sleep(9000);
s = await snap();
check("corrupt saved state falls back to defaults", s.state.antennaDeg === 90 && s.state.view === "hero");
check("no console errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
ws.close(); chrome.kill();
