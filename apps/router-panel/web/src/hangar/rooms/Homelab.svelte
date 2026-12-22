<script>
  // The Homelab page: five places around one giant robot.
  import { onMount } from "svelte";
  import { get } from "../../lib/api.js";
  import { app } from "../../lib/store.svelte.js";
  import { people, word, plural } from "../data.js";
  import { time } from "../say.js";
  import Chart from "../Chart.svelte";

  let { rail, D, pick = -1 } = $props();
  let visitors = $state(null), visitorsError = $state(""), group = $state("other"), who = $state(null);
  let range = $state("24h"), metric = $state("temp"), hist = $state(null), histRange = $state("");
  let showLog = $state(false), showBoard = $state(false), aimed = $state(null), mark = $state(null);

  const P = $derived(people(visitors));
  const shown = $derived(P?.list.filter((p) => p.group === group) ?? []);
  const unit = $derived(pick >= 0 ? D?.slots[pick] : null);
  const allUp = $derived(D && !D.down.length);

  const headline = $derived(!D ? (app.homelabError ? "Can't reach the Orange Pi" : "Waking up the hangar")
    : !D.trouble.length ? "All systems standing by" : D.trouble.length === 1 ? "One thing needs a look" : `${word(D.trouble.length)} things need a look`);
  const squadLine = $derived(!D ? "Checking the robots" : allUp ? `${word(D.list.length)} on duty, all answering` : D.down.length === 1 ? `${D.down[0].name} is down` : `${word(D.down.length)} robots are down`);
  const visitLine = $derived(!P ? (visitorsError ? "Can't read the visitors" : "Looking for visitors") : P.week.other === 0 ? "Nobody else came by this week" : `${P.week.other} ${P.week.other === 1 ? "person" : "people"} came by this week`);
  const idle = $derived(app.homelabError ? "No answer" : "Waiting");
  $effect(() => {
    rail["homelab/hangar"] = { text: D?.trouble.length ? plural(D.trouble.length, "problem") : D?.up ? `Up ${D.up}` : idle, bad: !!D?.trouble.length, wait: !D };
    rail["homelab/core"] = { text: D?.temp != null ? `${D.temp} °C` : idle, bad: D?.temp >= 75, wait: !D };
    rail["homelab/squad"] = { text: !D ? idle : allUp ? `All ${D.list.length} answering` : `${D.down.length} of ${D.list.length} down`, bad: !!D && !allUp, wait: !D };
    rail["homelab/history"] = { text: D ? plural(D.today, "event") : idle, wait: !D };
    rail["homelab/visitors"] = { text: P ? `${P.week.other} this week` : visitorsError ? "No answer" : "Waiting", wait: !P };
    rail["homelab/sky"] = { text: "", bad: !!D?.failed.length, wait: !D };
  });
  const CHIPS = [[.547, .5], [.545, .626], [.753, .453], [.753, .592]], BAY = [.081, .247, .416, .5875, .753, .916];
  const METRICS = [["temp", "Heat"], ["cpu", "Processor"], ["mem", "Memory"], ["rx", "Network"]], RANGES = [["15m", "15 min"], ["1h", "1 hour"], ["6h", "6 hours"], ["24h", "24 hours"]];
  const GROUPS = [["other", "Others"], ["you", "You"], ["bot", "Bots"]];

  const SPAN = { "15m": 900, "1h": 3600, "6h": 21600, "24h": 86400 };
  const FORMAT = { temp: (v) => `${v.toFixed(1)} °C`, cpu: (v) => `${v.toFixed(0)}%`, mem: (v) => `${v.toFixed(0)}%`, rx: (v) => (v * 8 >= 1e6 ? `${(v * 8 / 1e6).toFixed(1)} Mbps` : `${Math.round(v * 8 / 1e3)} kbps`) };

  // The line on the glass: averaged to about 240 points, scaled to what it did.
  const H = $derived.by(() => {
    const h = histRange === range ? hist : null, sec = SPAN[range], end = h?.t.at(-1) ?? Date.now() / 1000, t0 = end - sec, raw = [], pts = [];
    h?.t.forEach((t, i) => t >= t0 && h[metric][i] != null && raw.push([t, h[metric][i]]));
    const n = Math.max(1, Math.ceil(raw.length / 240));
    for (let i = 0; i < raw.length; i += n) { const c = raw.slice(i, i + n); pts.push([c[c.length >> 1][0], c.reduce((s, p) => s + p[1], 0) / c.length]); }
    const few = pts.length < 2; let lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1]));
    if (metric !== "temp") lo = 0;
    const g = (hi - lo || 1) * .14; hi += g; if (metric === "temp") lo -= g;
    return { lo, hi, rows: few ? [] : pts.map(([t, v]) => ({ x: (t - t0) / sec * 1000, v: [v], t })), axis: [[0, time(t0)], [500, time(t0 + sec / 2)], [1000, "Now"]],
      marks: (D?.events ?? []).filter((v) => v.t > t0 && v.t <= end + 60).map((v) => ({ id: v.id, x: Math.min(980, Math.max(20, (v.t - t0) / sec * 1000)), label: `${v.title}, ${v.clock}` })) };
  });
  const read = $derived.by(() => {
    const r = aimed === null ? null : H.rows[aimed], v = r ? r.v[0] : D?.live?.[metric];
    return v == null ? { v: "", t: "" } : { v: FORMAT[metric](v), t: mark?.label ?? (r ? `at ${time(r.t)}` : "right now") };
  });

  async function loadHistory(r = range) {
    try { const h = await get(`/api/homelab/history?range=${r}`); if (r === range) { hist = h; histRange = r; } } catch { /* the lost-contact line says it */ }
  }
  async function loadVisitors() {
    try { visitors = await get("/api/homelab/visitors"); visitorsError = ""; } catch (e) { visitorsError = e.message; }
  }
  onMount(() => {
    const seen = () => !document.hidden;
    loadVisitors();
    const timers = [setInterval(() => seen() && loadHistory(), 30000), setInterval(() => seen() && loadVisitors(), 60000)];
    return () => timers.forEach(clearInterval);
  });
  $effect(() => { loadHistory(range); });

  const spot = (i, n) => { const a = i * 2.399 + 2.2, r = .3 + .52 * Math.sqrt((i + .6) / n); return [.585 + Math.cos(a) * r * .32, .742 + Math.sin(a) * r * .135]; };
  const HUE = { other: "#ffb23e", you: "#8fe0c8", bot: "#ff7a5c" };
