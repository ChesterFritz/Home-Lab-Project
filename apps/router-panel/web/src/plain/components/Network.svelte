<script>
  import { onMount } from "svelte";
  import { Power, Undo2 } from "@lucide/svelte";
  import { post } from "../../lib/api.js";
  import { app, load, toast } from "../../lib/store.svelte.js";
  import Sheet from "./Sheet.svelte";
  import Switch from "./Switch.svelte";
  import Card from "./Card.svelte";
  import { setLook } from "../../lib/look.js";
  import { season, setSeason, setSnow, christmasOn, greeting } from "../../lib/season.svelte.js";

  let dns = $state(["", ""]);
  let busy = $state(false);
  let rebootOpen = $state(false);
  let dnsOpen = $state(false);
  let pw = $state({ old: "", new: "", again: "" });

  onMount(async () => {
    await load("network", true);
    resetDns();
  });

  function resetDns() {
    const d = app.network?.dns ?? [];
    dns = [d[0] ?? "", d[1] ?? ""];
  }

  const n = $derived(app.network);
  const dnsDirty = $derived(n && dns.filter(Boolean).join(",") !== (n.dns ?? []).join(","));
  const piHole = $derived(n?.dns?.[0] === "192.168.18.28");

  // A bad DNS entry breaks lookups for every device, so check the addresses before saving.
  const isIPv4 = (v) => /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(v);
  const dnsBad = $derived(dns.map((v) => v.trim() !== "" && !isIPv4(v.trim())));
  const dnsNew = $derived(dns.map((v) => v.trim()).filter(Boolean));
  // No fallback: the backup is empty or the same machine as the primary.
  const noFallback = $derived(dnsNew.length > 0 && (dnsNew.length < 2 || dnsNew[0] === dnsNew[1]));
  const dnsOk = $derived(dnsNew.length > 0 && !dnsBad.some(Boolean));

  async function act(path, body, after) {
    busy = true;
    try {
      const r = await post(path, body);
      toast(r.note || (r.ok ? "Saved. The router confirmed the change." : "Sent, but the router hasn’t confirmed it yet."), r.ok ? "ok" : "error");
      after?.(r);
    } catch (e) {
      toast(e.message, "error");
    }
    busy = false;
    await load("network", true);
    resetDns();
  }

  const pwOk = $derived(pw.new.length >= 8 && /[a-z]/i.test(pw.new) && /\d/.test(pw.new) && pw.new === pw.again && pw.old);
</script>

