<script>
  // A confirm dialog for changes that interrupt the network.
  let { open = $bindable(false), title, children, confirmLabel = "Apply", danger = false, busy = false, onconfirm, oncancel } = $props();
  let dialog = $state();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });
</script>

<dialog bind:this={dialog} onclose={() => { open = false; oncancel?.(); }}
        class="panel m-auto w-[min(92vw,30rem)] p-0 text-ink backdrop:bg-graphite/60">
  <div class="border-b border-rule px-5 py-4">
    <h2 class={["text-xl", danger && "text-error"]}>{title}</h2>
  </div>
  <div class="p-5">
    <div class="text-sm leading-relaxed text-ink-2">{@render children?.()}</div>
    <div class="mt-6 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
      <button type="button" class="btn" onclick={() => (open = false)} disabled={busy}>Cancel</button>
      <button type="button" class={["btn whitespace-nowrap", danger ? "btn-danger" : "btn-primary"]} onclick={onconfirm} disabled={busy}>
        {busy ? "Working…" : confirmLabel}
      </button>
    </div>
  </div>
</dialog>
