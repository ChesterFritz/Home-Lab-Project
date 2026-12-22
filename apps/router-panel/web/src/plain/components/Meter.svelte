<script>
  // A figure with its label and a thin bar. `warn` turns the bar to the error colour.
  let { label, value = null, unit = "%", max = 100, warn = false, hint = "" } = $props();
  const pct = $derived(value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100)));
</script>

<div class="min-w-0">
  <div class="truncate text-xs text-muted">{label}</div>
  <div class={["fig mt-1.5 text-2xl", warn && "text-error"]}>{value ?? "–"}<span class="ml-1 text-xs tracking-normal text-muted">{unit}</span></div>
  <div class="mt-2.5 h-1 overflow-hidden rounded-full bg-paper-3" role="presentation">
    <div class={["grow-x h-full origin-left rounded-full transition-transform duration-[var(--dur-long)] ease-[var(--ease-out)]", warn ? "bg-error" : "bg-accent"]} style:transform={`scaleX(${pct / 100})`}></div>
  </div>
  {#if hint}<div class="mt-1.5 truncate text-xs text-muted">{hint}</div>{/if}
</div>
