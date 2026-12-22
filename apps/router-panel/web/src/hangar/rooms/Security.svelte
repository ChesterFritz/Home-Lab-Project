<script>
  // The gate. Every safety check is a bolt around its edge; the lock in the middle goes red when one is open.
  import { onMount } from "svelte";
  import { post } from "../../lib/api.js";
  import { app, load, toast } from "../../lib/store.svelte.js";
  import { ago } from "../../lib/format.js";
  import { plural, word } from "../data.js";
  import { STATUS, WEIGHT, stamp } from "../say.js";

  let { rail, then, engine, openCheck } = $props();
  let checking = $state(false), busy = $state(""), testing = $state(false), look = $state(null), shown = $state("");
  onMount(() => { load("security"); const t = setInterval(() => !document.hidden && load("security"), 60000); return () => clearInterval(t); });

  const s = $derived(app.security), checks = $derived(s?.checks ?? []), w = $derived(s?.watch);
  const fix = $derived(checks.filter((c) => c.status === "risk" || c.status === "warn")), rest = $derived(checks.filter((c) => c.status === "info" || c.status === "ok"));
  const risky = $derived(fix.some((c) => c.status === "risk")), num = (k) => checks.filter((c) => c.status === k).length;
  const EVENT = { "new-device": ["New device", "warn"], worse: ["Needs a look", "risk"], better: ["Fixed", "ok"], opening: ["Port opened", "risk"], closed: ["Port closed", "ok"], start: ["Started", "info"] };
  const verdict = $derived(!s ? (app.error ? app.error : "Reading the router's settings and trying its ports.") : risky ? `${num("risk") === 1 ? "One thing" : `${word(num("risk"))} things`} to fix now${num("warn") ? `, and ${num("warn")} worth a look` : ""}. Each one has the steps, and a button where the panel can do it for you.` : fix.length ? `Nothing serious. ${fix.length === 1 ? "One setting is" : `${word(fix.length)} settings are`} worth a look.` : "Nothing to fix. The watch tells you if that changes.");
  // Bolts run clockwise from the top of the ring.
  const bolt = (i, n) => { const a = -Math.PI / 2 + (i + .5) / n * Math.PI * 2; return [.5535 + Math.cos(a) * .1865, .4745 + Math.sin(a) * .3315]; };
  $effect(() => { for (const k of ["security/fix", "security/all"]) if (then[k]) { shown = then[k]; delete then[k]; } });

  async function again() { checking = true; await load("security", true); checking = false; engine?.sound("lock"); }
  async function run(c) {
    busy = c.id;
    try {
      let r = {}; for (const b of Array.isArray(c.action.body) ? c.action.body : [c.action.body]) r = await post(c.action.path, b); // some fixes cover both bands
      toast(r.note || (r.ok ? "Done. The router confirmed the change." : "Sent, but the router hasn't confirmed it yet."), r.ok ? "ok" : "error"); if (r.ok) engine?.burst("gate", .553, .477, "lock");
    } catch (e) { toast(e.message, "error"); }
    await load("security", true); busy = "";
  }
  async function testPush() { testing = true; try { toast((await post("/api/notify/test")).note); } catch (e) { toast(e.message, "error"); } testing = false; }
  const open = (e, c) => { if (e.currentTarget.open) shown = c.id; else if (shown === c.id) shown = ""; };

  $effect(() => {
    rail["security/gate"] = { text: s ? `Score ${s.score}` : "Checking", bad: risky, wait: !s };
    rail["security/fix"] = { text: !s ? "Waiting" : fix.length ? plural(fix.length, "thing") : "Nothing", bad: fix.length > 0, wait: !s };
    rail["security/all"] = { text: s ? `${num("ok")} fine, ${plural(num("info"), "note")}` : "Waiting", wait: !s };
    rail["security/watch"] = { text: !w ? "Waiting" : !w.minutes ? "Off" : w.last_run ? `Looked ${ago(w.last_run)}` : "Starting", bad: !!w?.last_error, wait: !w };
  });
</script>

