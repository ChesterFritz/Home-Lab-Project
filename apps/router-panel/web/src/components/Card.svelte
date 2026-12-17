<script>
  // A section of the front page: a rule across the top, a bold head (and an optional action), then the body.
  let { title, action, children, class: cls = "", body = "" } = $props();
</script>

<section class={["panel flex min-w-0 flex-col", cls]}>
  {#if title}
    <header class="flex min-h-12 items-center justify-between gap-3 pt-2">
      <h2 class="truncate text-lg font-semibold tracking-tight">{title}</h2>
      {#if action}<div class="flex shrink-0 items-center gap-2">{@render action()}</div>{/if}
    </header>
  {/if}
  <div class={["flex-1 pb-5 pt-2", body]}>{@render children?.()}</div>
</section>
