<script>
  import { Monitor, Sun, Moon } from "@lucide/svelte";
  import { theme, setTheme } from "../lib/theme.svelte.js";
  const modes = [
    { id: "dark", label: "Dark", icon: Moon },
    { id: "light", label: "Light", icon: Sun },
    { id: "system", label: "Match device", icon: Monitor },
  ];
</script>

<div class="cells" role="group" aria-label="Appearance">
  {#each modes as m}
    <button type="button" class="cell" aria-pressed={theme.mode === m.id} aria-label={m.label} title={m.label} onclick={() => setTheme(m.id)}>
      <m.icon size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  {/each}
</div>
