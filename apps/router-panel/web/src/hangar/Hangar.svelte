<script>
  // The Homelab page: five places around one giant robot. This file holds the words and live
  // numbers; engine.js moves the camera and handles keys, sound and the launch.
  import { onMount, tick, untrack } from "svelte";
  import { get } from "../lib/api.js";
  import { app, load, poll } from "../lib/store.svelte.js";
  import { ago } from "../lib/format.js";
  import { PLACES, shape, people, word, plural } from "./data.js";
  import { createHangar } from "./engine.js";
  import hangarArt from "./art/hangar.webp";
  import "./hangar.css";

  let { sections = [] } = $props();
  let root, engine = $state(null);
  let visitors = $state(null), visitorsError = $state(""), group = $state("other"), who = $state(null);
  let range = $state("24h"), metric = $state("temp"), hist = $state(null), histRange = $state("");
  let showLog = $state(false), showBoard = $state(false), pick = $state(-1), menu = $state(false), clock = $state(Date.now());

  const D = $derived(shape(app.homelab));
  const P = $derived(people(visitors));
  const shown = $derived(P?.list.filter((p) => p.group === group) ?? []);
  const unit = $derived(pick >= 0 ? D?.slots[pick] : null);
  const age = $derived(app.updated.homelab ? clock / 1000 - app.updated.homelab : 0);
  const lost = $derived(app.homelabError && D ? `Lost contact with the Orange Pi. Last reading ${ago(app.updated.homelab)}.` : D && age > 45 ? `These numbers are from ${ago(app.updated.homelab)}.` : "");
  const allUp = $derived(D && !D.down.length);

  const headline = $derived(!D ? (app.homelabError ? "Can't reach the Orange Pi" : "Waking up the hangar")
    : !D.trouble.length ? "All systems standing by" : D.trouble.length === 1 ? "One thing needs a look" : `${word(D.trouble.length)} things need a look`);
  const squadLine = $derived(!D ? "Checking the robots" : allUp ? `${word(D.list.length)} on duty, all answering` : D.down.length === 1 ? `${D.down[0].name} is down` : `${word(D.down.length)} robots are down`);
  const visitLine = $derived(!P ? (visitorsError ? "Can't read the visitors" : "Looking for visitors") : P.week.other === 0 ? "Nobody else came by this week" : `${P.week.other} ${P.week.other === 1 ? "person" : "people"} came by this week`);
  const idle = $derived(app.homelabError ? "No answer" : "Waiting");
  const value = $derived({
    hangar: { text: D?.trouble.length ? plural(D.trouble.length, "problem") : D?.up ? `Up ${D.up}` : idle, bad: !!D?.trouble.length },
    core: { text: D?.temp != null ? `${D.temp} °C` : idle, bad: D?.temp >= 75 },
    squad: { text: !D ? idle : allUp ? `All ${D.list.length} answering` : `${D.down.length} of ${D.list.length} down`, bad: D && !allUp },
    history: { text: D ? plural(D.today, "event") : idle },
    visitors: { text: P ? `${P.week.other} this week` : visitorsError ? "No answer" : "Waiting" },
  });
  const CHIPS = [[.547, .5], [.545, .626], [.753, .453], [.753, .592]], BAY = [.081, .247, .416, .5875, .753, .916];
  const METRICS = [["temp", "Heat"], ["cpu", "Processor"], ["mem", "Memory"], ["rx", "Network"]], RANGES = [["15m", "15 min"], ["1h", "1 hour"], ["6h", "6 hours"], ["24h", "24 hours"]];
  const GROUPS = [["other", "Others"], ["you", "You"], ["bot", "Bots"]];

  async function loadHistory(r = range) {
    try { const h = await get(`/api/homelab/history?range=${r}`); if (r === range) { hist = h; histRange = r; } } catch { /* the lost-contact line says it */ }
  }
  async function loadVisitors() {
    try { visitors = await get("/api/homelab/visitors"); visitorsError = ""; } catch (e) { visitorsError = e.message; }
  }
  onMount(() => {
    const seen = () => !document.hidden;
    const stop = poll("homelab", 5000);
    loadVisitors();
    const timers = [setInterval(() => seen() && loadHistory(), 30000), setInterval(() => seen() && loadVisitors(), 60000), setInterval(() => (clock = Date.now()), 5000)];
    const demo = import.meta.env.MODE === "demo"; // lets the test scripts read the canvas and the sound log
    engine = createHangar(root, {
      sections, keep: demo,
      onpick: (i) => (pick = i), onmenu: (v) => (menu = v), onwho: (id) => (who = id),
      refresh: async () => { await load("homelab"); await tick(); },
    });
    if (demo) window.__hangar = engine;
    return () => { stop(); timers.forEach(clearInterval); engine.destroy(); };
  });
  $effect(() => { loadHistory(range); });
  // Hand the engine fresh numbers once the page has drawn its own labels.
  $effect(() => { if (engine && D) { const d = D; tick().then(() => untrack(() => engine.update(d))); } });
  $effect(() => { if (engine) { shown; tick().then(() => engine.tags()); } });
  $effect(() => { if (engine) engine.chart({ hist: histRange === range ? hist : null, metric, range, events: D?.events ?? [], live: D?.live ?? null, open: !showLog }); });

  const spot = (i, n) => { const a = i * 2.399 + 2.2, r = .3 + .52 * Math.sqrt((i + .6) / n); return [.585 + Math.cos(a) * r * .32, .742 + Math.sin(a) * r * .135]; };
  const HUE = { other: "#ffb23e", you: "#8fe0c8", bot: "#ff7a5c" };
