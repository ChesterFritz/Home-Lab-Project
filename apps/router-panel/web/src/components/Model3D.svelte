<script>
  // A turnable 3D model on the page: the router or the Orange Pi. Drag to turn it, use the views,
  // and the Adjust sliders. Three.js loads on its own so the rest of the panel isn't held up;
  // if WebGL is missing, `onfallback` runs and the page shows something else. Brief: web/reference/brief.md.
  import { onMount } from "svelte";
  let { loader, storageKey, views, sliders = [], live = {}, label = "", expose = "scene3d", name = "model", onfallback } = $props();

  let canvas = $state(), box = $state();
  let api = $state(null);
  let ui = $state({});
  let defaults = {};
  let failed = $state(false);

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
  <figure class="m3" aria-label={`The ${name} in 3D`}>
    <div class="m3box" bind:this={box}><canvas bind:this={canvas} aria-label={label}></canvas></div>
    {#if !api}<p class="m3wait">Loading the 3D {name}</p>{/if}
    <div class="m3ui">
      <div class="seg" role="group" aria-label="View">
        {#each views as [v, vname]}<button type="button" aria-pressed={ui.view === v} onclick={() => set({ view: v })} disabled={!api}>{vname}</button>{/each}
      </div>
      {#each sliders as sl}
        <label><span>{sl.label}</span><input type="range" min={sl.min} max={sl.max} step={sl.step} value={ui[sl.key] ?? sl.min} disabled={!api} oninput={(e) => set({ [sl.key]: +e.currentTarget.value })} aria-valuetext={sl.text?.(ui[sl.key])} /></label>
      {/each}
      <button type="button" class="hbtn" onclick={() => set({ ...defaults })} disabled={!api}>Reset</button>
    </div>
  </figure>
{/if}
