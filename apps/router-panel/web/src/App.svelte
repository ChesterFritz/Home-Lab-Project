<script>
  // Signed in: the world. Signed out: the same hangar with the power off.
  import { onMount } from "svelte";
  import { get } from "./lib/api.js";
  import World from "./hangar/World.svelte";
  import Login from "./hangar/Login.svelte";
  let me = $state(null), failed = $state("");
  const ask = () => get("/api/me").then((r) => { me = r; failed = ""; }).catch((e) => (failed = e.message));
  onMount(() => { ask(); const t = setInterval(() => failed && ask(), 5000); return () => clearInterval(t); });
</script>

{#if me?.signed_in}<World />
{:else if me}<Login setupNeeded={me.setup_needed} onin={() => (me = { ...me, signed_in: true })} />
{:else}<div class="boot">{#if failed}<p>The panel isn't answering: {failed}. Trying again every few seconds.</p>{/if}</div>{/if}
