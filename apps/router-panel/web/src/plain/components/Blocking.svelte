<script>
  // Ad blocking: what AdGuard blocked today, a pause that ends by itself, and a checker for
  // "why isn't this site working?". Rare jobs (lists, clients, logs) stay on AdGuard's own page.
  import { onMount, tick } from "svelte";
  import { Ban, Pause, Play, Search, RefreshCw, ExternalLink, CircleCheck, CircleSlash, ShieldAlert, TriangleAlert } from "@lucide/svelte";
  import { get, post } from "../../lib/api.js";
  import { app, load, poll, toast } from "../../lib/store.svelte.js";
  import BlockingChart from "./BlockingChart.svelte";

  const b = $derived(app.blocking);
  let now = $state(Date.now() / 1000);
  let recent = $state(null);
  let recentError = $state("");
  let recentBusy = $state(false);

  async function loadRecent() {
    recentBusy = true;
    try { recent = await get("/api/blocking/recent"); recentError = ""; } catch (e) { recentError = e.message; }
    recentBusy = false;
  }

  onMount(() => {
    const stop = poll("blocking", 30000);
    const t = setInterval(() => {
      now = Date.now() / 1000;
      if (b?.until && now > b.until + 1 && now - (app.updated.blocking ?? 0) > 3) load("blocking");
    }, 1000);
    const undone = () => { if (result) check(result.site); loadRecent(); };
    addEventListener("rp-undone", undone);
    return () => { stop(); clearInterval(t); removeEventListener("rp-undone", undone); };
  });
  // The device list needs the sign-in too, so ask only once the page knows it has one.
  let asked = false;
  $effect(() => { if (b?.configured && !asked) { asked = true; loadRecent(); } });

  // ── status and pause ──
  const n = (v) => v.toLocaleString();
  const share = $derived(b?.lookups ? Math.round((b.blocked / b.lookups) * 100) : 0);
  const mode = $derived(app.blockingError || (b && !b.running) ? "down" : !b ? "loading" : b.on ? "on" : b.until ? "paused" : "off");
  const look = {
    on: { tile: "tile-sage", text: "Blocking is on" },
    paused: { tile: "tile-butter", text: "Blocking is paused" },
    off: { tile: "tile-peach", text: "Blocking is off" },
    down: { tile: "tile-peach", text: "Can’t reach AdGuard" },
    loading: { tile: "tile-sage", text: "Checking…" },
  };
  const left = $derived.by(() => {
    const s = Math.max(0, Math.round((b?.until ?? 0) - now));
    const two = (v) => String(v).padStart(2, "0");
    return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
  });
  const backAt = $derived(b?.until ? new Date(b.until * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "");
  let pausing = $state(null);
  async function pause(minutes) {
    pausing = minutes;
    try {
      const r = await post("/api/blocking/pause", { minutes });
      toast(r.note, r.ok ? "ok" : "error");
      await load("blocking");
    } catch (e) { toast(e.message, "error"); }
    pausing = null;
  }

  // ── the site checker ──
  let site = $state("");
  let result = $state(null);
  let checkError = $state("");
  let checking = $state(false);
  let allowing = $state("");
  let box;
  let asking = 0;

  async function check(name) {
    const mine = ++asking;
    checking = true;
    checkError = "";
    try {
      const r = await get(`/api/blocking/check?site=${encodeURIComponent(name)}`);
      if (mine === asking) result = r;
    } catch (e) {
      if (mine === asking) { result = null; checkError = e.message; }
    }
    if (mine === asking) checking = false;
  }
  function submit(e) {
    e.preventDefault();
    if (site.trim()) check(site);
    else { result = null; checkError = "Type a website address, like example.com"; }
  }
  async function look_up(name) {
    site = name;
    await tick();
    box?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    check(name);
  }
  async function allow(name, on) {
    allowing = name;
    try {
      const r = await post("/api/blocking/allow", { site: name, allow: on });
      site = name;
      result = r.check;
      checkError = "";
      toast(r.note, r.ok ? "ok" : "error");
    } catch (e) { toast(e.message, "error"); }
    allowing = "";
  }

  const dangerous = $derived(result?.blocked && result.by?.kind === "malware");
  const why = $derived.by(() => {
    const by = result?.by;
    if (!result) return "";
    if (result.blocked) {
      if (by?.kind === "list") return `It’s on the list “${by.name}”.`;
      if (by?.kind === "own") return "One of your own rules in AdGuard blocks it.";
      if (by?.kind === "service") return `It belongs to ${by.name}, an app you chose to block.`;
      if (by?.kind === "malware") return "It’s known for malware or scams, so leave it blocked.";
      if (by?.kind === "adult") return "Parental control blocks it as an adult site.";
      return "AdGuard blocks it.";
    }
    if (result.mine) return "You allowed it, so no list can block it.";
    if (result.allowed) return "A rule in AdGuard allows it.";
    return "Ad blocking isn’t the problem. The site may be down, or a helper site it needs is blocked. Open it on this device, then look at the list below.";
  });

  const top = $derived(b?.top ?? []);
  const topMax = $derived(Math.max(1, ...top.map((t) => t.count)));
</script>

{#if b && !b.configured}
  <section class="card max-w-2xl p-5 sm:p-6">
    <h2 class="text-lg">One step left to set this up</h2>
    <p class="mt-2 text-ink-2">This page needs AdGuard’s sign-in. Add <span class="mono text-[14px]">adguard_user</span> and <span class="mono text-[14px]">adguard_password</span> to the panel’s settings file on the Orange Pi, then restart the panel.</p>
  </section>
{:else}
  <div class="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
    <!-- today, and the pause -->
    <section class={["tile flex min-w-0 flex-col p-5 transition-colors duration-[var(--dur-short)] sm:p-6 lg:col-span-5", look[mode].tile]} aria-labelledby="block-h">
      <div class="flex min-h-8 items-center gap-2">
        {#if mode === "paused"}<Pause size={16} aria-hidden="true" />{:else if mode === "off" || mode === "down"}<TriangleAlert size={16} aria-hidden="true" />{:else}<Ban size={16} aria-hidden="true" />{/if}
        <h2 id="block-h" class="font-sans text-[14px] font-medium tracking-normal" aria-live="polite">{look[mode].text}</h2>
      </div>

      {#if mode === "down"}
        <p class="mt-3 text-[16px]">{app.blockingError || "AdGuard is open but its DNS server has stopped."}</p>
        <button type="button" class="btn mt-5 self-start" onclick={() => load("blocking")}><RefreshCw size={16} aria-hidden="true" />Try again</button>
      {:else}
        {#if mode === "paused"}
          <p class="mt-4"><span class="fig tnum text-[clamp(3.5rem,8vw,4.75rem)]" role="timer">{left}</span></p>
          <p class="mt-2 text-[16px]">Ads can show on every device. Blocking comes back by itself at {backAt}.</p>
        {:else if mode === "off"}
          <p class="mt-3 text-[16px]">Ads can show on every device, and it won’t come back by itself.</p>
        {:else}
          <p class="mt-4"><span class="fig text-[clamp(3.5rem,8vw,4.75rem)]">{b ? `${share}%` : "–"}</span><span class="ml-2.5 text-xl font-medium">blocked</span></p>
          <p class="mt-2 text-[16px]">
            {#if !b}Reading the last 24 hours…
            {:else if b.lookups}{n(b.blocked)} of {n(b.lookups)} lookups in the last 24 hours were ads or trackers.
            {:else}No lookups in the last 24 hours yet.{/if}
          </p>
        {/if}

        <div class="mt-auto pt-6">
          {#if mode === "paused" || mode === "off"}
            <button type="button" class="btn btn-primary w-full sm:w-auto" onclick={() => pause(0)} disabled={pausing !== null}><Play size={16} aria-hidden="true" />{pausing === 0 ? "Turning on…" : "Turn on now"}</button>
          {:else}
            <p id="pause-l" class="mb-2 text-[14px] font-medium">Pause for every device</p>
            <div class="grid grid-cols-3 gap-2" role="group" aria-labelledby="pause-l">
              {#each [[5, "5 min"], [30, "30 min"], [60, "1 hour"]] as [m, label]}
                <button type="button" class="btn px-2" onclick={() => pause(m)} disabled={!b || pausing !== null}>{pausing === m ? "Pausing…" : label}</button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </section>

    <!-- why isn't this site working? -->
    <section bind:this={box} class="card min-w-0 p-5 sm:p-6 lg:col-span-7" aria-labelledby="check-h">
      <h2 id="check-h" class="text-lg">Why isn’t this site working?</h2>
      <form class="mt-3 flex gap-2" onsubmit={submit}>
        <label class="visually-hidden" for="check-site">Website address</label>
        <input id="check-site" class="field min-w-0 flex-1" bind:value={site} placeholder="example.com" inputmode="url" autocapitalize="none" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"
               aria-invalid={checkError ? "true" : undefined} aria-describedby={checkError ? "check-e" : undefined} />
        <button class="btn btn-primary" disabled={checking}><Search size={16} aria-hidden="true" />{checking ? "Checking…" : "Check"}</button>
      </form>

      <div aria-live="polite">
        {#if checkError}
          <p id="check-e" class="mt-3 rounded-input bg-error-wash px-4 py-3 text-[14px] text-error-deep">{checkError}</p>
        {:else if result}
          <div class={["mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-input p-4", result.blocked ? "bg-peach text-peach-ink" : "bg-sage text-sage-ink"]}>
            <div class="flex min-w-0 flex-[1_1_16rem] gap-3">
              {#if dangerous}<ShieldAlert size={20} class="mt-0.5 shrink-0" aria-hidden="true" />{:else if result.blocked}<CircleSlash size={20} class="mt-0.5 shrink-0" aria-hidden="true" />{:else}<CircleCheck size={20} class="mt-0.5 shrink-0" aria-hidden="true" />{/if}
              <div class="min-w-0">
                <p class="font-semibold [overflow-wrap:anywhere]">{result.site} {result.blocked ? "is blocked" : "isn’t blocked"}</p>
                <p class="mt-0.5 text-[14px]">{why}{#if result.blocked && mode === "paused"}{" "}It works now because blocking is paused.{/if}</p>
              </div>
            </div>
            {#if result.blocked && !dangerous}
              <button type="button" class="btn btn-primary w-full sm:w-auto" onclick={() => allow(result.site, true)} disabled={!!allowing}>{allowing === result.site ? "Allowing…" : "Allow this site"}</button>
            {:else if result.mine}
              <button type="button" class="btn w-full sm:w-auto" onclick={() => allow(result.site, false)} disabled={!!allowing}>{allowing === result.site ? "Removing…" : "Stop allowing"}</button>
            {/if}
          </div>
        {/if}
      </div>

      <div class="mt-5 flex items-center justify-between gap-3">
        <h3 class="font-sans text-[14px] font-medium tracking-normal">Just blocked on this device</h3>
        <button type="button" class="cell -mr-2 min-h-11 min-w-11" onclick={loadRecent} disabled={recentBusy} aria-label="Refresh the list" title="Refresh"><RefreshCw size={16} class={recentBusy ? "animate-spin" : ""} aria-hidden="true" /></button>
      </div>
      {#if mode === "down"}
        <p class="text-[14px] text-muted">This list comes back when AdGuard does.</p>
      {:else if recentError}
        <p class="text-[14px] text-muted">{recentError}</p>
      {:else if !recent}
        <div class="h-12" aria-busy="true"></div>
      {:else if !recent.sites.length}
        <p class="text-[14px] text-muted">{recent.known ? "Nothing in the last 10 minutes. Open the site that’s not working, then refresh this list." : "The panel can’t tell which device you’re on here. Open it with the Orange Pi’s own address to see this list."}</p>
      {:else}
        <ul class="max-h-72 overflow-y-auto">
          {#each recent.sites as s (s.site)}
            <li class="lrow min-h-14">
              <span class="min-w-0 truncate text-[14px]" title={s.site}>{s.site}</span>
              <span class="tnum ml-auto shrink-0 text-[12px] text-muted">{s.count}×</span>
              <button type="button" class="chip min-h-11 shrink-0" onclick={() => look_up(s.site)} aria-label={`Check ${s.site}`}>Check</button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <!-- the day, hour by hour -->
    <section class="card min-w-0 p-5 sm:p-6 lg:col-span-7" aria-label="Lookups by hour">
      {#if b?.series?.length}
        <BlockingChart series={b.series} unit={b.unit} />
      {:else}
        <h2 class="text-lg">The last 24 hours</h2>
        <div class="mt-3 grid h-44 place-items-center text-[14px] text-muted" aria-busy={mode === "loading" ? "true" : undefined}>{mode === "loading" ? "" : "No numbers to show."}</div>
      {/if}
    </section>

    <!-- blocked most -->
    <section class="card flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-5" aria-labelledby="top-h">
      <h2 id="top-h" class="text-lg">Blocked most</h2>
      {#if top.length}
        <ol class="mt-2">
          {#each top as t (t.site)}
            <li class="py-1.5">
              <button type="button" class="group flex min-h-8 w-full items-baseline gap-3 text-left text-[14px]" onclick={() => look_up(t.site)} aria-label={`Check ${t.site}, blocked ${n(t.count)} times`}>
                <span class="min-w-0 truncate font-medium underline-offset-4 group-hover:underline" title={t.site}>{t.site}</span><span class="tnum ml-auto text-muted">{n(t.count)}</span>
              </button>
              <span class="block h-1.5 overflow-hidden rounded-full bg-paper-3" role="presentation"><span class="grow-x block h-full origin-left rounded-full bg-accent-deep" style:transform={`scaleX(${t.count / topMax})`}></span></span>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="mt-3 text-[14px] text-muted">{mode === "loading" ? "Loading…" : mode === "down" ? "No numbers to show." : "Nothing blocked yet."}</p>
      {/if}
      {#if b?.admin}
        <a href={b.admin} target="_blank" rel="noopener" class="mt-auto flex min-h-11 items-center gap-1.5 self-start pt-3 text-[14px] font-medium text-link">Lists and full log in AdGuard<ExternalLink size={16} aria-hidden="true" /></a>
      {/if}
    </section>
  </div>
{/if}
