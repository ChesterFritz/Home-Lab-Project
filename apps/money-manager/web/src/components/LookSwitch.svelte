<script>
  // Simple / Console / Topology, in the page header. A view transition cross-fades the re-skin.
  import { look, LOOKS, setLook, app } from "../lib/store.svelte.js";
  import { reduced } from "../lib/motion.js";

  let { labels = false } = $props();
  const ICONS = {
    simple: "M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z",
    console: "M4 5h16v14H4zM7.5 9.5l2.5 2.5-2.5 2.5M12.5 15h4",
    topology: "M12 4v5M6 15v-3h12v3M12 9a1 1 0 1 0 0 .01M4 15h4v4H4zM10 15h4v4h-4zM16 15h4v4h-4zM10 5h4v4h-4z",
  };
  function pick(name) {
    if (name === look.name) return;
    if (document.startViewTransition && !reduced()) document.startViewTransition(() => setLook(name));
    else setLook(name);
  }
</script>

{#if app.skin !== "anime"}
<div class="look-switch inline-flex rounded-[12px] bg-inset p-1" role="radiogroup" aria-label="Look">
  {#each LOOKS as [k, label, note]}
    <button
      role="radio"
      aria-checked={look.name === k}
      title="{label}: {note}"
      class="relative flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[13px] font-semibold transition-colors duration-200 {look.name === k ? 'bg-card text-ink shadow-[0_1px_2px_rgb(0_0_0/.12),0_0_0_1px_var(--line)]' : 'text-muted hover:text-ink'}"
      onclick={() => pick(k)}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={ICONS[k]} /></svg>
      <span class={labels ? "" : "hidden xl:inline"}>{label}</span>
    </button>
  {/each}
</div>
{/if}
