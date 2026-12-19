<script>
  import { app } from "../lib/store.svelte.js";
  import ChuuniSky from "./ChuuniSky.svelte";
  import MangaPaper from "./MangaPaper.svelte";
  // Behind everything: plain paper in the Bento look, or the anime style's own backdrop.
</script>

{#if app.anime === "chuuni"}
  <ChuuniSky />
{:else if app.anime === "manga"}
  <MangaPaper />
{/if}
