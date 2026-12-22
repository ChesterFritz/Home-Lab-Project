<script>
  import { onMount } from "svelte";
  import { RefreshCw, Bell, BellOff, ChevronDown } from "@lucide/svelte";
  import AskClaude from "./AskClaude.svelte";
  import { post } from "../../lib/api.js";
  import { app, load, toast } from "../../lib/store.svelte.js";
  import { ago } from "../../lib/format.js";

  let checking = $state(false);
  let busy = $state("");

  onMount(() => {
    // The report is cached on the Pi for 5 minutes; the watch refreshes it on its own timer.
    load("security");
    const t = setInterval(() => !document.hidden && load("security"), 60000);
    return () => clearInterval(t);
  });

  const s = $derived(app.security);
  const checks = $derived(s?.checks ?? []);
  const fix = $derived(checks.filter((c) => c.status === "risk" || c.status === "warn"));
  const notes = $derived(checks.filter((c) => c.status === "info"));
  const fine = $derived(checks.filter((c) => c.status === "ok"));
  const w = $derived(s?.watch);

  const STATUS = {
    risk: { label: "Fix", dot: "bg-error", text: "text-error", cell: "bg-error" },
    warn: { label: "Check", dot: "bg-warn", text: "text-warn-deep", cell: "bg-warn" },
    info: { label: "Note", dot: "bg-muted", text: "text-muted", cell: "bg-rule-2" },
    ok: { label: "Fine", dot: "bg-success", text: "text-success", cell: "bg-success" },
  };
  const WEIGHT = { critical: "Urgent", high: "Important", medium: "Moderate", low: "Minor" };
  const EVENT = {
    "new-device": { label: "New device", dot: "bg-warn" },
    worse: { label: "Needs a look", dot: "bg-error" },
    better: { label: "Fixed", dot: "bg-success" },
    opening: { label: "Port opened", dot: "bg-error" },
    closed: { label: "Port closed", dot: "bg-success" },
    start: { label: "Started", dot: "bg-muted" },
  };

  const verdict = $derived(
    !s ? "" :
    fix.some((c) => c.status === "risk") ? `${fix.length === 1 ? "One thing" : `${fix.length} things`} to fix. Each has the steps, and a button where the panel can do it for you.` :
    fix.length ? `Nothing serious. ${fix.length === 1 ? "One setting is" : `${fix.length} settings are`} worth a look.` :
    "Nothing to fix. The watch will tell you if that changes."
  );

  async function checkAgain() {
    checking = true;
    await load("security", true);
    checking = false;
  }

  async function run(c) {
    busy = c.id;
    try {
      // Some fixes cover several bands: one request each, as the Wi‑Fi page would send.
      const bodies = Array.isArray(c.action.body) ? c.action.body : [c.action.body];
      let r = {};
      for (const b of bodies) r = await post(c.action.path, b);
      toast(r.note || (r.ok ? "Done. The router confirmed the change." : "Sent, but the router hasn’t confirmed it yet."), r.ok ? "ok" : "error");
    } catch (e) {
      toast(e.message, "error");
    }
    await load("security", true);
    busy = "";
  }

  let testing = $state(false);
  async function testPush() {
    testing = true;
    try {
      const r = await post("/api/notify/test");
      toast(r.note);
    } catch (e) {
      toast(e.message, "error");
    }
    testing = false;
  }

  const when = (t) => new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const pad = (i) => String(i + 1).padStart(2, "0");
  // "4m ago" -> ["4m", "ago"]; "just now" -> ["now", "just ran"].
  const lastRun = (t) => { if (!t) return ["–", ""]; const a = ago(t); return a.endsWith(" ago") ? [a.slice(0, -4), "ago"] : ["now", "just ran"]; };
</script>

