<script>
  // Who opens Highlight Recall, from the app's access log (see "recall visitors" in server.py).
  import { onMount } from "svelte";
  import { store } from "../lib/store.svelte.js";
  import { ago, fullTime } from "../lib/format.js";
  import Heading from "./Heading.svelte";

  let data = $state.raw(null);
  let failed = $state(false);
  let filter = $state("others");
  let open = $state(null);

  async function load() {
    try {
      data = await fetch("api/visitors", { cache: "no-store" }).then((r) => r.json());
      failed = false;
    } catch { failed = true; }
  }
  onMount(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  });

  const KINDS = {
    you: { label: "You", cls: "bg-good-tint text-good-ink" },
    maybe: { label: "Maybe you", cls: "bg-warning-tint text-warning-ink" },
    other: { label: "Someone else", cls: "bg-serious-tint text-serious-ink" },
    bot: { label: "Bot", cls: "bg-well text-ink-3" },
  };
  const FILTERS = [
    { id: "others", label: "Others", kinds: ["other", "maybe"] },
    { id: "you", label: "You", kinds: ["you"] },
    { id: "bots", label: "Bots", kinds: ["bot"] },
    { id: "all", label: "All", kinds: ["you", "maybe", "other", "bot"] },
  ];
  const rows = $derived.by(() => {
    const kinds = FILTERS.find((f) => f.id === filter).kinds;
    return (data?.visitors ?? []).filter((v) => kinds.includes(v.kind));
  });
  const sum = $derived(data?.summary);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const when = (t) => new Date(t * 1000).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
</script>

<section aria-labelledby="vis-h">
  <div class="mb-3 flex items-baseline justify-between gap-2">
    <Heading key="visitors" id="vis-h" fallback="Recall visitors" />
    <a href="https://orangepipc.tailc9e9ef.ts.net/" target="_blank" rel="noopener" class="text-[12.5px] text-ink-3 hover:text-ink">Highlight Recall</a>
  </div>
  <div class="card p-3.5">
    {#if sum}
      <div class="grid grid-cols-3 gap-2">
        {#each [["others", "Others", "text-serious-ink"], ["you", "You", "text-good-ink"], ["bots", "Bots", "text-ink-3"]] as [id, label, cls]}
          <button type="button" class="rounded-xl px-3 py-2.5 text-left transition {filter === id ? 'bg-well ring-1 ring-line' : 'hover:bg-well'}" onclick={() => { filter = id; open = null; }}>
            <div class="truncate text-[12px] font-medium {cls}">{label}</div>
            <div class="text-[22px] font-semibold tabular-nums leading-tight">{sum[id].week}</div>
            <div class="text-[11.5px] text-ink-3">7 days · {sum[id].day} today</div>
          </button>
        {/each}
      </div>
      <div class="mt-3 flex gap-1.5" role="tablist" aria-label="Show visitors">
        {#each FILTERS as f}
          <button type="button" role="tab" aria-selected={filter === f.id} class="rounded-full px-2.5 py-1 text-[12.5px] font-medium transition {filter === f.id ? 'bg-ink text-panel' : 'bg-well text-ink-2 hover:text-ink'}" onclick={() => { filter = f.id; open = null; }}>{f.label}</button>
        {/each}
      </div>
      <ul class="mt-2 max-h-[420px] divide-y divide-line overflow-auto">
        {#each rows as v (v.ip)}
          {@const k = KINDS[v.kind]}
          <li>
            <button type="button" class="flex w-full items-start gap-3 py-2.5 text-left" aria-expanded={open === v.ip} onclick={() => (open = open === v.ip ? null : v.ip)}>
              <span class="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold {k.cls}">{k.label}</span>
              <div class="min-w-0 flex-1">
                <div class="truncate text-[14px] font-medium">{v.devices[0] ?? "Unknown device"}</div>
                <div class="truncate text-[12.5px] text-ink-3">{plural(v.nvisits, "visit")}{v.opens ? ` · opened ${plural(v.opens, "time")}` : ""}{v.sources.length ? ` · from ${v.sources.join(", ")}` : ""}{v.sync ? " · sync on" : ""}</div>
              </div>
              <time class="shrink-0 text-[12.5px] text-ink-3" title={fullTime(v.last)}>{ago(v.last, store.now || Date.now() / 1000)}</time>
            </button>
            {#if open === v.ip}
              <div class="mb-3 space-y-1.5 rounded-xl bg-well p-3 text-[12.5px] text-ink-2">
                <div><span class="text-ink-3">Why:</span> {v.why}</div>
                <div><span class="text-ink-3">Address:</span> <span class="font-mono">{v.ip}</span>{v.public ? "" : " (inside your network)"}</div>
                {#if v.devices.length > 1}<div><span class="text-ink-3">Devices:</span> {v.devices.join(", ")}</div>{/if}
                <div><span class="text-ink-3">First seen:</span> {fullTime(v.first)}</div>
                <div><span class="text-ink-3">Visits:</span> {v.visits.slice().reverse().map(when).join(" · ")}</div>
                <div><span class="text-ink-3">Requests:</span> {v.hits}</div>
              </div>
            {/if}
          </li>
        {:else}
          <li class="py-4 text-[13.5px] text-ink-3">{filter === "others" ? "Nobody else has opened it in the last 30 days." : "Nothing here in the last 30 days."}</li>
        {/each}
      </ul>
      <p class="mt-2 text-[11.5px] text-ink-3">"You" = your Wi-Fi, Tailscale, your home internet{data.home_ip ? ` (${data.home_ip})` : ""}, or a browser using your sync code.
        "Maybe you" = same kind of device as yours, seen away from home.{data.error ? ` Log read failed: ${data.error}` : ""}</p>
    {:else if failed}
      <p class="text-[13.5px] text-ink-3">Couldn't load visitors.</p>
    {:else}
      <div class="h-[180px] animate-pulse rounded-xl bg-well"></div>
    {/if}
  </div>
</section>
