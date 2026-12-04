<script>
  // A figure with its label and a square bar. `warn` turns the bar to the error colour.
  let { label, value = null, unit = "%", max = 100, warn = false, hint = "" } = $props();
  const pct = $derived(value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100)));
</script>

<div class="min-w-0">
  <div class="truncate text-sm font-medium text-muted">{label}</div>
  <div class="mt-1 fig text-3xl">{value ?? "–"}<span class="ml-1 text-sm font-medium text-muted">{unit}</span></div>
  <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-3" role="presentation">
    <div class={["h-full origin-left rounded-full transition-transform duration-[var(--dur-long)] ease-[var(--ease-out)]", warn ? "bg-error" : "bg-accent"]} style:transform={`scaleX(${pct / 100})`}></div>
  </div>
  {#if hint}<div class="mt-1.5 truncate text-xs text-muted">{hint}</div>{/if}
</div>
