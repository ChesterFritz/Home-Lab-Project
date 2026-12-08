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

  const tabs = [
    { id: "overview", label: "Overview", icon: House, sub: "Internet, Wi‑Fi and homelab at a glance", page: Overview },
    { id: "devices", label: "Devices", icon: MonitorSmartphone, sub: "Everything connected to your network", page: Devices },
    { id: "wifi", label: "Wi‑Fi", icon: Wifi, sub: "Two separate networks, so you pick the band", page: Wifi_ },
    { id: "security", label: "Security", icon: ShieldCheck, sub: "Open doors into your network, and a watch for new ones", page: Security },
    { id: "homelab", label: "Homelab", icon: Server, sub: "Orange Pi health, services and apps", page: Homelab },
    { id: "network", label: "Settings", icon: Settings2, sub: "DNS, UPnP, passwords and maintenance", page: Network },
  ];

  let me = $state(null);
  let tab = $state(tabFromHash());
  let now = $state(Date.now());
  const current = $derived(tabs.find((t) => t.id === tab));
  const idx = $derived(tabs.findIndex((t) => t.id === tab));

  function tabFromHash() {
    const h = location.hash.slice(1);
    return tabs.some((t) => t.id === h) ? h : "overview";
  }

  const online = $derived(app.overview ? app.overview.wan?.internet?.status === "Connected" : null);
  const deviceCount = $derived(app.devices?.devices?.filter((d) => d.online).length);
  const alerts = $derived(app.homelab?.alerts?.length ?? 0);
  const risks = $derived(app.security?.checks?.filter((c) => c.status === "risk" || c.status === "warn").length ?? 0);
  // Newest successful load of the data shown on this page; stale after 60 s.
  const lastUpdate = $derived(Math.max(0, ...Object.values(app.updated)));
  const stale = $derived(lastUpdate && now / 1000 - lastUpdate > 60);
  const dateline = $derived(new Date(now).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }));
  const fiberUp = $derived(longDuration(app.overview?.fiber?.link_seconds));

  onMount(async () => {
    me = await get("/api/me").catch(() => ({ signed_in: false }));
    const onHash = () => { tab = tabFromHash(); scrollTo({ top: 0 }); };
    addEventListener("hashchange", onHash);
    const clock = setInterval(() => (now = Date.now()), 5000);
    let t;
    if (me.signed_in) {
      // Keep the header status fresh on every page.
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
</script>

{#if me === null}
  <div class="min-h-dvh"></div>
{:else if !me.signed_in}
  <Login setupNeeded={me.setup_needed} />
{:else}
  <div class="mx-auto min-h-dvh max-w-[1440px] px-4 pb-28 sm:px-8 lg:px-12 lg:pb-12">
    <!-- the dateline -->
    <div class="kicker flex min-h-11 items-center justify-between gap-4 pt-1">
      <span class="hidden md:inline">{dateline}</span>
      {#if online !== null}
        <p role="status" class="flex items-center gap-2">
          {#key lastUpdate}
            <span class={["size-2 shrink-0 rounded-full", stale ? "bg-muted" : online ? "bg-live [animation:live-once_.6s_ease-out_1]" : "bg-error"]} aria-hidden="true"></span>
          {/key}
          <span class="text-ink">{stale ? "Data is stale" : online ? "Live" : "Internet down"}</span>
          <span class="hidden sm:inline">from 192.168.18.1{lastUpdate ? `, updated ${ago(lastUpdate)}` : ""}</span>
        </p>
      {:else}<span></span>{/if}
      <div class="flex items-center gap-2">
        {#if fiberUp}<span class="mr-2 hidden xl:inline">Fiber up {fiberUp}</span>{/if}
        <ThemeSwitch />
        <button type="button" class="cell min-h-10" onclick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={16} aria-hidden="true" /></button>
      </div>
    </div>

    <!-- the masthead -->
    <header class="double-rule pb-3 pt-1 text-center sm:pb-4">
      <a href="#overview" class="no-underline"><h1 class="cond mx-auto max-w-none text-[clamp(2.75rem,8vw,5.75rem)]">The Home Network</h1></a>
    </header>

    <nav class="hidden justify-center py-3.5 lg:flex" aria-label="Sections">
      <div class="flex gap-1 rounded-full bg-paper-3 p-1.5">
        {#each tabs as t}
          <a href={"#" + t.id} aria-current={tab === t.id ? "page" : undefined}
             class={["relative flex min-h-10 items-center rounded-full px-5 text-[15px] font-medium no-underline transition-colors duration-[var(--dur-micro)]",
                     tab === t.id ? "bg-ink text-paper" : "text-muted hover:text-ink"]}>
            {t.label}
            {#if t.id === "homelab" && alerts}
              <span class="mono ml-2 min-w-5 rounded-full bg-live px-1.5 text-center text-xs font-medium text-live-ink" aria-label={`${alerts} alerts`}>{alerts}</span>
            {/if}
            {#if t.id === "security" && risks}
              <span class="mono ml-2 min-w-5 rounded-full bg-live px-1.5 text-center text-xs font-medium text-live-ink" aria-label={`${risks} to fix or check`}>{risks}</span>
            {/if}
          </a>
        {/each}
      </div>
    </nav>

    <main class="min-w-0">
      {#if tab !== "overview"}
        <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 border-b border-rule pb-4 pt-6 lg:pt-3">
          <h2 class="cond max-w-none text-6xl sm:text-7xl">{current.label}</h2>
          <p class="kicker pb-1.5">{current.sub}</p>
        </div>
      {/if}
      {#if app.error}
        <div role="alert" class="my-4 rounded-input bg-error-wash px-4 py-3 text-sm text-error-deep">{app.error}</div>
      {/if}
      <div class={tab === "overview" ? "" : "pt-5"}>
        {#key tab}
          <current.page />
        {/key}
      </div>
    </main>
  </div>

  <!-- Tab bar (phones and tablets) -->
  <nav class="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Sections">
    {#each tabs as t}
      <a href={"#" + t.id} aria-current={tab === t.id ? "page" : undefined}
         class={["relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium no-underline",
                 tab === t.id ? "text-ink" : "text-muted"]}>
        <span class={["grid h-7 w-12 place-items-center rounded-full", tab === t.id && "bg-ink text-paper"]}><t.icon size={19} strokeWidth={1.75} aria-hidden="true" /></span>{t.label}
        {#if (t.id === "homelab" && alerts) || (t.id === "security" && risks)}<span class="absolute right-[18%] top-2 size-2 rounded-full bg-live" aria-label="Needs attention"></span>{/if}
      </a>
    {/each}
  </nav>
{/if}

{#if app.toast}
  <div role="status" class={["fixed left-1/2 top-4 z-50 w-max max-w-[min(92vw,30rem)] -translate-x-1/2 rounded-input border px-4 py-3 text-sm shadow-pop",
                             app.toast.kind === "error" ? "border-error bg-error-wash text-error-deep" : "border-rule-2 bg-surface text-ink"]}>
    {app.toast.text}
  </div>
{/if}
