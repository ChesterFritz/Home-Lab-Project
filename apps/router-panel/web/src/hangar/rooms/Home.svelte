<script>
  // Overview: the town at night. How home is doing, the line's traffic, speed tests, the busiest apps,
  // the fibre itself, and Claude.
  import { onMount } from "svelte";
  import { get, post } from "../../lib/api.js";
  import { app, load, poll, toast } from "../../lib/store.svelte.js";
  import { ago, longDuration } from "../../lib/format.js";
  import { christmasOn, greeting, season } from "../../lib/season.svelte.js";
  import { plural, word } from "../data.js";
  import { rate, span, n0, time, day, nice } from "../say.js";
  import Chart from "../Chart.svelte";
  import Ask from "./Ask.svelte";

  let { rail, D, then } = $props();
  let visits = $state(null), router3d = $state(null), noGL = $state(false), dlg = $state();

  onMount(() => {
    const stops = [poll("devices", 20000), poll("apps", 60000), poll("blocking", 60000)];
    if (!app.wifi) load("wifi");
    load("speed");
    const loadVisits = () => get("/api/homelab/visitors").then((r) => (visits = r.summary)).catch(() => {});
    loadVisits();
    const t = setInterval(() => !document.hidden && loadVisits(), 60000);
    return () => { stops.forEach((f) => f()); clearInterval(t); };
  });
  // Watch closely while a test runs, so the result shows up the moment it is in.
  const testing = $derived(!!app.speed?.running);
  $effect(() => { const t = setInterval(() => !document.hidden && load("speed"), testing ? 3000 : 60000); return () => clearInterval(t); });

  const o = $derived(app.overview), last = $derived(o?.traffic?.at(-1));
  const online = $derived(o ? o.wan?.internet?.status === "Connected" : null);
  const on = $derived(app.devices?.devices?.filter((d) => d.online) ?? null);
  const flagged = $derived(app.security?.checks?.filter((c) => c.status === "risk" || c.status === "warn") ?? []);
  const risks = $derived(flagged.filter((c) => c.status === "risk").length);
  const today = $derived(christmasOn() && season.now.getMonth() === 11 && [24, 25].includes(season.now.getDate()));
  const headline = $derived(online === false ? "The internet is down" : risks ? `${word(risks)} thing${risks === 1 ? "" : "s"} to fix` : !o ? (app.error ? "Can't reach the router" : "Checking on home") : today ? "Merry Christmas" : flagged.length ? "Almost all good at home" : "All good at home");
  const summary = $derived.by(() => {
    if (online === false) return "The fiber light is probably red. Check the cable, or call Converge if it stays down.";
    if (!o) return app.error ? "The panel keeps trying. Everything here comes back by itself." : "Reading the router and running the safety checks.";
    const up = longDuration(o.fiber?.link_seconds), c = flagged[0];
    const tail = c ? `${flagged.length === 1 ? "one thing is" : `${flagged.length} things are`} worth a look, starting with ${/^[A-Z][a-z]/.test(c.title) ? c.title[0].toLowerCase() + c.title.slice(1) : c.title}` : app.security ? "nothing needs fixing" : "the safety checks are still running";
    return up ? `The fiber has been up for ${up}, and ${tail}.` : `${tail[0].toUpperCase()}${tail.slice(1)}.`;
  });
  const HOME = [{ name: "Pitaka", sub: "Money manager", href: "http://pitaka.local/" }, { name: "Highlight Recall", sub: "CSA study app", href: "http://recall.local/" }];

  // ── labels on the town ──
  const b = $derived(app.blocking), share = $derived(b?.lookups ? Math.round((b.blocked / b.lookups) * 100) : null);
  const pins = $derived([
    { u: .69, v: .2, to: "wifi/masts", a: "Wi-Fi", b: on ? plural(on.filter((d) => d.connection !== "lan").length, "device") + " on it" : "Two networks" },
    { u: .636, v: .43, to: "homelab/hangar", a: "Homelab", b: D ? (D.trouble.length ? plural(D.trouble.length, "problem") : `${D.temp ?? "?"} °C, all fine`) : app.homelabError ? "No answer" : "Waking up", bad: !!D?.trouble.length, c: "lft" },
    { u: .76, v: .475, to: "security/gate", a: "Security", b: app.security ? `Score ${app.security.score}` : "Checking", bad: risks > 0 },
    { u: .745, v: .78, to: "devices/map", a: on ? plural(on.length, "device") : "Devices", b: "Home right now" },
    { u: .545, v: .735, to: "blocking/shield", a: "Ad blocking", b: !b ? "Checking" : !b.configured ? "Not set up" : app.blockingError || !b.running ? "No answer" : b.on ? (share == null ? "On" : `${share}% stopped`) : b.until ? "Paused" : "Off", bad: !!b?.configured && !b.on, c: "lft" },
  ]);

  // ── what the glass shows: live traffic, speed tests, or the hour of the day ──
  let mode = $state("live"), mins = $state(5), days = $state(7), aimed = $state(null);
  $effect(() => { const t = then["overview/traffic"]; if (t) { mode = t; delete then["overview/traffic"]; } });
  const live = $derived.by(() => {
    const p = o?.traffic ?? [], end = p.at(-1)?.t ?? Date.now() / 1000, t0 = end - mins * 60, r = p.filter((x) => x.t >= t0);
    const vals = r.flatMap((x) => [x.down, x.up]).sort((a, b) => a - b), peak = vals.at(-1) ?? 0, p90 = vals[Math.floor(.9 * (vals.length - 1))] ?? 0;
    const recent = Math.max(0, ...r.slice(-6).flatMap((x) => [x.down, x.up])); // one old spike must not flatten the rest
    const top = nice(Math.max(1e6, Math.max(peak > p90 * 3 ? p90 * 1.8 : peak, recent) * 1.05));
    return { top, clip: r.some((x) => x.down > top), peak: Math.max(0, ...r.map((x) => x.down)), rows: r.length < 2 ? [] : r.map((x, i) => ({ x: (x.t - t0) / (mins * 60) * 1000, v: [x.down, x.up], t: x.t, gap: i && x.t - r[i - 1].t > 15 })), ticks: [[top, rate(top)], [top / 2, rate(top / 2)]], axis: [[0, `${mins} min ago`], [1000, "Now"]] };
  });
  const sp = $derived(app.speed), hist = $derived(sp?.history ?? []), test = $derived(hist.at(-1)), now = $derived(sp?.server_time ?? Date.now() / 1000);
  const capped = $derived(sp?.link && sp.link <= 100), week = $derived(hist.filter((r) => r.t >= now - 7 * 86400));
  const tests = $derived.by(() => {
    const t0 = now - days * 86400, r = hist.filter((x) => x.t >= t0), top = Math.max(capped ? 100 : 10, ...r.flatMap((x) => [x.down, x.up])) * 1.04, gap = (sp?.minutes || 60) * 150;
    const step = top > 400 ? 200 : top > 150 ? 50 : 25, ticks = []; for (let v = step; v <= top; v += step * (top / step > 4 ? 2 : 1)) ticks.push([v, String(v)]);
    return { top, ticks, rows: r.length < 2 ? [] : r.map((x, i) => ({ x: (x.t - t0) / (days * 86400) * 1000, v: [x.down, x.up], r: x, gap: i && x.t - r[i - 1].t > gap })), axis: [0, .5, 1].map((k) => [k * 1000, k === 1 ? "Now" : days === 1 ? time(t0 + k * 86400) : day(t0 + k * days * 86400)]) };
  });
  const HH = (h) => (h % 12 || 12) + (h < 12 ? " am" : " pm");
  const hours = $derived.by(() => {
    const k = Array.from({ length: 24 }, (_, h) => ({ h, n: 0, down: 0, ping: 0 }));
    for (const r of week) { const c = k[new Date(r.t * 1000).getHours()]; c.n++; c.down += r.down; c.ping += r.ping; }
    const f = k.filter((c) => c.n).map((c) => ({ ...c, down: c.down / c.n, ping: c.ping / c.n })), top = Math.max(capped ? 100 : 1, ...f.map((c) => c.down)) * 1.04;
    const slow = f.length >= 6 ? f.reduce((a, c) => (c.down < a.down ? c : a)) : null, fast = f.length >= 6 ? f.reduce((a, c) => (c.down > a.down ? c : a)) : null;
    return { top, slow, fast, ticks: capped ? [[100, "100"], [50, "50"]] : [[nice(top / 2), String(nice(top / 2))]], rows: f.map((c) => ({ x: (c.h + .5) / 24 * 1000, v: [c.down], c })), axis: [[0, "Midnight"], [250, "6 am"], [500, "Noon"], [750, "6 pm"]] };
  });
  const glass = $derived.by(() => {
    if (mode === "live") {
      const r = aimed === null ? last && { v: [last.down, last.up], t: 0 } : live.rows[aimed];
      return { title: "Coming in right now", v: r ? rate(r.v[0]) : "", t: r ? `${rate(r.v[1])} up${r.t ? `, ${time(r.t, true)}` : ""}` : "", foot: live.rows.length ? `Peak ${rate(live.peak)}.${live.clip ? " One spike goes over the top. Point at it to read it." : ""}` : "" };
    }
    if (mode === "tests") {
      const r = aimed === null ? test : tests.rows[aimed]?.r;
      return { title: "Speed tests", v: r ? `${n0(r.down)} Mbps` : "", t: r ? `${n0(r.up)} up, ${n0(r.ping)} ms, ${aimed === null ? ago(r.t) : `${day(r.t)} ${time(r.t)}`}` : "", foot: r?.manual ? "This one was run by hand." : "" };
    }
    const c = aimed === null ? null : hours.rows[aimed]?.c, { slow, fast } = hours;
    return { title: "Download by hour, last 7 days", v: c ? `${n0(c.down)} Mbps` : slow && fast && fast.down - slow.down > 3 ? HH(slow.h) : slow ? "Steady" : "Not yet",
      t: c ? `around ${HH(c.h)}, ${n0(c.ping)} ms, ${plural(c.n, "test")}` : slow && fast && fast.down - slow.down > 3 ? `is the slowest, ${n0(slow.down)} Mbps. ${HH(fast.h)} is the fastest, ${n0(fast.down)}.` : slow ? "about the same at every hour" : "needs tests from 6 different hours", foot: "" };
  });

  // ── speed test ──
  let starting = $state(false);
  async function runTest() { starting = true; try { toast((await post("/api/speed/run")).note); await load("speed"); } catch (e) { toast(e.message, "error"); } starting = false; }
  const avg = (k) => (week.length ? week.reduce((s, r) => s + r[k], 0) / week.length : null);
  function than(k, unit, up) {
    const a = avg(k); if (a == null || week.length < 4 || !test) return "";
    const d = test[k] - a; if (Math.abs(d) < Math.max(a * .08, unit === "ms" ? 2 : 1)) return "about usual";
    return `${(d > 0) === up ? "better" : "worse"} than the usual ${n0(a)}`;
  }
  const every = $derived(!sp?.minutes ? "Scheduled tests are off." : `The Orange Pi measures every ${sp.minutes % 60 ? `${sp.minutes} minutes` : sp.minutes === 60 ? "hour" : `${sp.minutes / 60} hours`}${test?.server ? ` against Cloudflare ${test.server}` : ""}.`);

  const apps = $derived(app.apps?.apps ?? []), appMax = $derived(Math.max(1, ...apps.map((a) => a.lookups)));
  const rx = $derived(o?.fiber?.rx_dbm), rxWord = $derived(rx == null ? "" : rx < -25 ? "weak" : rx < -23 ? "low" : rx > -10 ? "too strong" : "healthy");
  async function show3d() { noGL = false; dlg.showModal(); router3d ??= (await import("../../components/Router3D.svelte")).default; }
  let open3d = $state(false);

  $effect(() => {
    rail["overview/home"] = { text: online === false ? "Offline" : on ? `${on.length} online` : "Checking", bad: online === false || risks > 0, wait: !o };
    rail["overview/traffic"] = { text: last ? rate(last.down) : "Waiting", bad: online === false, wait: !o };
    rail["overview/speed"] = { text: sp?.running ? "Testing" : test ? `${n0(test.down)} Mbps` : sp ? "No tests yet" : "Waiting", bad: !!sp?.last_error, wait: !sp };
    rail["overview/apps"] = { text: apps[0]?.name ?? (app.apps ? "Quiet" : "Waiting") };
    rail["overview/line"] = { text: online === false ? "Down" : rx != null ? rxWord[0].toUpperCase() + rxWord.slice(1) : o ? "No reading" : "Waiting", bad: online === false || (!!rxWord && rxWord !== "healthy"), wait: !o };
    rail["overview/ask"] = { text: "Claude" };
  });
