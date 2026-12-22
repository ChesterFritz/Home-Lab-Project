<script>
  // Sparkline: one series in the accent, no axes, a fade fill (the one sanctioned gradient).
  let { values = [], height = 64, max = null, label = "" } = $props();
  const W = 300;
  const top = $derived(max ?? Math.max(1, ...values) * 1.15);
  const path = $derived(values.length < 2 ? "" :
    values.map((v, i) => `${i ? "L" : "M"}${(i / (values.length - 1)) * W},${height - (Math.max(0, v) / top) * height}`).join(" "));
  const id = `g${Math.random().toString(36).slice(2, 8)}`;
</script>

<svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" class="block w-full text-accent" style:height={`${height}px`} role="img" aria-label={label}>
  <defs>
    <linearGradient {id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="currentColor" stop-opacity="0.22" />
      <stop offset="1" stop-color="currentColor" stop-opacity="0" />
    </linearGradient>
  </defs>
  {#if path}
    <path d={`${path} L${W},${height} L0,${height} Z`} fill={`url(#${id})`} />
    <path d={path} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
  {/if}
</svg>