</script>

{#snippet facts(p)}<dl>{#each p.facts as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>{/snippet}

<div class="hg" bind:this={root} data-cold data-at="hangar">
  <canvas aria-hidden="true"></canvas>
  <div class="fallback" style:background-image={`url(${hangarArt})`} hidden></div>
  <div class="shade"></div>

  <header class="top">
    <button type="button" class="menu" aria-expanded={menu} data-menu>Menu</button>
    <nav aria-label="Home Network pages" class={menu ? "open" : ""}>
      {#each sections as s}<a href={"#" + s.id} aria-current={s.id === "homelab" ? "page" : undefined}>{s.label}{#if s.badge}<sup aria-label={`${s.badge} need attention`}>{s.badge}</sup>{/if}</a>{/each}
    </nav>
    <div class="tools">
      <button type="button" class="tool" data-find aria-label="Find anything"><kbd>/</kbd><span>Find</span></button>
      <button type="button" class="tool" data-snd aria-label="Sound" aria-pressed="false"><span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="lbl">Sound off</span></button>
      <button type="button" class="tool" data-still aria-label="Pause motion" aria-pressed="false"><svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><path d="M2 1h3v14H2zM9 1h3v14H9z" fill="currentColor" /></svg><span class="lbl">Pause motion</span></button>
    </div>
  </header>
  {#if lost}<p class="lost" role="status">{lost}</p>{/if}

  <main>
    <section class="pane" data-on="hangar">
      <h1>{headline}</h1>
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
      <div class="tag" data-on="hangar" data-plate="hangar" data-u={u} data-v={v}><button type="button" class={"pin " + c} data-go={k}><span><b>{a}</b><small class="d">{b}</small></span></button></div>
    {/each}

    <section class="pane" data-on="core">
      <h2 class="temp"><span class="sr">Processor temperature </span>{D?.temp ?? "?"}<small>°C</small></h2>
      <p class="hlead">{D?.feel ?? "Waiting for the first reading."}</p>
      <dl class="rows">
        {#each (showBoard ? D?.board : D?.rows) ?? [] as r (r.name)}<div><dt>{r.name}</dt><dd>{r.text}</dd>{#if r.v != null}<i style:--v={r.v.toFixed(3)}></i>{/if}</div>{/each}
      </dl>
      <button type="button" class="more" onclick={() => (showBoard = !showBoard)}>{showBoard ? "Back to the live numbers" : "About this board"}</button>
    </section>
    {#each CHIPS as [u, v], i}<div class="tag" data-on="core" data-plate="core" data-u={u} data-v={v}><div class="core-n"><b>{D?.cores[i] != null ? `${Math.round(D.cores[i])}%` : ""}</b><small>Core {i + 1}</small></div></div>{/each}

    <section class="pane squadhead" data-on="squad">
      <h2>{squadLine}</h2>
      <p class="hlead">Pick one to see it up close.{#if D?.extra.length}{" "}Also here: {D.extra.map((u) => `${u.name} (${u.state.toLowerCase()})`).join(", ")}.{/if}</p>
      <div class="slist">{#each D?.slots ?? [] as u, i}{#if u}<button type="button" data-unit={i}><b>{u.name}</b><small class={u.ok ? "" : "bad"}>{u.ms || u.state}</small></button>{/if}{/each}</div>
    </section>
    {#each BAY as u, i}
      {@const s = D?.slots[i]}
      <div class="tag bays" data-on="squad" data-plate="squad" data-u={u} data-v=".262">{#if s}<button type="button" class="bay" data-unit={i}><b>{s.name}</b><small class={s.ok ? "" : "bad"}>{s.ms || s.state}</small></button>{/if}</div>
    {/each}
    <section class="pane unit" data-on="unit">
      <div class="kan" lang="ja" aria-hidden="true">{unit?.kanji ?? ""}</div>
      <h2>{unit?.name ?? ""}</h2>
      <p class="hlead">{unit?.desc ?? ""}</p>
      <p class={["quiet", unit && !unit.ok && "bad"]}>{unit ? [unit.state, unit.since && unit.since[0].toLowerCase() + unit.since.slice(1)].filter(Boolean).join(", ") + "." : ""} {unit?.ms ? `Answers in ${unit.ms}.` : ""}</p>
      <nav aria-label="Service">{#if unit?.url}<a class="hbtn main" href={unit.url} target="_blank" rel="noopener">Open {unit.name}</a>{/if}<button type="button" class="hbtn" data-nextunit>Next robot</button><button type="button" class="hbtn" data-back>Back to all</button></nav>
    </section>

    <section class="glass" data-on="history" aria-label="History">
      <div class="ghead">
        <div><h2>{showLog ? "What happened" : { "15m": "The last 15 minutes", "1h": "The last hour", "6h": "The last 6 hours", "24h": "The last day" }[range]}</h2><div class="now" hidden={showLog}><span data-now></span><small data-when></small></div></div>
        <div class="segs">
          <div class="seg">{#each METRICS as [k, n]}<button type="button" data-press aria-pressed={metric === k && !showLog} onclick={() => { metric = k; showLog = false; }}>{n}</button>{/each}</div>
          <div class="seg">{#each RANGES as [k, n]}<button type="button" data-press aria-pressed={range === k && !showLog} onclick={() => { range = k; showLog = false; }}>{n}</button>{/each}<button type="button" data-press aria-pressed={showLog} onclick={() => (showLog = !showLog)}>Events</button></div>
        </div>
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="plot" tabindex="0" role="group" aria-label="Chart. Use the left and right arrow keys to read values." hidden={showLog}>
        <svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="ag" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffb23e" stop-opacity=".34" /><stop offset="1" stop-color="#ffb23e" stop-opacity="0" /></linearGradient></defs><path class="grid" d="M0,75H1000M0,150H1000M0,225H1000M0,300H1000" /><path class="area" /><path class="trace" pathLength="1" /></svg>
        <div data-evts></div><div class="cur" hidden><i></i></div><p class="nochart" hidden>No readings for this stretch yet.</p><div class="axis"></div>
      </div>
      <ul class="log" hidden={!showLog}>{#each (D?.events ?? []).slice(0, 14) as e (e.id)}<li><b>{e.title}</b><span>{e.ago}</span>{#if e.detail}<span>{e.detail}</span>{/if}</li>{:else}<li><b>Nothing has happened yet.</b></li>{/each}</ul>
    </section>

    <svg class="rings" data-on="visitors" width="1" height="1" style="overflow:visible" aria-hidden="true"><defs><linearGradient id="sg" x1="0" x2="1"><stop offset="0" stop-color="#ffb23e" stop-opacity="0" /><stop offset="1" stop-color="#ffb23e" stop-opacity=".42" /></linearGradient></defs><ellipse rx="30" ry="30" /><ellipse rx="60" ry="60" /><ellipse rx="88" ry="88" /><path class="sweep" d="M0,0L88,0A88,88 0 0 0 62,-62Z" fill="url(#sg)" /></svg>
    {#each shown.slice(0, 24) as p, i (p.id)}
      {@const [u, v] = spot(i, Math.min(24, shown.length))}
      <div class="tag men" data-on="visitors" data-plate="table" data-u={u} data-v={v}><button type="button" class="man" style:--c={HUE[p.group]} style:--n={i} data-man={p.id} aria-pressed={who === p.id} aria-label={`${p.device}, ${p.ago}`}><i></i></button></div>
    {/each}
    <section class="pane" data-on="visitors">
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

    <section class="pane done" data-on="sky">
      <h2 data-verdict>Checking</h2>
      <ul>{#each D?.checks ?? [] as c (c.name)}<li><span>{c.name}</span><span class={c.ok ? "" : "bad"}>{c.text}</span><em lang="ja" class={c.ok ? "" : "no"} aria-label={c.ok ? "passed" : "failed"}>{c.ok ? "良" : "否"}</em></li>{/each}</ul>
      <button type="button" class="hbtn main" data-home>Back to the hangar</button>
    </section>
  </main>

  <div class="flare" aria-hidden="true"><i></i></div><div class="word" lang="ja" aria-hidden="true"></div><div class="siren"></div><p class="sub" aria-hidden="true"></p><div class="sr" aria-live="polite" data-live></div>
  <nav class="rail" aria-label="Homelab">
    <div class="mark"></div>
    {#each PLACES as p, i}<button type="button" class="go" data-go={p.id}><kbd aria-hidden="true">{i + 1}</kbd><b>{p.name}</b><span class={value[p.id].bad ? "bad" : ""}>{value[p.id].text}</span></button>{/each}
    <button type="button" class="launch" data-launch><span>Launch<small>Go through every check</small></span></button>
  </nav>
  <section class="cold"><h1>The Orange Pi is asleep</h1><p>Wake it up. It sounds better loud.</p><div><button type="button" class="launch" data-power><span>Power on</span></button><button type="button" class="hbtn" data-hush>Power on quietly</button></div></section>
  <!-- svelte-ignore a11y_media_has_caption -->
  <div class="film" role="dialog" aria-label="Launch film" hidden><video playsinline preload="none"></video><button type="button" class="hbtn" data-skip>Skip</button></div>
  <dialog class="find" aria-label="Find anything"><input type="text" placeholder="Go to, open or switch" role="combobox" aria-expanded="true" aria-controls="hg-fl" aria-label="Find a page, service or setting" autocomplete="off" spellcheck="false" /><ul id="hg-fl" role="listbox"></ul><div class="keys"><kbd>1</kbd> to <kbd>5</kbd> jump, <kbd>←</kbd> <kbd>→</kbd> step, <kbd>L</kbd> launch, <kbd>M</kbd> sound</div></dialog>
</div>
