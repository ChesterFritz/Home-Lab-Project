<script>
  import { post } from "../lib/api.js";
  let { setupNeeded } = $props();
  let password = $state("");
  let error = $state("");
  let busy = $state(false);
  let field = $state();

  async function submit(e) {
    e.preventDefault();
    busy = true;
    error = "";
    try {
      await post("/api/login", { password });
      location.reload();
    } catch (err) {
      error = err.message;
      busy = false;
      field?.focus();
    }
  }
</script>

<main class="grid min-h-dvh place-items-center px-4 py-10">
  <form class="panel w-full max-w-sm overflow-hidden" onsubmit={submit}>
    <div class="flex items-center gap-3 border-b border-rule bg-graphite px-5 py-4 text-graphite-ink">
      <img src="icon.svg" alt="" width="32" height="32" class="size-8" />
      <h1 class="text-xl">Home</h1>
    </div>
    <div class="p-5">
      {#if setupNeeded}
        <p class="text-sm leading-relaxed text-ink-2">No panel password is set yet. On the Pi, run
          <code class="rounded bg-paper-3 px-1 font-mono text-[13px]">python3 /opt/router-panel/server.py --set-password</code>.</p>
      {:else}
        <p class="text-sm text-ink-2">Your network and homelab, in one place.</p>
        <label class="label mt-5" for="pw">Panel password</label>
        <input bind:this={field} id="pw" name="password" class="field" type="password" autocomplete="current-password" bind:value={password} required
               aria-invalid={!!error} aria-describedby="pw-err" />
        <p id="pw-err" class="mt-1 min-h-[1lh] text-[13px] text-error">{error}</p>
        <button type="submit" class="btn btn-primary mt-4 w-full whitespace-nowrap" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      {/if}
    </div>
  </form>
</main>