</script>

<section class="pane" data-on="overview/home">
  <h2>{headline}</h2>
  <p class="flow"><b>{last ? rate(last.down) : ""}</b><span>{last ? `down, ${rate(last.up)} up` : ""}</span></p>
  <p class="hlead">{summary}</p>
  {#if christmasOn()}<p class="quiet">{greeting()}.</p>{/if}
  <ul class="homeapps">
    {#each HOME as a}<li><a href={a.href} target="_blank" rel="noopener"><b>{a.name}</b><span>{a.sub}</span></a></li>{/each}
  </ul>
  {#if visits}<p class="quiet"><button type="button" class="more" data-go="homelab/visitors">{visits.others.week ? `${plural(visits.others.week, "other visitor")}` : "No other visitors"} on Highlight Recall this week</button></p>{/if}
</section>
<!-- the fibre: light runs down the hill, faster when more comes in -->
<svg class="wires" data-on="overview/home" aria-hidden="true" style:--s={`${last ? Math.max(.5, 3.4 - Math.log10(Math.max(1e4, last.down)) * .42) : 4}s`}>
  {#each [".612,.492 .575,.575 .533,.655", ".62,.5 .59,.565 .555,.63", ".674,.5 .655,.565 .638,.605"] as l, i}<path data-line={l} data-plate="town" style:--n={i} />{/each}
</svg>
{#each pins as p (p.to)}
  <div class="tag" data-on="overview/home" data-plate="town" data-u={p.u} data-v={p.v}><button type="button" class={"pin " + (p.c ?? "")} data-go={p.to}><span><b>{p.a}</b><small class={p.bad ? "bad" : ""}>{p.b}</small></span></button></div>
{/each}

<section class="glass" data-on="overview/traffic" aria-label="Traffic">
  <div class="ghead">
    <div><h2>{glass.title}</h2><div class="now">{glass.v}<small>{glass.t}</small></div></div>
    <div class="segs">
      <div class="seg">{#each [["live", "Live"], ["tests", "Tests"], ["hours", "By hour"]] as [k, n]}<button type="button" aria-pressed={mode === k} onclick={() => { mode = k; aimed = null; }}>{n}</button>{/each}</div>
      <div class="seg">
        {#if mode === "live"}{#each [5, 15] as m}<button type="button" aria-pressed={mins === m} onclick={() => { mins = m; aimed = null; }}>{m} min</button>{/each}
        {:else if mode === "tests"}{#each [[1, "24 hours"], [7, "7 days"], [30, "30 days"]] as [d, n]}<button type="button" aria-pressed={days === d} onclick={() => { days = d; aimed = null; }}>{n}</button>{/each}{/if}
      </div>
    </div>
  </div>
  {#if mode === "live"}<Chart rows={live.rows} top={live.top} ticks={live.ticks} axis={live.axis} drawKey={"live" + mins + !!live.rows.length} label="Download and upload over the last minutes." empty="Collecting traffic. Give it a few seconds." onaim={(i) => (aimed = i)} />
  {:else if mode === "tests"}<Chart rows={tests.rows} top={tests.top} ticks={tests.ticks} axis={tests.axis} drawKey={"tests" + days + !!hist.length} label="Speed test history." empty="The line fills in as tests run." onaim={(i) => (aimed = i)} />
  {:else}<Chart rows={hours.rows} kind="bars" width={30} top={hours.top} ticks={hours.ticks} axis={hours.axis} drawKey={"hours" + !!hist.length} label="Average download for each hour of the day." empty="No tests yet." onaim={(i) => (aimed = i)} />{/if}
  <p class="gfoot">{#if mode !== "hours"}<i class="k1"></i>Download<i class="k2"></i>Upload{/if}<span>{glass.foot}</span></p>
</section>

<section class="pane" data-on="overview/speed">
  <h2 class="temp">{sp?.running ? "Go" : test ? n0(test.down) : "?"}<small>{sp?.running ? "" : "Mbps"}</small></h2>
  <p class="hlead">{sp?.running ? "Testing now. It takes about 20 seconds." : test ? `Download, measured ${ago(test.t)}. ${than("down", "", true) ? `That is ${than("down", "", true)}.` : ""}` : sp ? "No tests yet. The first one runs within the hour, or start one now. Each test moves about 130 MB." : "Loading the last test."}</p>
  {#if sp?.last_error}<p class="quiet bad">Last test failed: {sp.last_error}</p>{/if}
  {#if test}<dl class="rows">
    {#each [["Upload", "up", "Mbps", true], ["Ping", "ping", "ms", false], ["Jitter", "jitter", "ms", false]] as [n, k, u, up]}<div><dt>{n}</dt><dd>{n0(test[k])} {u}{than(k, u, up) ? `, ${than(k, u, up)}` : ""}</dd></div>{/each}
  </dl>{/if}
  <div class="acts"><button type="button" class="launch" onclick={runTest} disabled={starting || sp?.running}><span>{sp?.running ? "Testing" : "Run a test"}</span></button><button type="button" class="hbtn" data-go="overview/traffic" data-then="tests">Every test</button></div>
  <p class="quiet small">{every}{capped ? ` Its network port is ${sp.link} Mbps, so results stop near 94 even on a faster plan.` : ""}</p>
</section>

<section class="pane" data-on="overview/apps">
  <h2>Busiest this hour</h2>
  {#if apps.length}
    <dl class="rows">{#each apps.slice(0, 6) as a}<div title={a.devices.join(", ")}><dt class="ink">{a.name}</dt><dd>{Math.round(a.share * 100)}%</dd><i style:--v={(a.lookups / appMax).toFixed(3)}></i></div>{/each}</dl>
    <p class="quiet small">The router can't count traffic per app, so this ranks how often devices at home looked up each app's servers. A sign of use, not megabytes.</p>
  {:else}<p class="hlead">{app.apps ? "No app traffic seen in the last hour." : "Asking the ad blocker what it has seen."}</p>{/if}
</section>

<section class="pane" data-on="overview/line">
  <h2>{online === false ? "The line is down" : "The line to outside"}</h2>
  <dl class="rows scroll">
    {#each [["Internet", o?.wan?.internet?.status ?? "No data", online === false], ["Fiber signal", rx != null ? `${rx} dBm, ${rxWord}` : "No data", rxWord && rxWord !== "healthy"], ["Fiber up for", span(o?.fiber?.link_seconds)], ["Address", o?.wan?.internet?.ip || "No data"], ["Public address", o?.public?.ip || "No data"], ["Provider DNS", o?.wan?.internet?.dns?.join(", ") || "No data"], ["Router", o?.system ? `${o.system.cpu}% busy, memory ${o.system.memory}%` : "No data"], ["Firmware", o?.system?.firmware ?? "No data"]] as [k, v, bad]}<div><dt>{k}</dt><dd class={bad ? "bad" : ""}>{v}</dd></div>{/each}
  </dl>
  {#if o?.wan?.cgnat}<p class="quiet small">Your provider shares one public address (CGNAT), so port forwards can't be reached from outside. Use Tailscale.</p>{/if}
  <button type="button" class="more" onclick={() => { open3d = true; show3d(); }}>See the router in 3D</button>
</section>

<Ask on="overview/ask" />

<dialog class="model" bind:this={dlg} aria-label="The router in 3D" onclose={() => (open3d = false)}>
  {#if open3d}
    {#if noGL}<p class="hlead">This browser can't draw 3D, so the model can't show here.</p>
    {:else if router3d}{@const R = router3d}<R online={online !== false} down={last?.down} up={last?.up} bands={o?.bands} lan={on?.filter((d) => d.connection === "lan").length ?? 0} onfallback={() => (noGL = true)} />{/if}
  {/if}
  <button type="button" class="hbtn" onclick={() => dlg.close()}>Close</button>
</dialog>