{#snippet row(label, value)}
  <div class="flex min-h-10 items-center justify-between gap-4 border-t border-rule first:border-t-0">
    <dt class="text-sm text-muted">{label}</dt><dd class="tnum text-right text-sm font-medium">{value}</dd>
  </div>
{/snippet}

<div class="grid gap-5 lg:grid-cols-2 lg:gap-6">
  <Card title="DNS for your devices">
    <p class="text-[14px] leading-relaxed text-muted">
      {piHole ? "Devices ask your Orange Pi (AdGuard) first, so ads are blocked network‑wide." : "The servers your devices use to look up websites."}
    </p>
    <div class="mt-4 grid gap-3 sm:grid-cols-2">
      <label class="block"><span class="label">Primary</span>
        <input class="field tnum" name="dns-primary" inputmode="decimal" bind:value={dns[0]} placeholder="192.168.18.28"
               aria-invalid={dnsBad[0]} aria-describedby={dnsBad[0] ? "dns-primary-err" : undefined} />
        {#if dnsBad[0]}<span id="dns-primary-err" class="mt-1.5 block text-[14px] text-error">Use an address like 192.168.18.28.</span>{/if}</label>
      <label class="block"><span class="label">Backup</span>
        <input class="field tnum" name="dns-backup" inputmode="decimal" bind:value={dns[1]} placeholder="Optional"
               aria-invalid={dnsBad[1]} aria-describedby={dnsBad[1] ? "dns-backup-err" : undefined} />
        {#if dnsBad[1]}<span id="dns-backup-err" class="mt-1.5 block text-[14px] text-error">Use an address like 1.1.1.1, or leave it empty.</span>{/if}</label>
    </div>
    {#if noFallback}
      <p class="mt-3 text-[14px] leading-relaxed text-warn-deep">No fallback: if {dnsNew[0] === "192.168.18.28" ? "the Pi" : dnsNew[0]} stops, no device can look up websites. A public backup such as 1.1.1.1 keeps the internet working, without ad blocking.</p>
    {:else if piHole && n?.dns?.[1] && n.dns[1] !== n.dns[0]}
      <p class="mt-3 text-[14px] leading-relaxed text-muted">Devices sometimes use the backup ({n.dns[1]}) even when the Pi is fine, which skips ad blocking for those lookups.</p>
    {/if}
    <div class="mt-4 flex justify-end gap-2">
      {#if dnsDirty}<button type="button" class="btn" onclick={resetDns}><Undo2 size={16} aria-hidden="true" />Undo</button>{/if}
      <button type="button" class="btn btn-primary" disabled={!dnsDirty || !dnsOk || busy}
              onclick={() => (dnsOpen = true)}>Save DNS</button>
    </div>
  </Card>

  <Card title="UPnP and port forwards">
    {#snippet action()}
      <Switch checked={!!n?.upnp} label="UPnP" disabled={!n || busy} onchange={(v) => act("/api/upnp", { enabled: v })} />
    {/snippet}
    <p class="text-[14px] leading-relaxed text-muted">UPnP lets games and apps open ports on their own. Off is safer; turn it on only if a game reports strict NAT.</p>
    <h3 class="mt-5 border-t border-rule pt-4 text-sm font-medium">Port forwards</h3>
    <ul class="mt-1">
      {#each n?.port_forwards ?? [] as f}
        <li class="flex min-h-10 items-center justify-between gap-3 text-sm">
          <span class="font-medium">{f.name || "Unnamed"}</span>
          <span class="tnum text-muted">{f.protocol} {f.external} → {f.to}:{f.internal}</span>
        </li>
      {:else}
        <li class="flex min-h-10 items-center text-sm text-muted">None</li>
      {/each}
    </ul>
    <p class="mt-2 text-[14px] leading-relaxed text-muted">Your ISP uses CGNAT, so these can’t be reached from the internet. Tailscale is the way in from outside.</p>
  </Card>

  <Card title="Home network">
    <dl>
      {@render row("Router address", n?.lan_ip ?? "–")}
      {@render row("Addresses handed out", n?.dhcp_range?.length ? `.${n.dhcp_range[0].split(".").at(-1)} to .${n.dhcp_range[1].split(".").at(-1)}` : "–")}
      {@render row("Address lease", n?.dhcp_lease ? `${Math.round(n.dhcp_lease / 60)} min` : "–")}
      {#each n?.reservations ?? [] as r}
        {@render row(r.ip === "192.168.18.28" ? "Kept for Orange Pi" : "Reserved", r.ip)}
      {/each}
    </dl>
  </Card>

  <Card title="Theme">
    <div class="flex min-h-12 items-center justify-between gap-4">
      <span class="text-[14px]">Look of this panel</span>
      <div class="cells" role="group" aria-label="Theme">
        <button type="button" class="cell" aria-pressed="true">Normal</button>
        <button type="button" class="cell" aria-pressed="false" onclick={() => setLook("anime")}>Anime</button>
      </div>
    </div>
    <p class="mb-3 text-[14px] leading-relaxed text-muted">Anime turns every page into a painted world with motion and sound. Saved on this device.</p>
    <p class="border-t border-rule pt-4 text-[14px] leading-relaxed text-muted">Christmas turns on by itself on 1 December and off after the 31st: snow, lights and festive colours. Saved on this device.</p>
    <div class="mt-4 flex min-h-12 items-center justify-between gap-4">
      <span class="text-[14px]">Christmas{#if christmasOn()}<span class="ml-2 text-muted">· {greeting()}</span>{/if}</span>
      <div class="cells" role="group" aria-label="Christmas look">
        {#each [["auto", "Auto"], ["on", "On"], ["off", "Off"]] as [id, label]}
          <button type="button" class="cell" aria-pressed={season.mode === id} onclick={() => setSeason(id)}>{label}</button>
        {/each}
      </div>
    </div>
    <div class="flex min-h-12 items-center justify-between gap-4 border-t border-rule">
      <span class="text-[14px]">Falling snow</span>
      <Switch checked={season.snow} label="Falling snow" disabled={!christmasOn()} onchange={setSnow} />
    </div>
  </Card>

  <Card title="Router admin password">
    <p class="text-[14px] leading-relaxed text-muted">For the superadmin account. This panel saves the new one so it can keep signing in.</p>
    <form class="mt-4 grid gap-3" onsubmit={(e) => { e.preventDefault(); act("/api/admin-password", { old: pw.old, new: pw.new }, (r) => { if (r.ok) pw = { old: "", new: "", again: "" }; }); }}>
      <label class="block"><span class="label">Current password</span>
        <input class="field" name="current-password" type="password" autocomplete="current-password" bind:value={pw.old} /></label>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block"><span class="label">New password</span>
          <input class="field" name="new-password" type="password" autocomplete="new-password" aria-describedby="pw-help" bind:value={pw.new} /></label>
        <label class="block"><span class="label">New password again</span>
          <input class="field" name="new-password-again" type="password" autocomplete="new-password" aria-invalid={!!pw.again && pw.new !== pw.again} bind:value={pw.again} /></label>
      </div>
      <p id="pw-help" class={["text-[12px]", pw.again && pw.new !== pw.again ? "text-error" : "text-muted"]}>
        {pw.again && pw.new !== pw.again ? "The new passwords don’t match." : "At least 8 characters, with letters and numbers."}
      </p>
      <div class="flex justify-end"><button type="submit" class="btn" disabled={!pwOk || busy}>Change password</button></div>
    </form>
  </Card>
</div>

<section class="panel mt-5 flex flex-wrap items-center justify-between gap-4 py-5 lg:mt-6">
  <div class="flex min-w-0 items-center gap-2.5">
    <div class="min-w-0">
      <h2 class="text-lg">Restart router</h2>
      <p class="text-[12px] text-muted">Fixes most odd behaviour. Internet and Wi‑Fi drop for 2 to 3 minutes.</p>
    </div>
  </div>
  <button type="button" class="btn btn-danger" onclick={() => (rebootOpen = true)} disabled={busy}><Power size={16} aria-hidden="true" />Restart</button>
</section>

<Sheet bind:open={dnsOpen} title="Change DNS for every device?" confirmLabel="Save DNS" {busy}
       onconfirm={async () => { await act("/api/dns", { servers: dnsNew }); dnsOpen = false; }}>
  Every device on the network will look up websites through {dnsNew.join(" then ")}. Devices pick this up as they reconnect, so a wrong address can leave some of them without internet until you change it back.
  {#if noFallback}<br /><br />There’s no fallback, so if that server stops, lookups stop too.{/if}
</Sheet>

<Sheet bind:open={rebootOpen} title="Restart the router?" confirmLabel="Restart now" danger {busy}
       onconfirm={async () => { await act("/api/reboot", {}); rebootOpen = false; }}>
  Everyone loses internet and Wi‑Fi for 2 to 3 minutes, including this page.
</Sheet>
