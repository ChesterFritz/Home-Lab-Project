<script>
  // The whole panel is one world. This is its frame: the picture, the menu, the places along the bottom,
  // messages, and whichever page's words are on screen. engine.js moves the camera; the rooms hold the content.
  import { onMount, tick, untrack } from "svelte";
  import { get, post } from "../lib/api.js";
  import { app, load, poll, toast as say } from "../lib/store.svelte.js";
  import { ago, deviceName } from "../lib/format.js";
  import { season, christmasOn } from "../lib/season.svelte.js";
  import { shape } from "./data.js";
  import { PAGES, PLACE, fromHash, pageOf } from "./places.js";
  import { createHangar } from "./engine.js";
  import { setLook } from "../lib/look.js";
  import Garland from "./Garland.svelte";
  import Home from "./rooms/Home.svelte";
  import Devices from "./rooms/Devices.svelte";
  import Wifi from "./rooms/Wifi.svelte";
  import Security from "./rooms/Security.svelte";
  import Blocking from "./rooms/Blocking.svelte";
  import Homelab from "./rooms/Homelab.svelte";
  import Settings from "./rooms/Settings.svelte";
  import "./hangar.css";
  import "./rooms.css";

  const ROOMS = { overview: Home, devices: Devices, wifi: Wifi, security: Security, blocking: Blocking, homelab: Homelab, network: Settings };
  let root, engine = $state(null);
  let place = $state(fromHash(location.hash)), room = $state(""), pick = $state(-1), menu = $state(false), clock = $state(Date.now());
  const rail = $state({}), then = $state({}); // rail: what each place says about itself; then: what to open on arrival

  const D = $derived(shape(app.homelab));
  const Room = $derived(ROOMS[room]);
  const page = $derived(pageOf(PLACE[place].page));
  const flagged = $derived(app.security?.checks?.filter((c) => c.status === "risk" || c.status === "warn").length ?? 0);
  const badge = $derived({ homelab: app.homelab?.alerts?.length ?? 0, security: flagged });

  // One line when the numbers on screen are old or can't be read. Each page has its own source.
  const source = $derived({ homelab: "homelab", blocking: "blocking" }[page.id] ?? "overview");
  const age = $derived(app.updated[source] ? clock / 1000 - app.updated[source] : 0);
  const lost = $derived(source === "blocking" ? "" // that page says it itself
    : source === "homelab" ? (app.homelabError && D ? `Lost contact with the Orange Pi. Last reading ${ago(app.updated.homelab)}.` : D && age > 60 ? `These numbers are from ${ago(app.updated.homelab)}.` : "")
    : app.error || (age > 75 ? `These numbers are from ${ago(app.updated.overview)}.` : ""));

  // ── the last change that can be taken back, offered for 30 minutes ──
  let undo = $state(null), hidden = $state(0), undoing = $state(false);
  const canUndo = $derived(undo && undo.until > clock / 1000 && undo.t !== hidden);
  async function runUndo() {
    undoing = true;
    try {
      const r = await post("/api/undo"); say(r.note, r.ok ? "ok" : "error"); undo = null;
      dispatchEvent(new Event("rp-undone")); for (const w of ["wifi", "network", "security", "blocking"]) load(w, true);
    } catch (e) { say(e.message, "error"); }
    undoing = false;
  }
  async function signOut() { await post("/api/logout").catch(() => {}); location.reload(); }

  onMount(() => {
    const stops = [poll("security", 120000)];
    const every = setInterval(() => (clock = Date.now()), 5000);
    get("/api/undo").then((r) => (undo = r.undo)).catch(() => {});
    const onUndo = (e) => (undo = e.detail);
    addEventListener("rp-undo", onUndo);
    const demo = import.meta.env.MODE === "demo"; // lets the test scripts read the canvas and the sound log
    engine = createHangar(root, {
      keep: demo, values: () => rail,
      onplace: (k) => { place = k; menu = false; }, onroom: async (r) => { room = r; await tick(); },
      onpick: (i) => (pick = i), onmenu: (v) => (menu = v), onthen: (k, v) => (then[k] = v),
      refresh: async () => { await load("homelab"); await tick(); },
      extra: (go) => [
        ...(app.devices?.devices ?? []).map((d) => ({ t: deviceName(d), s: d.online ? "Device" : "Device, away", k: `${d.ip} ${d.vendor ?? ""}`, f: () => { if (d.online) then["devices/map"] = d.mac; go(d.online ? "devices/map" : "devices/away"); } })),
        ...(app.security?.checks ?? []).map((c) => ({ t: c.title, s: "Safety check", k: "security " + c.id, f: () => openCheck(c, go) })),
        { t: "Pitaka", s: "Home app", k: "money", f: () => open("http://pitaka.local/", "_blank", "noopener") }, { t: "Highlight Recall", s: "Home app", k: "study csa", f: () => open("http://recall.local/", "_blank", "noopener") },
        { t: "Normal theme", s: "Panel", k: "look style plain light dark switch", f: () => setLook("normal") },
        { t: "Sign out", s: "Panel", k: "log out leave", f: signOut },
      ],
    });
    if (demo) window.__hangar = engine;
    return () => { stops.forEach((s) => s()); clearInterval(every); removeEventListener("rp-undo", onUndo); engine.destroy(); };
  });
  function openCheck(c, go = engine.go) { const k = c.status === "risk" || c.status === "warn" ? "security/fix" : "security/all"; then[k] = c.id; go(k); }

  // The page you are on reads often, the others just often enough for their labels.
  const live = $derived(page.id === "overview"), lab = $derived(page.id === "homelab");
  $effect(() => { const ms = live ? 5000 : 20000; return untrack(() => poll("overview", ms)); });
  $effect(() => { const ms = lab ? 5000 : 20000; return untrack(() => poll("homelab", ms)); });

  // Hand the engine fresh numbers once the page has drawn its own labels.
  $effect(() => { if (engine && D) { const d = D; tick().then(() => untrack(() => engine.update(d))); } });
  const xmas = $derived(christmasOn());
  $effect(() => { engine?.mood({ snow: xmas && season.snow ? 1 : 0 }); });
  $effect(() => { const b = app.blocking; engine?.mood({ sleep: app.blockingError || (b && b.configured && (!b.on || !b.running)) ? 1 : 0 }); });
  $effect(() => { const c = app.security?.checks; engine?.mood({ alert: c?.some((x) => x.status === "risk") ? 1 : c?.some((x) => x.status === "warn") ? .25 : 0 }); });
  // The town burns brighter the more the line carries: 1 Mbps is a flicker, 100 Mbps is a festival.
  $effect(() => { const t = app.overview?.traffic?.at(-1); engine?.mood({ glow: Math.min(1, Math.max(0, Math.log10(Math.max(1, (t?.down ?? 0) / 1e5)) / 3)) }); });
  $effect(() => { engine?.mood({ boost: app.speed?.running ? 1 : 0 }); });
  $effect(() => { if (app.toast) untrack(() => engine?.sound(app.toast.kind === "error" ? "denied" : "win")); });
