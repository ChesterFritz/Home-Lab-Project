<script>
  // The hangar with the power off. The right password brings the lights up.
  import { post } from "../lib/api.js";
  import { SFX } from "./sfx.js";
  import { onMount } from "svelte";
  import { PLATES, PLACE, fromHash } from "./places.js";
  import art from "./art/hangar.webp";
  import "./hangar.css";
  import "./rooms.css";
  import "./login.css";
  let { setupNeeded, onin } = $props();
  let password = $state(""), error = $state(""), busy = $state(false), lit = $state(false), field = $state(), x = $state(66), y = $state(34);

  // Fetch the first room while the password is being typed, so it is there when the lights come on.
  onMount(() => { const p = PLATES[PLACE[fromHash(location.hash)].plate]; for (const s of [p.src, p.depth]) new Image().src = s; });
  async function submit(e) {
    e.preventDefault(); busy = true; error = "";
    let quiet = false; try { quiet = localStorage.getItem("hangar.sound") === "off"; } catch { /* private window */ }
    if (!quiet) SFX.set(true);
    try {
      await post("/api/login", { password });
      lit = true; SFX.play("lamp", 0); SFX.play("open");
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(onin, calm ? 0 : 1100);
    } catch (err) { error = err.message; busy = false; SFX.play("denied"); field?.focus(); }
  }
</script>

<svelte:head><title>Sign in, Home Network</title></svelte:head>
<svelte:window onpointermove={(e) => { x = e.clientX / innerWidth * 100; y = e.clientY / innerHeight * 100; }} />
<div class={["hg login", lit && "lit"]} style:--x={`${x}%`} style:--y={`${y}%`}>
  <img src={art} alt="" /><img class="torch" src={art} alt="" />
  <div class="shade"></div>
  <main>
    <form class="gatepane" onsubmit={submit}>
      <h1>{lit ? "Power on" : "Lights out"}</h1>
      {#if setupNeeded}
        <p class="hlead">No panel password is set yet. On the Pi, run <code>python3 /opt/router-panel/server.py --set-password</code></p>
      {:else}
        <p class="hlead">This is your home network. Sign in to turn it on.</p>
        <label class="fld"><span>Panel password</span><input bind:this={field} class="ctl" name="password" type="password" autocomplete="current-password" bind:value={password} required aria-invalid={!!error} aria-describedby="pw-err" /></label>
        <p id="pw-err" class="bad" role="alert">{error}</p>
        <button type="submit" class="launch" disabled={busy && !lit}><span>{lit ? "Welcome back" : busy ? "Checking" : "Power on"}</span></button>
      {/if}
    </form>
  </main>
</div>
