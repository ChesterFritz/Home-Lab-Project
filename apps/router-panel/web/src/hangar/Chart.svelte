<script>
  // A line or bar chart you can run a finger along. It works flat and on the tilted cockpit glass.
  //   rows   [{ x: 0..1000, v: [a, b?], gap? }]   lines: each value is a line; bars: values stack
  //   ticks  [[value, label]], axis [[x, label]], marks [{ id, x, label }]
  import { SFX } from "./sfx.js";
  let { rows = [], kind = "line", top = 1, low = 0, ticks = [], axis = [], marks = [], width = 0, label = "", empty = "", drawKey = "", onaim, onmark } = $props();
  let el, at = $state(null), last = 0, key = 0;

  const y = (v) => 300 - (Math.min(v, top) - low) / (top - low || 1) * 300;
  const path = (i) => rows.map((r, j) => `${j && !r.gap ? "L" : "M"}${r.x.toFixed(1)},${y(r.v[i]).toFixed(1)}`).join("");
  const area = $derived(kind === "line" && rows.length > 1 && !rows.some((r, i) => i && r.gap) ? `${path(0)}L${rows.at(-1).x},300L${rows[0].x},300Z` : "");
  const w = $derived(width || 700 / Math.max(1, rows.length));
  const hit = $derived(at === null ? null : rows[at]);
  $effect(() => { rows; if (at !== null && at >= rows.length) set(null); });

  function set(i) { if (i === at) return; at = i; onaim?.(i); if (i !== null && performance.now() - last > 34) { last = performance.now(); SFX.play("tick", 1 - y(rows[i].v[0]) / 300); } }
  function aim(x) { if (rows.length) { let b = 0; rows.forEach((r, i) => { if (Math.abs(r.x - x) < Math.abs(rows[b].x - x)) b = i; }); set(b); } }
  function point(e) {
    const m = e.target.closest?.(".evt");
    if (m) { const v = marks.find((k) => k.id === m.dataset.ev); if (v) { aim(v.x); onmark?.(v); } return; }
    const r = el.getBoundingClientRect(), tilted = getComputedStyle(el.closest(".glass") ?? el).transform.startsWith("matrix3d");
    aim(tilted ? e.offsetX / el.offsetWidth * 1000 : (e.clientX - r.left) / r.width * 1000); // on tilted glass only offsetX follows the picture
  }
  function keys(e) {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d || e.target !== el || !rows.length) return;
    e.preventDefault(); e.stopPropagation(); key = Math.min(rows.length - 1, Math.max(0, (at ?? rows.length) + d)); set(key);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="plot" bind:this={el} tabindex="0" role="group" aria-label={`${label} Use the left and right arrow keys to read values.`}
     onpointermove={point} onpointerdown={point} onpointerleave={() => set(null)} onblur={() => set(null)} onfocusin={(e) => e.target.closest(".evt") && point(e)} onkeydown={keys}>
  {#key drawKey}
    <svg class="draw" viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="ag" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffb23e" stop-opacity=".34" /><stop offset="1" stop-color="#ffb23e" stop-opacity="0" /></linearGradient></defs>
      {#if ticks.length}<path class="grid" d={ticks.map(([v]) => `M0,${y(v)}H1000`).join("") + "M0,300H1000"} />{:else}<path class="grid" d="M0,75H1000M0,150H1000M0,225H1000M0,300H1000" />{/if}
      {#if kind === "line" && rows.length > 1}
        {#if area}<path class="area" d={area} />{/if}
        {#if rows[0].v.length > 1}<path class="trace two" d={path(1)} pathLength="1" />{/if}
        <path class="trace" d={path(0)} pathLength="1" />
      {:else if kind === "bars"}
        {#each rows as r, i}
          <g style:--n={i} class={at !== null && at !== i ? "dim" : ""}>
            <rect class="b1" x={r.x - w / 2} width={w} y={y(r.v[0])} height={Math.max(0, 300 - y(r.v[0]))} />
            {#if r.v[1]}<rect class="b2" x={r.x - w / 2} width={w} y={y(r.v[0] + r.v[1])} height={Math.max(0, y(r.v[0]) - y(r.v[0] + r.v[1]) - 2)} />{/if}
          </g>
        {/each}
      {/if}
    </svg>
  {/key}
  {#each ticks as [v, t]}<span class="tk" style:top={`${y(v) / 3}%`}>{t}</span>{/each}
  {#each marks as m (m.id)}<button type="button" class="evt" data-mute data-ev={m.id} style:left={`${m.x / 10}%`} aria-label={m.label}></button>{/each}
  {#if hit}<div class="cur" style:left={`${hit.x / 10}%`}>{#if kind === "line"}<i style:top={`calc(${y(hit.v[0]) / 3}% - 8px)`}></i>{/if}</div>{/if}
  {#if !rows.length && empty}<p class="nochart">{empty}</p>{/if}
  <div class="axis">{#each axis as [x, t], i}<span style:left={`${x <= 40 ? 0 : x >= 960 ? 100 : x / 10}%`} class={x <= 40 ? "a0" : x >= 960 ? "a1" : ""}>{t}</span>{/each}</div>
</div>