</script>

<div class="hg" bind:this={root} data-at={place} data-xmas={xmas ? "" : undefined}>
  <canvas aria-hidden="true"></canvas>
  <div class="fallback" hidden></div>
  <div class="shade"></div>
  {#if xmas}<Garland />{/if}

  <header class="top">
    <button type="button" class="menu" aria-expanded={menu} data-menu>{menu ? "Close" : page.label}</button>
    <nav aria-label="Pages" class={menu ? "open" : ""}>
      {#each PAGES as p}<a href={"#" + p.id} aria-current={p.id === page.id ? "page" : undefined}>{p.label}{#if badge[p.id]}<sup aria-label={`${badge[p.id]} need attention`}>{badge[p.id]}</sup>{/if}</a>{/each}
      <button type="button" class="out" onclick={() => setLook("normal")}>Normal theme</button>
      <button type="button" class="out" onclick={signOut}>Sign out</button>
    </nav>
    <div class="tools">
      <button type="button" class="tool" data-find aria-label="Find anything"><kbd>/</kbd><span>Find</span></button>
      <button type="button" class="tool" data-snd aria-label="Sound" aria-pressed="false"><span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="lbl">Sound off</span></button>
      <button type="button" class="tool" data-still aria-label="Pause motion" aria-pressed="false"><svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true"><path d="M2 1h3v14H2zM9 1h3v14H9z" fill="currentColor" /></svg><span class="lbl">Pause motion</span></button>
      <button type="button" class="tool" onclick={() => setLook("normal")} aria-label="Normal theme" title="Normal theme"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 2.5h13v11h-13zM6 2.5v11M8.5 6h4M8.5 9h4" fill="none" stroke="currentColor" stroke-width="1.8" /></svg><span class="lbl">Normal theme</span></button>
      <button type="button" class="tool leave" onclick={signOut}>Sign out</button>
    </div>
  </header>

  <div class="notes">
    {#if lost}<p class="lost" role="status">{lost}</p>{/if}
    {#if app.toast}{#key app.toast}<p class={["note", app.toast.kind === "error" && "err"]} role="status">{app.toast.text}</p>{/key}{/if}
    {#if canUndo}
      <div class="undo" role="status"><span><small>Last change</small>{undo.label}</span><button type="button" onclick={runUndo} disabled={undoing}>{undoing ? "Undoing" : "Undo"}</button><button type="button" onclick={() => (hidden = undo.t)}>Keep it</button></div>
    {/if}
  </div>

  <main>
    <h1 class="sr">{page.label}</h1>
    {#if Room}{#key room}<Room {rail} {then} {D} {pick} {engine} {openCheck} {place} />{/key}{/if}
  </main>

  <div class="flare" aria-hidden="true"><i></i></div><div class="word" lang="ja" aria-hidden="true"></div><div class="siren"></div><p class="sub" aria-hidden="true"></p><div class="sr" aria-live="polite" data-live></div>
  <nav class="rail" aria-label={page.label} style:--places={page.places.length}>
    <div class="mark"></div>
    {#each page.places as p, i (page.id + p.id)}
      {@const v = rail[`${page.id}/${p.id}`]}
      <button type="button" class="go" data-go={`${page.id}/${p.id}`} aria-current={place === `${page.id}/${p.id}` ? "true" : undefined}><kbd aria-hidden="true">{i + 1}</kbd><b>{p.name}</b><span class={v?.bad ? "bad" : ""}>{v?.text ?? ""}</span></button>
    {/each}
    {#if page.launch}<button type="button" class="launch" data-launch><span>Launch<small>Go through every check</small></span></button>{/if}
  </nav>
  <!-- svelte-ignore a11y_media_has_caption -->
  <div class="film" role="dialog" aria-label="Launch film" hidden><video playsinline preload="none"></video><button type="button" class="hbtn" data-skip>Skip</button></div>
  <dialog class="find" aria-label="Find anything"><input type="text" placeholder="Go to, open or switch" role="combobox" aria-expanded="true" aria-controls="hg-fl" aria-label="Find a page, device, service or setting" autocomplete="off" spellcheck="false" /><ul id="hg-fl" role="listbox"></ul><div class="keys"><kbd>1</kbd> to <kbd>{page.places.length}</kbd> jump, <kbd>←</kbd> <kbd>→</kbd> step, <kbd>L</kbd> launch, <kbd>M</kbd> sound</div></dialog>
</div>
