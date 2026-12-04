<script>
  import { onMount } from "svelte";
  import { House, MonitorSmartphone, Wifi, Server, ShieldCheck, LogOut } from "@lucide/svelte";
  import { get, post } from "./lib/api.js";
  import { app, load } from "./lib/store.svelte.js";
  import { ago } from "./lib/format.js";
  import Login from "./components/Login.svelte";
  import Overview from "./components/Overview.svelte";
  import Devices from "./components/Devices.svelte";
  import Wifi_ from "./components/Wifi.svelte";
  import Homelab from "./components/Homelab.svelte";
  import Network from "./components/Network.svelte";
  import ThemeSwitch from "./components/ThemeSwitch.svelte";

  const tabs = [
    { id: "overview", label: "Overview", icon: House, sub: "Internet, Wi‑Fi and homelab at a glance", page: Overview },
    { id: "devices", label: "Devices", icon: MonitorSmartphone, sub: "Everything connected to your network", page: Devices },
    { id: "wifi", label: "Wi‑Fi", icon: Wifi, sub: "Two separate networks, so you pick the band", page: Wifi_ },
    { id: "homelab", label: "Homelab", icon: Server, sub: "Orange Pi health, services and apps", page: Homelab },
    { id: "network", label: "Network", icon: ShieldCheck, sub: "DNS, security and maintenance", page: Network },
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
  // Newest successful load of the data shown on this page; stale after 60 s.
  const lastUpdate = $derived(Math.max(0, ...Object.values(app.updated)));
  const stale = $derived(lastUpdate && now / 1000 - lastUpdate > 60);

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
      load("overview"); load("devices"); load("homelab");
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
  <div class="flex min-h-dvh">
    <!-- Sidebar (wide screens) -->
    <aside class="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-rule bg-surface lg:flex">
      <a href="#overview" aria-label="Home, overview" class="flex min-h-20 items-center gap-3 px-6 text-ink no-underline">
        <img src="icon.svg" alt="" width="32" height="32" class="size-8" />
        <span class="font-display text-xl font-semibold tracking-tight">Home</span>
      </a>
      <nav class="flex flex-col gap-1 px-3" aria-label="Sections">
        {#each tabs as t}
          <a href={"#" + t.id} aria-current={tab === t.id ? "page" : undefined}
             class={["flex min-h-11 items-center gap-3 rounded-input px-3 font-display text-[15px] font-medium no-underline transition-colors duration-[var(--dur-micro)]",
                     tab === t.id ? "bg-accent-wash text-accent-deep" : "text-ink-2 hover:bg-paper-2 hover:text-ink"]}>
            <t.icon size={18} strokeWidth={1.75} aria-hidden="true" />
            <span class="flex-1">{t.label}</span>
            {#if t.id === "homelab" && alerts}
              <span class="min-w-5 rounded-full bg-error px-1.5 text-center text-xs font-semibold text-accent-ink" aria-label={`${alerts} alerts`}>{alerts}</span>
            {/if}
          </a>
        {/each}
      </nav>
      <div class="mt-auto flex flex-col gap-3 border-t border-rule p-4">
        <ThemeSwitch />
        <button type="button" class="btn w-full" onclick={signOut}><LogOut size={16} aria-hidden="true" />Sign out</button>
      </div>
    </aside>

    <main class="min-w-0 flex-1 pb-28 lg:pb-12">
      <header class="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-x-6 gap-y-3 px-4 pb-2 pt-6 sm:px-6 lg:px-8 lg:pt-10">
        <div class="min-w-0">
          <h1 class="text-3xl sm:text-4xl">{current.label}</h1>
          <p class="mt-1.5 text-sm text-muted">{current.sub}</p>
        </div>
        <div class="flex items-center gap-3">
          {#if online !== null}
            <p role="status" class="flex items-center gap-2 text-sm">
              {#key lastUpdate}
                <span class={["size-2 shrink-0 rounded-full", stale ? "bg-muted" : online ? "bg-success [animation:live-once_.6s_ease-out_1]" : "bg-error"]} aria-hidden="true"></span>
              {/key}
              <span class="font-medium">{stale ? "Data is stale" : online ? "Online" : "Internet down"}</span>
              <span class="hidden text-muted sm:inline">{deviceCount != null && !stale ? `with ${deviceCount} devices, ` : ""}{lastUpdate ? `updated ${ago(lastUpdate)}` : ""}</span>
            </p>
          {/if}
          <div class="lg:hidden"><ThemeSwitch /></div>
        </div>
      </header>

      <div class="mx-auto max-w-[1280px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-6">
        {#if app.error}
          <div role="alert" class="mb-5 rounded-input bg-error-wash px-4 py-3 text-sm text-error-deep">{app.error}</div>
        {/if}
        {#key tab}
          <current.page />
        {/key}
      </div>
    </main>
  </div>

  <!-- Tab bar (phones and tablets) -->
  <nav class="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-rule bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Sections">
    {#each tabs as t}
      <a href={"#" + t.id} aria-current={tab === t.id ? "page" : undefined}
         class={["relative flex min-h-16 flex-col items-center justify-center gap-1 font-display text-[11px] font-medium no-underline",
                 tab === t.id ? "text-accent" : "text-muted"]}>
        <span class={["grid h-7 w-12 place-items-center rounded-full", tab === t.id && "bg-accent-wash"]}><t.icon size={20} strokeWidth={1.75} aria-hidden="true" /></span>{t.label}
        {#if t.id === "homelab" && alerts}<span class="absolute right-[22%] top-2 size-2 rounded-full bg-error" aria-label={`${alerts} alerts`}></span>{/if}
      </a>
    {/each}
  </nav>
{/if}

{#if app.toast}
  <div role="status" class={["fixed left-1/2 top-4 z-50 w-max max-w-[min(92vw,30rem)] -translate-x-1/2 rounded-input px-4 py-3 text-sm shadow-panel",
                             app.toast.kind === "error" ? "bg-error text-accent-ink" : "bg-graphite text-graphite-ink"]}>
    {app.toast.text}
  </div>
{/if}
