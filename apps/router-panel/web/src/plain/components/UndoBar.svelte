<script>
  import { onMount } from "svelte";
  import { fly } from "svelte/transition";
  import { backOut } from "svelte/easing";
  import { Undo2, X } from "@lucide/svelte";
  import { get, post } from "../../lib/api.js";
  import { toast, load } from "../../lib/store.svelte.js";

  // The last reversible change (WPS, UPnP, DNS, radio settings, an allowed site), offered for 30 minutes.
  let undo = $state(null);
  let dismissed = $state(0);
  let busy = $state(false);
  let now = $state(Date.now() / 1000);

  onMount(() => {
    get("/api/undo").then((r) => (undo = r.undo)).catch(() => {});
    const on = (e) => (undo = e.detail);
    addEventListener("rp-undo", on);
    const t = setInterval(() => (now = Date.now() / 1000), 15000);
    return () => { removeEventListener("rp-undo", on); clearInterval(t); };
  });

  const show = $derived(undo && undo.until > now && undo.t !== dismissed);

  async function run() {
    busy = true;
    try {
      const r = await post("/api/undo");
      toast(r.note, r.ok ? "ok" : "error");
      undo = null;
      dispatchEvent(new Event("rp-undone"));
      ["wifi", "network", "security", "blocking"].forEach((w) => load(w, true));
    } catch (e) {
      toast(e.message, "error");
    }
    busy = false;
  }
</script>

{#if show}
  <div role="status" in:fly={{ y: 40, duration: 500, easing: backOut }} out:fly={{ y: 30, duration: 220 }} class="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-xl items-center gap-3 rounded-input border border-rule-2 bg-surface py-2 pl-4 pr-2 text-sm shadow-pop lg:bottom-6">
    <span class="min-w-0 flex-1"><span class="text-muted">Last change:</span> {undo.label}</span>
    <button type="button" class="btn" onclick={run} disabled={busy}><Undo2 size={16} aria-hidden="true" />{busy ? "Undoing…" : "Undo"}</button>
    <button type="button" class="cell min-h-10" onclick={() => (dismissed = undo.t)} aria-label="Hide"><X size={16} aria-hidden="true" /></button>
  </div>
{/if}
