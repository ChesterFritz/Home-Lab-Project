<script>
  // The engineer robot's workshop: DNS, doors in the router, addresses, the season, the password, and the big switch.
  import { onMount } from "svelte";
  import { post } from "../../lib/api.js";
  import { app, load, toast } from "../../lib/store.svelte.js";
  import { season, setSeason, setSnow, christmasOn, greeting } from "../../lib/season.svelte.js";
  import { setLook } from "../../lib/look.js";
  import { plural } from "../data.js";
  import Confirm from "../Confirm.svelte";

  let { rail, engine } = $props();
  const PI = "192.168.18.28";
  let dns = $state(["", ""]), busy = $state(false), confirm = $state(null), pw = $state({ old: "", new: "", again: "" });
  onMount(() => { load("network", true).then(resetDns); });
  function resetDns() { const d = app.network?.dns ?? []; dns = [d[0] ?? "", d[1] ?? ""]; }

  const n = $derived(app.network), piFirst = $derived(n?.dns?.[0] === PI);
  // A bad DNS entry breaks lookups for every device, so check the addresses before saving.
  const isIPv4 = (v) => /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(v);
  const dirty = $derived(n && dns.map((v) => v.trim()).filter(Boolean).join(",") !== (n.dns ?? []).join(","));
  const wrong = $derived(dns.map((v) => v.trim() !== "" && !isIPv4(v.trim()))), next = $derived(dns.map((v) => v.trim()).filter(Boolean));
  const alone = $derived(next.length > 0 && (next.length < 2 || next[0] === next[1])), dnsOk = $derived(next.length > 0 && !wrong.some(Boolean));

  async function act(path, body, after, spark = [.61, .35]) {
    busy = true;
    try { const r = await post(path, body); toast(r.note || (r.ok ? "Saved. The router confirmed the change." : "Sent, but the router hasn't confirmed it yet."), r.ok ? "ok" : "error"); if (r.ok) engine?.burst("smith", ...spark, "weld"); after?.(r); }
    catch (e) { toast(e.message, "error"); }
    busy = false; confirm = null;
    await load("network", true); resetDns();
  }
  const askDns = () => (confirm = { title: "Change DNS for every device?", body: `Every device will look up websites through ${next.join(" then ")}. They pick this up as they reconnect, so a wrong address can leave some without internet until you change it back.${alone ? " There is no backup, so if that server stops, lookups stop too." : ""}`, label: "Save DNS", run: () => act("/api/dns", { servers: next }) });
  const askRestart = () => (confirm = { danger: true, title: "Restart the router?", body: "Everyone loses internet and Wi-Fi for 2 to 3 minutes, including this page.", label: "Restart now", run: () => act("/api/reboot", {}) });
  const mismatch = $derived(!!pw.again && pw.new !== pw.again), pwOk = $derived(pw.new.length >= 8 && /[a-z]/i.test(pw.new) && /\d/.test(pw.new) && pw.new === pw.again && !!pw.old);
  const waiting = $derived(app.error || "Reading the router's settings.");
  const end = (ip) => "." + ip.split(".").at(-1);

  $effect(() => {
    rail["network/dns"] = { text: n ? (piFirst ? "Pi first" : n.dns?.[0] || "Automatic") : "Waiting", wait: !n };
    rail["network/doors"] = { text: !n ? "Waiting" : n.upnp ? "UPnP is on" : n.port_forwards?.length ? plural(n.port_forwards.length, "port forward") : "All shut", bad: !!n?.upnp, wait: !n };
    rail["network/house"] = { text: n ? "Addresses" : "Waiting", wait: !n };
    rail["network/look"] = { text: christmasOn() ? "Christmas" : "Anime" };
    rail["network/password"] = { text: "Admin" };
    rail["network/restart"] = { text: "3 minutes" };
  });
</script>

