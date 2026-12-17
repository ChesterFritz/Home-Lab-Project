<script>
  import { onMount } from "svelte";
  import { House, MonitorSmartphone, Wifi, ShieldCheck, Server, Settings2, LogOut } from "@lucide/svelte";
  import { get, post } from "./lib/api.js";
  import { app, load } from "./lib/store.svelte.js";
  import { ago, longDuration } from "./lib/format.js";
  import Login from "./components/Login.svelte";
  import Overview from "./components/Overview.svelte";
  import Devices from "./components/Devices.svelte";
  import Wifi_ from "./components/Wifi.svelte";
  import Homelab from "./components/Homelab.svelte";
  import Network from "./components/Network.svelte";
  import Security from "./components/Security.svelte";
  import ThemeSwitch from "./components/ThemeSwitch.svelte";
  import UndoBar from "./components/UndoBar.svelte";

  // Each section has its own pastel square in the sidebar, like a Mac settings list.
  const tabs = [
    { id: "overview", label: "Overview", icon: House, tile: "tile-sage", page: Overview },
    { id: "devices", label: "Devices", icon: MonitorSmartphone, tile: "tile-sky", sub: "Everything connected to your network", page: Devices },
    { id: "wifi", label: "Wi‑Fi", icon: Wifi, tile: "tile-butter", sub: "Two separate networks, so you pick the band", page: Wifi_ },
    { id: "security", label: "Security", icon: ShieldCheck, tile: "tile-peach", sub: "Open doors into your network, and a watch for new ones", page: Security },
    { id: "homelab", label: "Homelab", icon: Server, tile: "tile-clay", sub: "Orange Pi health, services and apps", page: Homelab },
    { id: "network", label: "Settings", icon: Settings2, tile: "tile-clay", sub: "DNS, UPnP, passwords and maintenance", page: Network },
  ];

  let me = $state(null);
  let tab = $state(tabFromHash());
  let now = $state(Date.now());
  const current = $derived(tabs.find((t) => t.id === tab));

  function tabFromHash() {
    const h = location.hash.slice(1);
    return tabs.some((t) => t.id === h) ? h : "overview";
  }

  const online = $derived(app.overview ? app.overview.wan?.internet?.status === "Connected" : null);
  const deviceCount = $derived(app.devices?.devices?.filter((d) => d.online).length);
  const alerts = $derived(app.homelab?.alerts?.length ?? 0);
  const flagged = $derived(app.security?.checks?.filter((c) => c.status === "risk" || c.status === "warn") ?? []);
  const risks = $derived(flagged.length);
  const urgent = $derived(flagged.some((c) => c.status === "risk"));
  const lastUpdate = $derived(Math.max(0, ...Object.values(app.updated)));
  const stale = $derived(lastUpdate && now / 1000 - lastUpdate > 60);
  const fiberUp = $derived(longDuration(app.overview?.fiber?.link_seconds));

  // The Overview heading says how home is in one sentence; the green words are the point.
  const headline = $derived.by(() => {
    if (online === false) return { pre: "The internet is ", em: "down", post: " right now" };
    const toFix = flagged.filter((c) => c.status === "risk").length;
    if (toFix) return { pre: "", em: `${toFix} thing${toFix === 1 ? "" : "s"} to fix`, post: " on your network" };
    if (deviceCount == null) return { pre: "Checking on home…", em: "", post: "" };
    return { pre: flagged.length ? "Almost all good at home, " : "All good at home, ", em: `${deviceCount} device${deviceCount === 1 ? "" : "s"}`, post: " online" };
  });
  const summary = $derived.by(() => {
    if (online === false) return "The fiber light is probably red. Check the cable, or call Converge if it stays down.";
    if (!app.overview || !app.security) return "Reading the router and running the safety checks…";
    const up = fiberUp ? `The fiber has been up for ${fiberUp}` : "";
    const check = flagged[0];
    const tail = check ? `${risks === 1 ? "one thing" : `${risks} things`} to check, starting with ${check.title.toLowerCase()}` : "nothing needs fixing";
    return up ? `${up}, and ${tail}` : tail[0].toUpperCase() + tail.slice(1);
  });

  onMount(async () => {
    me = await get("/api/me").catch(() => ({ signed_in: false }));
    const onHash = () => { tab = tabFromHash(); scrollTo({ top: 0 }); };
    addEventListener("hashchange", onHash);
    const clock = setInterval(() => (now = Date.now()), 5000);
    let t;
    if (me.signed_in) {
      const tick = () => {
        if (document.hidden) return;
        if (tab !== "overview") load("overview");
        if (tab !== "homelab" && tab !== "overview") load("homelab");
      };
      load("overview"); load("devices"); load("homelab"); load("security");
      t = setInterval(tick, 20000);
    }
    return () => { removeEventListener("hashchange", onHash); clearInterval(t); clearInterval(clock); };
  });

  async function signOut() {
    await post("/api/logout").catch(() => {});
    location.reload();
  }

  const badge = (id) => (id === "homelab" ? alerts : id === "security" ? risks : 0);
</script>

