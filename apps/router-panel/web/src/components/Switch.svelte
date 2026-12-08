<script>
  // On/off as Cobalt keys on a tray: the current one is pressed.
  let { checked = false, label, disabled = false, onchange } = $props();
</script>

<button type="button" role="switch" aria-checked={checked} aria-label={label} {disabled}
        onclick={() => onchange?.(!checked)}
        class="cells shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-55">
  <span class="cell pointer-events-none" aria-pressed={!checked}>Off</span>
  <span class="cell pointer-events-none" aria-pressed={checked}>On</span>
</button>