<section class="pane formpane" data-on="network/dns">
  <h2>Who finds the websites</h2>
  <p class="hlead">{!n ? waiting : piFirst ? "Devices ask your Orange Pi first, so adverts are blocked for everyone." : "The servers your devices use to look up websites."}</p>
  {#if n}
    <form class="form scroll" onsubmit={(e) => { e.preventDefault(); if (dirty && dnsOk && !busy) askDns(); }}>
      <div class="duo">
        {#each [["First", PI, "Use an address like 192.168.18.28."], ["Backup", "Optional", "Use an address like 1.1.1.1, or leave it empty."]] as [l, ph, err], i}
          <label class="fld"><span>{l}</span><input class="ctl" inputmode="decimal" autocomplete="off" bind:value={dns[i]} placeholder={ph} aria-invalid={wrong[i]} aria-describedby={wrong[i] ? `dns-e${i}` : undefined} />{#if wrong[i]}<small id={`dns-e${i}`} class="bad">{err}</small>{/if}</label>
        {/each}
      </div>
      {#if alone}<p class="quiet hotline">No backup: if {next[0] === PI ? "the Orange Pi" : next[0]} stops, no device can look up websites. A public one such as 1.1.1.1 keeps the internet working, without ad blocking.</p>
      {:else if piFirst && n.dns[1] && n.dns[1] !== n.dns[0]}<p class="quiet">Devices sometimes use the backup ({n.dns[1]}) even when the Pi is fine. Those lookups skip ad blocking.</p>{/if}
      <div class="acts tight"><button type="submit" class="hbtn main" disabled={!dirty || !dnsOk || busy}>Save DNS</button>{#if dirty}<button type="button" class="hbtn" onclick={resetDns}>Put it back</button>{/if}</div>
    </form>
  {/if}
</section>

<section class="pane formpane" data-on="network/doors">
  <h2>{!n ? "Checking the doors" : n.upnp ? "Apps can open doors" : "The doors are shut"}</h2>
  {#if n}
    <div class="sw"><div><b>UPnP</b><small>Lets games and apps open ports on their own. Off is safer. Turn it on only if a game reports strict NAT.</small></div><button type="button" role="switch" class="tog" aria-checked={!!n.upnp} aria-label="UPnP" disabled={busy} onclick={() => act("/api/upnp", { enabled: !n.upnp }, null, [.56, .5])}><i></i><span>{n.upnp ? "On" : "Off"}</span></button></div>
    <div class="subhead"><h3>Port forwards</h3></div>
    <ul class="names scroll">{#each n.port_forwards ?? [] as f}<li><b>{f.name || "Unnamed"}</b><span>{f.protocol} {f.external}</span><small>to {f.to}:{f.internal}</small></li>{:else}<li class="soft">None</li>{/each}</ul>
    <p class="quiet small">Your provider uses CGNAT, so these can't be reached from the internet. Tailscale is the way in from outside.</p>
  {:else}<p class="hlead">{waiting}</p>{/if}
</section>

<section class="pane" data-on="network/house">
  <h2>Home addresses</h2>
  {#if n}<dl class="rows">
    <div><dt>Router</dt><dd>{n.lan_ip || "No data"}</dd></div>
    {#if n.dhcp_range?.length}<div><dt>Handed out</dt><dd>{end(n.dhcp_range[0])} to {end(n.dhcp_range[1])}</dd></div>{/if}
    {#if n.dhcp_lease}<div><dt>Kept for</dt><dd>{n.dhcp_lease % 3600 ? `${Math.round(n.dhcp_lease / 60)} minutes` : plural(n.dhcp_lease / 3600, "hour")}</dd></div>{/if}
    {#each n.reservations ?? [] as r}<div><dt>{r.ip === PI ? "Saved for the Orange Pi" : "Saved"}</dt><dd>{r.ip}</dd></div>{/each}
  </dl>{:else}<p class="hlead">{waiting}</p>{/if}
</section>

<section class="pane formpane" data-on="network/look">
  <h2>How it looks</h2>
  <p class="hlead">The normal theme is plain pages with a menu down the side. Saved on this device.</p>
  <div class="sw"><b>Theme</b><div class="seg"><button type="button" aria-pressed="true">Anime</button><button type="button" aria-pressed="false" onclick={() => setLook("normal")}>Normal</button></div></div>
  <p class="hlead">{christmasOn() ? `${greeting()}. ` : ""}Christmas turns on by itself on 1 December and off after the 31st: snow and lights.</p>
  <div class="sw"><b>Christmas</b><div class="seg">{#each [["auto", "By itself"], ["on", "On"], ["off", "Off"]] as [id, l]}<button type="button" aria-pressed={season.mode === id} onclick={() => setSeason(id)}>{l}</button>{/each}</div></div>
  <div class="sw"><b>Falling snow</b><button type="button" role="switch" class="tog" aria-checked={season.snow} aria-label="Falling snow" disabled={!christmasOn()} onclick={() => setSnow(!season.snow)}><i></i><span>{season.snow ? "On" : "Off"}</span></button></div>
</section>

<section class="pane formpane" data-on="network/password">
  <h2>The router's own lock</h2>
  <p class="hlead">For the superadmin account. The panel keeps the new one so it can go on signing in.</p>
  <form class="form scroll" onsubmit={(e) => { e.preventDefault(); act("/api/admin-password", { old: pw.old, new: pw.new }, (r) => { if (r.ok) { pw = { old: "", new: "", again: "" }; engine?.burst("gate", .553, .477, "lock"); } }); }}>
    <label class="fld"><span>Password now</span><input class="ctl" type="password" autocomplete="current-password" bind:value={pw.old} /></label>
    <div class="duo"><label class="fld"><span>New password</span><input class="ctl" type="password" autocomplete="new-password" aria-describedby="pw-help" bind:value={pw.new} /></label><label class="fld"><span>New password again</span><input class="ctl" type="password" autocomplete="new-password" aria-invalid={mismatch} bind:value={pw.again} /></label></div>
    <p id="pw-help" class={["quiet small", mismatch && "bad"]}>{mismatch ? "The new passwords don't match." : "At least 8 characters, with letters and numbers."}</p>
    <div class="acts tight"><button type="submit" class="hbtn main" disabled={!pwOk || busy}>Change password</button></div>
  </form>
</section>

<section class="pane" data-on="network/restart">
  <h2>Restart the router</h2>
  <p class="hlead">Fixes most odd behaviour. Internet and Wi-Fi drop for 2 to 3 minutes, for everyone.</p>
  <div class="acts"><button type="button" class="launch" onclick={askRestart} disabled={busy}><span>Restart</span></button></div>
</section>

<Confirm ask={confirm} {busy} onyes={() => confirm.run()} onno={() => (confirm = null)} />