{#snippet status()}
  {#if online !== null}
    <p role="status" class="flex items-center gap-2 text-[12px] text-muted">
      {#key lastUpdate}
        <span class={["size-2 shrink-0 rounded-full", stale ? "bg-muted" : online ? "bg-live [animation:live-once_.6s_ease-out_1]" : "bg-error"]} aria-hidden="true"></span>
      {/key}
      <span>{stale ? "Data is stale" : online ? "Live from the router" : "Internet down"}{lastUpdate && !stale ? `, ${ago(lastUpdate)}` : ""}</span>
    </p>
  {/if}
{/snippet}

{#if me === null}
  <div class="min-h-dvh"></div>
{:else if !me.signed_in}
  <Login setupNeeded={me.setup_needed} />
{:else}
  <div class="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:bg-[linear-gradient(90deg,var(--color-side)_16rem,transparent_16rem)]">
    <!-- sidebar (wide screens) -->
    <aside class="sticky top-0 hidden h-dvh flex-col gap-0.5 bg-side px-4 py-5 lg:flex" aria-label="Sections">
      <a href="#overview" class="mb-4 flex items-center gap-3 rounded-input px-2.5 py-1 no-underline">
        <img src="icon.svg" alt="" width="40" height="40" class="size-10 rounded-[13px]" />
        <span class="min-w-0"><b class="block font-display text-[17px] font-semibold leading-tight">Home Network</b><span class="block truncate text-[12px] text-muted">Converge fiber, Orange Pi</span></span>
      </a>
      <nav class="grid gap-0.5">
        {#each tabs as t}
          <a href={"#" + t.id} aria-current={tab === t.id ? "page" : undefined}
             class={["flex min-h-11 items-center gap-3 rounded-input px-2.5 font-medium no-underline transition-colors duration-[var(--dur-micro)]",
                     tab === t.id ? "bg-side-on text-ink" : "text-ink-2 hover:bg-side-on/60"]}>
            <span class={["sq", tab === t.id && t.tile]}><t.icon size={16} aria-hidden="true" /></span>
            {t.label}
            {#if badge(t.id)}
              <span class={["tnum ml-auto min-w-6 rounded-full px-2 text-center text-xs font-semibold leading-5", urgent ? "bg-error-wash text-error-deep" : "bg-butter text-butter-ink"]} aria-label={`${badge(t.id)} need attention`}>{badge(t.id)}</span>
            {:else if t.id === "devices" && deviceCount != null}
              <span class="tnum ml-auto text-[12px] font-medium text-muted" aria-label={`${deviceCount} online`}>{deviceCount}</span>
            {/if}
          </a>
        {/each}
      </nav>
      <div class="mt-auto grid gap-3 px-2.5">
        {@render status()}
        <div class="flex items-center justify-between gap-2">
          <ThemeSwitch />
          <button type="button" class="cell min-h-10" onclick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={16} aria-hidden="true" /></button>
        </div>
      </div>
    </aside>

    <div class="mx-auto w-full min-w-0 max-w-[1240px] px-4 pb-28 sm:px-8 lg:px-10 lg:pb-12">
      <!-- top bar (phones and tablets) -->
      <div class="flex min-h-14 items-center justify-between gap-3 pt-2 lg:hidden">
        <a href="#overview" class="flex items-center gap-2.5 no-underline"><img src="icon.svg" alt="" width="32" height="32" class="size-8 rounded-[10px]" /><b class="whitespace-nowrap font-display text-[16px] font-semibold">Home Network</b></a>
        <div class="flex items-center gap-2"><ThemeSwitch /><button type="button" class="cell min-h-10" onclick={signOut} aria-label="Sign out"><LogOut size={16} aria-hidden="true" /></button></div>
      </div>

      <header class="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pb-6 pt-4 lg:pt-8">
        {#if tab === "overview"}
          <div class="min-w-0">
            <h1 class="max-w-[24ch] text-[clamp(2rem,4.2vw,2.75rem)] leading-[1.06]">{headline.pre}{#if headline.em}<span class={["whitespace-nowrap", online === false ? "text-error" : "text-accent-deep"]}>{headline.em}</span>{/if}{headline.post}</h1>
            <p class="mt-2 max-w-[62ch] text-[16px] text-muted">{summary}</p>
          </div>
        {:else}
          <div class="min-w-0">
            <h1 class="text-[clamp(2rem,4vw,2.6rem)]">{current.label}</h1>
            <p class="mt-1.5 text-[16px] text-muted">{current.sub}</p>
          </div>
        {/if}
        <div class="lg:hidden">{@render status()}</div>
      </header>

      {#if app.error}
        <div role="alert" class="mb-5 rounded-input bg-error-wash px-4 py-3 text-sm text-error-deep">{app.error}</div>
      {/if}
      <main class="min-w-0">
        {#key tab}
          <current.page />
        {/key}
      </main>
    </div>
  </div>

  <!-- tab bar (phones and tablets) -->
  <nav class="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-rule bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Sections">
    {#each tabs as t}
      <a href={"#" + t.id} aria-current={tab === t.id ? "page" : undefined}
         class={["relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium tracking-tight no-underline", tab === t.id ? "text-ink" : "text-muted"]}>
        <span class={["grid h-7 w-10 place-items-center rounded-full", tab === t.id && "tile " + t.tile]}><t.icon size={16} aria-hidden="true" /></span>{t.label}
        {#if badge(t.id)}<span class={["absolute right-[20%] top-2 size-2 rounded-full", urgent ? "bg-error" : "bg-warn"]} role="img" aria-label="Needs attention"></span>{/if}
      </a>
    {/each}
  </nav>
  <UndoBar />
{/if}

{#if app.toast}
  <div role="status" class={["fixed left-1/2 top-4 z-50 w-max max-w-[min(92vw,30rem)] -translate-x-1/2 rounded-input px-4 py-3 text-sm font-medium shadow-pop",
                             app.toast.kind === "error" ? "bg-error-wash text-error-deep" : "bg-surface text-ink ring-1 ring-rule"]}>
    {app.toast.text}
  </div>
{/if}
