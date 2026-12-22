<script>
  // December: a string of lights along the top of the window.
  let w = $state(0);
  const COLORS = ["#ff5a48", "#ffc63d", "#58c98a", "#6aa8ff", "#ff8fc0"];
  const wire = $derived.by(() => {
    const n = Math.max(3, Math.round(w / 170)), seg = w / n, bulbs = []; let d = "M0 2", k = 0;
    for (let i = 0; i < n; i++) {
      const a = i * seg, c = a + seg / 2; d += ` Q${c} 24 ${a + seg} 2`;
      for (const t of [.18, .5, .82]) { const r = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1; bulbs.push({ x: a + seg * t, y: 2 + 44 * t * (1 - t), c: COLORS[k++ % 5], d: -r * 4, r: (r - .5) * 26 }); }
    }
    return { d, bulbs };
  });
</script>

<div class="garland" bind:clientWidth={w} aria-hidden="true">
  {#if w}<svg width={w} height="40"><path d={wire.d} fill="none" stroke="#1d2b2c" stroke-width="2" />
    {#each wire.bulbs as b}<g transform={`translate(${b.x} ${b.y}) rotate(${b.r})`}><g class="bulb" style:--c={b.c} style:animation-delay={`${b.d}s`}><circle cy="9" r="13" fill={b.c} opacity=".2" /><path d="M0 1c-3 0-4 3.6-4 6.2C-4 10-2 13-0 13s4-3 4-5.8C4 4.600 3 1 0 1Z" fill={b.c} /></g></g>{/each}</svg>{/if}
</div>
