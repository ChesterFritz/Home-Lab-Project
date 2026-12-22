<script>
  import { onMount } from "svelte";
  import { ExternalLink, Box } from "@lucide/svelte";
  import { get } from "../../lib/api.js";
  import { app, poll } from "../../lib/store.svelte.js";
  import { bits, bytes, duration, ago } from "../../lib/format.js";
  import Card from "./Card.svelte";
  import Meter from "./Meter.svelte";
  import Spark from "./Spark.svelte";
  import Pi3D from "./Pi3D.svelte";
  import Visitors from "./Visitors.svelte";
  let noPi3d = $state(false);
  let show3d = $state(false);

  const ranges = [["15m", "15 min"], ["1h", "1 hour"], ["6h", "6 hours"], ["24h", "24 hours"]];
  let range = $state("15m");
  let hist = $state(null);

  async function loadHistory() {
    try { hist = await get(`/api/homelab/history?range=${range}`); } catch { /* shown via state error */ }
  }

  onMount(() => {
    const stop = poll("homelab", 5000);
    const t = setInterval(() => !document.hidden && loadHistory(), 30000);
    return () => { stop(); clearInterval(t); };
  });
  $effect(() => { range; loadHistory(); });

  const h = $derived(app.homelab);
  const info = $derived(h?.info);
  const n = $derived(h?.now);
  const c = $derived(h?.checks);
  const host = location.hostname;
  const sevWord = { critical: "Critical", serious: "Serious", warning: "Warning", info: "Info" };

  const checkRows = $derived(c ? [
    { label: "Internet", ok: c.internet?.ok, text: c.internet?.ok ? `${c.internet.ms} ms` : "Unreachable" },
    { label: "DNS (AdGuard)", ok: c.dns?.ok, text: c.dns?.ok ? `${c.dns.ms} ms` : "Not answering" },
    { label: "Tailscale", ok: c.vpn_up, text: c.vpn_up ? "Connected" : "Down" },
    { label: "Last backup", ok: c.backup && Date.now() / 1000 - c.backup.mtime < 2 * 86400,
      text: c.backup ? `${ago(c.backup.mtime)}, ${bytes(c.backup.size)}` : "None found" },
    { label: "System services", ok: !c.failed_units?.length,
      text: c.failed_units?.length ? `${c.failed_units.length} failed` : "All running" },
  ] : []);

  const charts = $derived(hist ? [
    { label: "Processor", values: hist.cpu, max: 100, now: n ? `${Math.round(n.cpu)}%` : "–" },
    { label: "Temperature", values: hist.temp, max: 85, now: n ? `${n.temp.toFixed(1)} °C` : "–" },
    { label: "Memory", values: hist.mem, max: 100, now: n ? `${Math.round(n.mem)}%` : "–" },
    { label: "Network in", values: hist.rx, max: null, now: n ? `${bits(n.rx * 8).value} ${bits(n.rx * 8).unit}` : "–" },
  ] : []);
  const net = (v) => { const b = bits(v * 8); return `${b.value} ${b.unit}`; };
</script>

