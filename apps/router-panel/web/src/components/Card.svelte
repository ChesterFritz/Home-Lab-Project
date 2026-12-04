<script>
  // A Cobalt panel: white, hairlined, cut corners, a head row (title and an optional action).
  let { title, action, children, class: cls = "", body = "" } = $props();
</script>

<section class={["panel flex min-w-0 flex-col overflow-hidden", cls]}>
  {#if title}
    <header class="flex min-h-14 items-center justify-between gap-3 border-b border-rule px-4 py-2 sm:px-5">
      <h2 class="truncate text-lg">{title}</h2>
      {#if action}<div class="flex shrink-0 items-center gap-2">{@render action()}</div>{/if}
    </header>
  {/if}
  <div class={["flex-1 p-4 sm:p-5", body]}>{@render children?.()}</div>
</section>
