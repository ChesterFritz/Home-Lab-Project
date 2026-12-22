<script>
  // The green robot holds the shield: adverts and trackers stop there. Pause it and it goes dark.
  // Rare jobs (lists, clients, logs) stay on AdGuard's own page.
  import { onMount } from "svelte";
  import { get, post } from "../../lib/api.js";
  import { app, load, poll, toast } from "../../lib/store.svelte.js";
  import { count, nice } from "../say.js";
  import Chart from "../Chart.svelte";

  let { rail, engine } = $props();
  const b = $derived(app.blocking);
  let now = $state(Date.now() / 1000), recent = $state(null), recentError = $state(""), recentBusy = $state(false);
  async function loadRecent() { recentBusy = true; try { recent = await get("/api/blocking/recent"); recentError = ""; } catch (e) { recentError = e.message; } recentBusy = false; }
  onMount(() => {
    const stop = poll("blocking", 30000);
    const t = setInterval(() => { now = Date.now() / 1000; if (b?.until && now > b.until + 1 && now - (app.updated.blocking ?? 0) > 3) load("blocking"); }, 1000);
    const undone = () => { if (result) check(result.site); loadRecent(); };
    addEventListener("rp-undone", undone);
    return () => { stop(); clearInterval(t); removeEventListener("rp-undone", undone); };
  });
  let asked = false;
  $effect(() => { if (b?.configured && !asked) { asked = true; loadRecent(); } });

  // ── on, paused, off ──
  const share = $derived(b?.lookups ? Math.round((b.blocked / b.lookups) * 100) : 0);
  const mode = $derived(app.blockingError || (b?.configured && !b.running) ? "down" : !b ? "loading" : !b.configured ? "setup" : b.on ? "on" : b.until ? "paused" : "off");
  const left = $derived.by(() => { const s = Math.max(0, Math.round((b?.until ?? 0) - now)), two = (v) => String(v).padStart(2, "0"); return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; });
  const backAt = $derived(b?.until ? new Date(b.until * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "");
  let pausing = $state(null);
  async function pause(minutes) {
    pausing = minutes;
    try { const r = await post("/api/blocking/pause", { minutes }); engine?.sound("shield", minutes ? 0 : 1); toast(r.note, r.ok ? "ok" : "error"); await load("blocking"); if (!minutes && r.ok) engine?.burst("shield", .735, .53); }
    catch (e) { toast(e.message, "error"); }
    pausing = null;
  }

  // ── why isn't this site working? ──
  let site = $state(""), result = $state(null), checkError = $state(""), checking = $state(false), allowing = $state(""), asking = 0;
  async function check(name) {
    const mine = ++asking; checking = true; checkError = "";
    try { const r = await get(`/api/blocking/check?site=${encodeURIComponent(name)}`); if (mine === asking) { result = r; engine?.sound(r.blocked ? "denied" : "ok"); } }
    catch (e) { if (mine === asking) { result = null; checkError = e.message; } }
    if (mine === asking) checking = false;
  }
  function submit(e) { e.preventDefault(); if (site.trim()) check(site); else { result = null; checkError = "Type a website address, like example.com"; } }
  const lookUp = (name) => { site = name; check(name); };
  async function allow(name, on) {
    allowing = name;
    try { const r = await post("/api/blocking/allow", { site: name, allow: on }); site = name; result = r.check; checkError = ""; toast(r.note, r.ok ? "ok" : "error"); } catch (e) { toast(e.message, "error"); }
    allowing = "";
  }
  const dangerous = $derived(result?.blocked && result.by?.kind === "malware");
  const why = $derived.by(() => {
    if (!result) return ""; const by = result.by;
    if (result.blocked) return { list: `It is on the list "${by?.name}".`, own: "One of your own rules in AdGuard blocks it.", service: `It belongs to ${by?.name}, an app you chose to block.`, malware: "It is known for malware or scams, so leave it blocked.", adult: "Parental control blocks it as an adult site." }[by?.kind] ?? "AdGuard blocks it.";
    if (result.mine) return "You allowed it, so no list can block it.";
    if (result.allowed) return "A rule in AdGuard allows it.";
    return "Ad blocking isn't the problem. The site may be down, or a helper site it needs is blocked. Open it on this device, then look at the list below.";
  });

  // ── the day on the glass ──
  let table = $state(false), aimed = $state(null);
  const step = $derived(b?.unit === "days" ? 864e5 : 36e5);
  const slots = $derived.by(() => { const d = new Date(), s = b?.series ?? []; if (b?.unit === "days") d.setHours(0, 0, 0, 0); else d.setMinutes(0, 0, 0); return s.map((x, i) => ({ ...x, start: new Date(d.getTime() - (s.length - 1 - i) * step) })); });
  const name = (d) => (b?.unit === "days" ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : d.toLocaleTimeString("en-US", { hour: "numeric" }));
  const range = (d) => (b?.unit === "days" ? name(d) : `${name(d)} to ${name(new Date(d.getTime() + step))}`);
  const G = $derived.by(() => { const n = Math.max(1, slots.length), top = nice(Math.max(4, ...slots.map((x) => x.lookups)), [1, 2, 2.5, 4, 5, 10]), every = Math.ceil(n / 5); return { w: 1000 / n * .74, top, ticks: [[top, count(top)], [top / 2, count(top / 2)]], rows: slots.map((x, i) => ({ x: (i + .5) / n * 1000, v: [x.blocked, x.lookups - x.blocked] })), axis: slots.map((x, i) => [(i + .5) / n * 1000, i === n - 1 ? "Now" : i % every === 0 && n - i > every / 2 ? name(x.start) : ""]).filter((x) => x[1]) }; });
  const hit = $derived(aimed === null ? null : slots[aimed]), pct = (x) => (x.lookups ? Math.round((x.blocked / x.lookups) * 100) : 0);
  const top = $derived(b?.top ?? []), topMax = $derived(Math.max(1, ...top.map((t) => t.count)));

  $effect(() => {
    rail["blocking/shield"] = { text: { on: `${share}% stopped`, paused: `Paused, ${left}`, off: "Off", down: "No answer", loading: "Checking", setup: "Not set up" }[mode], bad: mode === "paused" || mode === "off" || mode === "down", wait: mode === "loading" };
    rail["blocking/check"] = { text: result ? `${result.site} ${result.blocked ? "is blocked" : "is fine"}` : "Site not working?" };
    rail["blocking/day"] = { text: b?.lookups ? `${count(b.lookups)} lookups` : "Hour by hour" };
    rail["blocking/top"] = { text: top[0]?.site ?? "Nothing yet" };
  });
</script>

{#snippet setup()}<p class="hlead">One step left. Add adguard_user and adguard_password to the panel's settings file on the Orange Pi, then restart the panel.</p>{/snippet}

<section class="pane" data-on="blocking/shield">
  {#if mode === "on"}
    <h2 class="temp"><span class="sr">Blocked </span>{b.lookups ? share : 0}<small>% stopped</small></h2>
    <p class="hlead">{b.lookups ? `${count(b.blocked)} of ${count(b.lookups)} lookups in the last 24 hours were adverts or trackers.` : "No lookups in the last 24 hours yet."}</p>
  {:else if mode === "paused"}
    <h2 class="temp clock bad" role="timer">{left}</h2>
    <p class="hlead">The shield is down. Adverts can show on every device. It comes back by itself at {backAt}.</p>
  {:else}
    <h2>{{ off: "The shield is off", down: "No answer from the shield", loading: "Checking the shield", setup: "The shield isn't set up" }[mode]}</h2>
    {#if mode === "setup"}{@render setup()}{:else}<p class="hlead">{{ off: "Adverts can show on every device, and it won't come back by itself.", down: app.blockingError || "AdGuard is open but its DNS server has stopped.", loading: "Reading the last 24 hours." }[mode]}</p>{/if}
  {/if}
  {#if mode === "paused" || mode === "off"}<div class="acts"><button type="button" class="launch" onclick={() => pause(0)} disabled={pausing !== null}><span>{pausing === 0 ? "Raising it" : "Raise the shield"}</span></button></div>
  {:else if mode === "down"}<div class="acts"><button type="button" class="hbtn main" onclick={() => load("blocking")}>Try again</button></div>
  {:else if mode === "on"}<p class="quiet" id="pause-l">Lower it for every device, for a while:</p><div class="acts tight" role="group" aria-labelledby="pause-l">{#each [[5, "5 min"], [30, "30 min"], [60, "1 hour"]] as [m, l]}<button type="button" class="hbtn" onclick={() => pause(m)} disabled={pausing !== null}>{pausing === m ? "Lowering" : l}</button>{/each}</div>{/if}
</section>
{#each [[.795, .3, "blocking/check", "Site not working?", "Check it"], [.53, .8, "blocking/top", top[0]?.site ?? "", "Blocked most", "lft"]] as [u, v, to, a, t, c]}{#if a}<div class="tag" data-on="blocking/shield" data-plate="shield" data-u={u} data-v={v}><button type="button" class={"pin " + (c ?? "")} data-go={to}><span><b>{a}</b><small>{t}</small></span></button></div>{/if}{/each}

<section class="pane widepane" data-on="blocking/check">
  <h2>Why won't it open?</h2>
  {#if mode === "setup"}{@render setup()}{:else}
    <form class="line" onsubmit={submit}><label class="sr" for="check-site">Website address</label><input id="check-site" class="ctl" bind:value={site} placeholder="example.com" inputmode="url" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-invalid={checkError ? "true" : undefined} /><button class="hbtn main" disabled={checking}>{checking ? "Checking" : "Check"}</button></form>
    <div class="verdict" aria-live="polite">
      {#if checkError}<p class="bad">{checkError}</p>
      {:else if result}
        <p class={["vd", result.blocked && "no"]}><b>{result.site}</b> {result.blocked ? "is blocked" : "is not blocked"}</p><p>{why}{result.blocked && mode === "paused" ? " It works now because the shield is down." : ""}</p>
        {#if result.blocked && !dangerous}<button type="button" class="hbtn main" onclick={() => allow(result.site, true)} disabled={!!allowing}>{allowing ? "Allowing" : "Let this site through"}</button>{:else if result.mine}<button type="button" class="hbtn" onclick={() => allow(result.site, false)} disabled={!!allowing}>{allowing ? "Removing" : "Stop letting it through"}</button>{/if}
      {/if}
    </div>
    <div class="subhead"><h3>Just stopped on this device</h3><button type="button" class="more" onclick={loadRecent} disabled={recentBusy}>{recentBusy ? "Looking" : "Refresh"}</button></div>
    {#if mode === "down"}<p class="quiet">This list comes back when AdGuard does.</p>{:else if recentError}<p class="quiet">{recentError}</p>
    {:else if recent && !recent.sites.length}<p class="quiet">{recent.known ? "Nothing in the last 10 minutes. Open the site that isn't working, then refresh this list." : "The panel can't tell which device you are on here. Open it with the Orange Pi's own address to see this list."}</p>
    {:else if recent}<ul class="names scroll press">{#each recent.sites as r (r.site)}<li><button type="button" onclick={() => lookUp(r.site)} aria-label={`Check ${r.site}`}><b>{r.site}</b><span>{r.count === 1 ? "once" : `${r.count} times`}</span></button></li>{/each}</ul>{/if}
  {/if}
</section>

<section class="glass" data-on="blocking/day" aria-label="Lookups by hour">
  <div class="ghead">
    <div><h2>{table ? "Hour by hour" : hit ? range(hit.start) : b?.unit === "days" ? "Day by day" : "The last 24 hours"}</h2>{#if !table}<div class="now green">{b?.lookups ? count(hit ? hit.blocked : b.blocked) : ""}<small>{b?.lookups ? `stopped, ${hit ? pct(hit) : share}% of ${count(hit ? hit.lookups : b.lookups)}` : ""}</small></div>{/if}</div>
    <div class="segs"><div class="seg"><button type="button" aria-pressed={!table} onclick={() => (table = false)}>Chart</button><button type="button" aria-pressed={table} onclick={() => { table = true; aimed = null; }}>Table</button></div></div>
  </div>
  {#if table}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="tblbox scroll" tabindex="0" role="region" aria-label="Lookups table"><table class="tbl"><thead><tr><th>Time</th><th class="num">Stopped</th><th class="num">All lookups</th></tr></thead><tbody>{#each slots.toReversed() as x}<tr><td>{range(x.start)}</td><td class="num">{count(x.blocked)}</td><td class="num">{count(x.lookups)}</td></tr>{/each}</tbody></table></div>
  {:else}
    <div class="greens"><Chart rows={G.rows} kind="bars" width={G.w} top={G.top} ticks={G.ticks} axis={G.axis} drawKey={String(!!slots.length)} label="Lookups per hour, stopped and let through." empty={mode === "loading" ? "" : "No numbers to show."} onaim={(i) => (aimed = i)} /></div>
    <p class="gfoot"><i class="k3"></i>Stopped<i class="k4"></i>Let through</p>
  {/if}
</section>

<section class="pane" data-on="blocking/top">
  <h2>The usual suspects</h2>
  {#if top.length}<ul class="names press meter scroll">{#each top as t (t.site)}<li><button type="button" data-go="blocking/check" onclick={() => lookUp(t.site)} aria-label={`Check ${t.site}, blocked ${count(t.count)} times`}><b>{t.site}</b><span>{count(t.count)}</span><i style:--v={(t.count / topMax).toFixed(3)}></i></button></li>{/each}</ul>
  {:else}<p class="hlead">{mode === "loading" ? "Counting." : mode === "down" ? "No numbers to show." : "Nothing blocked yet."}</p>{/if}
  {#if b?.admin}<a class="more" href={b.admin} target="_blank" rel="noopener">Lists and the full log in AdGuard</a>{/if}
</section>
