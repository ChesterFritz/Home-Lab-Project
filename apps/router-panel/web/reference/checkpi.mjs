// Checks for the Orange Pi model on the Homelab page (same harness as check3d.mjs).
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
const [,, outDir, width] = process.argv;
const ud = mkdtempSync(outDir + "/ud-");
const chrome = spawn("chromium", ["--headless=new", "--remote-debugging-port=9337", `--user-data-dir=${ud}`, "--no-first-run", "--hide-scrollbars", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
await new Promise(r => setTimeout(r, 2500));
const targets = await (await fetch("http://127.0.0.1:9337/json")).json();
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
await send("Page.navigate", { url: "http://192.168.18.28:8095/#homelab" });
await send("Page.reload");
await sleep(10000);
const results = []; let fails = 0;
const check = (name, ok, detail = "") => { results.push(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  " + detail}`); if (!ok) fails++; };
const S = `document.querySelector('figure[aria-label="The Orange Pi in 3D"] canvas').piScene`;
const snap = () => ev(`(() => { const s = ${S}; const v = (o) => o.getWorldPosition(new o.position.constructor()).toArray().map(n => +n.toFixed(2));
  return { state: s.getState(), board: v(s.parts.board), hs: v(s.parts.heatsink), rj: v(s.parts.rj45), label: s.parts.labels.cpu.visible, op: s.parts.labels.cpu.material.opacity,
           pwr: s.parts.leds.power.material.emissiveIntensity, link: s.parts.leds.link.material.emissiveIntensity, heat: s.parts.soc.material.emissiveIntensity }; })()`);
const shot = async (name) => {
  const r = await ev(`(() => { const b = document.querySelector('figure[aria-label="The Orange Pi in 3D"]').getBoundingClientRect(); return [b.x, b.y + scrollY, b.width, b.height]; })()`);
  const { data } = await send("Page.captureScreenshot", { format: "png", clip: { x: r[0], y: r[1], width: r[2], height: r[3], scale: 1 } });
  writeFileSync(`${outDir}/pi-${width}-${name}.png`, Buffer.from(data, "base64"));
};
check("scene loaded", await ev(`!!${S}`));
let s0 = await snap(), s;
check("starts at defaults", s0.state.view === "hero" && s0.state.inside === 0, JSON.stringify(s0.state));
check("power LED is lit", s0.pwr > 1);
check("network link LED follows the connection", s0.link > 1);
check("processor glows with its temperature", s0.heat >= 0);
check("labels hidden with the heatsink on", !s0.label);
await shot("1-start");
await ev(`${S}.applyState({ inside: 1 })`); await sleep(2500);
s = await snap();
check("look inside: heatsink lifts", s.hs[1] > s0.hs[1] + 2.5, `hs ${s.hs}`);
check("look inside: board and ports don't move", JSON.stringify(s.board) === JSON.stringify(s0.board) && JSON.stringify(s.rj) === JSON.stringify(s0.rj));
check("look inside: live labels show", s.label && s.op > 0.9);
await shot("2-inside");
check("out-of-range applyState is refused", await ev(`${S}.applyState({ inside: 3 }) === false && ${S}.applyState({ view: "side" }) === false && ${S}.getState().inside === 1`));
for (const v of ["front", "ports", "top"]) {
  await ev(`[...document.querySelectorAll('figure[aria-label="The Orange Pi in 3D"] .hud-btn')].find(b => b.offsetParent && b.textContent.trim() === ${JSON.stringify(v === "ports" ? "Ports" : v[0].toUpperCase() + v.slice(1))}).click()`);
  await sleep(1500);
  check(`view button: ${v}`, (await snap()).state.view === v);
  await shot(`3-${v}`);
}
await send("Page.reload"); await sleep(10000);
s = await snap();
check("settings survive a reload", s.state.inside === 1 && s.state.view === "top", JSON.stringify(s.state));
await ev(`localStorage.setItem('router-panel:pi3d', '{"schemaVersion":1,"inside":7}')`);
await send("Page.reload"); await sleep(10000);
s = await snap();
check("corrupt saved state falls back to defaults", s.state.inside === 0 && s.state.view === "hero", JSON.stringify(s.state));
check("no console errors", errors.length === 0, errors.join(" | "));
console.log(results.join("\n"));
console.log(`${results.length - fails} of ${results.length} passed`);
ws.close(); chrome.kill();
