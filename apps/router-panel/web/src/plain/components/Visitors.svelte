<script>
  // Who opens Highlight Recall. Pi Health reads the app's access log; this shows its summary.
  import { onMount } from "svelte";
  import { get } from "../../lib/api.js";
  import { ago } from "../../lib/format.js";
  import Card from "./Card.svelte";

  let { compact = false } = $props();
  let data = $state(null);
  let error = $state("");
  let filter = $state("others");
  let open = $state(null);

  async function load() {
    try { data = await get("/api/homelab/visitors"); error = ""; } catch (e) { error = e.message; }
  }
  onMount(() => {
    load();
    const t = setInterval(() => !document.hidden && load(), 60000);
    return () => clearInterval(t);
  });

  const KINDS = {
    you: { label: "You", cls: "bg-accent-wash text-accent-deep" },
    maybe: { label: "Maybe you", cls: "bg-butter text-butter-ink" },
    other: { label: "Someone else", cls: "bg-peach text-peach-ink" },
    bot: { label: "Bot", cls: "bg-paper-3 text-muted" },
  };
  const FILTERS = [
    { id: "others", label: "Others", kinds: ["other", "maybe"] },
    { id: "you", label: "You", kinds: ["you"] },
    { id: "bots", label: "Bots", kinds: ["bot"] },
    { id: "all", label: "All", kinds: ["you", "maybe", "other", "bot"] },
  ];
  const rows = $derived((data?.visitors ?? []).filter((v) => FILTERS.find((f) => f.id === filter).kinds.includes(v.kind)));
  const sum = $derived(data?.summary);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const when = (t) => new Date(t * 1000).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const pick = (id) => { filter = id; open = null; };
</script>

<Card title="Highlight Recall visitors">
  {#snippet action()}
    <a class="text-sm font-medium" href="https://orangepipc.tailc9e9ef.ts.net/" target="_blank" rel="noopener">Open app</a>
  {/snippet}
  {#if error && !data}
    <p class="rounded-input bg-error-wash px-3 py-2 text-sm text-error-deep">Couldn’t read visitors: {error}</p>
  {:else if !sum}
    <div class="h-40 rounded-input bg-paper-2" aria-busy="true"></div>
  {:else}
    <div class="grid grid-cols-3 gap-3">
      {#each [["others", "Others", sum.others], ["you", "You", sum.you], ["bots", "Bots", sum.bots]] as [id, label, n]}
        <button type="button" aria-pressed={filter === id} onclick={() => pick(id)}
                class={["rounded-input border px-4 py-3 text-left transition-colors", filter === id ? "border-ink/20 bg-paper-2" : "border-rule hover:bg-paper-2"]}>
          <span class="kicker block">{label}</span>
          <span class="fig mt-1 block text-3xl">{n.week}</span>
          <span class="block truncate text-xs text-muted">7 days · {n.day} today</span>
        </button>
      {/each}
    </div>
    <div class="mt-4 flex items-center justify-between gap-3">
      <div class="cells" role="group" aria-label="Show visitors">
        {#each FILTERS as f}
          <button type="button" class="cell" aria-pressed={filter === f.id} onclick={() => pick(f.id)}>{f.label}</button>
        {/each}
      </div>
      <span class="hidden text-xs text-muted sm:block">Last 30 days</span>
    </div>
    <ul class={["mt-2 overflow-auto", compact ? "max-h-72" : "max-h-[30rem]"]}>
      {#each rows as v (v.ip)}
        {@const k = KINDS[v.kind]}
        <li class="border-b border-rule last:border-b-0">
          <button type="button" class="flex min-h-16 w-full items-center gap-3 py-2 text-left" aria-expanded={open === v.ip} onclick={() => (open = open === v.ip ? null : v.ip)}>
            <span class={["w-[6.5rem] shrink-0 rounded-full px-2.5 py-0.5 text-center text-xs font-semibold", k.cls]}>{k.label}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{v.devices[0] ?? "Unknown device"}</span>
              <span class="block truncate text-xs text-muted">{plural(v.nvisits, "visit")}{v.opens ? `, opened ${plural(v.opens, "time")}` : ""}{v.sources.length ? `, from ${v.sources.join(", ")}` : ""}{v.sync ? ", sync on" : ""}</span>
            </span>
            <time class="shrink-0 text-sm text-muted" datetime={new Date(v.last * 1000).toISOString()} title={when(v.last)}>{ago(v.last)}</time>
          </button>
          {#if open === v.ip}
            <dl class="mb-3 grid gap-x-4 gap-y-1.5 rounded-input bg-paper-2 p-3 text-sm sm:grid-cols-[8rem_1fr]">
              <dt class="kicker">Why</dt><dd>{v.why}</dd>
              <dt class="kicker">Address</dt><dd class="mono">{v.ip}{v.public ? "" : " (inside your network)"}</dd>
              {#if v.devices.length > 1}<dt class="kicker">Devices</dt><dd>{v.devices.join(", ")}</dd>{/if}
              <dt class="kicker">First seen</dt><dd>{when(v.first)}</dd>
              <dt class="kicker">Visits</dt><dd>{v.visits.slice().reverse().map(when).join(" · ")}</dd>
              <dt class="kicker">Requests</dt><dd class="mono">{v.hits}</dd>
            </dl>
          {/if}
        </li>
      {:else}
        <li class="py-4 text-sm text-muted">{filter === "others" ? "Nobody else has opened it in the last 30 days." : "Nothing here in the last 30 days."}</li>
      {/each}
    </ul>
    <p class="mt-3 text-xs text-muted">You means your Wi‑Fi, Tailscale, your home internet{data.home_ip ? ` (${data.home_ip})` : ""}, or a browser using your sync code.
      Maybe you means the same kind of device as yours, seen away from home.</p>
  {/if}
</Card>
