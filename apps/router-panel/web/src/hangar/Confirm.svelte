<script>
  // The last word before something interrupts the network: a hazard band across the whole window.
  import { SFX } from "./sfx.js";
  let { ask = null, busy = false, onyes, onno } = $props();
  let el = $state(), kept = $state(null);
  $effect(() => {
    if (!el) return;
    if (ask) { kept = ask; if (!el.open) { el.showModal(); SFX.play("alarm"); } } else if (el.open) el.close();
  });
</script>

<dialog bind:this={el} class={["ask", kept?.danger && "danger"]} aria-labelledby="ask-t" onclose={() => ask && onno()} onclick={(e) => e.target === el && !busy && onno()}>
  <div class="tape" aria-hidden="true"></div>
  <div class="askin">
    <h2 id="ask-t">{kept?.title}</h2>
    <p>{kept?.body}</p>
    <div class="acts"><button type="button" class="launch" disabled={busy} onclick={onyes}><span>{busy ? "Working" : kept?.label}</span></button><button type="button" class="hbtn" disabled={busy} onclick={onno}>Cancel</button></div>
  </div>
  <div class="tape" aria-hidden="true"></div>
</dialog>