{#snippet item(c, i, first)}
  <li style:--c={STATUS[c.status].c}>
    <details class="chk" open={shown ? shown === c.id : first} ontoggle={(e) => open(e, c)}>
      <summary><i class="bolt" aria-hidden="true"></i><b>{c.title}</b><small>{c.short || STATUS[c.status].label}</small></summary>
      <div class="body">
        <p class="tagline">{STATUS[c.status].label}{WEIGHT[c.severity] ? `. ${WEIGHT[c.severity]}.` : "."}</p>
        <p>{c.summary}</p>
        {#if c.evidence.length}<h4>What the panel saw</h4><ul class="seen">{#each c.evidence as e}<li>{e}</li>{/each}</ul>{/if}
        {#if c.fix.length}<h4>{c.status === "ok" || c.status === "info" ? "Good to know" : "What to do"}</h4><ol class="steps">{#each c.fix as f}<li>{f}</li>{/each}</ol>{/if}
        {#if c.action}<button type="button" class={["hbtn", c.status !== "ok" && "main"]} disabled={!!busy} onclick={() => run(c)}>{busy === c.id ? "Working" : c.action.label}</button>{/if}
      </div>
    </details>
  </li>
{/snippet}

<section class="pane" data-on="security/gate">
  <h2 class={["temp", risky && "bad"]}><span class="sr">Safety score </span>{s?.score ?? "?"}<small>of 100</small></h2>
  <p class="hlead">{verdict}</p>
  {#if checks.length}<div class="bolted">{#if look}<b style:color={STATUS[look.status].c}>{look.title}</b><span>{look.short || STATUS[look.status].label}</span>{:else}<b>{plural(checks.length, "bolt")}, one per check</b><span>{fix.length} to look at, {plural(num("info"), "note")}, {num("ok")} fine. Point at one to read it.</span>{/if}</div>{/if}
  <div class="acts">{#if fix.length}<button type="button" class="launch" data-go="security/fix"><span>{risky ? "Fix it" : "Have a look"}</span></button>{/if}<button type="button" class="hbtn" onclick={again} disabled={checking}>{checking ? "Trying every door" : "Check again"}</button><button type="button" class="hbtn" data-go="overview/ask">Ask Claude</button></div>
  <p class="quiet small" role="status">{checking ? "This takes about ten seconds." : s ? `Checked ${ago(s.time)}. Looking changes nothing.` : ""}</p>
</section>
{#each checks as c, i (c.id)}
  {@const [u, v] = bolt(i, checks.length)}
  <div class="tag" data-on="security/gate" data-plate="gate" data-u={u} data-v={v}><button type="button" class={["rivet", c.status]} style:--c={STATUS[c.status].c} aria-label={`${c.title}: ${c.short || STATUS[c.status].label}`} onpointerenter={() => (look = c)} onfocus={() => (look = c)} onpointerleave={() => (look = null)} onblur={() => (look = null)} onclick={() => openCheck(c)}></button></div>
{/each}

<section class="pane widepane" data-on="security/fix">
  <h2>{!s ? "Checking" : fix.length ? `${word(fix.length)} to look at` : "Nothing to do"}</h2>
  {#if fix.length}<ol class="chks scroll">{#each fix as c, i (c.id)}{@render item(c, i, i === 0)}{/each}</ol>
  {:else}<p class="hlead">{s ? "Every check passed or is only worth knowing. The watch keeps looking." : verdict}</p>{/if}
</section>

<section class="pane widepane" data-on="security/all">
  <h2>Every other bolt</h2>
  <ul class="chks scroll">{#each rest as c, i (c.id)}{@render item(c, i, false)}{:else}<li>{s ? "Nothing here." : verdict}</li>{/each}</ul>
  <p class="quiet small">Run from the Orange Pi inside your network, so this is what a device at home can reach. Adapted from <a href="https://github.com/0xCodez/bastion" target="_blank" rel="noreferrer">Bastion</a>.</p>
</section>

<section class="pane formpane" data-on="security/watch">
  <h2>{w && !w.minutes ? "Nobody on watch" : "The night watch"}</h2>
  {#if w?.minutes}
    <p class="hlead">Looks every {w.minutes} minutes for new devices, ports that open, and any check that changes.{w.notifications ? " Each one goes to your phone." : " Phone alerts are off."}</p>
    <dl class="rows"><div><dt>Last look</dt><dd>{w.last_run ? ago(w.last_run) : "Not yet"}</dd></div><div><dt>Devices it knows</dt><dd>{w.known}</dd></div></dl>
    {#if w.notifications}<button type="button" class="more" onclick={testPush} disabled={testing}>{testing ? "Sending" : "Send a test alert to my phone"}</button>{/if}
  {:else if w}<p class="hlead">Set watch_minutes in /etc/router-panel.json to turn it on.</p>{:else}<p class="hlead">{verdict}</p>{/if}
  {#if w?.last_error}<p class="quiet bad">Last look failed: {w.last_error}</p>{/if}
  {#if w}<ol class="names scroll">{#each w.events ?? [] as e}{@const ev = EVENT[e.kind] ?? EVENT.start}<li style:--c={STATUS[ev[1]].c}><b>{e.title}</b><span class="kind">{ev[0]}</span><small>{[e.detail, stamp(e.t)].filter(Boolean).join(". ")}</small></li>{:else}<li class="soft">Nothing in the log yet.</li>{/each}</ol>{/if}
</section>