{#if app.homelabError && !h}
  <div role="alert" class="rounded-card border border-rule bg-error-wash p-5 text-sm text-error-deep">
    <h2 class="text-lg">Can’t reach the homelab monitor</h2>
    <p class="mt-1">{app.homelabError}</p>
  </div>
{:else if !h}
  <div class="grid gap-5 lg:grid-cols-3" aria-busy="true">
    {#each [0, 1, 2] as i}<div class={["h-56 rounded-input bg-paper-2", i === 0 && "lg:col-span-2"]}></div>{/each}
  </div>
{:else}
<div class="grid gap-6">
  {#if h.alerts?.length}
    <div role="alert" class="border border-rule bg-error-wash text-error-deep">
      {#each h.alerts as a}
        <div class="flex items-baseline gap-3 border-b border-ink px-4 py-3 text-sm last:border-b-0">
          <span class="font-medium">{sevWord[a.severity] ?? "Alert"}</span>
          <span class="font-medium">{a.title}</span>
          {#if a.detail}<span class="ml-auto text-right">{a.detail}</span>{/if}
        </div>
      {/each}
    </div>
  {/if}

  <!-- the lead: the board in 3D beside its temperature and load -->
  <section class="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]" aria-label="Orange Pi right now">
    <div class={["tile flex flex-col p-6", n?.temp >= 60 ? "tile-peach" : "tile-sage"]}>
      <p class="text-[14px] font-medium">{info?.hostname ?? "The Orange Pi"} is running at</p>
      <div class="fig mt-3 flex items-baseline text-[6.5rem]">
        {n ? Math.round(n.temp) : "–"}<span class="ml-2 text-4xl">°C</span>
      </div>
      <p class="mt-auto pt-4 text-[14px]">{n?.temp >= 60 ? "Running hot. Check the fan and airflow." : "A comfortable temperature for the board."}</p>
      <button type="button" class="chip mt-4 w-max gap-1.5 bg-surface text-ink" aria-pressed={show3d} onclick={() => (show3d = !show3d)}><Box size={16} aria-hidden="true" />{show3d ? "Hide 3D board" : "Show in 3D"}</button>
    </div>
    <div class="card min-w-0 p-5 sm:p-6">
      <div class="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
        <Meter label="Processor" value={n ? Math.round(n.cpu) : null} hint={n ? `${n.cpu_mhz} MHz` : ""} />
        <Meter label="Memory" value={n ? Math.round(n.mem) : null} hint={n ? bytes(n.mem_used) : ""} />
        <Meter label="Storage" value={c?.disk ? Math.round(c.disk.pct) : null} hint={c?.disk ? `${bytes(c.disk.total - c.disk.used)} free` : ""} />
        <div class="min-w-0">
          <div class="truncate text-xs text-muted">Power</div>
          <div class="fig mt-1.5 text-2xl">{n?.watts != null ? n.watts.toFixed(1) : "–"}<span class="ml-1 text-xs tracking-normal text-muted">W</span></div>
          <div class="mt-3.5 truncate text-xs text-muted">{info?.power_estimated ? "estimated" : "measured"}</div>
        </div>
      </div>
      {#if n?.cores?.length}
        <div class="mt-5 flex items-center gap-3">
          <span class="w-14 shrink-0 text-xs text-muted">Cores</span>
          <div class="grid flex-1 grid-cols-4 gap-2">
            {#each n.cores as v, i}
              <div class="h-1.5 overflow-hidden rounded-full bg-paper-3" title={`Core ${i + 1}: ${v}%`}>
                <div class="grow-x h-full origin-left rounded-full bg-accent" style:transform={`scaleX(${v / 100})`}></div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
      <dl class="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-rule pt-4 text-sm sm:grid-cols-4">
        <div><dt class="kicker">Up for</dt><dd class="mono mt-0.5">{duration(c?.uptime)}</dd></div>
        <div><dt class="kicker">Load</dt><dd class="mono mt-0.5">{c?.load?.map((l) => l.toFixed(2)).join(" ") ?? "–"}</dd></div>
        <div><dt class="kicker">Network</dt><dd class="mono mt-0.5 truncate">{n ? `↓${net(n.rx)} ↑${net(n.tx)}` : "–"}</dd></div>
        <div><dt class="kicker">Link</dt><dd class="mono mt-0.5">{c?.link_mbps ? `${c.link_mbps} Mbps` : "–"}</dd></div>
      </dl>
    </div>
    {#if show3d}
    <div class="card relative h-[26rem] overflow-hidden lg:col-span-2">
      {#if !noPi3d}
        <Pi3D online={c?.internet?.ok !== false} cpu={n?.cpu} temp={n?.temp} mem={n?.mem} rx={n?.rx} tx={n?.tx} disk={c?.disk?.pct} onfallback={() => (noPi3d = true)} />
      {:else}
        <p class="kicker grid h-full place-items-center">3D needs WebGL, which this browser doesn’t offer.</p>
      {/if}
    </div>
    {/if}
  </section>

  <Visitors />

  <div class="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
    <Card title="Apps" body="!p-0">
      <ul>
        {#each info?.links ?? [] as l, i}
          {@const s = c?.links?.find((x) => x.i === i)}
          <li class="border-b border-rule last:border-b-0">
            <a href={l.url.replace("{host}", host)} target="_blank" rel="noopener"
               class="group flex min-h-16 items-center gap-3 py-2 text-ink no-underline">
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium underline-offset-4 group-hover:underline">{l.name}</span>
                <span class="block truncate text-xs text-muted">{l.desc}</span>
              </span>
              {#if s?.up === true}
                <span class="text-sm font-medium">{s.ms} ms</span>
              {:else if s?.up === false}
                <span class="text-sm font-medium text-error">Down</span>
              {/if}
              <ExternalLink size={16} class="shrink-0 text-muted" aria-label="Opens in a new tab" />
            </a>
          </li>
        {/each}
      </ul>
    </Card>
    <Card title="Containers" body="!p-0">
      {#if c?.docker_error}<p class="rounded-input bg-error-wash px-3 py-2 text-sm text-error-deep">{c.docker_error}</p>{/if}
      <ul>
        {#each c?.containers ?? [] as ct}
          {@const ok = ct.state === "running" && ct.health !== "unhealthy"}
          <li class={["flex min-h-14 items-center gap-3 border-b border-rule last:border-b-0", !ok && "bg-error-wash text-error-deep"]}>
            <div class="min-w-0 flex-1">
              <div class="truncate font-medium">{ct.name}</div>
              <div class={["truncate text-xs", ok && "text-muted"]}>{ct.status}</div>
            </div>
            <span class="text-sm font-medium">{ok ? (ct.health === "healthy" ? "Healthy" : "Running") : ct.state === "running" ? "Unhealthy" : "Stopped"}</span>
          </li>
        {:else}
          <li class="py-4 text-sm text-muted">No containers.</li>
        {/each}
      </ul>
    </Card>
    <Card title="Checks" body="!p-0">
      <dl>
        {#each checkRows as r}
          <div class={["flex min-h-12 items-center justify-between gap-3 border-b border-rule last:border-b-0", !r.ok && "bg-error-wash text-error-deep"]}>
            <dt class="text-sm font-medium">{r.label}</dt>
            <dd class={["truncate text-right text-sm", r.ok ? "text-muted" : "font-medium"]}>{r.text}</dd>
          </div>
        {/each}
      </dl>
    </Card>
  </div>

  <Card title="History">
    {#snippet action()}
      <div class="cells" role="group" aria-label="Time range">
        {#each ranges as [id, label]}
          <button type="button" class="cell" aria-pressed={range === id} aria-label={label} onclick={() => (range = id)}>{id}</button>
        {/each}
      </div>
    {/snippet}
    <div class="grid gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
      {#each charts as ch}
        <figure class="min-w-0">
          <figcaption class="flex items-baseline justify-between gap-2">
            <span class="text-sm font-medium text-muted">{ch.label}</span>
            <span class="text-sm font-medium">{ch.now}</span>
          </figcaption>
          <div class="mt-2 overflow-hidden rounded-input border border-rule bg-paper-2 pt-2">
            <Spark values={ch.values} max={ch.max} height={64} label={`${ch.label} over the last ${range}`} />
          </div>
        </figure>
      {:else}
        {#each [0, 1, 2, 3] as _}<div class="h-24 rounded-input bg-paper-2" aria-busy="true"></div>{/each}
      {/each}
    </div>
  </Card>

  <Card title="Recent activity" body="!p-0">
      <ol>
        {#each (h.events ?? []).slice(0, 6) as e}
          <li class="flex min-h-14 items-start gap-3 border-b border-rule py-2.5 last:border-b-0">
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-medium">{e.title}</div>
              {#if e.detail}<div class="truncate text-xs text-muted">{e.detail}</div>{/if}
            </div>
            <time class="shrink-0 text-xs text-muted" datetime={new Date(e.t * 1000).toISOString()}>{ago(e.t)}</time>
          </li>
        {:else}
          <li class="py-4 text-sm text-muted">Nothing recent.</li>
        {/each}
      </ol>
  </Card>

  {#if info}
    <dl class="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
      <div class="flex gap-1.5"><dt>Board</dt><dd class="text-ink-2">{info.model}</dd></div>
      <div class="flex gap-1.5"><dt>System</dt><dd class="text-ink-2">{info.os}</dd></div>
      <div class="flex gap-1.5"><dt>Kernel</dt><dd class="text-ink-2">{info.kernel}</dd></div>
      <div class="flex gap-1.5"><dt>CPU</dt><dd class="text-ink-2">{info.cores} cores up to {info.cpu_max_mhz} MHz</dd></div>
    </dl>
  {/if}
</div>
{/if}
