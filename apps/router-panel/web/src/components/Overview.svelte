<script>
  import { onMount } from "svelte";
  import { app, poll } from "../lib/store.svelte.js";
  import { duration, ago } from "../lib/format.js";
  import Card from "./Card.svelte";
  import Meter from "./Meter.svelte";
  import NetworkFlow from "./NetworkFlow.svelte";
  import TrafficChart from "./TrafficChart.svelte";

  onMount(() => {
    const stops = [poll("overview", 5000), poll("devices", 20000), poll("homelab", 10000)];
    return () => stops.forEach((s) => s());
  });

  const o = $derived(app.overview);
  const last = $derived(o?.traffic?.at(-1));
  const online = $derived(o ? o.wan?.internet?.status === "Connected" : true);

  // Fiber receive power: -27 (weakest allowed) .. -8 (strongest allowed). Best around -15..-20.
  const rx = $derived(o?.fiber?.rx_dbm);
  const rxPos = $derived(rx == null ? 0 : Math.min(1, Math.max(0, (rx + 27) / 19)));
  const rxWord = $derived(rx == null ? "" : rx < -25 ? "Weak" : rx < -23 ? "Low" : rx > -10 ? "Too strong" : "Healthy");
  // The scale as signage: weak, low, healthy, too strong (dBm bounds).
  const zones = [
    { label: "Weak", from: -27, to: -25 },
    { label: "Low", from: -25, to: -23 },
    { label: "Healthy", from: -23, to: -10 },
    { label: "Too strong", from: -10, to: -8 },
  ];

  const h = $derived(app.homelab);
  const hn = $derived(h?.now);
  const hc = $derived(h?.checks);
  const running = $derived(hc?.containers?.filter((c) => c.state === "running").length ?? 0);
  const totalC = $derived(hc?.containers?.length ?? 0);
  const checks = $derived(hc ? [
    { label: "Services", ok: running === totalC && !hc.docker_error, text: `${running} of ${totalC} running` },
    { label: "Ad‑blocking DNS", ok: hc.dns?.ok, text: hc.dns?.ok ? `${hc.dns.ms} ms` : "Not answering" },
    { label: "Tailscale", ok: hc.vpn_up, text: hc.vpn_up ? "Connected" : "Down" },
    { label: "Backup", ok: hc.backup && Date.now() / 1000 - hc.backup.mtime < 2 * 86400, text: hc.backup ? ago(hc.backup.mtime) : "None" },
  ] : []);
</script>

{#snippet row(label, value, cls = "")}
  <div class="flex min-h-10 items-center justify-between gap-4 border-t border-rule first:border-t-0">
    <dt class="whitespace-nowrap text-sm text-muted">{label}</dt>
    <dd class={["truncate text-right text-sm font-medium", cls]}>{value}</dd>
  </div>
{/snippet}

<div class="grid gap-5 lg:gap-6">
  <NetworkFlow down={last?.down} up={last?.up} {online} bands={o?.bands} devices={app.devices?.devices ?? []} />

  <div class="grid gap-5 lg:grid-cols-5 lg:gap-6">
    <TrafficChart points={o?.traffic ?? []} class="lg:col-span-3" />

    <Card title="Homelab" class="lg:col-span-2">
      {#snippet action()}
        <a href="#homelab" class="flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4 hover:text-accent">Open homelab</a>
      {/snippet}
      {#if app.homelabError && !h}
        <p class="rounded-input bg-error-wash px-3 py-2 text-sm text-error-deep">{app.homelabError}</p>
      {:else}
        <div class="grid grid-cols-3 gap-4">
          <Meter label="CPU" value={hn ? Math.round(hn.cpu) : null} />
          <Meter label="Temp" value={hn ? Math.round(hn.temp) : null} unit="°C" max={85} warn={hn?.temp >= 60} />
          <Meter label="Memory" value={hn ? Math.round(hn.mem) : null} />
        </div>
        <dl class="mt-5 border-t border-rule">
          {#each checks as c}
            <div class={["flex min-h-10 items-center justify-between gap-4 border-b border-rule px-2 last:border-b-0", !c.ok && "bg-error-wash text-error-deep"]}>
              <dt class="text-sm font-medium">{c.label}</dt>
              <dd class={["truncate text-right text-sm", c.ok ? "text-muted" : "font-semibold"]}>{c.text}</dd>
            </div>
          {/each}
        </dl>
      {/if}
    </Card>
  </div>

  <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
    <Card title="Fiber signal">
      {#snippet action()}
        {#if rxWord}<span class={["text-sm font-medium", rxWord === "Healthy" ? "text-success" : "text-error"]}>{rxWord}</span>{/if}
      {/snippet}
      <div class="fig text-5xl">{rx ?? "–"}<span class="ml-2 text-base font-medium text-muted">dBm</span></div>
      <div class="relative mt-5">
        <div class="flex h-2 gap-0.5" role="presentation">
          {#each zones as z, i}
            <div class={["h-full rounded-full", z.label === "Healthy" ? "bg-accent" : "bg-paper-3"]} style:flex-grow={z.to - z.from}></div>
          {/each}
        </div>
        <div class="absolute -top-1.5 size-5 -translate-x-1/2 rounded-full border-2 border-surface bg-ink shadow-panel" style:left={`${rxPos * 100}%`} aria-hidden="true"></div>
      </div>
      <div class="mt-2 flex justify-between text-xs text-muted"><span>−27 weak</span><span>−8 strong</span></div>
      <p class="mt-4 text-sm text-ink-2">Laser {o?.fiber?.tx_dbm ?? "–"} dBm out, module at {o?.fiber?.temperature_c ?? "–"} °C.</p>
    </Card>

    <Card title="Internet connection">
      <dl>
        {@render row("Status", o?.wan?.internet?.status ?? "–", online ? "font-semibold text-accent" : "font-semibold text-error")}
        {@render row("Address", o?.wan?.internet?.ip ?? "–")}
        {@render row("ISP DNS", o?.wan?.internet?.dns?.join(", ") ?? "–")}
        {@render row("Fiber up for", duration(o?.fiber?.link_seconds))}
      </dl>
      {#if o?.wan?.cgnat}
        <p class="mt-3 text-[13px] leading-relaxed text-muted">Your ISP shares a public address (CGNAT), so port forwards can't be reached from outside. Use Tailscale.</p>
      {/if}
    </Card>

    <Card title="Router" class="sm:col-span-2 lg:col-span-1">
      <div class="grid grid-cols-2 gap-4">
        <Meter label="Processor" value={o?.system?.cpu} warn={o?.system?.cpu > 85} />
        <Meter label="Memory" value={o?.system?.memory} warn={o?.system?.memory > 85} />
      </div>
      <dl class="mt-4">
        {@render row("Up for", duration(o?.system?.uptime))}
        {@render row("Firmware", o?.system?.firmware ?? "–")}
      </dl>
    </Card>
  </div>
</div>