<!-- What was seen, the steps, and the button: shared by the open cards and the expanded rows. -->
{#snippet body(c)}
  <p class="max-w-[64ch] text-[15px] leading-relaxed text-ink-2">{c.summary}</p>
  {#if c.evidence.length}
    <div class="mt-4">
      <p class="kicker">What the panel saw</p>
      <ul class="mono mt-1.5 grid gap-1 border-l-2 border-rule pl-3 text-[12px] leading-relaxed text-ink-2">
        {#each c.evidence as e}<li class="break-words">{e}</li>{/each}
      </ul>
    </div>
  {/if}
  {#if c.fix.length}
    <div class="mt-4">
      <p class="kicker">{c.status === "ok" || c.status === "info" ? "Good to know" : "What to do"}</p>
      <ol class="mt-1.5 grid max-w-[64ch] gap-1.5 text-sm leading-relaxed">
        {#each c.fix as f, i}<li class="flex gap-2.5"><span class="mono shrink-0 text-muted">{c.fix.length > 1 ? `${i + 1}.` : "–"}</span><span>{f}</span></li>{/each}
      </ol>
    </div>
  {/if}
  {#if c.action}
    <button type="button" class={["btn mt-5", c.status === "risk" && "btn-primary"]} disabled={!!busy} onclick={() => run(c)}>
      {#if busy === c.id}<RefreshCw size={16} class="animate-spin" aria-hidden="true" />{/if}{busy === c.id ? "Working…" : c.action.label}
    </button>
  {/if}
{/snippet}

<!-- A compact row that opens to the full check. -->
{#snippet row(c)}
  {@const st = STATUS[c.status]}
  <li class="border-t border-rule first:border-t-0">
    <details class="group">
      <summary class="grid min-h-14 cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 py-2 marker:hidden [&::-webkit-details-marker]:hidden">
        <span class={["size-2 rounded-full", st.dot]} aria-hidden="true"></span>
        <span class="min-w-0 sm:flex sm:items-baseline sm:justify-between sm:gap-6">
          <span class="block truncate font-medium">{c.title}</span>
          <span class="block truncate text-sm text-muted sm:text-right">{c.short}</span>
        </span>
        <ChevronDown size={16} class="text-muted transition-transform duration-[var(--dur-short)] group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div class="pb-6 pl-5 pt-1">{@render body(c)}</div>
    </details>
  </li>
{/snippet}

<!-- The verdict: score, one sentence, and a strip with one cell per check. -->
<section class={["tile grid gap-x-10 gap-y-6 p-6 sm:p-7 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-end", fix.some((c) => c.status === "risk") ? "tile-peach" : "tile-sage"]} aria-label="Summary">
  <div>
    <p class="text-[14px] font-medium">Safety score</p>
    <p class="fig mt-2 text-[clamp(4.5rem,11vw,7rem)]" aria-label={s ? `${s.score} out of 100` : "Loading"}>
      {s?.score ?? "–"}<span class="ml-1 text-[0.3em]">/100</span>
    </p>
  </div>
  <div class="min-w-0 lg:pb-2">
    <p class="max-w-[46ch] text-lg leading-snug">{verdict || "Reading the router’s settings and probing its ports…"}</p>
    {#if checks.length}
      <ol class="mt-4 flex h-3 gap-1" aria-label="Every check, worst first">
        {#each checks as c}
          <li class={["flex-1 rounded-[2px]", STATUS[c.status].cell]} title={`${c.title}: ${c.short}`}><span class="sr-only">{c.title}: {STATUS[c.status].label}</span></li>
        {/each}
      </ol>
      <dl class="kicker mt-2.5 flex flex-wrap gap-x-5 gap-y-1">
        <div class="flex items-center gap-1.5"><span class={["size-2 rounded-full", fix.some((c) => c.status === "risk") ? "bg-error" : "bg-warn"]} aria-hidden="true"></span><dt>To fix or check</dt><dd class="text-ink">{fix.length}</dd></div>
        <div class="flex items-center gap-1.5"><span class="size-2 rounded-full bg-rule-2" aria-hidden="true"></span><dt>Notes</dt><dd class="text-ink">{notes.length}</dd></div>
        <div class="flex items-center gap-1.5"><span class="size-2 rounded-full bg-success" aria-hidden="true"></span><dt>Fine</dt><dd class="text-ink">{fine.length}</dd></div>
      </dl>
    {/if}
  </div>
  <div class="flex flex-col items-start gap-2 lg:items-end lg:pb-2">
    <button type="button" class="btn border-transparent bg-surface" onclick={checkAgain} disabled={checking}>
      <RefreshCw size={16} class={checking ? "animate-spin" : ""} aria-hidden="true" />{checking ? "Checking…" : "Check again"}
    </button>
    <p class="kicker" role="status">{checking ? "Probing the router, about ten seconds" : s ? `Checked ${ago(s.time)} · read only` : ""}</p>
  </div>
</section>

<AskClaude class="mt-5" />

{#if s}
  <div class="grid gap-5 pt-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
    <div class="grid min-w-0 gap-5">
      {#if fix.length}
        <section class="card p-5 sm:p-6">
        <h2 class="text-lg font-semibold tracking-tight">Needs your attention</h2>
        <ol class="mt-2">
          {#each fix as c, i (c.id)}
            {@const st = STATUS[c.status]}
            <li class="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 border-t border-rule py-6 first:border-t-0 sm:grid-cols-[4rem_minmax(0,1fr)]">
              <span class={["fig text-4xl sm:text-5xl", st.text]} aria-hidden="true">{pad(i)}</span>
              <div class="min-w-0">
                <p class={["kicker flex flex-wrap items-center gap-x-2", st.text]}>{st.label}<span class="text-muted">· {WEIGHT[c.severity] ?? c.severity}</span><span class="hidden text-muted sm:inline">· {c.short}</span></p>
                <h3 class="mt-1 text-xl font-semibold tracking-tight">{c.title}</h3>
                <div class="mt-2">{@render body(c)}</div>
              </div>
            </li>
          {/each}
        </ol>
        </section>
      {/if}

      {#if notes.length}
        <section class="card px-5 pt-5 pb-2 sm:px-6">
          <h2 class="text-lg font-semibold tracking-tight">Worth knowing</h2>
          <ul class="mt-1">{#each notes as c (c.id)}{@render row(c)}{/each}</ul>
        </section>
      {/if}

      <section class="card px-5 pt-5 pb-2 sm:px-6">
        <h2 class="text-lg font-semibold tracking-tight">Fine</h2>
        <ul class="mt-1">{#each fine as c (c.id)}{@render row(c)}{/each}</ul>
      </section>

      <p class="max-w-[64ch] px-1 text-[14px] leading-relaxed text-muted">
        Run from the Orange Pi inside your network, so this shows what a device at home can reach. Nothing changes unless you press a button.
        Checks adapted from <a href="https://github.com/0xCodez/bastion" class="underline underline-offset-2 hover:text-ink" target="_blank" rel="noreferrer">Bastion</a>.
      </p>
    </div>

    <aside class="card min-w-0 p-5 sm:p-6" aria-labelledby="watch-h">
      <div class="flex items-center justify-between gap-3">
        <h2 id="watch-h" class="text-lg font-semibold tracking-tight">Watch</h2>
        <span class="kicker flex items-center gap-1.5" title={w?.notifications ? "Push notifications are on" : "Set ntfy_url in /etc/router-panel.json for push notifications"}>
          {#if w?.notifications}<Bell size={16} aria-hidden="true" />Push on{:else}<BellOff size={16} aria-hidden="true" />Push off{/if}
        </span>
      </div>
      {#if w?.minutes}
        <dl class="mt-3 grid grid-cols-3 divide-x divide-rule rounded-input bg-paper-2 py-3">
          {#each [["Every", w.minutes, "min"], ["Last run", ...lastRun(w.last_run)], ["Yours", w.known, "devices"]] as [k, v, u]}
            <div class="min-w-0 px-3">
              <dt class="kicker">{k}</dt>
              <dd class="fig mt-1.5 truncate text-[1.75rem]">{v}</dd>
              <dd class="truncate text-[12px] text-muted">{u}</dd>
            </div>
          {/each}
        </dl>
        <p class="mt-3 text-[14px] leading-relaxed text-muted">Logs new devices, ports that open, and any check that gets worse or gets fixed.{w.notifications ? " Each one is pushed to your phone." : ""}</p>
        {#if w.notifications}
          <button type="button" class="btn mt-3" onclick={testPush} disabled={testing}><Bell size={16} aria-hidden="true" />{testing ? "Sending…" : "Send a test push"}</button>
        {/if}
      {:else}
        <p class="mt-3 text-[14px] leading-relaxed text-muted">The watch is off. Set <span class="mono">watch_minutes</span> in /etc/router-panel.json to turn it on.</p>
      {/if}
      {#if w?.last_error}
        <p class="mt-3 rounded-input bg-error-wash px-3 py-2 text-[12px] text-error-deep">Last run failed: {w.last_error}</p>
      {/if}
      <h3 class="kicker mt-6">Log</h3>
      <ol class="mt-1">
        {#each w?.events ?? [] as e}
          {@const ev = EVENT[e.kind] ?? EVENT.start}
          <li class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border-t border-rule py-3 first:border-t-0">
            <span class={["mt-1.5 size-2 rounded-full", ev.dot]} aria-hidden="true"></span>
            <div class="min-w-0">
              <p class="text-sm font-medium">{e.title}</p>
              {#if e.detail}<p class="mt-0.5 break-words text-[14px] leading-snug text-muted">{e.detail}</p>{/if}
              <p class="kicker mt-1">{ev.label} · {when(e.t)}</p>
            </div>
          </li>
        {:else}
          <li class="py-3 text-sm text-muted">Nothing yet.</li>
        {/each}
      </ol>
    </aside>
  </div>
{/if}
