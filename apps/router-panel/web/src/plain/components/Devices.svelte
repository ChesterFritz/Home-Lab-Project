<script>
  import { onMount } from "svelte";
  import { RefreshCw } from "@lucide/svelte";
  import { app, load, poll } from "../../lib/store.svelte.js";
  import { band, bandName, deviceName, maker, routerDuration, signal } from "../../lib/format.js";

  let showOffline = $state(false);
  let refreshing = $state(false);

  onMount(() => poll("devices", 10000, true));

  const all = $derived(app.devices?.devices ?? []);
  const online = $derived(all.filter((d) => d.online));
  const offline = $derived(all.filter((d) => !d.online));
  const counts = $derived(["5g", "2g", "lan"].map((b) => [b, online.filter((d) => d.connection === b).length]));

  async function refresh() {
    refreshing = true;
    await load("devices", true);
    refreshing = false;
  }
</script>

{#snippet line(conn, port)}
  <span class="flex items-center gap-2 whitespace-nowrap">
    {#if band[conn]}<span class={["size-2.5 shrink-0 rounded-full", band[conn].bg]}></span>{/if}{bandName[conn] ?? port}
  </span>
{/snippet}

<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
  <dl class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
    <div class="flex items-baseline gap-2"><dt class="sr-only">Connected</dt><dd class="fig text-3xl">{online.length}</dd><span class="text-muted">connected</span></div>
    {#each counts as [b, n]}
      <div class="flex items-center gap-2"><dt>{@render line(b)}</dt><dd class="font-medium">{n}</dd></div>
    {/each}
  </dl>
  <button type="button" class="btn" onclick={refresh} disabled={refreshing}>
    <RefreshCw size={16} class={refreshing ? "animate-spin" : ""} aria-hidden="true" />Refresh
  </button>
</div>

<div class="panel overflow-x-auto">
  <table class="w-full text-sm">
    <thead>
      <tr class="border-b border-rule">
        <th class="px-0 py-3">Device</th>
        <th class="hidden px-2 py-3 sm:table-cell">Connected by</th>
        <th class="hidden px-2 py-3 md:table-cell">Address</th>
        <th class="hidden px-2 py-3 text-right sm:table-cell">Link speed</th>
        <th class="px-4 py-3 text-right sm:px-5">Signal</th>
      </tr>
    </thead>
    <tbody>
      {#each online as d (d.mac)}
        {@const s = signal(d.radio?.rssi)}
        <tr class="border-b border-rule last:border-b-0">
          <td class="px-0 py-3">
            <div class="truncate font-medium">{deviceName(d)}</div>
            {#if maker(d)}<div class="mt-0.5 truncate text-xs text-muted">{maker(d)}</div>{/if}
            <div class="mt-0.5 flex items-center gap-3 text-xs text-muted md:hidden">
              <span class="sm:hidden">{@render line(d.connection, d.port)}</span><span class="truncate">{d.ip}</span>
            </div>
          </td>
          <td class="hidden px-2 py-3 sm:table-cell">{@render line(d.connection, d.port)}</td>
          <td class="hidden px-2 py-3 text-ink-2 md:table-cell">{d.ip}</td>
          <td class="hidden px-2 py-3 text-right sm:table-cell">{d.radio ? `${Math.max(d.radio.rx_mbps, d.radio.tx_mbps)} Mbps` : "–"}</td>
          <td class="px-0 py-3">
            {#if d.radio}
              <div class="flex items-center justify-end gap-2" title={`${d.radio.rssi} dBm`}>
                <span class="hidden text-xs text-muted lg:inline">{s.word}, {d.radio.rssi} dBm</span>
                <span class="flex h-4 items-end gap-[3px]" role="img" aria-label={`Signal ${s.word}, ${d.radio.rssi} dBm`}>
                  {#each [1, 2, 3, 4] as b}
                    <span class={["w-[5px] rounded-[1px]", b <= s.bars ? "bg-ink" : "bg-rule-2"]} style:height={`${b * 25}%`}></span>
                  {/each}
                </span>
              </div>
            {:else}
              <div class="text-right text-xs text-muted">{d.connection === "lan" ? "Wired" : "Joining"}</div>
            {/if}
          </td>
        </tr>
      {:else}
        <tr><td colspan="5" class="px-5 py-10 text-center text-muted">{app.devices ? "No devices connected." : "Loading devices…"}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

{#if offline.length}
  <button type="button" class="btn mt-5 whitespace-nowrap" onclick={() => (showOffline = !showOffline)} aria-expanded={showOffline}>
    {showOffline ? "Hide" : "Show"} {offline.length} recently seen
  </button>
  {#if showOffline}
    <div class="panel mt-3 overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-rule">
            <th class="px-0 py-3">Device</th>
            <th class="px-2 py-3">Was on</th>
            <th class="hidden px-2 py-3 md:table-cell">Address</th>
            <th class="px-4 py-3 text-right sm:px-5">Last seen</th>
          </tr>
        </thead>
        <tbody>
          {#each offline as d (d.mac)}
            <tr class="border-b border-rule text-ink-2 last:border-b-0">
              <td class="max-w-0 truncate px-4 py-3 font-medium sm:px-5 md:max-w-none">{deviceName(d)}</td>
              <td class="px-2 py-3">{@render line(d.connection, d.port)}</td>
              <td class="hidden px-2 py-3 md:table-cell">{d.ip}</td>
              <td class="whitespace-nowrap px-4 py-3 text-right sm:px-5">{routerDuration(d.online_for)} ago</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
{/if}
