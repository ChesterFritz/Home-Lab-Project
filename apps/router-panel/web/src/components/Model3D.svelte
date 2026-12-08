<script>
  // A turnable 3D model on the page: the router or the Orange Pi. Drag to turn it, use the views,
  // and the Adjust sliders. Three.js loads on its own so the rest of the panel isn't held up;
  // if WebGL is missing, `onfallback` runs and the page shows something else. Brief: web/reference/brief.md.
  import { onMount } from "svelte";
  import { RotateCcw, SlidersHorizontal } from "@lucide/svelte";
  let { loader, storageKey, views, sliders = [], live = {}, label = "", expose = "scene3d", name = "model", onfallback } = $props();

  let canvas = $state(), box = $state();
  let api = $state(null);
  let ui = $state({});
  let defaults = {};
  let failed = $state(false);
  let adjust = $state(false);

  function load() {
    try { return JSON.parse(localStorage.getItem(storageKey)); } catch { return null; }
  }
  function save(s) {
    try { localStorage.setItem(storageKey, JSON.stringify(s)); } catch { /* private window: settings just aren't remembered */ }
  }
  function set(patch, opts) {
    if (!api?.applyState(patch, opts)) return;
    ui = api.getState();
    save(ui);
  }

  onMount(() => {
    let disposed = false, ro;
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    (async () => {
      try {
        await document.fonts?.ready;
        const mod = await loader();
        if (disposed) return;
        defaults = mod.DEFAULTS;
        const s = mod.create(canvas, { reduceMotion, onUserMove: (st) => { ui = st; save(st); } });
        api = s;
        canvas[expose] = s; // for the checks in web/reference/CHECKS.md
        const saved = mod.validState(load());
        if (saved) s.applyState(saved.view === "free" ? { ...saved, view: defaults.view } : saved, { instant: true });
        ui = s.getState();
        ro = new ResizeObserver(([e]) => s.resize(e.contentRect.width, e.contentRect.height));
        ro.observe(box);
      } catch (err) {
        console.warn(`3D ${name} unavailable`, err);
        failed = true;
        onfallback?.();
      }
    })();
    return () => { disposed = true; ro?.disconnect(); api?.dispose(); api = null; };
  });

  $effect(() => { api?.setLive({ ...live }); });
</script>

{#if !failed}
  <figure class="relative m-0 h-full min-h-[20rem]" aria-label={`The ${name} in 3D`}>
    <div class="grid-ground pointer-events-none absolute inset-0" aria-hidden="true"></div>
    <div bind:this={box} class="absolute inset-0">
      <canvas bind:this={canvas} class="absolute inset-0 size-full cursor-grab outline-none active:cursor-grabbing" role="img" aria-label={label}></canvas>
    </div>
    {#if !api}<p class="kicker absolute inset-0 grid place-items-center">Loading the 3D {name}…</p>{/if}

    <div class="absolute right-0 top-3 hidden flex-col items-end gap-2 sm:flex">
      <div class="hud" role="group" aria-label="View">
        {#each views as [v, vname]}
          <button type="button" class="hud-btn" aria-pressed={ui.view === v} onclick={() => set({ view: v })} disabled={!api}>{vname}</button>
        {/each}
      </div>
    </div>

    <div class="absolute inset-x-0 bottom-3 flex items-end justify-between gap-3">
      <p class="kicker pointer-events-none hidden pb-2 sm:block">Drag to turn, pinch or scroll to zoom</p>
      <div class="hud sm:hidden" role="group" aria-label="View">
        {#each views as [v, vname]}
          <button type="button" class="hud-btn px-2.5" aria-pressed={ui.view === v} onclick={() => set({ view: v })} disabled={!api}>{vname}</button>
        {/each}
      </div>
      {#if sliders.length}
        <details class="group relative" bind:open={adjust}>
          <summary class="hud-btn hud list-none [&::-webkit-details-marker]:hidden" aria-label={`Adjust the ${name}`}><SlidersHorizontal size={15} aria-hidden="true" />Adjust</summary>
          <div class="box absolute bottom-full right-0 z-10 mb-2 grid w-72 gap-1 p-3 text-muted shadow-pop">
            {#each sliders as sl}
              <label class="flex items-center gap-3 text-sm">
                <span class="w-20 shrink-0">{sl.label}</span>
                <input type="range" min={sl.min} max={sl.max} step={sl.step} value={ui[sl.key] ?? sl.min} disabled={!api}
                       oninput={(e) => set({ [sl.key]: +e.currentTarget.value })} class="range min-w-0 flex-1" aria-valuetext={sl.text?.(ui[sl.key])} />
                <span class="mono w-9 shrink-0 text-right text-ink">{sl.show ? sl.show(ui[sl.key] ?? sl.min) : ""}</span>
              </label>
            {/each}
            <button type="button" onclick={() => set({ ...defaults })} disabled={!api} class="hud-btn justify-self-end">
              <RotateCcw size={15} aria-hidden="true" />Reset
            </button>
          </div>
        </details>
      {/if}
    </div>
  </figure>
{/if}
