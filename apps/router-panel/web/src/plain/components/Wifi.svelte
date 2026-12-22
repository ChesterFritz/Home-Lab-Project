<script>
  import { onMount } from "svelte";
  import { KeyRound, Undo2 } from "@lucide/svelte";
  import { post } from "../../lib/api.js";
  import { app, load, toast } from "../../lib/store.svelte.js";
  import { band, bandName } from "../../lib/format.js";
  import Sheet from "./Sheet.svelte";
  import Switch from "./Switch.svelte";
  import Card from "./Card.svelte";
  import NearbyNetworks from "./NearbyNetworks.svelte";

  let form = $state({});        // band -> { channel, width, power }
  let pw = $state({ "2g": "", "5g": "" });
  let confirm = $state(null);   // { title, body, label, run }
  let busy = $state(false);

  onMount(async () => {
    await load("wifi", true);
    reset();
  });

  function reset() {
    for (const [b, w] of Object.entries(app.wifi?.bands ?? {})) {
      form[b] = { channel: w.auto_channel ? 0 : w.channel, width: w.width, power: w.power };
    }
  }

  const bands = $derived(Object.entries(app.wifi?.bands ?? {}).sort(([a]) => (a === "5g" ? -1 : 1)));
  const dirty = (b, w) => form[b] && (form[b].width !== w.width || form[b].power !== w.power ||
    form[b].channel !== (w.auto_channel ? 0 : w.channel));

  async function run(fn) {
    busy = true;
    try {
      const r = await fn();
      toast(r.note || (r.ok ? "Saved. The router confirmed the change." : "Sent, but the router hasn’t confirmed it yet."), r.ok ? "ok" : "error");
    } catch (e) {
      toast(e.message, "error");
    }
    busy = false;
    confirm = null;
    await load("wifi", true);
    reset();
    load("neighbours");
  }

  function applyRadio(b) {
    confirm = {
      title: `Apply ${bandName[b]} changes?`,
      body: `Wi‑Fi on ${bandName[b]} restarts for about 10 seconds. Devices on it reconnect by themselves, though some may jump to the other band.`,
      label: "Apply and restart",
      run: () => post("/api/wifi/radio", { band: b, ...form[b] }),
    };
  }

  function changePassword(b) {
    confirm = {
      title: `Change the ${bandName[b]} password?`,
      body: `Every device on ${app.wifi.bands[b].ssid} disconnects and needs the new password. If you’re using that network now, you’ll lose this page until you reconnect.`,
      label: "Change password",
      run: async () => { const r = await post("/api/wifi/password", { band: b, password: pw[b] }); pw[b] = ""; return r; },
    };
  }
</script>

<div class="grid gap-5 lg:grid-cols-2 lg:gap-6">
  {#each bands as [b, w] (b)}
    <Card>
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2 text-sm font-medium"><span class={["size-2.5 rounded-full", band[b].bg]}></span>{bandName[b]}</div>
          <h2 class="mt-2 truncate text-2xl">{w.ssid}</h2>
          <p class="mt-1 text-sm text-muted">{w.security}, Wi‑Fi 6, channel {w.channel_in_use}{w.auto_channel ? " (auto)" : ""}</p>
        </div>
        <span class={["shrink-0 text-sm font-medium", w.enabled ? "text-success" : "text-muted"]}>{w.enabled ? "On" : "Off"}</span>
      </div>

      {#if form[b]}
        <div class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1.75fr_1fr]">
          <label class="block">
            <span class="label">Channel</span>
            <select class="field" bind:value={form[b].channel}>
              <option value={0}>Automatic</option>
              {#each w.channel_choices as ch}<option value={ch}>{ch}{b === "5g" && ch >= 52 ? " (radar shared)" : ""}</option>{/each}
            </select>
          </label>
          <label class="order-last col-span-2 block sm:order-none sm:col-span-1">
            <span class="label">Width</span>
            <select class="field" bind:value={form[b].width}>
              {#each w.width_choices as ch}<option value={ch.value}>{ch.label}</option>{/each}
            </select>
          </label>
          <label class="block">
            <span class="label">Power</span>
            <select class="field" bind:value={form[b].power}>
              {#each w.power_choices as p}<option value={p}>{p}%</option>{/each}
            </select>
          </label>
        </div>
        <div class="mt-4 flex justify-end gap-2">
          {#if dirty(b, w)}<button type="button" class="btn" onclick={reset}><Undo2 size={16} aria-hidden="true" />Undo</button>{/if}
          <button type="button" class="btn btn-primary" disabled={!dirty(b, w) || busy} onclick={() => applyRadio(b)}>Apply</button>
        </div>
      {/if}

      <div class="mt-6 flex items-center justify-between gap-4 border-t border-rule pt-4">
        <div class="min-w-0">
          <div class="text-sm font-medium">WPS button pairing</div>
          <div class="text-[12px] text-muted">Lets devices join by pressing the router’s button. Safer off.</div>
        </div>
        <Switch checked={w.wps} label={`WPS on ${bandName[b]}`} disabled={busy}
                onchange={(v) => run(() => post("/api/wifi/wps", { band: b, enabled: v }))} />
      </div>

      <form class="mt-4 border-t border-rule pt-4" onsubmit={(e) => { e.preventDefault(); changePassword(b); }}>
        <label class="label" for={`pw-${b}`}>New Wi‑Fi password</label>
        <div class="flex gap-2">
          <input id={`pw-${b}`} name={`password-${b}`} class="field" type="text" autocomplete="off" spellcheck="false" minlength="8" maxlength="63"
                 placeholder="8 to 63 characters" bind:value={pw[b]} />
          <button type="submit" class="btn shrink-0" disabled={pw[b].length < 8 || busy}><KeyRound size={16} aria-hidden="true" />Change</button>
        </div>
      </form>
    </Card>
  {:else}
    <div class="h-96 rounded-input bg-paper-2" aria-busy="true"></div><div class="h-96 rounded-input bg-paper-2" aria-busy="true"></div>
  {/each}
</div>

<NearbyNetworks {busy} onswitch={(b, ch) => { form[b].channel = ch; applyRadio(b); }} />

<Sheet open={!!confirm} title={confirm?.title} confirmLabel={confirm?.label} {busy}
       onconfirm={() => run(confirm.run)} oncancel={() => (confirm = null)}>
  {confirm?.body}
</Sheet>