</script>

{#snippet facts(p)}<dl>{#each p.facts as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>{/snippet}

  <section class="pane" data-on="homelab/hangar">
    <h2>{headline}</h2>
    {#if D?.trouble.length}
      <ul class="trouble">{#each D.trouble.slice(0, 3) as t}<li><b>{t.title}</b><span>{t.detail}</span></li>{/each}{#if D.trouble.length > 3}<li><span>And {D.trouble.length - 3} more.</span></li>{/if}</ul>
    {:else if D}
      <p class="hlead">Every service is up and all {D.checks.length} checks passed.</p>
    {:else}
      <p class="hlead">{app.homelabError || "Asking the Orange Pi how it is doing."}</p>
    {/if}
    {#if D}<p class="quiet">{D.backup ? `Last backup ${D.backup}.` : "No backup found."} {D.up ? `The Orange Pi has been on for ${D.up}.` : ""}</p>{/if}
    <button type="button" class="launch" data-launch><span>Launch<small>Go through every check</small></span></button>
  </section>
  {#each [[.672, .262, "core", D?.temp != null ? `${D.temp} °C` : idle, "Health", ""], [.655, .163, "history", D ? plural(D.today, "event") : idle, "History", "lft"], [.2, .68, "visitors", P ? plural(P.week.other, "visitor") : "Visitors", P ? "This week" : idle, ""]] as [u, v, k, a, b, c]}
    <div class="tag" data-on="homelab/hangar" data-plate="hangar" data-u={u} data-v={v}><button type="button" class={"pin " + c} data-go={"homelab/" + k}><span><b>{a}</b><small class="d">{b}</small></span></button></div>
  {/each}

  <section class="pane" data-on="homelab/core">
    <h2 class="temp"><span class="sr">Processor temperature </span>{D?.temp ?? "?"}<small>°C</small></h2>
    <p class="hlead">{D?.feel ?? "Waiting for the first reading."}</p>
    <dl class="rows">
      {#each (showBoard ? D?.board : D?.rows) ?? [] as r (r.name)}<div><dt>{r.name}</dt><dd>{r.text}</dd>{#if r.v != null}<i style:--v={r.v.toFixed(3)}></i>{/if}</div>{/each}
    </dl>
    <button type="button" class="more" onclick={() => (showBoard = !showBoard)}>{showBoard ? "Back to the live numbers" : "About this board"}</button>
  </section>
  {#each CHIPS as [u, v], i}<div class="tag" data-on="homelab/core" data-plate="core" data-u={u} data-v={v}><div class="core-n"><b>{D?.cores[i] != null ? `${Math.round(D.cores[i])}%` : ""}</b><small>Core {i + 1}</small></div></div>{/each}

  <section class="pane squadhead" data-on="homelab/squad">
    <h2>{squadLine}</h2>
    <p class="hlead">Pick one to see it up close.{#if D?.extra.length}{" "}Also here: {D.extra.map((u) => `${u.name} (${u.state.toLowerCase()})`).join(", ")}.{/if}</p>
    <div class="slist">{#each D?.slots ?? [] as u, i}{#if u}<button type="button" data-unit={i}><b>{u.name}</b><small class={u.ok ? "" : "bad"}>{u.ms || u.state}</small></button>{/if}{/each}</div>
  </section>
  {#each BAY as u, i}
    {@const s = D?.slots[i]}
    <div class="tag bays" data-on="homelab/squad" data-plate="squad" data-u={u} data-v=".262">{#if s}<button type="button" class="bay" data-unit={i}><b>{s.name}</b><small class={s.ok ? "" : "bad"}>{s.ms || s.state}</small></button>{/if}</div>
  {/each}
  <section class="pane unit" data-on="unit">
    <div class="kan" lang="ja" aria-hidden="true">{unit?.kanji ?? ""}</div>
    <h2>{unit?.name ?? ""}</h2>
    <p class="hlead">{unit?.desc ?? ""}</p>
    <p class={["quiet", unit && !unit.ok && "bad"]}>{unit ? [unit.state, unit.since && unit.since[0].toLowerCase() + unit.since.slice(1)].filter(Boolean).join(", ") + "." : ""} {unit?.ms ? `Answers in ${unit.ms}.` : ""}</p>
    <nav aria-label="Service">{#if unit?.url}<a class="hbtn main" href={unit.url} target="_blank" rel="noopener">Open {unit.name}</a>{/if}<button type="button" class="hbtn" data-nextunit>Next robot</button><button type="button" class="hbtn" data-back>Back to all</button></nav>
  </section>

  <section class="glass" data-on="homelab/history" aria-label="History">
    <div class="ghead">
      <div><h2>{showLog ? "What happened" : { "15m": "The last 15 minutes", "1h": "The last hour", "6h": "The last 6 hours", "24h": "The last day" }[range]}</h2><div class="now" hidden={showLog}><span>{read.v}</span><small>{read.t}</small></div></div>
      <div class="segs">
        <div class="seg">{#each METRICS as [k, n]}<button type="button" data-press aria-pressed={metric === k && !showLog} onclick={() => { metric = k; showLog = false; }}>{n}</button>{/each}</div>
        <div class="seg">{#each RANGES as [k, n]}<button type="button" data-press aria-pressed={range === k && !showLog} onclick={() => { range = k; showLog = false; }}>{n}</button>{/each}<button type="button" data-press aria-pressed={showLog} onclick={() => (showLog = !showLog)}>Events</button></div>
      </div>
    </div>
    {#if !showLog}<Chart rows={H.rows} top={H.hi} low={H.lo} axis={H.axis} marks={H.marks} drawKey={metric + histRange} label="Chart of the Orange Pi." empty={hist && !H.rows.length ? "No readings for this stretch yet." : ""} onaim={(i) => { aimed = i; mark = null; }} onmark={(m) => (mark = m)} />{/if}
    <ul class="log" hidden={!showLog}>{#each (D?.events ?? []).slice(0, 14) as e (e.id)}<li><b>{e.title}</b><span>{e.ago}</span>{#if e.detail}<span>{e.detail}</span>{/if}</li>{:else}<li><b>Nothing has happened yet.</b></li>{/each}</ul>
  </section>

  <svg class="rings" data-on="homelab/visitors" width="1" height="1" style="overflow:visible" aria-hidden="true"><defs><linearGradient id="sg" x1="0" x2="1"><stop offset="0" stop-color="#ffb23e" stop-opacity="0" /><stop offset="1" stop-color="#ffb23e" stop-opacity=".42" /></linearGradient></defs><ellipse rx="30" ry="30" /><ellipse rx="60" ry="60" /><ellipse rx="88" ry="88" /><path class="sweep" d="M0,0L88,0A88,88 0 0 0 62,-62Z" fill="url(#sg)" /></svg>
  {#each shown.slice(0, 24) as p, i (p.id)}
    {@const [u, v] = spot(i, Math.min(24, shown.length))}
    <div class="tag men" data-on="homelab/visitors" data-plate="table" data-u={u} data-v={v}><button type="button" class="man" style:--c={HUE[p.group]} style:--n={i} data-man={p.id} onclick={() => (who = p.id)} onpointerenter={() => (who = p.id)} onfocus={() => (who = p.id)} aria-pressed={who === p.id} aria-label={`${p.device}, ${p.ago}`}><i></i></button></div>
  {/each}
  <section class="pane" data-on="homelab/visitors">
    <h2>{visitLine}</h2>
    <p class="hlead">{visitorsError && !P ? visitorsError : "Everyone who opened Highlight Recall in the last 30 days."}</p>
    <div class="seg filt">{#each GROUPS as [k, n]}<button type="button" data-press aria-pressed={group === k} onclick={() => { group = k; who = null; }}>{n} {P?.list.filter((p) => p.group === k).length ?? ""}</button>{/each}</div>
    <div class="who">
      {#if shown.find((p) => p.id === who)}
        {@const p = shown.find((x) => x.id === who)}
        <b>{p.device}</b>{p.line}{@render facts(p)}
      {:else if P}
        <span style="color:var(--soft)">{!shown.length ? "Nobody here in the last 30 days." : group === "you" ? "Your Wi-Fi, Tailscale, home internet, or a browser with your sync code." : "Point at a marker on the table to see who it was."}</span>
      {/if}
    </div>
    <ul class="vlist">{#each shown as p (p.id)}<li><details><summary><b>{p.device}</b><span>{p.ago}</span><small>{p.line.replace(/, last one.*/, "")}</small></summary>{@render facts(p)}</details></li>{:else}{#if P}<li>Nobody here in the last 30 days.</li>{/if}{/each}</ul>
  </section>

  <section class="pane done" data-on="homelab/sky">
    <h2 data-verdict>Checking</h2>
    <ul>{#each D?.checks ?? [] as c (c.name)}<li><span>{c.name}</span><span class={c.ok ? "" : "bad"}>{c.text}</span><em lang="ja" class={c.ok ? "" : "no"} aria-label={c.ok ? "passed" : "failed"}>{c.ok ? "良" : "否"}</em></li>{/each}</ul>
    <button type="button" class="hbtn main" data-home>Back to the hangar</button>
  </section>
