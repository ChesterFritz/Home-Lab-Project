<script>
  // The router in 3D, beside the download figure. Drag to turn it, use the views, tilt the
  // antennas, lift the cover. Brief: web/reference/brief.md.
  import Model3D from "./Model3D.svelte";
  let { online = true, down = null, up = null, bands = null, lan = 0, onfallback } = $props();

  const views = [["hero", "Angle"], ["front", "Front"], ["back", "Ports"], ["top", "Top"]];
  const sliders = [
    { key: "antennaDeg", label: "Antennas", min: 0, max: 90, step: 1, show: (v) => `${Math.round(v)}°`, text: (v) => `${Math.round(v ?? 90)} degrees` },
    { key: "inside", label: "Look inside", min: 0, max: 1, step: 0.01, text: (v) => (v > 0.5 ? "cover lifted" : "cover closed") },
  ];
  const label = $derived(
    `3D model of the router. ${online ? "Online" : "Offline, the LOS light is red"}. ` +
    `${lan} cable ${lan === 1 ? "device" : "devices"}. Drag to turn it; Adjust tilts the antennas and lifts the cover to show which chip serves each line.`,
  );
  const loader = async () => { const m = await import("../../lib/router3d.js"); return { ...m, create: m.createRouterScene }; };
</script>

<Model3D {loader} storageKey="router-panel:3d" {views} {sliders} {label} expose="routerScene" name="router" {onfallback}
         live={{ online, down, up, bands, lan }} />
